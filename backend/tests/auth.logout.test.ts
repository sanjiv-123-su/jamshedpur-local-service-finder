import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { AuthSessionModel } from '../src/modules/auth/authSession.model';
import { UserModel } from '../src/modules/users/user.model';
import { hashToken, signAccessToken, signRefreshToken } from '../src/utils/jwt';

describe('POST /api/auth/logout & /api/auth/logout-all', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /api/auth/logout revokes the matching refresh session and clears the cookie', async () => {
    const userId = new mongoose.Types.ObjectId();
    const refresh = signRefreshToken(userId.toString());

    const revokeSpy = vi
      .spyOn(AuthSessionModel, 'findOneAndUpdate')
      .mockResolvedValue({ userId } as never);

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`refreshToken=${refresh.token}`]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Logged out successfully',
    });
    expect(revokeSpy).toHaveBeenCalledWith(
      { tokenHash: hashToken(refresh.token), revokedAt: null },
      expect.objectContaining({ revokedAt: expect.any(Date) })
    );
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=;');
    expect(res.headers['set-cookie']?.[0]).toContain('Expires=Thu, 01 Jan 1970');
  });

  it('POST /api/auth/logout succeeds idempotently when no cookie is present', async () => {
    const revokeSpy = vi.spyOn(AuthSessionModel, 'findOneAndUpdate');

    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(revokeSpy).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=;');
  });

  it('POST /api/auth/logout-all revokes all active sessions for the authenticated user', async () => {
    const userId = new mongoose.Types.ObjectId();
    const accessToken = signAccessToken(userId.toString(), 'customer');

    vi.spyOn(UserModel, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role: 'customer',
          accountStatus: 'active',
        }),
      }),
    } as never);

    const updateManySpy = vi
      .spyOn(AuthSessionModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 3 } as never);

    const res = await request(app)
      .post('/api/auth/logout-all')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'All sessions logged out successfully',
      data: { revokedSessions: 3 },
    });
    expect(updateManySpy).toHaveBeenCalledWith(
      { userId: userId.toString(), revokedAt: null },
      expect.objectContaining({ revokedAt: expect.any(Date) })
    );
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=;');
  });

  it('POST /api/auth/logout-all returns 401 without a valid access token', async () => {
    const res = await request(app).post('/api/auth/logout-all');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('MISSING_TOKEN');
  });
});
