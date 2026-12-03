import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { BookingModel } from '../src/modules/bookings/booking.model';
import { InvitationModel } from '../src/modules/invitations/invitation.model';
import { NotificationModel } from '../src/modules/notifications/notification.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { QuotationModel } from '../src/modules/quotations/quotation.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Dashboards Module (/api/dashboards)', () => {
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

  it('GET /api/dashboards/customer returns aggregated request, booking, spend, and notification stats', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer');

    vi.spyOn(ServiceRequestModel, 'aggregate').mockResolvedValue([
      { _id: 'open', count: 2 },
      { _id: 'assigned', count: 1 },
    ] as never);

    vi.spyOn(BookingModel, 'aggregate').mockResolvedValue([
      { _id: 'confirmed', count: 1, amountPaise: 40000 },
      { _id: 'completed', count: 2, amountPaise: 95000 },
    ] as never);

    vi.spyOn(NotificationModel, 'countDocuments').mockResolvedValue(3 as never);

    vi.spyOn(BookingModel, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: bookingId,
                requestId,
                area: 'Bistupur',
                preferredTimeSlot: 'Today 4 PM',
                agreedAmountPaise: 40000,
                status: 'confirmed',
                createdAt: new Date(),
              },
            ]),
          }),
        }),
      }),
    } as never);

    const res = await request(app)
      .get('/api/dashboards/customer')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.dashboard.requests).toMatchObject({
      open: 2,
      assigned: 1,
      total: 3,
    });
    expect(res.body.data.dashboard.bookings).toMatchObject({
      confirmed: 1,
      completed: 2,
      total: 3,
      totalSpentPaise: 95000,
    });
    expect(res.body.data.dashboard.unreadNotifications).toBe(3);
    expect(res.body.data.dashboard.recentBookings).toHaveLength(1);
  });

  it('GET /api/dashboards/provider returns provider metrics, invitations, quotes, and earnings', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();

    mockUser(providerUserId, 'provider');

    vi.spyOn(ProviderModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: providerId,
          displayName: 'Sakchi Plumbing Works',
          approvalStatus: 'approved',
          isAvailable: true,
          ratingAverage: 4.8,
          totalReviews: 12,
          completedBookingsCount: 15,
        }),
      }),
    } as never);

    vi.spyOn(NotificationModel, 'countDocuments').mockResolvedValue(2 as never);
    vi.spyOn(InvitationModel, 'aggregate').mockResolvedValue([
      { _id: 'pending', count: 1 },
      { _id: 'accepted', count: 4 },
    ] as never);
    vi.spyOn(QuotationModel, 'aggregate').mockResolvedValue([
      { _id: 'pending', count: 1 },
      { _id: 'accepted', count: 3 },
    ] as never);
    vi.spyOn(BookingModel, 'aggregate').mockResolvedValue([
      { _id: 'completed', count: 3, amountPaise: 150000 },
    ] as never);
    vi.spyOn(BookingModel, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as never);

    const res = await request(app)
      .get('/api/dashboards/provider')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`);

    expect(res.status).toBe(200);
    expect(res.body.data.dashboard.hasProfile).toBe(true);
    expect(res.body.data.dashboard.profile.displayName).toBe('Sakchi Plumbing Works');
    expect(res.body.data.dashboard.invitations).toMatchObject({ pending: 1, accepted: 4, total: 5 });
    expect(res.body.data.dashboard.quotations).toMatchObject({ pending: 1, accepted: 3, total: 4 });
    expect(res.body.data.dashboard.bookings).toMatchObject({
      completed: 3,
      totalEarningsPaise: 150000,
    });
  });

  it('GET /api/dashboards/provider returns hasProfile=false when profile is missing and blocks customer role with 403', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();

    mockUser(providerUserId, 'provider');
    vi.spyOn(ProviderModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);
    vi.spyOn(NotificationModel, 'countDocuments').mockResolvedValue(0 as never);

    const noProfileRes = await request(app)
      .get('/api/dashboards/provider')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`);

    expect(noProfileRes.status).toBe(200);
    expect(noProfileRes.body.data.dashboard.hasProfile).toBe(false);
    expect(noProfileRes.body.data.dashboard.profile).toBeNull();

    mockUser(customerId, 'customer');
    const forbiddenRes = await request(app)
      .get('/api/dashboards/provider')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.code).toBe('INSUFFICIENT_ROLE');
  });
});
