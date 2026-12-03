import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import { getMatchingProvidersHandler } from './matching.controller';

const matchingRouter = Router();

matchingRouter.use(authenticate);

matchingRouter.get(
  '/requests/:id/providers',
  authorize('customer', 'admin'),
  validateRequest({ params: idParamSchema }),
  getMatchingProvidersHandler
);

export default matchingRouter;
