import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  cancelRequestHandler,
  createRequestHandler,
  getMyRequestsHandler,
  getRequestByIdHandler,
} from './serviceRequest.controller';
import {
  cancelServiceRequestSchema,
  createServiceRequestSchema,
  listMyRequestsQuerySchema,
} from './serviceRequest.validator';

const serviceRequestRouter = Router();

serviceRequestRouter.use(authenticate);

serviceRequestRouter.post(
  '/',
  authorize('customer'),
  requirePhoneVerified,
  validateRequest({ body: createServiceRequestSchema }),
  createRequestHandler
);

serviceRequestRouter.get(
  '/mine',
  authorize('customer'),
  validateRequest({ query: listMyRequestsQuerySchema }),
  getMyRequestsHandler
);

serviceRequestRouter.get(
  '/:id',
  authorize('customer', 'admin'),
  validateRequest({ params: idParamSchema }),
  getRequestByIdHandler
);

serviceRequestRouter.patch(
  '/:id/cancel',
  authorize('customer', 'admin'),
  validateRequest({ params: idParamSchema, body: cancelServiceRequestSchema }),
  cancelRequestHandler
);

export default serviceRequestRouter;
