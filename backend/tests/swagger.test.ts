import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app';

describe('Swagger / OpenAPI Documentation', () => {
  it('GET /api/docs.json returns valid OpenAPI 3.0 specification', async () => {
    const res = await request(app).get('/api/docs.json');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.info.title).toBe('Jamshedpur Local Service Finder API');
    expect(res.body.paths).toHaveProperty('/api/health');
    expect(res.body.paths).toHaveProperty('/api/health/ready');
  });

  it('GET /api/docs/ serves the Swagger UI HTML page', async () => {
    const res = await request(app).get('/api/docs/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('Jamshedpur Local Service Finder API Docs');
    expect(res.text).toContain('<div id="swagger-ui"></div>');
  });
});
