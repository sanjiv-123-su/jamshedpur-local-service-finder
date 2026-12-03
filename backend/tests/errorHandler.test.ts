import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler, notFoundHandler } from '../src/middleware/errorHandler';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../src/utils/appError';
import { asyncHandler } from '../src/utils/asyncHandler';

function createTestApp() {
  const testApp = express();
  testApp.use(express.json());

  testApp.get(
    '/bad-request',
    asyncHandler(async () => {
      throw new BadRequestError('Invalid booking state');
    })
  );

  testApp.get(
    '/unauthorized',
    asyncHandler(async () => {
      throw new UnauthorizedError();
    })
  );

  testApp.get(
    '/forbidden',
    asyncHandler(async () => {
      throw new ForbiddenError();
    })
  );

  testApp.get(
    '/conflict',
    asyncHandler(async () => {
      throw new ConflictError('Quotation already submitted');
    })
  );

  testApp.get(
    '/rate-limit',
    asyncHandler(async () => {
      throw new TooManyRequestsError();
    })
  );

  testApp.get(
    '/zod-error',
    asyncHandler(async () => {
      z.object({ phone: z.string().min(10) }).parse({ phone: '123' });
    })
  );

  testApp.get(
    '/cast-error',
    asyncHandler(async () => {
      throw new mongoose.Error.CastError('ObjectId', 'not-an-id', 'providerId');
    })
  );

  testApp.get(
    '/mongoose-validation',
    asyncHandler(async () => {
      const validationErr = new mongoose.Error.ValidationError();
      validationErr.addError(
        'area',
        new mongoose.Error.ValidatorError({ message: 'Service area is required', path: 'area' })
      );
      throw validationErr;
    })
  );

  testApp.get(
    '/duplicate-key',
    asyncHandler(async () => {
      const dupErr = Object.assign(new Error('E11000 duplicate key'), {
        code: 11000,
        keyPattern: { email: 1 },
      });
      throw dupErr;
    })
  );

  testApp.post('/json-test', (_req, res) => {
    res.status(200).json({ success: true });
  });

  testApp.get(
    '/unexpected',
    asyncHandler(async () => {
      throw new Error('Sensitive internal failure');
    })
  );

  testApp.use(notFoundHandler);
  testApp.use(errorHandler);

  return testApp;
}

describe('Central Error Handling', () => {
  const testApp = createTestApp();

  it('handles AppError subclasses with expected HTTP status and code', async () => {
    const res400 = await request(testApp).get('/bad-request');
    expect(res400.status).toBe(400);
    expect(res400.body).toEqual({
      success: false,
      message: 'Invalid booking state',
      code: 'BAD_REQUEST',
    });

    const res401 = await request(testApp).get('/unauthorized');
    expect(res401.status).toBe(401);
    expect(res401.body.code).toBe('UNAUTHORIZED');

    const res403 = await request(testApp).get('/forbidden');
    expect(res403.status).toBe(403);
    expect(res403.body.code).toBe('FORBIDDEN');

    const res409 = await request(testApp).get('/conflict');
    expect(res409.status).toBe(409);
    expect(res409.body.code).toBe('CONFLICT');

    const res429 = await request(testApp).get('/rate-limit');
    expect(res429.status).toBe(429);
    expect(res429.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('normalizes ZodError into 400 VALIDATION_ERROR with field details', async () => {
    const res = await request(testApp).get('/zod-error');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details).toEqual([
      expect.objectContaining({ field: 'phone' }),
    ]);
  });

  it('normalizes Mongoose CastError into 400 INVALID_ID', async () => {
    const res = await request(testApp).get('/cast-error');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'Invalid providerId: not-an-id',
      code: 'INVALID_ID',
    });
  });

  it('normalizes Mongoose ValidationError into 400 VALIDATION_ERROR', async () => {
    const res = await request(testApp).get('/mongoose-validation');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details).toEqual([
      { field: 'area', message: 'Service area is required' },
    ]);
  });

  it('normalizes Mongo duplicate key errors (11000) into 409 DUPLICATE_KEY', async () => {
    const res = await request(testApp).get('/duplicate-key');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      message: 'Duplicate value for email',
      code: 'DUPLICATE_KEY',
      details: [{ field: 'email', message: 'email already exists' }],
    });
  });

  it('normalizes malformed JSON payloads into 400 INVALID_JSON', async () => {
    const res = await request(testApp)
      .post('/json-test')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'Malformed JSON request payload',
      code: 'INVALID_JSON',
    });
  });

  it('hides internal error messages and stacks for unexpected errors', async () => {
    const res = await request(testApp).get('/unexpected');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      success: false,
      message: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  });
});
