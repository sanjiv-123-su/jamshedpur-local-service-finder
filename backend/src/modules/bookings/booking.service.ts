import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/appError';
import { logger } from '../../utils/logger';
import { runInTransaction } from '../../utils/transaction';
import { InvitationModel } from '../invitations/invitation.model';
import { createNotificationSafe } from '../notifications/notification.service';
import { ProviderModel } from '../providers/provider.model';
import { QuotationModel } from '../quotations/quotation.model';
import { ServiceRequestModel } from '../serviceRequests/serviceRequest.model';
import type { PilotArea } from '../users/user.model';
import {
  type BookingCancelledBy,
  type BookingStatus,
  type IBookingDocument,
  BookingModel,
} from './booking.model';
import type {
  CancelBookingInput,
  CompleteBookingInput,
  ListBookingsQuery,
} from './booking.validator';

export interface BookingDTO {
  id: string;
  requestId: string;
  quotationId: string;
  customerId: string;
  providerId: string;
  providerUserId: string;
  categoryId: string;
  area: PilotArea;
  fullAddress: string;
  landmark?: string;
  preferredTimeSlot: string;
  agreedAmountPaise: number;
  estimatedDurationMinutes: number;
  status: BookingStatus;
  startedAt?: Date;
  completedAt?: Date;
  completionNotes?: string;
  cancelledAt?: Date;
  cancelledBy?: BookingCancelledBy;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingListResult {
  bookings: BookingDTO[];
  meta: PaginationMeta;
}

const BOOKABLE_REQUEST_STATUSES = ['open', 'quoted'] as const;

function toBookingDTO(doc: IBookingDocument): BookingDTO {
  const dto: BookingDTO = {
    id: doc._id.toString(),
    requestId: doc.requestId.toString(),
    quotationId: doc.quotationId.toString(),
    customerId: doc.customerId.toString(),
    providerId: doc.providerId.toString(),
    providerUserId: doc.providerUserId.toString(),
    categoryId: doc.categoryId.toString(),
    area: doc.area,
    fullAddress: doc.fullAddress,
    preferredTimeSlot: doc.preferredTimeSlot,
    agreedAmountPaise: doc.agreedAmountPaise,
    estimatedDurationMinutes: doc.estimatedDurationMinutes,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  if (doc.landmark) dto.landmark = doc.landmark;
  if (doc.startedAt) dto.startedAt = doc.startedAt;
  if (doc.completedAt) dto.completedAt = doc.completedAt;
  if (doc.completionNotes) dto.completionNotes = doc.completionNotes;
  if (doc.cancelledAt) dto.cancelledAt = doc.cancelledAt;
  if (doc.cancelledBy) dto.cancelledBy = doc.cancelledBy;
  if (doc.cancellationReason) dto.cancellationReason = doc.cancellationReason;

  return dto;
}

function assertBookingParticipantOrAdmin(
  booking: IBookingDocument,
  actor: AuthenticatedUser
): void {
  if (actor.role === 'admin') return;
  const isCustomer = booking.customerId.toString() === actor.id;
  const isProvider = booking.providerUserId.toString() === actor.id;
  if (!isCustomer && !isProvider) {
    throw new ForbiddenError('You do not have permission to access this booking');
  }
}

function assertAssignedProviderOrAdmin(
  booking: IBookingDocument,
  actor: AuthenticatedUser
): void {
  if (actor.role === 'admin') return;
  if (booking.providerUserId.toString() !== actor.id) {
    throw new ForbiddenError('Only the assigned provider can update this booking');
  }
}

export async function acceptQuotationAndCreateBooking(
  quotationId: string,
  actor: AuthenticatedUser
): Promise<BookingDTO> {
  const booking = await runInTransaction(async (session) => {
    const quotation = await QuotationModel.findById(quotationId).session(session);
    if (!quotation) {
      throw new NotFoundError('Quotation not found', 'QUOTATION_NOT_FOUND');
    }

    if (quotation.status !== 'pending') {
      throw new ConflictError(
        'Only pending quotations can be accepted',
        undefined,
        'QUOTATION_NOT_PENDING'
      );
    }

    const serviceRequest = await ServiceRequestModel.findById(
      quotation.requestId
    ).session(session);
    if (!serviceRequest) {
      throw new NotFoundError('Service request not found', 'REQUEST_NOT_FOUND');
    }

    assertOwnershipOrAdmin(actor, serviceRequest.customerId.toString());

    if (
      !BOOKABLE_REQUEST_STATUSES.includes(
        serviceRequest.status as (typeof BOOKABLE_REQUEST_STATUSES)[number]
      )
    ) {
      throw new ConflictError(
        'This service request is no longer open for booking',
        undefined,
        'REQUEST_NOT_BOOKABLE'
      );
    }

    const existingBooking = await BookingModel.findOne({
      requestId: serviceRequest._id,
    })
      .select('_id')
      .session(session);
    if (existingBooking) {
      throw new ConflictError(
        'A booking already exists for this service request',
        undefined,
        'BOOKING_ALREADY_EXISTS'
      );
    }

    const provider = await ProviderModel.findById(quotation.providerId).session(session);
    if (!provider || provider.approvalStatus !== 'approved') {
      throw new ConflictError(
        'Provider is no longer approved to accept bookings',
        undefined,
        'PROVIDER_NOT_APPROVED'
      );
    }

    quotation.status = 'accepted';
    await quotation.save({ session });

    await QuotationModel.updateMany(
      {
        requestId: serviceRequest._id,
        _id: { $ne: quotation._id },
        status: 'pending',
      },
      { $set: { status: 'rejected' } },
      { session }
    );

    await InvitationModel.updateMany(
      {
        requestId: serviceRequest._id,
        status: 'pending',
      },
      { $set: { status: 'closed' } },
      { session }
    );

    serviceRequest.status = 'assigned';
    serviceRequest.selectedProviderId = provider._id;
    serviceRequest.selectedQuotationId = quotation._id;
    await serviceRequest.save({ session });

    const [createdBooking] = await BookingModel.create(
      [
        {
          requestId: serviceRequest._id,
          quotationId: quotation._id,
          customerId: serviceRequest.customerId,
          providerId: provider._id,
          providerUserId: provider.userId,
          categoryId: serviceRequest.categoryId,
          area: serviceRequest.area,
          fullAddress: serviceRequest.fullAddress,
          landmark: serviceRequest.landmark,
          preferredTimeSlot: serviceRequest.preferredTimeSlot,
          agreedAmountPaise: quotation.quotedAmountPaise,
          estimatedDurationMinutes: quotation.estimatedDurationMinutes,
          status: 'confirmed',
        },
      ],
      { session }
    );

    return createdBooking;
  });

  logger.info('Booking created from accepted quotation', {
    bookingId: booking._id.toString(),
    requestId: booking.requestId.toString(),
    quotationId: booking.quotationId.toString(),
    customerId: booking.customerId.toString(),
    providerId: booking.providerId.toString(),
  });

  await createNotificationSafe({
    userId: booking.providerUserId,
    type: 'booking_confirmed',
    title: 'Booking confirmed',
    message: `Your quotation for ${booking.area} (${booking.preferredTimeSlot}) was accepted.`,
    relatedEntityType: 'booking',
    relatedEntityId: booking._id,
  });

  return toBookingDTO(booking);
}

export async function listMyBookings(
  actor: AuthenticatedUser,
  query: ListBookingsQuery
): Promise<BookingListResult> {
  const filter: Record<string, unknown> = {};

  if (actor.role === 'customer') {
    filter.customerId = new mongoose.Types.ObjectId(actor.id);
  } else if (actor.role === 'provider') {
    filter.providerUserId = new mongoose.Types.ObjectId(actor.id);
  }

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    BookingModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    BookingModel.countDocuments(filter),
  ]);

