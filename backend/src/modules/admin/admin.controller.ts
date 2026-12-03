import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getPlatformAnalytics,
  listProvidersForAdmin,
  listUsersForAdmin,
  moderateProvider,
  moderateReview,
  updateUserAccountStatus,
} from './admin.service';
import type {
  ListAdminProvidersQuery,
  ListAdminUsersQuery,
  ModerateProviderInput,
  ModerateReviewInput,
  UpdateUserStatusInput,
} from './admin.validator';

export const listAdminProvidersHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = req.query as unknown as ListAdminProvidersQuery;
    const result = await listProvidersForAdmin(query);

    return sendSuccess(res, {
      message: 'Providers fetched for admin moderation',
      data: { providers: result.providers },
      meta: result.meta,
    });
  }
);

export const moderateProviderHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const input = req.body as ModerateProviderInput;
    const provider = await moderateProvider(id, req.user!, input);

    return sendSuccess(res, {
      message: `Provider status updated to ${provider.approvalStatus}`,
      data: { provider },
    });
  }
);

export const listAdminUsersHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = req.query as unknown as ListAdminUsersQuery;
    const result = await listUsersForAdmin(query);

    return sendSuccess(res, {
      message: 'Users fetched for admin management',
      data: { users: result.users },
      meta: result.meta,
    });
  }
);

export const updateUserStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const input = req.body as UpdateUserStatusInput;
    const user = await updateUserAccountStatus(id, req.user!, input);

    return sendSuccess(res, {
      message: `User account status updated to ${user.accountStatus}`,
      data: { user },
    });
  }
);

export const moderateReviewHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params as { id: string };
    const input = req.body as ModerateReviewInput;
    const review = await moderateReview(id, req.user!, input);

    return sendSuccess(res, {
      message: review.isHidden ? 'Review hidden successfully' : 'Review restored successfully',
      data: { review },
    });
  }
);

export const getPlatformAnalyticsHandler = asyncHandler(
  async (_req: Request, res: Response) => {
    const analytics = await getPlatformAnalytics();

    return sendSuccess(res, {
      message: 'Platform analytics fetched successfully',
      data: { analytics },
    });
  }
);
