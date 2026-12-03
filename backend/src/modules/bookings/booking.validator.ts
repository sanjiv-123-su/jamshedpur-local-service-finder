import { z } from 'zod';
import {
  objectIdSchema,
  paginationQuerySchema,
} from '../../validators/common.validator';
import { BOOKING_STATUSES } from './booking.model';

export const createBookingSchema = z.object({
  quotationId: objectIdSchema,
});

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(BOOKING_STATUSES).optional(),
});

export const completeBookingSchema = z.object({
  completionNotes: z
    .string()
    .trim()
    .max(500, 'Completion notes cannot exceed 500 characters')
    .optional(),
});

export const cancelBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason must be at least 3 characters')
    .max(300, 'Cancellation reason cannot exceed 300 characters'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type CompleteBookingInput = z.infer<typeof completeBookingSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