  return {
    bookings: docs.map(toBookingDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getBookingById(
  bookingId: string,
  actor: AuthenticatedUser
): Promise<BookingDTO> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
  }

  assertBookingParticipantOrAdmin(booking, actor);
  return toBookingDTO(booking);
}

export async function startBooking(
  bookingId: string,
  actor: AuthenticatedUser
): Promise<BookingDTO> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
  }

  assertAssignedProviderOrAdmin(booking, actor);

  if (booking.status !== 'confirmed') {
    throw new ConflictError(
      'Only confirmed bookings can be started',
      undefined,
      'INVALID_BOOKING_TRANSITION'
    );
  }

  booking.status = 'in_progress';
  booking.startedAt = new Date();
  await booking.save();

  logger.info('Booking started', {
    bookingId: booking._id.toString(),
    actorId: actor.id,
  });

  await createNotificationSafe({
    userId: booking.customerId,
    type: 'booking_started',
    title: 'Service started',
    message: 'Your service provider has started working on your booking.',
    relatedEntityType: 'booking',
    relatedEntityId: booking._id,
  });

  return toBookingDTO(booking);
}

export async function completeBooking(
  bookingId: string,
  actor: AuthenticatedUser,
  input: CompleteBookingInput
): Promise<BookingDTO> {
  const updatedBooking = await runInTransaction(async (session) => {
    const booking = await BookingModel.findById(bookingId).session(session);
    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    assertAssignedProviderOrAdmin(booking, actor);

    if (booking.status !== 'confirmed' && booking.status !== 'in_progress') {
      throw new ConflictError(
        'Only confirmed or in-progress bookings can be completed',
        undefined,
        'INVALID_BOOKING_TRANSITION'
      );
    }

    const now = new Date();
    booking.status = 'completed';
    booking.completedAt = now;
    if (!booking.startedAt) {
      booking.startedAt = now;
    }
    if (input.completionNotes) {
      booking.completionNotes = input.completionNotes;
    }
    await booking.save({ session });

    await ProviderModel.updateOne(
      { _id: booking.providerId },
      { $inc: { completedBookingsCount: 1 } },
      { session }
    );

    return booking;
  });

  logger.info('Booking completed', {
    bookingId: updatedBooking._id.toString(),
    providerId: updatedBooking.providerId.toString(),
    actorId: actor.id,
  });

  await createNotificationSafe({
    userId: updatedBooking.customerId,
    type: 'booking_completed',
    title: 'Booking completed',
    message: 'Your service booking has been marked completed. You can now leave a review.',
    relatedEntityType: 'booking',
    relatedEntityId: updatedBooking._id,
  });

  return toBookingDTO(updatedBooking);
}

