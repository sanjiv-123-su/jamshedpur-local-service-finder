import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authRateLimiter, otpRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validateRequest';
import {
  forgotPassword,
  getMe,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  resetPasswordHandler,
  sendOtp,
  verifyOtp,
} from './auth.controller';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from './auth.validator';

const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  register
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  login
);

authRouter.post('/refresh', authRateLimiter, refresh);
authRouter.post('/logout', logout);
authRouter.post('/logout-all', authenticate, logoutAll);

authRouter.post('/otp/send', authenticate, otpRateLimiter, sendOtp);
authRouter.post(
  '/otp/verify',
  authenticate,
  otpRateLimiter,
  validateRequest({ body: verifyOtpSchema }),
  verifyOtp
);

authRouter.post(
  '/forgot-password',
  otpRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  forgotPassword
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  resetPasswordHandler
);

authRouter.get('/me', authenticate, getMe);

export default authRouter;
