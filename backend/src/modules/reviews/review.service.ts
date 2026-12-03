import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import { ConflictError, NotFoundError } from '../../utils/appError';
import { logger } from '../../utils/logger';
import { runInTransaction } from '../../utils/transaction';
import { BookingModel } from '../bookings/booking.model';
import { createNotificationSafe } from '../notifications/notification.service';
import { ProviderModel } from '../providers/provider.model';
import { type IReviewDocument, ReviewModel } from './review.model';
import type { CreateReviewInput, ListReviewsQuery } from './review.validator';

export interface ReviewDTO {
  id: string;
  bookingId: string;
  customerId: string;
  providerId: string;
  categoryId: string;
  rating: number;
  comment?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewListResult {
  reviews: ReviewDTO[];
  meta: PaginationMeta;
}

function toReviewDTO(doc: IReviewDocument): ReviewDTO {
  const dto: ReviewDTO = {
    id: doc._id.toString(),
    bookingId: doc.bookingId.toString(),
    customerId: doc.customerId.toString(),
    providerId: doc.providerId.toString(),
    categoryId: doc.categoryId.toString(),
    rating: doc.rating,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  if (doc.comment) {
    dto.comment = doc.comment;
  }

  return dto;
}

export async function createReview(
  actor: AuthenticatedUser,
  input: CreateReviewInput
): Promise<ReviewDTO> {
  const result = await runInTransaction(async (session) => {
    const booking = await BookingModel.findById(input.bookingId).session(session);
    if (!booking) {
      throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    }

    assertOwnershipOrAdmin(actor, booking.customerId.toString());

    if (booking.status !== 'completed') {
      throw new ConflictError(
        'Reviews can only be submitted for completed bookings',
        undefined,
        'BOOKING_NOT_COMPLETED'
      );
    }

    const existing = await ReviewModel.findOne({ bookingId: booking._id })
      .select('_id')
      .session(session);
    if (existing) {
      throw new ConflictError(
        'A review has already been submitted for this booking',
        undefined,
        'DUPLICATE_REVIEW'
      );
    }

    const [createdReview] = await ReviewModel.create(
      [
        {
          bookingId: booking._id,
          customerId: booking.customerId,
          providerId: booking.providerId,
          categoryId: booking.categoryId,
          rating: input.rating,
          comment: input.comment,
        },
      ],
      { session }
    );

    const stats = await ReviewModel.aggregate<{
      avgRating: number;
      totalReviews: number;
    }>([
      {
        $match: {
          providerId: booking.providerId,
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

    const totalReviews = stats[0]?.totalReviews ?? 1;
    const ratingAverage = stats[0]
      ? Math.round(stats[0].avgRating * 100) / 100
      : input.rating;

    await ProviderModel.updateOne(
      { _id: booking.providerId },
      { $set: { ratingAverage, totalReviews } },
      { session }
    );

    return { createdReview, providerUserId: booking.providerUserId };
  });

  logger.info('Review submitted and provider rating updated', {
    reviewId: result.createdReview._id.toString(),
    bookingId: result.createdReview.bookingId.toString(),
    providerId: result.createdReview.providerId.toString(),
    rating: result.createdReview.rating,
  });

  if (result.providerUserId) {
    await createNotificationSafe({
      userId: result.providerUserId,
      type: 'review_received',
      title: 'New customer review',
      message: `You received a ${result.createdReview.rating}-star review on a completed booking.`,
      relatedEntityType: 'review',
      relatedEntityId: result.createdReview._id,
    });
  }

  return toReviewDTO(result.createdReview);
}

export async function listProviderReviews(
  providerId: string,
  query: ListReviewsQuery
): Promise<ReviewListResult> {
  const providerExists = await ProviderModel.findById(providerId)
    .select('_id')
    .lean();
  if (!providerExists) {
    throw new NotFoundError('Provider not found', 'PROVIDER_NOT_FOUND');
  }

  const filter = {
    providerId: new mongoose.Types.ObjectId(providerId),
    isHidden: false,
  };

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ReviewModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    ReviewModel.countDocuments(filter),
  ]);

  return {
    reviews: docs.map(toReviewDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listMyReviews(
  actor: AuthenticatedUser,
  query: ListReviewsQuery
): Promise<ReviewListResult> {
  const filter: Record<string, unknown> = {};

  if (actor.role === 'customer') {
    filter.customerId = new mongoose.Types.ObjectId(actor.id);
  } else if (actor.role === 'provider') {
    const provider = await ProviderModel.findOne({
      userId: new mongoose.Types.ObjectId(actor.id),
    })
      .select('_id')
      .lean();
    if (!provider) {
      return {
        reviews: [],
        meta: { page: query.page, limit: query.limit, total: 0, totalPages: 1 },
      };
    }
    filter.providerId = provider._id;
    filter.isHidden = false;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ReviewModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .exec(),
    ReviewModel.countDocuments(filter),
  ]);

  return {
    reviews: docs.map(toReviewDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
