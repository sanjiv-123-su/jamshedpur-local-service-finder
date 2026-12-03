import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { NotificationModel } from '../src/modules/notifications/notification.model';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Notifications Module (/api/notifications)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(userId: mongoose.Types.ObjectId) {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role: 'customer',
          accountStatus: 'active',
          isPhoneVerified: true,
        }),
      }),
    } as never);
  }

  it('GET /api/notifications returns paginated notifications and unreadCount', async () => {
    const userId = new mongoose.Types.ObjectId();
    const notificationId = new mongoose.Types.ObjectId();

    mockUser(userId);

    vi.spyOn(NotificationModel, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue([
              {
                _id: notificationId,
                userId,
                type: 'booking_confirmed',
                title: 'Booking confirmed',
                message: 'Your booking is confirmed.',
                isRead: false,
                createdAt: new Date(),
              },
            ]),
          }),
        }),
      }),
    } as never);

    vi.spyOn(NotificationModel, 'countDocuments')
      .mockResolvedValueOnce(1 as never)
      .mockResolvedValueOnce(1 as never);

    const res = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${signAccessToken(userId.toString(), 'customer')}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.notifications).toHaveLength(1);
    expect(res.body.data.unreadCount).toBe(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('PATCH /api/notifications/:id/read marks an owned notification as read and blocks non-owners with 403', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const notificationId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);

    const doc = {
      _id: notificationId,
      userId: ownerId,
      type: 'quotation_received',
      title: 'New quotation',
      message: 'A provider sent a quote.',
      isRead: false,
      readAt: undefined as Date | undefined,
      createdAt: new Date(),
      save,
    };

    mockUser(otherUserId);
    vi.spyOn(NotificationModel, 'findById').mockResolvedValueOnce(doc as never);

    const forbiddenRes = await request(app)
      .patch(`/api/notifications/${notificationId.toString()}/read`)
      .set('Authorization', `Bearer ${signAccessToken(otherUserId.toString(), 'customer')}`);

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.code).toBe('FORBIDDEN');

    mockUser(ownerId);
    vi.spyOn(NotificationModel, 'findById').mockResolvedValueOnce(doc as never);

    const okRes = await request(app)
      .patch(`/api/notifications/${notificationId.toString()}/read`)
      .set('Authorization', `Bearer ${signAccessToken(ownerId.toString(), 'customer')}`);

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.notification.isRead).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('PATCH /api/notifications/read-all marks all unread notifications as read', async () => {
    const userId = new mongoose.Types.ObjectId();
    mockUser(userId);

    const updateManySpy = vi
      .spyOn(NotificationModel, 'updateMany')
      .mockResolvedValue({ modifiedCount: 3 } as never);

    const res = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${signAccessToken(userId.toString(), 'customer')}`);

    expect(res.status).toBe(200);
    expect(res.body.data.markedCount).toBe(3);
    expect(updateManySpy).toHaveBeenCalledTimes(1);
  });
});
