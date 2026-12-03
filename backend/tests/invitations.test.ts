import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { InvitationModel } from '../src/modules/invitations/invitation.model';
import { dispatchInvitationsForRequest } from '../src/modules/invitations/invitation.service';
import { ProviderModel } from '../src/modules/providers/provider.model';
import { ServiceRequestModel } from '../src/modules/serviceRequests/serviceRequest.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Invitation Module (/api/invitations)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockProviderUser(userId: mongoose.Types.ObjectId) {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role: 'provider',
          accountStatus: 'active',
          isPhoneVerified: true,
        }),
      }),
    } as never);
  }

  it('dispatchInvitationsForRequest sends idempotent bulk upserts for all matched providers', async () => {
    const reqId = new mongoose.Types.ObjectId();
    const catId = new mongoose.Types.ObjectId();
    const custId = new mongoose.Types.ObjectId();
    const p1UserId = new mongoose.Types.ObjectId();
    const p2UserId = new mongoose.Types.ObjectId();
    const p1Id = new mongoose.Types.ObjectId();
    const p2Id = new mongoose.Types.ObjectId();

    vi.spyOn(UserModel, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: p1UserId }, { _id: p2UserId }]),
      }),
    } as never);

    vi.spyOn(ProviderModel, 'find').mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        { _id: p1Id, userId: p1UserId },
        { _id: p2Id, userId: p2UserId },
      ]),
    } as never);

    const bulkSpy = vi
      .spyOn(InvitationModel, 'bulkWrite')
      .mockResolvedValue({ upsertedCount: 2 } as never);

    const count = await dispatchInvitationsForRequest({
      _id: reqId,
      customerId: custId,
      categoryId: catId,
      area: 'Mango',
    } as never);

    expect(count).toBe(2);
    expect(bulkSpy).toHaveBeenCalledTimes(1);
    const ops = bulkSpy.mock.calls[0]?.[0] as Array<{
      updateOne: { filter: Record<string, unknown>; upsert: boolean };
    }>;
    expect(ops).toHaveLength(2);
    expect(ops[0].updateOne.upsert).toBe(true);
    expect(ops[0].updateOne.filter).toEqual({ requestId: reqId, providerId: p1Id });
  });

  it('GET /api/invitations/mine hides customer fullAddress and customerId from invited providers', async () => {
    const providerUserId = new mongoose.Types.ObjectId();
    const providerId = new mongoose.Types.ObjectId();
    const invitationId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();

    mockProviderUser(providerUserId);

    vi.spyOn(InvitationModel, 'find').mockReturnValue({
      populate: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          skip: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                _id: invitationId,
                providerId,
                providerUserId,
                status: 'pending',
                createdAt: new Date(),
                requestId: {
                  _id: requestId,
                  customerId: new mongoose.Types.ObjectId(),
                  categoryId,
                  area: 'Bistupur',
                  title: 'Ceiling fan repair',
                  description: 'Fan making loud bearing noise.',
                  preferredTimeSlot: '5 PM',
                  landmark: 'Near Jubilee Park Gate',
                  fullAddress: 'House 101, Private Street, Bistupur',
                  status: 'open',
                  createdAt: new Date(),
                },
              },
            ]),
          }),
        }),
      }),
    } as never);

    vi.spyOn(InvitationModel, 'countDocuments').mockResolvedValue(1 as never);

    const res = await request(app)
      .get('/api/invitations/mine')
      .set('Authorization', `Bearer ${signAccessToken(providerUserId.toString(), 'provider')}`);

    expect(res.status).toBe(200);
    expect(res.body.data.invitations).toHaveLength(1);
    const preview = res.body.data.invitations[0].request;
    expect(preview.area).toBe('Bistupur');
    expect(preview.landmark).toBe('Near Jubilee Park Gate');
    expect(preview).not.toHaveProperty('fullAddress');
    expect(preview).not.toHaveProperty('customerId');
  });

  it('PATCH /api/invitations/:id/respond allows owner to accept and blocks non-owner or duplicate response', async () => {
    const ownerUserId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const invitationId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    mockProviderUser(otherUserId);
    vi.spyOn(InvitationModel, 'findById').mockResolvedValueOnce({
      _id: invitationId,
      providerUserId: ownerUserId,
      status: 'pending',
    } as never);

    const forbiddenRes = await request(app)
      .patch(`/api/invitations/${invitationId.toString()}/respond`)
      .set('Authorization', `Bearer ${signAccessToken(otherUserId.toString(), 'provider')}`)
      .send({ action: 'accept' });
    expect(forbiddenRes.status).toBe(403);

    mockProviderUser(ownerUserId);
    vi.spyOn(InvitationModel, 'findById').mockResolvedValueOnce({
      _id: invitationId,
      requestId,
      providerId: new mongoose.Types.ObjectId(),
      providerUserId: ownerUserId,
      status: 'pending',
      createdAt: new Date(),
      save,
    } as never);
    vi.spyOn(ServiceRequestModel, 'findById').mockResolvedValueOnce({
      _id: requestId,
      categoryId: new mongoose.Types.ObjectId(),
      area: 'Sakchi',
      title: 'Pipe leak',
      description: 'Kitchen pipe leaking.',
      preferredTimeSlot: 'Morning',
      fullAddress: 'Secret House',
      status: 'open',
      createdAt: new Date(),
    } as never);

    const acceptRes = await request(app)
      .patch(`/api/invitations/${invitationId.toString()}/respond`)
      .set('Authorization', `Bearer ${signAccessToken(ownerUserId.toString(), 'provider')}`)
      .send({ action: 'accept' });

    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.invitation.status).toBe('accepted');
    expect(acceptRes.body.data.invitation.request).not.toHaveProperty('fullAddress');
    expect(save).toHaveBeenCalledTimes(1);

    mockProviderUser(ownerUserId);
    vi.spyOn(InvitationModel, 'findById').mockResolvedValueOnce({
      _id: invitationId,
      providerUserId: ownerUserId,
      status: 'accepted',
    } as never);

    const duplicateRes = await request(app)
      .patch(`/api/invitations/${invitationId.toString()}/respond`)
      .set('Authorization', `Bearer ${signAccessToken(ownerUserId.toString(), 'provider')}`)
      .send({ action: 'decline' });
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.code).toBe('INVITATION_ALREADY_RESPONDED');
  });
});
