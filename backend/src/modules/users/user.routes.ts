import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validateRequest';
import { changePassword, getProfile, updateProfile } from './user.controller';
import { changePasswordSchema, updateProfileSchema } from './user.validator';

const userRouter = Router();

userRouter.use(authenticate);

userRouter.get('/me', getProfile);
userRouter.patch(
  '/me',
  validateRequest({ body: updateProfileSchema }),
  updateProfile
);
userRouter.patch(
  '/me/password',
  authRateLimiter,
  validateRequest({ body: changePasswordSchema }),
  changePassword
);

export default userRouter;
