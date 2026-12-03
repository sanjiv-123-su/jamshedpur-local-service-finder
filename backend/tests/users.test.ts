import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { AuthSessionModel } from '../src/modules/auth/authSession.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';
import { hashPassword, verifyPassword } from '../src/utils/password';

describe('User Profile Module (/api/users)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuthenticatedUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' = 'customer',
    isPhoneVerified = true
  ) {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role,
          accountStatus: 'active',
          isPhoneVerified,
        }),
      }),
    } as never);
  }

  it('GET /api/users/me returns authenticated user profile', async () => {
    const userId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    const token = signAccessToken(userId.toString(), 'customer');

    mockAuthenticatedUser(userId, 'customer').mockResolvedValueOnce({
      _id: userId,
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      role: 'customer',
      isPhoneVerified: true,
      accountStatus: 'active',
      preferredArea: 'Bistupur',
      createdAt,
    } as never);

    const res = await request(app)
      .get('/api/users/me')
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
      preferredArea: 'Bistupur',
      createdAt: createdAt.toISOString(),
    });
  });

  it('PATCH /api/users/me updates name/area and resets isPhoneVerified when phone changes', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');
    const save = vi.fn().mockResolvedValue(undefined);

    const userDoc = {
      _id: userId,
      fullName: 'Suresh Kumar',
      email: 'suresh@example.com',
      phone: '9876543210',
      role: 'provider',
      isPhoneVerified: true,
      accountStatus: 'active',
      preferredArea: 'Mango',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      save,
    };

    mockAuthenticatedUser(userId, 'provider').mockResolvedValueOnce(userDoc as never);

    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    const res = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Suresh Electrician',
        phone: '9123456789',
        preferredArea: 'Sakchi',
        role: 'admin',
      });

    expect(res.status).toBe(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(res.body.data.user.fullName).toBe('Suresh Electrician');
    expect(res.body.data.user.phone).toBe('9123456789');
    expect(res.body.data.user.preferredArea).toBe('Sakchi');
    expect(res.body.data.user.isPhoneVerified).toBe(false);
    // Disallowed fields like role cannot be escalated via profile update
    expect(res.body.data.user.role).toBe('provider');
  });

  it('PATCH /api/users/me returns 409 PHONE_IN_USE if new phone belongs to another user', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');

    mockAuthenticatedUser(userId, 'customer').mockResolvedValueOnce({
      _id: userId,
      phone: '9876543210',
    } as never);

    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId() }),
      }),
    } as never);

    const res = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '9999988888' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PHONE_IN_USE');
  });

  it('PATCH /api/users/me rejects empty update payloads', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');
    mockAuthenticatedUser(userId, 'customer');

    const res = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('PATCH /api/users/me/password verifies current password, updates hash, and revokes sessions', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');
    const save = vi.fn().mockResolvedValue(undefined);
    const currentHash = await hashPassword('OldPass123');

    const userDoc = {
      _id: userId,
      passwordHash: currentHash,
      save,
    };

    mockAuthenticatedUser(userId, 'customer').mockReturnValueOnce({
      select: vi.fn().mockResolvedValue(userDoc),
    } as never);

    const revokeSpy = vi
      .spyOn(AuthSessionModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const res = await request(app)
      .patch('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'OldPass123',
        newPassword: 'NewPass456',
      });

    expect(res.status).toBe(200);
    expect(save).toHaveBeenCalledTimes(1);
    await expect(verifyPassword('NewPass456', userDoc.passwordHash)).resolves.toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith(
      { userId: userId.toString(), revokedAt: null },
      expect.objectContaining({ revokedAt: expect.any(Date) })
    );
    expect(res.headers['set-cookie']?.[0]).toContain('refreshToken=;');
  });

  it('PATCH /api/users/me/password rejects incorrect current password with 401', async () => {
    const userId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'customer');
    const currentHash = await hashPassword('OldPass123');

    mockAuthenticatedUser(userId, 'customer').mockReturnValueOnce({
      select: vi.fn().mockResolvedValue({
        _id: userId,
        passwordHash: currentHash,
      }),
    } as never);

    const res = await request(app)
      .patch('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'WrongPassword1',
        newPassword: 'NewPass456',
      });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });
});
