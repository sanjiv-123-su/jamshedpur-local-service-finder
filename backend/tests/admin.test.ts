import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { BookingModel } from '../src/modules/bookings/booking.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { ReviewModel } from '../src/modules/reviews/review.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';
import * as transactionUtils from '../src/utils/transaction';

describe('Admin Moderation & Analytics Module (/api/admin)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' | 'admin'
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

  it('blocks non-admin users from /api/admin/analytics with 403 INSUFFICIENT_ROLE', async () => {
    const customerId = new mongoose.Types.ObjectId();
    mockUser(customerId, 'customer');

    const res = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INSUFFICIENT_ROLE');
  });

  it('PATCH /api/admin/providers/:id/moderate approves a pending provider profile', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const providerUserId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    mockUser(adminId, 'admin');

    const providerDoc = {
      _id: providerId,
      userId: providerUserId,
      displayName: 'Mango Bike Care',
      categories: [new mongoose.Types.ObjectId()],
      serviceAreas: ['Mango'],
      experienceYears: 5,
      baseVisitChargePaise: 25000,
      isAvailable: true,
      approvalStatus: 'pending',
      approvalNotes: undefined as string | undefined,
      approvedAt: undefined as Date | undefined,
      approvedBy: undefined as mongoose.Types.ObjectId | undefined,
      ratingAverage: 0,
      totalReviews: 0,
      completedBookingsCount: 0,
      createdAt: new Date(),
      save,
    };

    vi.spyOn(ProviderModel, 'findById').mockResolvedValue(providerDoc as never);

    const res = await request(app)
      .patch(`/api/admin/providers/${providerId.toString()}/moderate`)
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({
        approvalStatus: 'approved',
        approvalNotes: 'Documents and local address verified',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.provider.approvalStatus).toBe('approved');
    expect(providerDoc.approvedAt).toBeInstanceOf(Date);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('PATCH /api/admin/users/:id/status blocks self-suspension and updates target user status', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const targetUserId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    mockUser(adminId, 'admin');
    const selfRes = await request(app)
      .patch(`/api/admin/users/${adminId.toString()}/status`)
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({ accountStatus: 'suspended' });

    expect(selfRes.status).toBe(409);
    expect(selfRes.body.code).toBe('SELF_STATUS_CHANGE_BLOCKED');

    mockUser(adminId, 'admin');
    const targetDoc = {
      _id: targetUserId,
      fullName: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      role: 'customer',
      isPhoneVerified: true,
      accountStatus: 'active',
      createdAt: new Date(),
      save,
    };
    vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockResolvedValue(targetDoc),
    } as never);

    const okRes = await request(app)
      .patch(`/api/admin/users/${targetUserId.toString()}/status`)
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({ accountStatus: 'suspended' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.accountStatus).toBe('suspended');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('PATCH /api/admin/reviews/:id/moderate hides a review and recalculates provider rating', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    mockUser(adminId, 'admin');
    vi.spyOn(transactionUtils, 'runInTransaction').mockImplementation(async (op) =>
      op({} as never)
    );

    const reviewDoc = {
      _id: reviewId,
      providerId,
      isHidden: false,
      save,
    };
    vi.spyOn(ReviewModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue(reviewDoc),
    } as never);

    vi.spyOn(ReviewModel, 'aggregate').mockReturnValue({
      session: vi.fn().mockResolvedValue([{ avgRating: 4.0, totalReviews: 2 }]),
    } as never);

    const updateProviderSpy = vi
      .spyOn(ProviderModel, 'updateOne')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const res = await request(app)
      .patch(`/api/admin/reviews/${reviewId.toString()}/moderate`)
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({ isHidden: true });

    expect(res.status).toBe(200);
    expect(res.body.data.review.isHidden).toBe(true);
    expect(updateProviderSpy).toHaveBeenCalledWith(
      { _id: providerId },
      { $set: { ratingAverage: 4.0, totalReviews: 2 } },
      { session: expect.anything() }
    );
  });

  it('GET /api/admin/analytics returns platform-wide metrics', async () => {
    const adminId = new mongoose.Types.ObjectId();
    mockUser(adminId, 'admin');

    vi.spyOn(UserModel, 'aggregate').mockResolvedValue([
      { _id: 'customer', count: 10 },
      { _id: 'provider', count: 4 },
      { _id: 'admin', count: 1 },
    ] as never);
    vi.spyOn(UserModel, 'countDocuments').mockResolvedValue(1 as never);
    vi.spyOn(ProviderModel, 'aggregate').mockResolvedValue([
      { _id: 'pending', count: 1 },
      { _id: 'approved', count: 3 },
    ] as never);
    vi.spyOn(ServiceRequestModel, 'aggregate')
      .mockResolvedValueOnce([
        { _id: 'open', count: 2 },
        { _id: 'assigned', count: 5 },
      ] as never)
      .mockResolvedValueOnce([
        { _id: 'Bistupur', count: 4 },
        { _id: 'Sakchi', count: 3 },
      ] as never);
    vi.spyOn(BookingModel, 'aggregate').mockResolvedValue([
      { _id: 'confirmed', count: 1, amountPaise: 50000 },
      { _id: 'completed', count: 4, amountPaise: 240000 },
    ] as never);
    vi.spyOn(ReviewModel, 'aggregate').mockResolvedValue([
      { _id: false, count: 4 },
      { _id: true, count: 1 },
    ] as never);

    const res = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`);

    expect(res.status).toBe(200);
    expect(res.body.data.analytics.users).toMatchObject({
      total: 15,
      customers: 10,
      providers: 4,
      admins: 1,
      suspended: 1,
    });
    expect(res.body.data.analytics.requests.byArea).toMatchObject({
      Mango: 0,
      Sakchi: 3,
      Bistupur: 4,
    });
    expect(res.body.data.analytics.bookings).toMatchObject({
      total: 5,
      completed: 4,
      completedGmvPaise: 240000,
    });
  });
});
