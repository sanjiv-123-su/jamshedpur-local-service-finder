import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { UserRole } from '../modules/users/user.model';
import type { AuthenticatedUser } from '../types/express';
import { ForbiddenError, UnauthorizedError } from '../utils/appError';

/**
 * Restricts route access to users whose role is included in allowedRoles.
 */
export function authorize(...allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new ForbiddenError(
          'You do not have permission to access this resource',
          'INSUFFICIENT_ROLE'
        )
      );
      return;
    }

    next();
  };
}

/**
 * Ensures the authenticated user has completed phone OTP verification.
 */
export const requirePhoneVerified: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  if (!req.user.isPhoneVerified) {
    next(
      new ForbiddenError(
        'Phone number verification is required before performing this action',
        'PHONE_NOT_VERIFIED'
      )
    );
    return;
  }

  next();
};

/**
 * Verifies the authenticated user either owns the target resource or is an admin.
 */
export function assertOwnershipOrAdmin(
  user: AuthenticatedUser | undefined,
  resourceOwnerId: string
): void {
  if (!user) {
    throw new UnauthorizedError('Authentication required');
  }

  if (user.role === 'admin' || user.id === resourceOwnerId) {
    return;
  }

  throw new ForbiddenError('You do not have permission to access this resource', 'FORBIDDEN');
}
