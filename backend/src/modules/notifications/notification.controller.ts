import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from './notification.service';
import type { ListNotificationsQuery } from './notification.validator';

export const listMyNotificationsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = req.query as unknown as ListNotificationsQuery;
    const result = await listMyNotifications(req.user!, query);

    return sendSuccess(res, {
      message: 'Notifications fetched successfully',
      data: {
        notifications: result.notifications,
        unreadCount: result.unreadCount,
      },
      meta: result.meta,
    });
  }
);

export const getUnreadCountHandler = asyncHandler(async (req: Request, res: Response) => {
  const unreadCount = await getUnreadNotificationCount(req.user!);

  return sendSuccess(res, {
    message: 'Unread notification count fetched successfully',
    data: { unreadCount },
  });
});

export const markNotificationReadHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const notification = await markNotificationAsRead(id, req.user!);

    return sendSuccess(res, {
      message: 'Notification marked as read',
      data: { notification },
    });
  }
);

export const markAllNotificationsReadHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const markedCount = await markAllNotificationsAsRead(req.user!);

    return sendSuccess(res, {
      message: 'All notifications marked as read',
      data: { markedCount },
    });
  }
);
