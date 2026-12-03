import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import {
  createReviewHandler,
  listMyReviewsHandler,
  listProviderReviewsHandler,
} from './review.controller';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  providerIdParamSchema,
} from './review.validator';

const reviewRouter = Router();

// Public provider reviews
reviewRouter.get(
  '/provider/:providerId',
  validateRequest({
    params: providerIdParamSchema,
    query: listReviewsQuerySchema,
  }),
  listProviderReviewsHandler
);

// Authenticated review endpoints
reviewRouter.use(authenticate);

reviewRouter.post(
  '/',
  authorize('customer', 'admin'),
  requirePhoneVerified,
  validateRequest({ body: createReviewSchema }),
  createReviewHandler
);

reviewRouter.get(
  '/mine',
  authorize('customer', 'provider', 'admin'),
  validateRequest({ query: listReviewsQuerySchema }),
  listMyReviewsHandler
);

export default reviewRouter;
