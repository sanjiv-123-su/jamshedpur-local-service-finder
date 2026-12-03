import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import { clearRefreshCookie } from '../../utils/cookies';
import {
  changeUserPassword,
  getUserProfile,
  updateUserProfile,
} from './user.service';
import type { ChangePasswordInput, UpdateProfileInput } from './user.validator';

export const getProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const user = await getUserProfile(req.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'User profile retrieved',
    data: { user },
  });
});

export const updateProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as UpdateProfileInput;
    const user = await updateUserProfile(req.user.id, input);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Profile updated successfully',
      data: { user },
    });
  }
);

export const changePassword = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as ChangePasswordInput;
    await changeUserPassword(req.user.id, input);
    clearRefreshCookie(res);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Password updated successfully. Please log in again.',
    });
  }
);
