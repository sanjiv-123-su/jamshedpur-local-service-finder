import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  createReview,
  listMyReviews,
  listProviderReviews,
} from './review.service';
import type { CreateReviewInput, ListReviewsQuery } from './review.validator';

export const createReviewHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateReviewInput;
  const review = await createReview(req.user!, input);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Review submitted successfully',
    data: { review },
  });
});

export const listProviderReviewsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { providerId } = req.params as { providerId: string };
    const query = req.query as unknown as ListReviewsQuery;
    const result = await listProviderReviews(providerId, query);

    return sendSuccess(res, {
      message: 'Provider reviews fetched successfully',
      data: { reviews: result.reviews },
      meta: result.meta,
    });
  }
);

export const listMyReviewsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListReviewsQuery;
  const result = await listMyReviews(req.user!, query);

  return sendSuccess(res, {
    message: 'Reviews fetched successfully',
    data: { reviews: result.reviews },
    meta: result.meta,
  });
});
