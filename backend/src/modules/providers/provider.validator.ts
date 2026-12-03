import { z } from 'zod';
import {
  objectIdSchema,
  paginationQuerySchema,
  paiseAmountSchema,
  pilotAreaSchema,
} from '../../validators/common.validator';

const uniqueObjectIdsSchema = z
  .array(objectIdSchema)
  .min(1, 'At least one service category is required')
  .max(10, 'Cannot select more than 10 categories')
  .transform((ids) => Array.from(new Set(ids)));

const uniqueAreasSchema = z
  .array(pilotAreaSchema)
  .min(1, 'At least one service area is required')
  .transform((areas) => Array.from(new Set(areas)));

export const createProviderProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(100, 'Display name cannot exceed 100 characters'),
  bio: z
    .string()
    .trim()
    .max(500, 'Bio cannot exceed 500 characters')
    .optional(),
  categories: uniqueObjectIdsSchema,
  serviceAreas: uniqueAreasSchema,
  experienceYears: z
    .number()
    .int('Experience years must be an integer')
    .min(0, 'Experience years cannot be negative')
    .max(60, 'Experience years cannot exceed 60'),
  baseVisitChargePaise: paiseAmountSchema,
  isAvailable: z.boolean().default(true),
});

export type CreateProviderProfileInput = z.infer<typeof createProviderProfileSchema>;

export const updateProviderProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(100, 'Display name cannot exceed 100 characters')
      .optional(),
    bio: z
      .string()
      .trim()
      .max(500, 'Bio cannot exceed 500 characters')
      .optional(),
    categories: uniqueObjectIdsSchema.optional(),
    serviceAreas: uniqueAreasSchema.optional(),
    experienceYears: z
      .number()
      .int('Experience years must be an integer')
      .min(0, 'Experience years cannot be negative')
      .max(60, 'Experience years cannot exceed 60')
      .optional(),
    baseVisitChargePaise: paiseAmountSchema.optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

export type UpdateProviderProfileInput = z.infer<typeof updateProviderProfileSchema>;

export const updateAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;

export const listProvidersQuerySchema = paginationQuerySchema.extend({
  categoryId: objectIdSchema.optional(),
  area: pilotAreaSchema.optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
});

export type ListProvidersQuery = z.infer<typeof listProvidersQuerySchema>;
