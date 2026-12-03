import mongoose from 'mongoose';
import type { AuthenticatedUser } from '../../types/express';
import { BookingModel, type BookingStatus } from '../bookings/booking.model';
import { InvitationModel } from '../invitations/invitation.model';
import { NotificationModel } from '../notifications/notification.model';
import {
  type ProviderApprovalStatus,
  ProviderModel,
} from '../providers/provider.model';
import { QuotationModel } from '../quotations/quotation.model';
import { ServiceRequestModel } from '../serviceRequests/serviceRequest.model';
import type { PilotArea } from '../users/user.model';

interface StatusCountRow {
  _id: string;
  count: number;
}

interface BookingAggRow {
  _id: BookingStatus;
  count: number;
  amountPaise: number;
}

export interface DashboardBookingSummary {
  id: string;
  requestId: string;
  area: PilotArea;
  preferredTimeSlot: string;
  agreedAmountPaise: number;
  status: BookingStatus;
  createdAt: Date;
}

export interface CustomerDashboardDTO {
  requests: {
    open: number;
    quoted: number;
    assigned: number;
    cancelled: number;
    expired: number;
    total: number;
  };
  bookings: {
    confirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    total: number;
    totalSpentPaise: number;
  };
  unreadNotifications: number;
  recentBookings: DashboardBookingSummary[];
}

export interface ProviderDashboardDTO {
  hasProfile: boolean;
  profile: {
    id: string;
    displayName: string;
    approvalStatus: ProviderApprovalStatus;
    isAvailable: boolean;
    ratingAverage: number;
    totalReviews: number;
    completedBookingsCount: number;
  } | null;
  invitations: {
    pending: number;
    accepted: number;
    declined: number;
    total: number;
  };
  quotations: {
    pending: number;
    accepted: number;
    rejected: number;
    withdrawn: number;
    total: number;
  };
  bookings: {
    confirmed: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    total: number;
    totalEarningsPaise: number;
  };
  unreadNotifications: number;
  recentBookings: DashboardBookingSummary[];
}

function toCountMap(rows: StatusCountRow[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const row of rows) {
    map[row._id] = row.count;
  }
  return map;
}

function summarizeBookings(rows: BookingAggRow[]) {
  const counts: Record<BookingStatus, number> = {
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  };
  let completedAmountPaise = 0;
  let total = 0;

  for (const row of rows) {
    counts[row._id] = row.count;
    total += row.count;
    if (row._id === 'completed') {
      completedAmountPaise = row.amountPaise;
    }
  }

  return {
    confirmed: counts.confirmed,
    inProgress: counts.in_progress,
    completed: counts.completed,
    cancelled: counts.cancelled,
    total,
    completedAmountPaise,
  };
}

function mapRecentBooking(doc: {
  _id: mongoose.Types.ObjectId;
  requestId: mongoose.Types.ObjectId;
  area: PilotArea;
  preferredTimeSlot: string;
  agreedAmountPaise: number;
  status: BookingStatus;
  createdAt: Date;
}): DashboardBookingSummary {
  return {
    id: doc._id.toString(),
    requestId: doc.requestId.toString(),
    area: doc.area,
    preferredTimeSlot: doc.preferredTimeSlot,
    agreedAmountPaise: doc.agreedAmountPaise,
    status: doc.status,
    createdAt: doc.createdAt,
  };
}

