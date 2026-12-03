import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app';
import { formatLogEntry, redactSensitive } from '../src/utils/logger';

describe('Structured Logger & Request Correlation', () => {
  it('redacts sensitive fields recursively from log metadata', () => {
    const sanitized = redactSensitive({
      email: 'user@example.com',
      password: 'plain-password',
      otpCode: '123456',
      nested: {
        refreshToken: 'secret-refresh',
        area: 'Bistupur',
      },
    });

    expect(sanitized).toEqual({
      email: 'user@example.com',
      password: '[REDACTED]',
      otpCode: '[REDACTED]',
      nested: {
        refreshToken: '[REDACTED]',
        area: 'Bistupur',
      },
    });
  });

  it('formats structured JSON logs in production and readable lines in development', () => {
    const prodLine = formatLogEntry(
      'info',
      'Booking confirmed',
      { bookingId: 'abc123', accessToken: 'jwt-value' },
      'production'
    );
    const parsed = JSON.parse(prodLine) as Record<string, unknown>;
    expect(parsed.level).toBe('info');
    expect(parsed.message).toBe('Booking confirmed');
    expect(parsed.bookingId).toBe('abc123');
    expect(parsed.accessToken).toBe('[REDACTED]');

    const devLine = formatLogEntry('warn', 'Slow query', { ms: 250 }, 'development');
    expect(devLine).toContain('WARN: Slow query');
    expect(devLine).toContain('"ms":250');
  });

  it('generates X-Request-Id header when absent and preserves valid incoming X-Request-Id', async () => {
    const generatedRes = await request(app).get('/api');
    expect(generatedRes.status).toBe(200);
    expect(generatedRes.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);

    const customId = 'req-client-123456';
    const echoedRes = await request(app)
      .get('/api')
      .set('X-Request-Id', customId);
    expect(echoedRes.status).toBe(200);
    expect(echoedRes.headers['x-request-id']).toBe(customId);
  });
});
