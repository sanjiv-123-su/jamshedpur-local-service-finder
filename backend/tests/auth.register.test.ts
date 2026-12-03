import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { UserModel } from '../src/modules/users/user.model';

describe('POST /api/auth/register', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers a customer, hashes password with bcrypt, and never exposes passwordHash', async () => {
    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    const fakeId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    const createSpy = vi.spyOn(UserModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: fakeId,
          ...doc,
          createdAt,
          updatedAt: createdAt,
        }) as never
    );

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Ravi Kumar',
      email: 'RAVI@Example.com',
      phone: '9876543210',
      password: 'Password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: fakeId.toString(),
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      role: 'customer',
      isPhoneVerified: false,
      accountStatus: 'active',
      createdAt: createdAt.toISOString(),
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    const storedDoc = createSpy.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(storedDoc.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(storedDoc.passwordHash).not.toBe('Password123');
  });

  it('registers a service provider with isPhoneVerified set to false', async () => {
    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    const fakeId = new mongoose.Types.ObjectId();
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    vi.spyOn(UserModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: fakeId,
          ...doc,
          createdAt,
          updatedAt: createdAt,
        }) as never
    );

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Suresh Electrician',
      email: 'suresh@example.com',
      phone: '9123456789',
      password: 'Password123',
      role: 'provider',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('provider');
    expect(res.body.data.user.isPhoneVerified).toBe(false);
  });

  it('blocks public admin registration', async () => {
    const createSpy = vi.spyOn(UserModel, 'create');

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Fake Admin',
      email: 'admin@example.com',
      phone: '9876543211',
      password: 'Password123',
      role: 'admin',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('rejects duplicate email or phone with 409 Conflict', async () => {
    vi.spyOn(UserModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: new mongoose.Types.ObjectId(),
          email: 'ravi@example.com',
          phone: '9876543210',
        }),
      }),
    } as never);

    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      password: 'Password123',
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DUPLICATE_USER');
  });

  it('rejects invalid phone and weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'A',
      email: 'bad-email',
      phone: '12345',
      password: 'weak',
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details.length).toBeGreaterThanOrEqual(4);
  });
});