export async function getCustomerDashboard(
  actor: AuthenticatedUser
): Promise<CustomerDashboardDTO> {
  const customerId = new mongoose.Types.ObjectId(actor.id);

  const [requestRows, bookingRows, unreadNotifications, recentDocs] =
    await Promise.all([
      ServiceRequestModel.aggregate<StatusCountRow>([
        { $match: { customerId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      BookingModel.aggregate<BookingAggRow>([
        { $match: { customerId } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amountPaise: { $sum: '$agreedAmountPaise' },
          },
        },
      ]),
      NotificationModel.countDocuments({ userId: customerId, isRead: false }),
      BookingModel.find({ customerId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('requestId area preferredTimeSlot agreedAmountPaise status createdAt')
        .lean(),
    ]);

  const reqCounts = toCountMap(requestRows);
  const reqTotal = requestRows.reduce((sum, r) => sum + r.count, 0);
  const bookingSummary = summarizeBookings(bookingRows);

  return {
    requests: {
      open: reqCounts.open ?? 0,
      quoted: reqCounts.quoted ?? 0,
      assigned: reqCounts.assigned ?? 0,
      cancelled: reqCounts.cancelled ?? 0,
      expired: reqCounts.expired ?? 0,
      total: reqTotal,
    },
    bookings: {
      confirmed: bookingSummary.confirmed,
      inProgress: bookingSummary.inProgress,
      completed: bookingSummary.completed,
      cancelled: bookingSummary.cancelled,
      total: bookingSummary.total,
      totalSpentPaise: bookingSummary.completedAmountPaise,
    },
    unreadNotifications,
    recentBookings: recentDocs.map(mapRecentBooking),
  };
}

export async function getProviderDashboard(
  actor: AuthenticatedUser
): Promise<ProviderDashboardDTO> {
  const providerUserId = new mongoose.Types.ObjectId(actor.id);

  const [provider, unreadNotifications] = await Promise.all([
    ProviderModel.findOne({ userId: providerUserId })
      .select(
        'displayName approvalStatus isAvailable ratingAverage totalReviews completedBookingsCount'
      )
      .lean(),
    NotificationModel.countDocuments({ userId: providerUserId, isRead: false }),
  ]);

  if (!provider) {
    return {
      hasProfile: false,
      profile: null,
      invitations: { pending: 0, accepted: 0, declined: 0, total: 0 },
      quotations: { pending: 0, accepted: 0, rejected: 0, withdrawn: 0, total: 0 },
      bookings: {
        confirmed: 0,
        inProgress: 0,
        completed: 0,
        cancelled: 0,
        total: 0,
        totalEarningsPaise: 0,
      },
      unreadNotifications,
      recentBookings: [],
    };
  }

  const [invitationRows, quotationRows, bookingRows, recentDocs] =
    await Promise.all([
      InvitationModel.aggregate<StatusCountRow>([
        { $match: { providerId: provider._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      QuotationModel.aggregate<StatusCountRow>([
        { $match: { providerId: provider._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      BookingModel.aggregate<BookingAggRow>([
        { $match: { providerId: provider._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amountPaise: { $sum: '$agreedAmountPaise' },
          },
        },
      ]),
      BookingModel.find({ providerId: provider._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('requestId area preferredTimeSlot agreedAmountPaise status createdAt')
        .lean(),
    ]);

  const invCounts = toCountMap(invitationRows);
  const invTotal = invitationRows.reduce((sum, r) => sum + r.count, 0);

  const quoteCounts = toCountMap(quotationRows);
  const quoteTotal = quotationRows.reduce((sum, r) => sum + r.count, 0);

  const bookingSummary = summarizeBookings(bookingRows);

  return {
    hasProfile: true,
    profile: {
      id: provider._id.toString(),
      displayName: provider.displayName,
      approvalStatus: provider.approvalStatus,
      isAvailable: provider.isAvailable,
      ratingAverage: provider.ratingAverage,
      totalReviews: provider.totalReviews,
      completedBookingsCount: provider.completedBookingsCount,
    },
    invitations: {
      pending: invCounts.pending ?? 0,
      accepted: invCounts.accepted ?? 0,
      declined: invCounts.declined ?? 0,
      total: invTotal,
    },
    quotations: {
      pending: quoteCounts.pending ?? 0,
      accepted: quoteCounts.accepted ?? 0,
      rejected: quoteCounts.rejected ?? 0,
      withdrawn: quoteCounts.withdrawn ?? 0,
      total: quoteTotal,
    },
    bookings: {
      confirmed: bookingSummary.confirmed,
      inProgress: bookingSummary.inProgress,
      completed: bookingSummary.completed,
      cancelled: bookingSummary.cancelled,
      total: bookingSummary.total,
      totalEarningsPaise: bookingSummary.completedAmountPaise,
    },
    unreadNotifications,
    recentBookings: recentDocs.map(mapRecentBooking),
  };
}
