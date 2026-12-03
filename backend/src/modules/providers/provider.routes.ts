import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  createProfile,
  getMyProfile,
  getProviderById,
  listActiveAreas,
  listProviders,
  updateAvailability,
  updateMyProfile,
} from './provider.controller';
import {
  createProviderProfileSchema,
  listProvidersQuerySchema,
  updateAvailabilitySchema,
  updateProviderProfileSchema,
} from './provider.validator';

const providerRouter = Router();

// Public provider discovery (static routes before :id)
providerRouter.get('/active-areas', listActiveAreas);
providerRouter.get(
  '/',
  validateRequest({ query: listProvidersQuerySchema }),
  listProviders
);

// Authenticated provider profile management (before :id)
providerRouter.get('/profile/me', authenticate, authorize('provider'), getMyProfile);
providerRouter.post(
  '/profile',
  authenticate,
  authorize('provider'),
  validateRequest({ body: createProviderProfileSchema }),
  createProfile
);
providerRouter.patch(
  '/profile',
  authenticate,
  authorize('provider'),
  validateRequest({ body: updateProviderProfileSchema }),
  updateMyProfile
);
providerRouter.patch(
  '/availability',
  authenticate,
  authorize('provider'),
  requirePhoneVerified,
  validateRequest({ body: updateAvailabilitySchema }),
  updateAvailability
);

providerRouter.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  getProviderById
);

export default providerRouter;
