import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import * as databaseConfig from '../src/config/database';

describe('Health-Check API Module', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/health returns liveness status, memory usage, and database info', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'healthy',
      environment: 'test',
    });
    expect(typeof res.body.uptime).toBe('number');
    expect(res.body.memoryUsageMb).toHaveProperty('rss');
    expect(res.body.memoryUsageMb).toHaveProperty('heapUsed');
    expect(res.body.database).toHaveProperty('state');
  });

  it('GET /api/health/ready returns 503 when MongoDB is disconnected', async () => {
    const res = await request(app).get('/api/health/ready');

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({
      status: 'unavailable',
      database: {
        state: 'disconnected',
        latencyMs: null,
      },
    });
  });

  it('GET /api/health/ready returns 200 and ping latency when MongoDB is connected', async () => {
    vi.spyOn(databaseConfig, 'getDatabaseStatus').mockReturnValue({
      state: 'connected',
      host: 'cluster.mongodb.net',
      name: 'jamshedpur_services',
      supportsTransactions: true,
    });
    vi.spyOn(databaseConfig, 'pingDatabase').mockResolvedValue({
      ok: true,
      latencyMs: 42,
    });

    const res = await request(app).get('/api/health/ready');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ready',
      database: {
        state: 'connected',
        name: 'jamshedpur_services',
        supportsTransactions: true,
        latencyMs: 42,
      },
    });
  });
});
