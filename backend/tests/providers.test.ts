import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { CategoryModel } from '../src/modules/categories/category.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Provider Module (/api/providers)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuthenticatedUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' = 'provider',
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

  it('POST /api/providers/profile creates a pending provider profile with integer paise charge', async () => {
    const userId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const token = signAccessToken(userId.toString(), 'provider');
    const now = new Date('2026-12-02T10:00:00.000Z');

    mockAuthenticatedUser(userId, 'provider', true);

    vi.spyOn(ProviderModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(CategoryModel, 'countDocuments').mockResolvedValue(1 as never);

    const createSpy = vi.spyOn(ProviderModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: providerId,
          ...doc,
          ratingAverage: 0,
          totalReviews: 0,
          completedBookingsCount: 0,
          createdAt: now,
          updatedAt: now,
        }) as never
    );

    const res = await request(app)
      .post('/api/providers/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Jamshedpur Spark Electricians',
        bio: '10 years experience in house wiring and MCB work.',
        categories: [categoryId.toString()],
        serviceAreas: ['Sakchi', 'Bistupur', 'Sakchi'],
        experienceYears: 10,
        baseVisitChargePaise: 19900,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.provider).toMatchObject({
      id: providerId.toString(),
      userId: userId.toString(),
      displayName: 'Jamshedpur Spark Electricians',
      serviceAreas: ['Sakchi', 'Bistupur'],
      baseVisitChargePaise: 19900,
      approvalStatus: 'pending',
    });

    const saved = createSpy.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(saved.approvalStatus).toBe('pending');
  });

  it('POST /api/providers/profile blocks customers and rejects float paise values', async () => {
    const customerId = new mongoose.Types.ObjectId();
    mockAuthenticatedUser(customerId, 'customer', true);

    const forbiddenRes = await request(app)
      .post('/api/providers/profile')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({
        displayName: 'Test',
        categories: [new mongoose.Types.ObjectId().toString()],
        serviceAreas: ['Mango'],
        experienceYears: 2,
        baseVisitChargePaise: 15000,
      });
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.code).toBe('INSUFFICIENT_ROLE');

    const providerId = new mongoose.Types.ObjectId();
    mockAuthenticatedUser(providerId, 'provider', true);

    const floatRes = await request(app)
      .post('/api/providers/profile')
      .set('Authorization', `Bearer ${signAccessToken(providerId.toString(), 'provider')}`)
      .send({
        displayName: 'Test Provider',
        categories: [new mongoose.Types.ObjectId().toString()],
        serviceAreas: ['Mango'],
        experienceYears: 2,
        baseVisitChargePaise: 199.5,
      });
    expect(floatRes.status).toBe(400);
    expect(floatRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('PATCH /api/providers/availability requires phone verification', async () => {
    const userId = new mongoose.Types.ObjectId();
    mockAuthenticatedUser(userId, 'provider', false);

    const res = await request(app)
      .patch('/api/providers/availability')
      .set('Authorization', `Bearer ${signAccessToken(userId.toString(), 'provider')}`)
      .send({ isAvailable: false });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PHONE_NOT_VERIFIED');
  });

  it('GET /api/providers returns only approved, active, phone-verified providers filtered by area and category', async () => {
    const eligibleUserId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();

    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: eligibleUserId }]),
      }),
    } as never);

    const findSpy = vi.spyOn(ProviderModel, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([
            {
              _id: providerId,
              userId: eligibleUserId,
              displayName: 'Sakchi Bike Care',
              categories: [categoryId],
              serviceAreas: ['Sakchi'],
              experienceYears: 6,
              baseVisitChargePaise: 15000,
              isAvailable: true,
              approvalStatus: 'approved',
              ratingAverage: 4.8,
              totalReviews: 12,
              completedBookingsCount: 20,
            },
          ]),
        }),
      }),
    } as never);

    vi.spyOn(ProviderModel, 'countDocuments').mockResolvedValue(1 as never);

    const res = await request(app).get(
      `/api/providers?area=Sakchi&categoryId=${categoryId.toString()}&availableOnly=true`
    );

    expect(res.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({
      userId: { $in: [eligibleUserId] },
      approvalStatus: 'approved',
      categories: categoryId,
      serviceAreas: 'Sakchi',
      isAvailable: true,
    });
    expect(res.body.data.providers).toHaveLength(1);
    expect(res.body.data.providers[0]).not.toHaveProperty('userId');
    expect(res.body.meta).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it('GET /api/providers/:id hides unapproved or unverified providers with 404', async () => {
    const providerId = new mongoose.Types.ObjectId();

    vi.spyOn(ProviderModel, 'findOne').mockResolvedValue(null);

    const res = await request(app).get(`/api/providers/${providerId.toString()}`);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('PROVIDER_NOT_FOUND');
  });

  it('GET /api/providers/active-areas returns only pilot areas with eligible available providers', async () => {
    const eligibleUserId = new mongoose.Types.ObjectId();

    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: eligibleUserId }]),
      }),
    } as never);

    vi.spyOn(ProviderModel, 'distinct').mockResolvedValue(['Bistupur', 'Mango'] as never);

    const res = await request(app).get('/api/providers/active-areas');

    expect(res.status).toBe(200);
    expect(res.body.data.areas).toEqual(['Mango', 'Bistupur']);
  });

  it('POST /api/providers/profile rejects invalid or inactive category IDs with 400 INVALID_CATEGORIES', async () => {
    const userId = new mongoose.Types.ObjectId();
    mockAuthenticatedUser(userId, 'provider', true);

    vi.spyOn(ProviderModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(CategoryModel, 'countDocuments').mockResolvedValue(0 as never);

    const res = await request(app)
      .post('/api/providers/profile')
      .set('Authorization', `Bearer ${signAccessToken(userId.toString(), 'provider')}`)
      .send({
        displayName: 'Test Provider',
        categories: [new mongoose.Types.ObjectId().toString()],
        serviceAreas: ['Mango'],
        experienceYears: 2,
        baseVisitChargePaise: 15000,
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_CATEGORIES');
  });
});
