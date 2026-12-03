import mongoose from 'mongoose';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import { ConflictError, NotFoundError } from '../../utils/appError';
import { logger } from '../../utils/logger';
import { runInTransaction } from '../../utils/transaction';
import { BookingModel, type BookingStatus } from '../bookings/booking.model';
import { createNotificationSafe } from '../notifications/notification.service';
import {
  type IProviderDocument,
  type ProviderApprovalStatus,
  ProviderModel,
} from '../providers/provider.model';
import { ReviewModel } from '../reviews/review.model';
import {
  type ServiceRequestStatus,
  ServiceRequestModel,
} from '../serviceRequests/serviceRequest.model';
import {
  type AccountStatus,
  type IUserDocument,
  type PilotArea,
  type UserRole,
  UserModel,
} from '../users/user.model';
import type {
  ListAdminProvidersQuery,
  ListAdminUsersQuery,
  ModerateProviderInput,
  ModerateReviewInput,
  UpdateUserStatusInput,
} from './admin.validator';

export interface AdminProviderDTO {
  id: string;
  userId: string;
  displayName: string;
  categories: string[];
  serviceAreas: PilotArea[];
  experienceYears: number;
  baseVisitChargePaise: number;
  isAvailable: boolean;
  approvalStatus: ProviderApprovalStatus;
  approvalNotes?: string;
  approvedAt?: Date;
  ratingAverage: number;
  totalReviews: number;
  completedBookingsCount: number;
  createdAt: Date;
}

export interface AdminUserDTO {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isPhoneVerified: boolean;
  accountStatus: AccountStatus;
  preferredArea?: PilotArea;
  createdAt: Date;
}

export interface PlatformAnalyticsDTO {
  users: {
    total: number;
    customers: number;
    providers: number;
    admins: number;
    suspended: number;
  };
  providers: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    suspended: number;
  };
  requests: {
    total: number;
    open: number;
    quoted: number;
    assigned: number;
    cancelled: number;
    byArea: Record<PilotArea, number>;
  };
  bookings: {
    total: number;
    confirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    completedGmvPaise: number;
  };
  reviews: {
    total: number;
    visible: number;
    hidden: number;
  };
}

function toAdminProviderDTO(doc: IProviderDocument): AdminProviderDTO {
  const dto: AdminProviderDTO = {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    displayName: doc.displayName,
    categories: doc.categories.map((c) => c.toString()),
    serviceAreas: doc.serviceAreas,
    experienceYears: doc.experienceYears,
    baseVisitChargePaise: doc.baseVisitChargePaise,
    isAvailable: doc.isAvailable,
    approvalStatus: doc.approvalStatus,
    ratingAverage: doc.ratingAverage,
    totalReviews: doc.totalReviews,
    completedBookingsCount: doc.completedBookingsCount,
    createdAt: doc.createdAt,
  };
  if (doc.approvalNotes) dto.approvalNotes = doc.approvalNotes;
  if (doc.approvedAt) dto.approvedAt = doc.approvedAt;
  return dto;
}

function toAdminUserDTO(doc: IUserDocument): AdminUserDTO {
  const dto: AdminUserDTO = {
    id: doc._id.toString(),
    fullName: doc.fullName,
    email: doc.email,
    phone: doc.phone,
    role: doc.role,
    isPhoneVerified: doc.isPhoneVerified,
    accountStatus: doc.accountStatus,
    createdAt: doc.createdAt,
  };
  if (doc.preferredArea) dto.preferredArea = doc.preferredArea;
  return dto;
}