export async function cancelBooking(
  bookingId: string,
  actor: AuthenticatedUser,
  input: CancelBookingInput
): Promise<BookingDTO> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
  }

  assertBookingParticipantOrAdmin(booking, actor);

  const canCancel =
    booking.status === 'confirmed' ||
    (booking.status === 'in_progress' && actor.role === 'admin');

  if (!canCancel) {
    throw new ConflictError(
      'This booking can no longer be cancelled',
      undefined,
      'INVALID_BOOKING_TRANSITION'
    );
  }

  booking.status = 'cancelled';
  booking.cancelledAt = new Date();
  booking.cancelledBy = actor.role;
  booking.cancellationReason = input.reason;
  await booking.save();

  logger.info('Booking cancelled', {
    bookingId: booking._id.toString(),
    cancelledBy: actor.role,
    actorId: actor.id,
  });

  const recipientUserId =
    booking.customerId.toString() === actor.id
      ? booking.providerUserId
      : booking.customerId;

  await createNotificationSafe({
    userId: recipientUserId,
    type: 'booking_cancelled',
    title: 'Booking cancelled',
    message: `Booking was cancelled (${input.reason}).`,
    relatedEntityType: 'booking',
    relatedEntityId: booking._id,
  });

  return toBookingDTO(booking);
}
