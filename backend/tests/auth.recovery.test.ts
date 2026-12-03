import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { AuthSessionModel } from '../src/modules/auth/authSession.model';
import { OtpModel } from '../src/modules/auth/otp.model';
import { UserModel } from '../src/modules/users/user.model';
import { hashOtp } from '../src/utils/otp';
import { verifyPassword } from '../src/utils/password';

describe('Password Recovery (Forgot & Reset Password)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /api/auth/forgot-password dispatches hashed password_reset OTP for active user', async () => {
    const userId = new mongoose.Types.ObjectId();

    vi.spyOn(UserModel, 'findOne').mockResolvedValue({
      _id: userId,
      phone: '9876543210',
      accountStatus: 'active',
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      }),
    } as never);

    vi.spyOn(OtpModel, 'updateMany').mockResolvedValue({ modifiedCount: 0 } as never);
    const createOtpSpy = vi.spyOn(OtpModel, 'create').mockResolvedValue({} as never);

    const res = await request(app).post('/api/auth/forgot-password').send({
      identifier: 'ravi@example.com',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(createOtpSpy).toHaveBeenCalledTimes(1);

    const saved = createOtpSpy.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(saved.purpose).toBe('password_reset');
    expect(saved.otpHash).toMatch(/^\$2[aby]\$10\$/);
  });

  it('POST /api/auth/forgot-password returns uniform 200 without creating OTP for unknown users', async () => {
    vi.spyOn(UserModel, 'findOne').mockResolvedValue(null);
    const createOtpSpy = vi.spyOn(OtpModel, 'create');

    const res = await request(app).post('/api/auth/forgot-password').send({
      identifier: 'unknown@example.com',
    });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('If an active account matches');
    expect(createOtpSpy).not.toHaveBeenCalled();
  });

  it('POST /api/auth/reset-password updates passwordHash, consumes OTP, and revokes all sessions', async () => {
    const userId = new mongoose.Types.ObjectId();
    const otpId = new mongoose.Types.ObjectId();
    const userSave = vi.fn().mockResolvedValue(undefined);

    const userDoc = {
      _id: userId,
      email: 'ravi@example.com',
      phone: '9876543210',
      passwordHash: 'old-hash',
      accountStatus: 'active',
      save: userSave,
    };

    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(userDoc),
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockResolvedValue({
        _id: otpId,
        userId,
        purpose: 'password_reset',
        otpHash: await hashOtp('739182'),
        attempts: 0,
        maxAttempts: 5,
        expiresAt: new Date(Date.now() + 4 * 60 * 1000),
        consumedAt: null,
      }),
    } as never);

    vi.spyOn(OtpModel, 'findOneAndUpdate').mockResolvedValue({
      _id: otpId,
      consumedAt: new Date(),
    } as never);

    const revokeSessionsSpy = vi
      .spyOn(AuthSessionModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 2 } as never);

    const res = await request(app).post('/api/auth/reset-password').send({
      identifier: 'ravi@example.com',
      otp: '739182',
      newPassword: 'NewStrongPass99',
    });

    expect(res.status).toBe(200);
    expect(userSave).toHaveBeenCalledTimes(1);
    await expect(verifyPassword('NewStrongPass99', userDoc.passwordHash)).resolves.toBe(
      true
    );
    expect(revokeSessionsSpy).toHaveBeenCalledWith(
      { userId: userId.toString(), revokedAt: null },
      expect.objectContaining({ revokedAt: expect.any(Date) })
    );
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=;');
  });

  it('POST /api/auth/reset-password enforces 5-attempt lockout on invalid OTP', async () => {
    const userId = new mongoose.Types.ObjectId();
    const otpSave = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: userId,
        accountStatus: 'active',
      }),
    } as never);

    const otpDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      purpose: 'password_reset',
      otpHash: await hashOtp('739182'),
      attempts: 4,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 4 * 60 * 1000),
      consumedAt: null as Date | null,
      save: otpSave,
    };

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockResolvedValue(otpDoc),
    } as never);

    const res = await request(app).post('/api/auth/reset-password').send({
      identifier: '9876543210',
      otp: '000000',
      newPassword: 'NewStrongPass99',
    });

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('OTP_MAX_ATTEMPTS');
    expect(otpDoc.attempts).toBe(5);
    expect(otpDoc.consumedAt).toBeInstanceOf(Date);
  });

  it('POST /api/auth/reset-password rejects weak newPassword via Zod', async () => {
    const res = await request(app).post('/api/auth/reset-password').send({
      identifier: 'ravi@example.com',
      otp: '739182',
      newPassword: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
