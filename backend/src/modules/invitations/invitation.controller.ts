import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  listProviderInvitations,
  respondToInvitation,
} from './invitation.service';
import type {
  ListInvitationsQuery,
  RespondInvitationInput,
} from './invitation.validator';

export const getMyInvitationsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const query = req.query as unknown as ListInvitationsQuery;
    const { invitations, meta } = await listProviderInvitations(req.user.id, query);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Invitations retrieved successfully',
      data: { invitations },
      meta,
    });
  }
);

export const respondInvitationHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params as { id: string };
    const input = req.body as RespondInvitationInput;
    const invitation = await respondToInvitation(id, req.user.id, input);

    sendSuccess(res, {
      statusCode: 200,
      message: `Invitation ${invitation.status} successfully`,
      data: { invitation },
    });
  }
);
