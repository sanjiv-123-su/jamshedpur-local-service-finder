import type { UserRole } from '../modules/users/user.model';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  isPhoneVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthenticatedUser;
    }
  }
}

export {};
