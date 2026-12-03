import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from '../../utils/cookies';
import {
  getCurrentUser,
  loginUser,
  logoutAllSessions,
  logoutSession,
  refreshAuthSession,
  registerUser,
  requestPasswordReset,
  resetPassword,
  sendPhoneVerificationOtp,
  verifyPhoneOtp,
} from './auth.service';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyOtpInput,
} from './auth.validator';

function extractSessionMetadata(req: Request) {
  return {
    userAgent: req.get('user-agent'),
    ipAddress: req.ip,
  };
}

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = req.body as RegisterInput;
  const user = await registerUser(input);

  sendSuccess(res, {
    statusCode: 201,
    message: 'User registered successfully',
    data: { user },
  });
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const input = req.body as LoginInput;
  const { user, accessToken, refreshToken, refreshExpiresAt } = await loginUser(
    input,
    extractSessionMetadata(req)
  );

  setRefreshCookie(res, refreshToken, refreshExpiresAt);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: { user, accessToken },
  });
});

export const refresh = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const { user, accessToken, refreshToken, refreshExpiresAt } = await refreshAuthSession(
    rawToken,
    extractSessionMetadata(req)
  );

  setRefreshCookie(res, refreshToken, refreshExpiresAt);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Session refreshed successfully',
    data: { user, accessToken },
  });
});

export const logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await logoutSession(rawToken);
  clearRefreshCookie(res);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
  });
});

export const logoutAll = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const revokedSessions = await logoutAllSessions(req.user.id);
  clearRefreshCookie(res);

  sendSuccess(res, {
    statusCode: 200,
    message: 'All sessions logged out successfully',
    data: { revokedSessions },
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const user = await getCurrentUser(req.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved',
    data: { user },
  });
});

export const sendOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const result = await sendPhoneVerificationOtp(req.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'OTP sent successfully',
    data: result,
  });
});

export const verifyOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }

  const input = req.body as VerifyOtpInput;
  const user = await verifyPhoneOtp(req.user.id, input);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Phone number verified successfully',
    data: { user },
  });
});

export const forgotPassword = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = req.body as ForgotPasswordInput;
    await requestPasswordReset(input);

    sendSuccess(res, {
      statusCode: 200,
      message:
        'If an active account matches that email or phone number, a 6-digit reset OTP has been sent.',
    });
  }
);

export const resetPasswordHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = req.body as ResetPasswordInput;
    await resetPassword(input);
    clearRefreshCookie(res);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Password reset successfully. Please log in with your new password.',
    });
  }
);
