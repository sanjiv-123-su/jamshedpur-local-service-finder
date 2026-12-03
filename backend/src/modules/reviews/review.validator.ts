import { z } from 'zod';
import {
  objectIdSchema,
  paginationQuerySchema,
} from '../../validators/common.validator';

export const createReviewSchema = z.object({
  bookingId: objectIdSchema,
  rating: z
    .number()
    .int('Rating must be a whole number')
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating cannot exceed 5'),
  comment: z
    .string()
    .trim()
    .max(500, 'Comment cannot exceed 500 characters')
    .optional(),
});

export const listReviewsQuerySchema = paginationQuerySchema;

export const providerIdParamSchema = z.object({
  providerId: objectIdSchema,
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
