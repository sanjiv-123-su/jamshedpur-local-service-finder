import { z } from 'zod';
import { paginationQuerySchema } from '../../validators/common.validator';
import { INVITATION_STATUSES } from './invitation.model';

export const listInvitationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(INVITATION_STATUSES).optional(),
});

export type ListInvitationsQuery = z.infer<typeof listInvitationsQuerySchema>;

export const respondInvitationSchema = z.object({
  action: z.enum(['accept', 'decline']),
  reason: z
    .string()
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300, 'Reason cannot exceed 300 characters')
    .optional(),
});

export type RespondInvitationInput = z.infer<typeof respondInvitationSchema>;
