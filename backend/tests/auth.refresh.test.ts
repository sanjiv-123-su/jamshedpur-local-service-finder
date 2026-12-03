import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { AuthSessionModel } from '../src/modules/auth/authSession.model';
import { UserModel } from '../src/modules/users/user.model';
import { signRefreshToken, verifyAccessToken } from '../src/utils/jwt';

describe('POST /api/auth/refresh', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rotates a valid refresh cookie and returns a new access token + HttpOnly cookie', async () => {
    const userId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    const initialRefresh = signRefreshToken(userId.toString());
    const sessionSave = vi.fn().mockResolvedValue(undefined);

    const sessionDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      tokenHash: initialRefresh.tokenHash,
      expiresAt: initialRefresh.expiresAt,
      revokedAt: null,
      replacedByTokenHash: undefined as string | undefined,
      save: sessionSave,
    };

    vi.spyOn(AuthSessionModel, 'findOne').mockResolvedValue(sessionDoc as never);
    const createSessionSpy = vi
      .spyOn(AuthSessionModel, 'create')
      .mockResolvedValue({} as never);

    vi.spyOn(UserModel, 'findById').mockResolvedValue({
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
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${initialRefresh.token}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(verifyAccessToken(res.body.data.accessToken)).toMatchObject({
      sub: userId.toString(),
      role: 'customer',
    });
    expect(sessionSave).toHaveBeenCalledTimes(1);
    expect(sessionDoc.revokedAt).toBeInstanceOf(Date);
    expect(sessionDoc.replacedByTokenHash).toBeDefined();
    expect(createSessionSpy).toHaveBeenCalledTimes(1);
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
  });

  it('returns 401 MISSING_REFRESH_TOKEN when cookie is absent', async () => {
    const res = await request(app).post('/api/auth/refresh');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('MISSING_REFRESH_TOKEN');
  });

  it('detects refresh token reuse and revokes all active sessions for the user', async () => {
    const userId = new mongoose.Types.ObjectId();
    const reused = signRefreshToken(userId.toString());

    vi.spyOn(AuthSessionModel, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      userId,
      tokenHash: reused.tokenHash,
      expiresAt: reused.expiresAt,
      revokedAt: new Date(),
    } as never);

    const revokeAllSpy = vi
      .spyOn(AuthSessionModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 2 } as never);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${reused.token}`]);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_REUSED');
    expect(revokeAllSpy).toHaveBeenCalledWith(
      { userId, revokedAt: null },
      expect.objectContaining({ revokedAt: expect.any(Date) })
    );
  });

  it('returns 403 ACCOUNT_SUSPENDED if user was suspended', async () => {
    const userId = new mongoose.Types.ObjectId();
    const refresh = signRefreshToken(userId.toString());

    vi.spyOn(AuthSessionModel, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      userId,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
      revokedAt: null,
    } as never);

    vi.spyOn(UserModel, 'findById').mockResolvedValue({
      _id: userId,
      accountStatus: 'suspended',
    } as never);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${refresh.token}`]);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
  });
});
