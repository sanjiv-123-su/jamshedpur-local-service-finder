import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { AuthSessionModel } from '../src/modules/auth/authSession.model';
import { UserModel } from '../src/modules/users/user.model';
import { verifyAccessToken } from '../src/utils/jwt';
import { hashPassword } from '../src/utils/password';

describe('POST /api/auth/login', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockFindUser(userDoc: Record<string, unknown> | null) {
    return vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(userDoc),
    } as never);
  }

  it('logs in with email (case-insensitive), updates lastLoginAt, and hides passwordHash', async () => {
    const passwordHash = await hashPassword('Password123');
    const save = vi.fn().mockResolvedValue(undefined);
    const userId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');

    const findSpy = mockFindUser({
      _id: userId,
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      passwordHash,
      role: 'customer',
      isPhoneVerified: false,
      accountStatus: 'active',
      createdAt,
      save,
    });

    const sessionSpy = vi
      .spyOn(AuthSessionModel, 'create')
      .mockResolvedValue({} as never);

    const res = await request(app).post('/api/auth/login').send({
      identifier: 'RAVI@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({ email: 'ravi@example.com' });
    expect(save).toHaveBeenCalledTimes(1);
    expect(sessionSpy).toHaveBeenCalledTimes(1);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: userId.toString(),
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      role: 'customer',
      isPhoneVerified: false,
      accountStatus: 'active',
      createdAt: createdAt.toISOString(),
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data).not.toHaveProperty('refreshToken');
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(verifyAccessToken(res.body.data.accessToken)).toEqual({
      sub: userId.toString(),
      role: 'customer',
      type: 'access',
    });
  });

  it('logs in with 10-digit Indian phone number', async () => {
    const passwordHash = await hashPassword('Password123');
    const save = vi.fn().mockResolvedValue(undefined);
    const userId = new mongoose.Types.ObjectId();
    vi.spyOn(AuthSessionModel, 'create').mockResolvedValue({} as never);

    const findSpy = mockFindUser({
      _id: userId,
      fullName: 'Suresh Electrician',
      email: 'suresh@example.com',
      phone: '9123456789',
      passwordHash,
      role: 'provider',
      isPhoneVerified: true,
      accountStatus: 'active',
      createdAt: new Date(),
      save,
    });

    const res = await request(app).post('/api/auth/login').send({
      identifier: '9123456789',
      password: 'Password123',
    });

    expect(res.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({ phone: '9123456789' });
    expect(res.body.data.user.role).toBe('provider');
  });

  it('returns uniform 401 for non-existent user or wrong password', async () => {
    mockFindUser(null);
    const missingRes = await request(app).post('/api/auth/login').send({
      identifier: 'nobody@example.com',
      password: 'Password123',
    });

    const passwordHash = await hashPassword('CorrectPass1');
    mockFindUser({
      _id: new mongoose.Types.ObjectId(),
      email: 'ravi@example.com',
      passwordHash,
      accountStatus: 'active',
    });
    const wrongPassRes = await request(app).post('/api/auth/login').send({
      identifier: 'ravi@example.com',
      password: 'WrongPassword1',
    });

    expect(missingRes.status).toBe(401);
    expect(wrongPassRes.status).toBe(401);
    expect(missingRes.body.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassRes.body.code).toBe('INVALID_CREDENTIALS');
    expect(missingRes.body.message).toBe(wrongPassRes.body.message);
  });

  it('returns 403 ACCOUNT_SUSPENDED for suspended accounts after verifying password', async () => {
    const passwordHash = await hashPassword('Password123');
    const save = vi.fn();

    mockFindUser({
      _id: new mongoose.Types.ObjectId(),
      email: 'suspended@example.com',
      passwordHash,
      accountStatus: 'suspended',
      save,
    });

    const res = await request(app).post('/api/auth/login').send({
      identifier: 'suspended@example.com',
      password: 'Password123',
    });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
    expect(save).not.toHaveBeenCalled();
  });

  it('returns 400 VALIDATION_ERROR for malformed identifier or empty password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      identifier: 'not-phone-or-email',
      password: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});
