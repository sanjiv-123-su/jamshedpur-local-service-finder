import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../modules/users/user.model';
import { ForbiddenError, UnauthorizedError } from '../utils/appError';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyAccessToken } from '../utils/jwt';

function extractBearerToken(authorizationHeader?: string): string | null {
  if (!authorizationHeader) return null;
  const [scheme, token] = authorizationHeader.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token.trim();
}

/**
 * Verifies the Bearer JWT access token and ensures the account is active.
 */
export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw new UnauthorizedError('Authentication token is required', 'MISSING_TOKEN');
    }

    const payload = verifyAccessToken(token);

    const user = await UserModel.findById(payload.sub)
      .select('_id role accountStatus isPhoneVerified')
      .lean();

    if (!user) {
      throw new UnauthorizedError('User account no longer exists', 'INVALID_TOKEN');
    }

    if (user.accountStatus === 'suspended') {
      throw new ForbiddenError(
        'Your account has been suspended. Please contact support.',
        'ACCOUNT_SUSPENDED'
      );
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      isPhoneVerified: Boolean(user.isPhoneVerified),
    };

    next();
  }
);
