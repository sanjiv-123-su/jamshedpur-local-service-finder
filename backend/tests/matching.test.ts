import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { findEligibleProvidersForCriteria } from '../src/modules/matching/matching.service';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Matching Module (/api/matching)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuthUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' | 'admin' = 'customer'
  ) {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role,
          accountStatus: 'active',
          isPhoneVerified: true,
        }),
      }),
    } as never);
  }

  it('findEligibleProvidersForCriteria enforces verified, active, approved, available, area, and category filters', async () => {
    const categoryId = new mongoose.Types.ObjectId();
    const excludeUserId = new mongoose.Types.ObjectId();
    const eligibleUserId = new mongoose.Types.ObjectId();

    const userFindSpy = vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: eligibleUserId }]),
      }),
    } as never);

    const providerFindSpy = vi.spyOn(ProviderModel, 'find').mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        {
          _id: new mongoose.Types.ObjectId(),
          userId: eligibleUserId,
          displayName: 'Bistupur Pro Electricians',
          categories: [categoryId],
          serviceAreas: ['Bistupur'],
          experienceYears: 8,
          baseVisitChargePaise: 20000,
          isAvailable: true,
          approvalStatus: 'approved',
          ratingAverage: 4.9,
          totalReviews: 15,
          completedBookingsCount: 25,
        },
      ]),
    } as never);

    const results = await findEligibleProvidersForCriteria({
      categoryId,
      area: 'Bistupur',
      excludeUserId,
    });

    expect(results).toHaveLength(1);
    expect(userFindSpy).toHaveBeenCalledWith({
      role: 'provider',
      accountStatus: 'active',
      isPhoneVerified: true,
      _id: { $ne: excludeUserId },
    });
    expect(providerFindSpy).toHaveBeenCalledWith({
      userId: { $in: [eligibleUserId] },
      approvalStatus: 'approved',
      isAvailable: true,
      categories: categoryId,
      serviceAreas: 'Bistupur',
    });
  });

  it('findEligibleProvidersForCriteria returns empty array without querying providers when no eligible users exist', async () => {
    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    } as never);
    const providerFindSpy = vi.spyOn(ProviderModel, 'find');

    const results = await findEligibleProvidersForCriteria({
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Mango',
    });

    expect(results).toEqual([]);
    expect(providerFindSpy).not.toHaveBeenCalled();
  });

  it('GET /api/matching/requests/:id/providers returns matched public providers for owner and blocks non-owners', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const providerUserId = new mongoose.Types.ObjectId();

    mockAuthUser(otherId, 'customer');
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId: ownerId,
      categoryId,
      area: 'Sakchi',
    } as never);

    const forbiddenRes = await request(app)
      .get(`/api/matching/requests/${requestId.toString()}/providers`)
      .set('Authorization', `Bearer ${signAccessToken(otherId.toString(), 'customer')}`);
    expect(forbiddenRes.status).toBe(403);

    mockAuthUser(ownerId, 'customer');
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId: ownerId,
      categoryId,
      area: 'Sakchi',
    } as never);

    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: providerUserId }]),
      }),
    } as never);

    vi.spyOn(ProviderModel, 'find').mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        {
          _id: providerId,
          userId: providerUserId,
          displayName: 'Sakchi Plumbing Co',
          categories: [categoryId],
          serviceAreas: ['Sakchi'],
          experienceYears: 5,
          baseVisitChargePaise: 15000,
          isAvailable: true,
          approvalStatus: 'approved',
          ratingAverage: 4.5,
          totalReviews: 4,
          completedBookingsCount: 8,
        },
      ]),
    } as never);

    const okRes = await request(app)
      .get(`/api/matching/requests/${requestId.toString()}/providers`)
      .set('Authorization', `Bearer ${signAccessToken(ownerId.toString(), 'customer')}`);

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.totalMatches).toBe(1);
    expect(okRes.body.data.providers[0]).not.toHaveProperty('userId');
    expect(okRes.body.data.providers[0].displayName).toBe('Sakchi Plumbing Co');
  });
});
