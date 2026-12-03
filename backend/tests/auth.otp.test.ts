import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { OtpModel } from '../src/modules/auth/otp.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';
import { generateOtpCode, hashOtp, verifyOtpHash } from '../src/utils/otp';

describe('OTP Phone Verification', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuthMiddlewareUser(userId: mongoose.Types.ObjectId, role: 'customer' | 'provider' = 'provider') {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role,
          accountStatus: 'active',
        }),
      }),
    } as never);
  }

  it('generates 6-digit OTPs and stores/verifies hashes without plaintext', async () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);

    const hashed = await hashOtp(code);
    expect(hashed).not.toBe(code);
    await expect(verifyOtpHash(code, hashed)).resolves.toBe(true);
    await expect(verifyOtpHash('000000', hashed)).resolves.toBe(false);
  });

  it('POST /api/auth/otp/send creates a 5-minute hashed OTP and masks phone in response', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');

    mockAuthMiddlewareUser(userId, 'provider').mockResolvedValueOnce({
      _id: userId,
      phone: '9876543210',
      role: 'provider',
      isPhoneVerified: false,
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      }),
    } as never);

    const invalidateSpy = vi
      .spyOn(OtpModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 0 } as never);
    const createSpy = vi.spyOn(OtpModel, 'create').mockResolvedValue({} as never);

    const res = await request(app)
      .post('/api/auth/otp/send')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      phone: '******3210',
      expiresInMinutes: 5,
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);

    const savedOtp = createSpy.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(savedOtp.maxAttempts).toBe(5);
    expect(savedOtp.attempts).toBe(0);
    expect(savedOtp.otpHash).toMatch(/^\$2[aby]\$10\$/);
    const ttlMs = (savedOtp.expiresAt as Date).getTime() - Date.now();
    expect(ttlMs).toBeGreaterThan(4 * 60 * 1000);
    expect(ttlMs).toBeLessThanOrEqual(5 * 60 * 1000 + 1000);
  });

  it('POST /api/auth/otp/send enforces 60s resend cooldown', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');

    mockAuthMiddlewareUser(userId, 'provider').mockResolvedValueOnce({
      _id: userId,
      phone: '9876543210',
      isPhoneVerified: false,
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ createdAt: new Date() }),
        }),
      }),
    } as never);

    const res = await request(app)
      .post('/api/auth/otp/send')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('OTP_COOLDOWN');
  });

  it('POST /api/auth/otp/verify marks phone verified when valid 6-digit OTP matches', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');
    const otpHash = await hashOtp('482910');
    const userSave = vi.fn().mockResolvedValue(undefined);
    const otpId = new mongoose.Types.ObjectId();

    const userDoc = {
      _id: userId,
      fullName: 'Suresh Electrician',
      email: 'suresh@example.com',
      phone: '9876543210',
      role: 'provider',
      isPhoneVerified: false,
      accountStatus: 'active',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      save: userSave,
    };

    mockAuthMiddlewareUser(userId, 'provider').mockResolvedValueOnce(userDoc as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockResolvedValue({
        _id: otpId,
        userId,
        otpHash,
        attempts: 0,
        maxAttempts: 5,
        expiresAt: new Date(Date.now() + 3 * 60 * 1000),
        consumedAt: null,
      }),
    } as never);

    vi.spyOn(OtpModel, 'findOneAndUpdate').mockResolvedValue({
      _id: otpId,
      consumedAt: new Date(),
    } as never);

    const res = await request(app)
      .post('/api/auth/otp/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp: '482910' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.isPhoneVerified).toBe(true);
    expect(userSave).toHaveBeenCalledTimes(1);
  });

  it('POST /api/auth/otp/verify increments attempts and locks out on 5th incorrect attempt', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');
    const otpHash = await hashOtp('654321');
    const otpSave = vi.fn().mockResolvedValue(undefined);

    const otpDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      otpHash,
      attempts: 4,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 3 * 60 * 1000),
      consumedAt: null as Date | null,
      save: otpSave,
    };

    mockAuthMiddlewareUser(userId, 'customer').mockResolvedValueOnce({
      _id: userId,
      isPhoneVerified: false,
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockResolvedValue(otpDoc),
    } as never);

    const res = await request(app)
      .post('/api/auth/otp/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp: '111111' });

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('OTP_MAX_ATTEMPTS');
    expect(otpDoc.attempts).toBe(5);
    expect(otpDoc.consumedAt).toBeInstanceOf(Date);
    expect(otpSave).toHaveBeenCalledTimes(1);
  });

  it('POST /api/auth/otp/verify rejects expired OTP and consumes it', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');
    const otpSave = vi.fn().mockResolvedValue(undefined);

    const otpDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      otpHash: await hashOtp('123456'),
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() - 1000),
      consumedAt: null as Date | null,
      save: otpSave,
    };

    mockAuthMiddlewareUser(userId, 'customer').mockResolvedValueOnce({
      _id: userId,
      isPhoneVerified: false,
    } as never);

    vi.spyOn(OtpModel, 'findOne').mockReturnValue({
      sort: vi.fn().mockResolvedValue(otpDoc),
    } as never);

    const res = await request(app)
      .post('/api/auth/otp/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp: '123456' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('OTP_EXPIRED');
    expect(otpDoc.consumedAt).toBeInstanceOf(Date);
    expect(otpSave).toHaveBeenCalledTimes(1);
  });
});
