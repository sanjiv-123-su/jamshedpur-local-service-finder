import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { CategoryModel } from '../src/modules/categories/category.model';
import { InvitationModel } from '../src/modules/invitations/invitation.model';
import { QuotationModel } from '../src/modules/quotations/quotation.model';
import {
  ServiceRequestModel,
  toProviderPreviewServiceRequestDTO,
} from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Service Request Module (/api/requests)', () => {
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

  it('POST /api/requests creates a service request for a verified customer', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-02T10:00:00.000Z');

    mockUser(customerId, 'customer', true);
    vi.spyOn(CategoryModel, 'countDocuments').mockResolvedValue(1 as never);
    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    } as never);

    vi.spyOn(ServiceRequestModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: requestId,
          ...doc,
          createdAt: now,
          updatedAt: now,
        }) as never
    );

    const res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({
        categoryId: categoryId.toString(),
        area: 'Bistupur',
        title: 'Ceiling fan not working in bedroom',
        description: 'Fan regulator sparks when switched on, needs urgent check.',
        preferredTimeSlot: 'Today 4 PM - 6 PM',
        budgetPaise: 30000,
        landmark: 'Near Bistupur Main Road',
        fullAddress: 'Flat 302, Shanti Niketan Apartments, Bistupur',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.serviceRequest).toMatchObject({
      id: requestId.toString(),
      customerId: customerId.toString(),
      area: 'Bistupur',
      status: 'open',
      budgetPaise: 30000,
      fullAddress: 'Flat 302, Shanti Niketan Apartments, Bistupur',
      invitedProvidersCount: 0,
    });
  });

  it('POST /api/requests blocks unverified customers and non-customer roles', async () => {
    const unverifiedCustomer = new mongoose.Types.ObjectId();
    mockUser(unverifiedCustomer, 'customer', false);

    const unverifiedRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${signAccessToken(unverifiedCustomer.toString(), 'customer')}`)
      .send({
        categoryId: new mongoose.Types.ObjectId().toString(),
        area: 'Mango',
        title: 'Leaking kitchen tap',
        description: 'Water dripping continuously from sink tap.',
        preferredTimeSlot: 'Tomorrow morning',
        fullAddress: 'House 12, Dimna Road, Mango',
      });
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.code).toBe('PHONE_NOT_VERIFIED');

    const providerId = new mongoose.Types.ObjectId();
    mockUser(providerId, 'provider', true);

    const providerRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${signAccessToken(providerId.toString(), 'provider')}`)
      .send({});
    expect(providerRes.status).toBe(403);
    expect(providerRes.body.code).toBe('INSUFFICIENT_ROLE');
  });

  it('GET /api/requests/:id enforces ownership (blocks other customers with 403)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const otherCustomerId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();

    mockUser(otherCustomerId, 'customer', true);

    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValue({
      _id: requestId,
      customerId: ownerId,
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Sakchi',
      title: 'Bike brake issue',
      description: 'Front disc brake making grinding noise.',
      preferredTimeSlot: 'Evening',
      fullAddress: 'House 45, Sakchi',
      status: 'open',
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const res = await request(app)
      .get(`/api/requests/${requestId.toString()}`)
      .set('Authorization', `Bearer ${signAccessToken(otherCustomerId.toString(), 'customer')}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('PATCH /api/requests/:id/cancel cancels open requests and blocks already-assigned requests', async () => {
    const customerId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    mockUser(customerId, 'customer', true);
    vi.spyOn(InvitationModel, 'updateMany').mockResolvedValue({ modifiedCount: 2 } as never);
    vi.spyOn(QuotationModel, 'updateMany').mockResolvedValue({ modifiedCount: 1 } as never);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId,
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Mango',
      title: 'Switchboard replacement',
      description: 'Need 4-socket modular switchboard replaced.',
      preferredTimeSlot: 'Afternoon',
      fullAddress: 'House 8, Mango',
      status: 'open',
      createdAt: new Date(),
      updatedAt: new Date(),
      save,
    } as never);

    const cancelRes = await request(app)
      .patch(`/api/requests/${requestId.toString()}/cancel`)
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({ reason: 'Found local help offline' });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.serviceRequest.status).toBe('cancelled');
    expect(cancelRes.body.data.serviceRequest.cancellationReason).toBe(
      'Found local help offline'
    );

    mockUser(customerId, 'customer', true);
    vi.spyOn(InvitationModel, 'updateMany').mockResolvedValue({ modifiedCount: 2 } as never);
    vi.spyOn(QuotationModel, 'updateMany').mockResolvedValue({ modifiedCount: 1 } as never);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      customerId,
      status: 'assigned',
    } as never);

    const conflictRes = await request(app)
      .patch(`/api/requests/${requestId.toString()}/cancel`)
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({});

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe('REQUEST_NOT_CANCELLABLE');
  });

  it('toProviderPreviewServiceRequestDTO strips fullAddress to protect customer privacy', () => {
    const preview = toProviderPreviewServiceRequestDTO({
      _id: new mongoose.Types.ObjectId(),
      customerId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Sakchi',
      title: 'Water motor repair',
      description: 'Motor humming but not pumping water.',
      preferredTimeSlot: 'Morning',
      landmark: 'Near Sakchi Golchakkar',
      fullAddress: 'Flat 9B, Secret House Address',
      status: 'open',
      createdAt: new Date(),
    } as never);

    expect(preview).not.toHaveProperty('fullAddress');
    expect(preview).not.toHaveProperty('customerId');
    expect(preview.area).toBe('Sakchi');
    expect(preview.landmark).toBe('Near Sakchi Golchakkar');
  });
});
