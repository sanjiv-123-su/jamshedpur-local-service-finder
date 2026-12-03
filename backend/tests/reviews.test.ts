import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { BookingModel } from '../src/modules/bookings/booking.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { ReviewModel } from '../src/modules/reviews/review.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';
import * as transactionUtils from '../src/utils/transaction';

describe('Reviews & Ratings Module (/api/reviews)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' | 'admin' = 'customer',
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

  function mockTransactionPassthrough() {
    return vi
      .spyOn(transactionUtils, 'runInTransaction')
      .mockImplementation(async (operation) => operation({} as never));
  }

  it('POST /api/reviews submits a review for a completed booking and updates provider rating stats', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer', true);
    mockTransactionPassthrough();

    vi.spyOn(BookingModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: bookingId,
        customerId,
        providerId,
        categoryId,
        status: 'completed',
      }),
    } as never);

    vi.spyOn(ReviewModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        session: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(ReviewModel, 'create').mockImplementation((async (
      docs: Array<Record<string, unknown>>
    ) => [
      {
        _id: reviewId,
        ...docs[0],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]) as never);

    vi.spyOn(ReviewModel, 'aggregate').mockReturnValue({
      session: vi.fn().mockResolvedValue([{ avgRating: 4.5, totalReviews: 4 }]),
    } as never);

    const providerUpdateSpy = vi
      .spyOn(ProviderModel, 'updateOne')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({
        bookingId: bookingId.toString(),
        rating: 5,
        comment: 'Quick and neat wiring work in Bistupur.',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.review.rating).toBe(5);
    expect(providerUpdateSpy).toHaveBeenCalledWith(
      { _id: providerId },
      { $set: { ratingAverage: 4.5, totalReviews: 4 } },
      { session: expect.anything() }
    );
  });

  it('POST /api/reviews blocks reviewing a non-completed booking with 409', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer', true);
    mockTransactionPassthrough();

    vi.spyOn(BookingModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: bookingId,
        customerId,
        status: 'confirmed',
      }),
    } as never);

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({
        bookingId: bookingId.toString(),
        rating: 4,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('BOOKING_NOT_COMPLETED');
  });

  it('POST /api/reviews blocks duplicate review for the same booking with 409', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer', true);
    mockTransactionPassthrough();

    vi.spyOn(BookingModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: bookingId,
        customerId,
        status: 'completed',
      }),
    } as never);

    vi.spyOn(ReviewModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        session: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId() }),
      }),
    } as never);

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({
        bookingId: bookingId.toString(),
        rating: 5,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DUPLICATE_REVIEW');
  });

  it('GET /api/reviews/provider/:providerId returns public reviews with pagination meta', async () => {
    const providerId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();

    vi.spyOn(ProviderModel, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: providerId }),
      }),
    } as never);

    vi.spyOn(ReviewModel, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue([
              {
                _id: reviewId,
                bookingId: new mongoose.Types.ObjectId(),
                customerId: new mongoose.Types.ObjectId(),
                providerId,
                categoryId: new mongoose.Types.ObjectId(),
                rating: 5,
                comment: 'Arrived on time in Sakchi',
                createdAt: new Date(),
                updatedAt: new Date(),
              },
            ]),
          }),
        }),
      }),
    } as never);

    vi.spyOn(ReviewModel, 'countDocuments').mockResolvedValue(1 as never);

    const res = await request(app).get(`/api/reviews/provider/${providerId.toString()}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.reviews).toHaveLength(1);
    expect(res.body.data.reviews[0].rating).toBe(5);
    expect(res.body.meta.total).toBe(1);
  });
});
