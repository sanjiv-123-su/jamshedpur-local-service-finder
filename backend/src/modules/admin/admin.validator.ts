import { z } from 'zod';
import {
  PILOT_AREAS,
  paginationQuerySchema,
} from '../../validators/common.validator';
import { PROVIDER_APPROVAL_STATUSES } from '../providers/provider.model';
import { ACCOUNT_STATUSES, USER_ROLES } from '../users/user.model';

export const listAdminProvidersQuerySchema = paginationQuerySchema.extend({
  approvalStatus: z.enum(PROVIDER_APPROVAL_STATUSES).optional(),
  area: z.enum(PILOT_AREAS).optional(),
});

export const moderateProviderSchema = z.object({
  approvalStatus: z.enum(['approved', 'rejected', 'suspended']),
  approvalNotes: z
    .string()
    .trim()
    .max(500, 'Approval notes cannot exceed 500 characters')
    .optional(),
});

export const listAdminUsersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(USER_ROLES).optional(),
  accountStatus: z.enum(ACCOUNT_STATUSES).optional(),
});

export const updateUserStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUSES),
});

export const moderateReviewSchema = z.object({
  isHidden: z.boolean(),
});

export type ListAdminProvidersQuery = z.infer<typeof listAdminProvidersQuerySchema>;
export type ModerateProviderInput = z.infer<typeof moderateProviderSchema>;
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuerySchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
