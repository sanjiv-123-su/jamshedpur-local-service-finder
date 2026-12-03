import { z } from 'zod';
import {
  objectIdSchema,
  paginationQuerySchema,
  paiseAmountSchema,
} from '../../validators/common.validator';
import { QUOTATION_STATUSES } from './quotation.model';

export const submitQuotationSchema = z.object({
  requestId: objectIdSchema,
  quotedAmountPaise: paiseAmountSchema.refine(
    (val) => val >= 100,
    'Quoted amount must be at least 100 paise (₹1)'
  ),
  estimatedDurationMinutes: z
    .number()
    .int('Estimated duration must be an integer in minutes')
    .min(15, 'Estimated duration must be at least 15 minutes')
    .max(1440, 'Estimated duration cannot exceed 1440 minutes'),
  notes: z
    .string()
    .trim()
    .max(500, 'Notes cannot exceed 500 characters')
    .optional(),
});

export type SubmitQuotationInput = z.infer<typeof submitQuotationSchema>;

export const listQuotationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(QUOTATION_STATUSES).optional(),
});

export type ListQuotationsQuery = z.infer<typeof listQuotationsQuerySchema>;

export const requestIdParamSchema = z.object({
  requestId: objectIdSchema,
});
