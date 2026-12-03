import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { BookingModel } from '../src/modules/bookings/booking.model';
import { InvitationModel } from '../src/modules/invitations/invitation.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { QuotationModel } from '../src/modules/quotations/quotation.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';
import * as transactionUtils from '../src/utils/transaction';

describe('Booking Module (/api/bookings)', () => {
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

  it('POST /api/bookings accepts a pending quotation, rejects others, marks request assigned, and creates booking', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const providerUserId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const quotationId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer', true);
    mockTransactionPassthrough();

    const quotationSave = vi.fn().mockResolvedValue(undefined);
    const quotationDoc = {
      _id: quotationId,
      requestId,
      providerId,
      providerUserId,
      quotedAmountPaise: 55000,
      estimatedDurationMinutes: 90,
      status: 'pending',
      save: quotationSave,
    };
    vi.spyOn(QuotationModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue(quotationDoc),
    } as never);

    const requestSave = vi.fn().mockResolvedValue(undefined);
    const requestDoc = {
      _id: requestId,
      customerId,
      categoryId,
      area: 'Bistupur',
      fullAddress: 'Flat 3B, Straight Mile Road, Bistupur',
      landmark: 'Near Jubilee Park',
      preferredTimeSlot: 'Today 4 PM - 6 PM',
      status: 'quoted',
      save: requestSave,
    };
    vi.spyOn(ServiceRequestModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue(requestDoc),
    } as never);

    vi.spyOn(BookingModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        session: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(ProviderModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: providerId,
        userId: providerUserId,
        approvalStatus: 'approved',
      }),
    } as never);

    const rejectQuotesSpy = vi
      .spyOn(QuotationModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 2 } as never);
    const closeInvitesSpy = vi
      .spyOn(InvitationModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    vi.spyOn(BookingModel, 'create').mockImplementation((async (
      docs: Array<Record<string, unknown>>
    ) => {
      const first = docs[0];
      return [
        {
          _id: bookingId,
          ...first,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
    }) as never);

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({ quotationId: quotationId.toString() });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.booking.status).toBe('confirmed');
    expect(res.body.data.booking.agreedAmountPaise).toBe(55000);
    expect(quotationDoc.status).toBe('accepted');
    expect(quotationSave).toHaveBeenCalledTimes(1);
    expect(requestDoc.status).toBe('assigned');
    expect(requestSave).toHaveBeenCalledTimes(1);
    expect(rejectQuotesSpy).toHaveBeenCalledTimes(1);
    expect(closeInvitesSpy).toHaveBeenCalledTimes(1);
  });

  it('POST /api/bookings rejects accepting a quotation for another customer request with 403', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const otherCustomerId = new mongoose.Types.ObjectId();
    const quotationId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();

    mockUser(customerId, 'customer', true);
    mockTransactionPassthrough();

    vi.spyOn(QuotationModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: quotationId,
        requestId,
        status: 'pending',
      }),
    } as never);

    vi.spyOn(ServiceRequestModel, 'findById').mockReturnValue({
      session: vi.fn().mockResolvedValue({
        _id: requestId,
        customerId: otherCustomerId,
        status: 'quoted',
      }),
    } as never);

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({ quotationId: quotationId.toString() });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('PATCH /api/bookings/:id/start and /complete transition booking and increment provider completed count', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const providerUserId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();

    const bookingSave = vi.fn().mockResolvedValue(undefined);
    const bookingDoc = {
      _id: bookingId,
      requestId: new mongoose.Types.ObjectId(),
      quotationId: new mongoose.Types.ObjectId(),
      customerId,
      providerId,
      providerUserId,
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Sakchi',
      fullAddress: 'House 12, Sakchi',
      preferredTimeSlot: 'Tomorrow 10 AM',
      agreedAmountPaise: 40000,
      estimatedDurationMinutes: 60,
      status: 'confirmed' as 'confirmed' | 'in_progress' | 'completed' | 'cancelled',
      startedAt: undefined as Date | undefined,
      completedAt: undefined as Date | undefined,
      completionNotes: undefined as string | undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: bookingSave,
    };

    mockUser(providerUserId, 'provider', true);
    vi.spyOn(BookingModel, 'findById').mockResolvedValueOnce(bookingDoc as never);

    const startRes = await request(app)
      .patch(`/api/bookings/${bookingId.toString()}/start`)
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`);

    expect(startRes.status).toBe(200);
    expect(startRes.body.data.booking.status).toBe('in_progress');
    expect(bookingDoc.startedAt).toBeInstanceOf(Date);

    mockUser(providerUserId, 'provider', true);
    mockTransactionPassthrough();
    vi.spyOn(BookingModel, 'findById').mockReturnValueOnce({
      session: vi.fn().mockResolvedValue(bookingDoc),
    } as never);
    const incSpy = vi
      .spyOn(ProviderModel, 'updateOne')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const completeRes = await request(app)
      .patch(`/api/bookings/${bookingId.toString()}/complete`)
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`)
      .send({ completionNotes: 'Replaced main MCB and tested load' });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.booking.status).toBe('completed');
    expect(completeRes.body.data.booking.completionNotes).toBe(
      'Replaced main MCB and tested load'
    );
    expect(incSpy).toHaveBeenCalledWith(
      { _id: providerId },
      { $inc: { completedBookingsCount: 1 } },
      { session: expect.anything() }
    );
  });

  it('PATCH /api/bookings/:id/cancel cancels a confirmed booking with reason', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const bookingId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    const bookingDoc = {
      _id: bookingId,
      requestId: new mongoose.Types.ObjectId(),
      quotationId: new mongoose.Types.ObjectId(),
      customerId,
      providerId: new mongoose.Types.ObjectId(),
      providerUserId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Mango',
      fullAddress: 'Road 4, Mango',
      preferredTimeSlot: 'Evening 6 PM',
      agreedAmountPaise: 30000,
      estimatedDurationMinutes: 45,
      status: 'confirmed',
      createdAt: new Date(),
      updatedAt: new Date(),
      save,
    };

    mockUser(customerId, 'customer', true);
    vi.spyOn(BookingModel, 'findById').mockResolvedValue(bookingDoc as never);

    const res = await request(app)
      .patch(`/api/bookings/${bookingId.toString()}/cancel`)
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({ reason: 'Need to reschedule for next week' });

    expect(res.status).toBe(200);
    expect(res.body.data.booking.status).toBe('cancelled');
    expect(res.body.data.booking.cancelledBy).toBe('customer');
    expect(res.body.data.booking.cancellationReason).toBe('Need to reschedule for next week');
  });
});
