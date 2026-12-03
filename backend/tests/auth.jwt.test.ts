import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { env } from '../src/config/env';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt';

describe('JWT Access Tokens & Authenticate Middleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('signs and verifies a valid access token', () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const token = signAccessToken(userId, 'provider');

    const payload = verifyAccessToken(token);
    expect(payload).toEqual({
      sub: userId,
      role: 'provider',
      type: 'access',
    });
  });

  it('rejects expired or wrong-type JWT tokens', () => {
    const userId = new mongoose.Types.ObjectId().toString();

    const expiredToken = jwt.sign(
      { sub: userId, role: 'customer', type: 'access' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );
    expect(() => verifyAccessToken(expiredToken)).toThrow('expired');

    const refreshTypedToken = jwt.sign(
      { sub: userId, role: 'customer', type: 'refresh' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '15m' }
    );
    expect(() => verifyAccessToken(refreshTypedToken)).toThrow('Invalid authentication token');
  });

  it('GET /api/auth/me returns 200 with safe user for valid Bearer token', async () => {
    const userId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    const token = signAccessToken(userId.toString(), 'customer');

    vi.spyOn(UserModel, 'findById')
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            _id: userId,
            role: 'customer',
            accountStatus: 'active',
          }),
        }),
      } as never)
      .mockResolvedValueOnce({
        _id: userId,
        fullName: 'Ravi Kumar',
        email: 'ravi@example.com',
        phone: '9876543210',
        role: 'customer',
        isPhoneVerified: true,
        accountStatus: 'active',
        createdAt,
      } as never);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({
      id: userId.toString(),
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      role: 'customer',
      isPhoneVerified: true,
      accountStatus: 'active',
      createdAt: createdAt.toISOString(),
    });
  });

  it('GET /api/auth/me returns 401 when Authorization header is missing or malformed', async () => {
    const noHeader = await request(app).get('/api/auth/me');
    expect(noHeader.status).toBe(401);
    expect(noHeader.body.code).toBe('MISSING_TOKEN');

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer tampered.jwt.token');
    expect(badToken.status).toBe(401);
    expect(badToken.body.code).toBe('INVALID_TOKEN');
  });

  it('GET /api/auth/me returns 403 when authenticated user was suspended', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');

    vi.spyOn(UserModel, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role: 'provider',
          accountStatus: 'suspended',
        }),
      }),
    } as never);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
  });
});
