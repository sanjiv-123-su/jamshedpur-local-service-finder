import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  getMyQuotationsHandler,
  getRequestQuotationsHandler,
  submitQuotationHandler,
  withdrawQuotationHandler,
} from './quotation.controller';
import {
  listQuotationsQuerySchema,
  requestIdParamSchema,
  submitQuotationSchema,
} from './quotation.validator';

const quotationRouter = Router();

quotationRouter.use(authenticate);

// Provider endpoints
quotationRouter.post(
  '/',
  authorize('provider'),
  requirePhoneVerified,
  validateRequest({ body: submitQuotationSchema }),
  submitQuotationHandler
);

quotationRouter.get(
  '/mine',
  authorize('provider'),
  validateRequest({ query: listQuotationsQuerySchema }),
  getMyQuotationsHandler
);

quotationRouter.patch(
  '/:id/withdraw',
  authorize('provider'),
  validateRequest({ params: idParamSchema }),
  withdrawQuotationHandler
);

// Customer / Admin comparison endpoint
quotationRouter.get(
  '/request/:requestId',
  authorize('customer', 'admin'),
  validateRequest({ params: requestIdParamSchema }),
  getRequestQuotationsHandler
);

export default quotationRouter;
