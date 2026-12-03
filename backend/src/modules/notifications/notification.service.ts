import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import { NotFoundError } from '../../utils/appError';
import { logger } from '../../utils/logger';
import {
  type INotificationDocument,
  type NotificationEntityType,
  type NotificationType,
  NotificationModel,
} from './notification.model';
import type { ListNotificationsQuery } from './notification.validator';

export interface NotificationDTO {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: NotificationEntityType;
  relatedEntityId?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

export interface NotificationListResult {
  notifications: NotificationDTO[];
  unreadCount: number;
  meta: PaginationMeta;
}

export interface CreateNotificationInput {
  userId: mongoose.Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: NotificationEntityType;
  relatedEntityId?: mongoose.Types.ObjectId | string;
}

function toNotificationDTO(doc: INotificationDocument): NotificationDTO {
  const dto: NotificationDTO = {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    isRead: doc.isRead,
    createdAt: doc.createdAt,
  };

  if (doc.relatedEntityType) dto.relatedEntityType = doc.relatedEntityType;
  if (doc.relatedEntityId) dto.relatedEntityId = doc.relatedEntityId.toString();
  if (doc.readAt) dto.readAt = doc.readAt;

  return dto;
}

export async function createNotification(
  input: CreateNotificationInput
): Promise<NotificationDTO> {
  const created = await NotificationModel.create({
    userId: new mongoose.Types.ObjectId(input.userId.toString()),
    type: input.type,
    title: input.title,
    message: input.message,
    relatedEntityType: input.relatedEntityType,
    relatedEntityId: input.relatedEntityId
      ? new mongoose.Types.ObjectId(input.relatedEntityId.toString())
      : undefined,
  });

  return toNotificationDTO(created);
}

/**
 * Best-effort notification helper that never throws into caller workflows.
 */
export async function createNotificationSafe(
  input: CreateNotificationInput
): Promise<void> {
  if (mongoose.connection.readyState !== 1) {
    return;
  }

  try {
    await createNotification(input);
  } catch (error) {
    logger.warn('Failed to create notification', {
      type: input.type,
      userId: input.userId.toString(),
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function listMyNotifications(
  actor: AuthenticatedUser,
  query: ListNotificationsQuery
): Promise<NotificationListResult> {
  const userObjectId = new mongoose.Types.ObjectId(actor.id);
  const filter: Record<string, unknown> = { userId: userObjectId };
  if (query.unreadOnly) {
    filter.isRead = false;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total, unreadCount] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    NotificationModel.countDocuments(filter),
    NotificationModel.countDocuments({ userId: userObjectId, isRead: false }),
  ]);

  return {
    notifications: docs.map(toNotificationDTO),
    unreadCount,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getUnreadNotificationCount(
  actor: AuthenticatedUser
): Promise<number> {
  return NotificationModel.countDocuments({
    userId: new mongoose.Types.ObjectId(actor.id),
    isRead: false,
  });
}

export async function markNotificationAsRead(
  notificationId: string,
  actor: AuthenticatedUser
): Promise<NotificationDTO> {
  const notification = await NotificationModel.findById(notificationId);
  if (!notification) {
    throw new NotFoundError('Notification not found', 'NOTIFICATION_NOT_FOUND');
  }

  assertOwnershipOrAdmin(actor, notification.userId.toString());

  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }

  return toNotificationDTO(notification);
}

export async function markAllNotificationsAsRead(
  actor: AuthenticatedUser
): Promise<number> {
  const result = await NotificationModel.updateMany(
    {
      userId: new mongoose.Types.ObjectId(actor.id),
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return result.modifiedCount ?? 0;
}