export async function listProvidersForAdmin(
  query: ListAdminProvidersQuery
): Promise<{ providers: AdminProviderDTO[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = {};
  if (query.approvalStatus) filter.approvalStatus = query.approvalStatus;
  if (query.area) filter.serviceAreas = query.area;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ProviderModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    ProviderModel.countDocuments(filter),
  ]);

  return {
    providers: docs.map(toAdminProviderDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function moderateProvider(
  providerId: string,
  actor: AuthenticatedUser,
  input: ModerateProviderInput
): Promise<AdminProviderDTO> {
  const provider = await ProviderModel.findById(providerId);
  if (!provider) {
    throw new NotFoundError('Provider not found', 'PROVIDER_NOT_FOUND');
  }

  provider.approvalStatus = input.approvalStatus;
  if (input.approvalNotes !== undefined) {
    provider.approvalNotes = input.approvalNotes;
  }

  if (input.approvalStatus === 'approved') {
    provider.approvedAt = new Date();
    provider.approvedBy = new mongoose.Types.ObjectId(actor.id);
  }

  await provider.save();

  logger.info('Admin moderated provider profile', {
    providerId: provider._id.toString(),
    approvalStatus: provider.approvalStatus,
    adminId: actor.id,
  });

  if (input.approvalStatus === 'approved' || input.approvalStatus === 'rejected') {
    await createNotificationSafe({
      userId: provider.userId,
      type: input.approvalStatus === 'approved' ? 'provider_approved' : 'provider_rejected',
      title:
        input.approvalStatus === 'approved'
          ? 'Provider profile approved'
          : 'Provider profile needs attention',
      message:
        input.approvalStatus === 'approved'
          ? 'Your provider profile has been approved. You can now receive job invitations.'
          : input.approvalNotes || 'Your provider profile was not approved.',
      relatedEntityType: 'provider',
      relatedEntityId: provider._id,
    });
  }

  return toAdminProviderDTO(provider);
}

export async function listUsersForAdmin(
  query: ListAdminUsersQuery
): Promise<{ users: AdminUserDTO[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.accountStatus) filter.accountStatus = query.accountStatus;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    UserModel.find(filter)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    UserModel.countDocuments(filter),
  ]);

  return {
    users: docs.map(toAdminUserDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function updateUserAccountStatus(
  userId: string,
  actor: AuthenticatedUser,
  input: UpdateUserStatusInput
): Promise<AdminUserDTO> {
  if (userId === actor.id) {
    throw new ConflictError(
      'You cannot change your own account status',
      undefined,
      'SELF_STATUS_CHANGE_BLOCKED'
    );
  }

  const user = await UserModel.findById(userId).select('-passwordHash');
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  user.accountStatus = input.accountStatus;
  await user.save();

  logger.info('Admin updated user account status', {
    targetUserId: user._id.toString(),
    accountStatus: user.accountStatus,
    adminId: actor.id,
  });

  return toAdminUserDTO(user);
}

export async function moderateReview(
  reviewId: string,
  actor: AuthenticatedUser,
  input: ModerateReviewInput
): Promise<{ id: string; providerId: string; isHidden: boolean }> {
  const updated = await runInTransaction(async (session) => {
    const review = await ReviewModel.findById(reviewId).session(session);
    if (!review) {
      throw new NotFoundError('Review not found', 'REVIEW_NOT_FOUND');
    }

    review.isHidden = input.isHidden;
    await review.save({ session });

    const stats = await ReviewModel.aggregate<{
      avgRating: number;
      totalReviews: number;
    }>([
      {
        $match: {
          providerId: review.providerId,
          isHidden: false,
        },
      },
      {
        $group: {
          _id: '$providerId',
          avgRating: { $avg: '$rating' },
          totalReviews: { $sum: 1 },
        },
      },
    ]).session(session);

    const totalReviews = stats[0]?.totalReviews ?? 0;
    const ratingAverage = stats[0]
      ? Math.round(stats[0].avgRating * 100) / 100
      : 0;

    await ProviderModel.updateOne(
      { _id: review.providerId },
      { $set: { ratingAverage, totalReviews } },
      { session }
    );

    return review;
  });

  logger.info('Admin moderated review visibility', {
    reviewId: updated._id.toString(),
    isHidden: updated.isHidden,
    adminId: actor.id,
  });

  return {
    id: updated._id.toString(),
    providerId: updated.providerId.toString(),
    isHidden: updated.isHidden,
  };
}

export async function getPlatformAnalytics(): Promise<PlatformAnalyticsDTO> {
  const [
    userRoleRows,
    suspendedUsers,
    providerRows,
    requestStatusRows,
    requestAreaRows,
    bookingRows,
    reviewRows,
  ] = await Promise.all([
    UserModel.aggregate<{ _id: UserRole; count: number }>([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
    UserModel.countDocuments({ accountStatus: 'suspended' }),
    ProviderModel.aggregate<{ _id: ProviderApprovalStatus; count: number }>([
      { $group: { _id: '$approvalStatus', count: { $sum: 1 } } },
    ]),
    ServiceRequestModel.aggregate<{ _id: ServiceRequestStatus; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    ServiceRequestModel.aggregate<{ _id: PilotArea; count: number }>([
      { $group: { _id: '$area', count: { $sum: 1 } } },
    ]),
    BookingModel.aggregate<{
      _id: BookingStatus;
      count: number;
      amountPaise: number;
    }>([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amountPaise: { $sum: '$agreedAmountPaise' },
        },
      },
    ]),
    ReviewModel.aggregate<{ _id: boolean; count: number }>([
      { $group: { _id: '$isHidden', count: { $sum: 1 } } },
    ]),
  ]);

  const roleMap: Record<string, number> = {};
  let totalUsers = 0;
  for (const row of userRoleRows) {
    roleMap[row._id] = row.count;
    totalUsers += row.count;
  }

  const providerMap: Record<string, number> = {};
  let totalProviders = 0;
  for (const row of providerRows) {
    providerMap[row._id] = row.count;
    totalProviders += row.count;
  }

  const requestMap: Record<string, number> = {};
  let totalRequests = 0;
  for (const row of requestStatusRows) {
    requestMap[row._id] = row.count;
    totalRequests += row.count;
  }

  const byArea: Record<PilotArea, number> = {
    Mango: 0,
    Sakchi: 0,
    Bistupur: 0,
  };
  for (const row of requestAreaRows) {
    byArea[row._id] = row.count;
  }

  const bookingMap: Record<string, number> = {};
  let totalBookings = 0;
  let completedGmvPaise = 0;
  for (const row of bookingRows) {
    bookingMap[row._id] = row.count;
    totalBookings += row.count;
    if (row._id === 'completed') {
      completedGmvPaise = row.amountPaise;
    }
  }

  let visibleReviews = 0;
  let hiddenReviews = 0;
  for (const row of reviewRows) {
    if (row._id) hiddenReviews = row.count;
    else visibleReviews = row.count;
  }

  return {
    users: {
      total: totalUsers,
      customers: roleMap.customer ?? 0,
      providers: roleMap.provider ?? 0,
      admins: roleMap.admin ?? 0,
      suspended: suspendedUsers,
    },
    providers: {
      total: totalProviders,
      pending: providerMap.pending ?? 0,
      approved: providerMap.approved ?? 0,
      rejected: providerMap.rejected ?? 0,
      suspended: providerMap.suspended ?? 0,
    },
    requests: {
      total: totalRequests,
      open: requestMap.open ?? 0,
      quoted: requestMap.quoted ?? 0,
      assigned: requestMap.assigned ?? 0,
      cancelled: requestMap.cancelled ?? 0,
      byArea,
    },
    bookings: {
      total: totalBookings,
      confirmed: bookingMap.confirmed ?? 0,
      inProgress: bookingMap.in_progress ?? 0,
      completed: bookingMap.completed ?? 0,
      cancelled: bookingMap.cancelled ?? 0,
      completedGmvPaise,
    },
    reviews: {
      total: visibleReviews + hiddenReviews,
      visible: visibleReviews,
      hidden: hiddenReviews,
    },
  };
}
