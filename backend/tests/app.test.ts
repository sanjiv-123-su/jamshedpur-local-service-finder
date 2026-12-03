import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app';

describe('Backend Application Setup', () => {
  it('GET / returns API welcome message with security headers', async () => {
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      message: 'Welcome to Jamshedpur Local Service Finder API',
      status: 'online',
      version: '1.0.0',
    });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('GET /api returns standardized API response and rate-limit headers', async () => {
    const response = await request(app).get('/api');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Jamshedpur Local Service Finder API v1');
    expect(response.headers['ratelimit']).toBeDefined();
  });

  it('GET /api/health returns healthy status and database metadata', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('healthy');
    expect(response.body.database).toHaveProperty('state');
    expect(response.body.database).toHaveProperty('supportsTransactions');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: 'Cannot GET /api/does-not-exist - Route not found',
      code: 'NOT_FOUND',
    });
  });
});
