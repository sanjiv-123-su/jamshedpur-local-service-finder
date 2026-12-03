import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  getPlatformAnalyticsHandler,
  listAdminProvidersHandler,
  listAdminUsersHandler,
  moderateProviderHandler,
  moderateReviewHandler,
  updateUserStatusHandler,
} from './admin.controller';
import {
  listAdminProvidersQuerySchema,
  listAdminUsersQuerySchema,
  moderateProviderSchema,
  moderateReviewSchema,
  updateUserStatusSchema,
} from './admin.validator';

const adminRouter = Router();

adminRouter.use(authenticate, authorize('admin'));

adminRouter.get('/analytics', getPlatformAnalyticsHandler);

adminRouter.get(
  '/providers',
  validateRequest({ query: listAdminProvidersQuerySchema }),
  listAdminProvidersHandler
);

adminRouter.patch(
  '/providers/:id/moderate',
  validateRequest({ params: idParamSchema, body: moderateProviderSchema }),
  moderateProviderHandler
);

adminRouter.get(
  '/users',
  validateRequest({ query: listAdminUsersQuerySchema }),
  listAdminUsersHandler
);

adminRouter.patch(
  '/users/:id/status',
  validateRequest({ params: idParamSchema, body: updateUserStatusSchema }),
  updateUserStatusHandler
);

adminRouter.patch(
  '/reviews/:id/moderate',
  validateRequest({ params: idParamSchema, body: moderateReviewSchema }),
  moderateReviewHandler
);

export default adminRouter;
