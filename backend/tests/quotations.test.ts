import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { InvitationModel } from '../src/modules/invitations/invitation.model';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { QuotationModel } from '../src/modules/quotations/quotation.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Quotation Module (/api/quotations)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(
    userId: mongoose.Types.ObjectId,
    role: 'customer' | 'provider' | 'admin' = 'provider',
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

  it('POST /api/quotations submits a quotation, marks invitation accepted, and marks open request quoted', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const invitationId = new mongoose.Types.ObjectId();
    const quotationId = new mongoose.Types.ObjectId();
    const invSave = vi.fn().mockResolvedValue(undefined);

    mockUser(providerUserId, 'provider', true);

    vi.spyOn(ProviderModel, 'findOne').mockResolvedValue({
      _id: providerId,
      userId: providerUserId,
      displayName: 'Bistupur Electricals',
      experienceYears: 7,
      ratingAverage: 4.7,
      totalReviews: 10,
      completedBookingsCount: 15,
      approvalStatus: 'approved',
    } as never);

    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValue({
      _id: requestId,
      status: 'open',
    } as never);

    const invDoc = {
      _id: invitationId,
      requestId,
      providerId,
      status: 'pending',
      save: invSave,
    };
    vi.spyOn(InvitationModel, 'findOne').mockResolvedValue(invDoc as never);

    vi.spyOn(QuotationModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(QuotationModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: quotationId,
          ...doc,
          createdAt: new Date(),
        }) as never
    );

    const updateReqSpy = vi
      .spyOn(ServiceRequestModel, 'updateOne')
      .mockResolvedValue({ modifiedCount: 1 } as never);

    const res = await request(app)
      .post('/api/quotations')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`)
      .send({
        requestId: requestId.toString(),
        quotedAmountPaise: 35000,
        estimatedDurationMinutes: 60,
        notes: 'Includes MCB check and wiring fix.',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.quotation).toMatchObject({
      id: quotationId.toString(),
      quotedAmountPaise: 35000,
      estimatedDurationMinutes: 60,
      status: 'pending',
    });
    expect(invDoc.status).toBe('accepted');
    expect(invSave).toHaveBeenCalledTimes(1);
    expect(updateReqSpy).toHaveBeenCalledWith(
      { _id: requestId, status: 'open' },
      { status: 'quoted' }
    );
  });

  it('POST /api/quotations blocks duplicate quotation for the same provider & request (409)', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();

    mockUser(providerUserId, 'provider', true);

    vi.spyOn(ProviderModel, 'findOne').mockResolvedValue({
      _id: providerId,
      approvalStatus: 'approved',
    } as never);

    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValue({
      _id: requestId,
      status: 'quoted',
    } as never);

    vi.spyOn(InvitationModel, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      status: 'accepted',
    } as never);

    vi.spyOn(QuotationModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: new mongoose.Types.ObjectId() }),
      }),
    } as never);

    const res = await request(app)
      .post('/api/quotations')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`)
      .send({
        requestId: requestId.toString(),
        quotedAmountPaise: 40000,
        estimatedDurationMinutes: 45,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DUPLICATE_QUOTATION');
  });

  it('POST /api/quotations blocks providers without an active invitation (403)', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();

    mockUser(providerUserId, 'provider', true);
    vi.spyOn(ProviderModel, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      approvalStatus: 'approved',
    } as never);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValue({
      _id: requestId,
      status: 'open',
    } as never);
    vi.spyOn(InvitationModel, 'findOne').mockResolvedValue(null);

    const res = await request(app)
      .post('/api/quotations')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`)
      .send({
        requestId: requestId.toString(),
        quotedAmountPaise: 25000,
        estimatedDurationMinutes: 30,
      });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NO_ACTIVE_INVITATION');
  });

  it('GET /api/quotations/request/:requestId enforces ownership and returns provider summary', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const otherCustomerId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();

    mockUser(otherCustomerId, 'customer', true);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId,
    } as never);

    const forbiddenRes = await request(app)
      .get(`/api/quotations/request/${requestId.toString()}`)
      .set('Authorization', `Bearer ${signAccessToken(otherCustomerId.toString(), 'customer')}`);
    expect(forbiddenRes.status).toBe(403);

    mockUser(customerId, 'customer', true);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId,
    } as never);

    vi.spyOn(QuotationModel, 'find').mockReturnValue({
      populate: vi.fn().mockReturnValue({
        sort: vi.fn().mockResolvedValue([
          {
            _id: new mongoose.Types.ObjectId(),
            requestId,
            invitationId: new mongoose.Types.ObjectId(),
            providerId: {
              _id: providerId,
              displayName: 'Mango Bike Care',
              experienceYears: 5,
              ratingAverage: 4.6,
              totalReviews: 9,
              completedBookingsCount: 14,
            },
            quotedAmountPaise: 30000,
            estimatedDurationMinutes: 45,
            status: 'pending',
            createdAt: new Date(),
          },
        ]),
      }),
    } as never);

    const okRes = await request(app)
      .get(`/api/quotations/request/${requestId.toString()}`)
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.quotations).toHaveLength(1);
    expect(okRes.body.data.quotations[0].provider.displayName).toBe('Mango Bike Care');
  });
});
