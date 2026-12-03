import { z } from 'zod';
import {
  objectIdSchema,
  paginationQuerySchema,
  paiseAmountSchema,
  pilotAreaSchema,
} from '../../validators/common.validator';
import { SERVICE_REQUEST_STATUSES } from './serviceRequest.model';

export const createServiceRequestSchema = z.object({
  categoryId: objectIdSchema,
  area: pilotAreaSchema,
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(120, 'Title cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(1000, 'Description cannot exceed 1000 characters'),
  preferredTimeSlot: z
    .string()
    .trim()
    .min(2, 'Preferred time slot is required')
    .max(80, 'Preferred time slot cannot exceed 80 characters'),
  budgetPaise: paiseAmountSchema.optional(),
  landmark: z
    .string()
    .trim()
    .max(150, 'Landmark cannot exceed 150 characters')
    .optional(),
  fullAddress: z
    .string()
    .trim()
    .min(5, 'Full address must be at least 5 characters')
    .max(300, 'Full address cannot exceed 300 characters'),
});

export type CreateServiceRequestInput = z.infer<typeof createServiceRequestSchema>;

export const listMyRequestsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
});

export type ListMyRequestsQuery = z.infer<typeof listMyRequestsQuerySchema>;

export const cancelServiceRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason must be at least 3 characters')
    .max(300, 'Cancellation reason cannot exceed 300 characters')
    .optional(),
});

export type CancelServiceRequestInput = z.infer<typeof cancelServiceRequestSchema>;
