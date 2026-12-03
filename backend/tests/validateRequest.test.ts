import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { validateRequest } from '../src/middleware/validateRequest';
import {
  idParamSchema,
  indianPhoneSchema,
  paginationQuerySchema,
  paiseAmountSchema,
  pilotAreaSchema,
} from '../src/validators/common.validator';

describe('Request Validation Middleware & Common Validators', () => {
  const createBookingBodySchema = z.object({
    phone: indianPhoneSchema,
    area: pilotAreaSchema,
    quotedPaise: paiseAmountSchema,
  });

  function setupValidationTestApp(handlerSpy = vi.fn()) {
    const testApp = express();
    testApp.use(express.json());

    testApp.post(
      '/items/:id',
      validateRequest({
        params: idParamSchema,
        query: paginationQuerySchema,
        body: createBookingBodySchema,
      }),
      (req, res) => {
        handlerSpy({ params: req.params, query: req.query, body: req.body });
        res.status(200).json({
          success: true,
          params: req.params,
          query: req.query,
          body: req.body,
        });
      }
    );

    testApp.use(errorHandler);
    return { testApp, handlerSpy };
  }

  it('passes valid request and applies trimming, coercion, and defaults', async () => {
    const { testApp, handlerSpy } = setupValidationTestApp();
    const validId = '507f1f77bcf86cd799439011';

    const res = await request(testApp)
      .post(`/items/${validId}?page=2`)
      .send({
        phone: ' 9876543210 ',
        area: 'Sakchi',
        quotedPaise: 50000,
      });

    expect(res.status).toBe(200);
    expect(handlerSpy).toHaveBeenCalledTimes(1);
    expect(res.body.params).toEqual({ id: validId });
    expect(res.body.query).toEqual({ page: 2, limit: 10 });
    expect(res.body.body).toEqual({
      phone: '9876543210',
      area: 'Sakchi',
      quotedPaise: 50000,
    });
  });

  it('rejects invalid ObjectId params, out-of-range query, and invalid body fields before controller runs', async () => {
    const { testApp, handlerSpy } = setupValidationTestApp();

    const res = await request(testApp)
      .post('/items/invalid-id?limit=100')
      .send({
        phone: '12345',
        area: 'Kadma',
        quotedPaise: 250.5,
      });

    expect(res.status).toBe(400);
    expect(handlerSpy).not.toHaveBeenCalled();
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'params.id' }),
        expect.objectContaining({ field: 'query.limit' }),
        expect.objectContaining({ field: 'phone' }),
        expect.objectContaining({ field: 'area' }),
        expect.objectContaining({ field: 'quotedPaise' }),
      ])
    );
  });
});
