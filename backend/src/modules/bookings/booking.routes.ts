import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  cancelBookingHandler,
  completeBookingHandler,
  createBookingHandler,
  getBookingByIdHandler,
  listMyBookingsHandler,
  startBookingHandler,
} from './booking.controller';
import {
  cancelBookingSchema,
  completeBookingSchema,
  createBookingSchema,
  listBookingsQuerySchema,
} from './booking.validator';

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post(
  '/',
  authorize('customer', 'admin'),
  requirePhoneVerified,
  validateRequest({ body: createBookingSchema }),
  createBookingHandler
);

bookingRouter.get(
  '/',
  authorize('customer', 'provider', 'admin'),
  validateRequest({ query: listBookingsQuerySchema }),
  listMyBookingsHandler
);

bookingRouter.get(
  '/:id',
  authorize('customer', 'provider', 'admin'),
  validateRequest({ params: idParamSchema }),
  getBookingByIdHandler
);

bookingRouter.patch(
  '/:id/start',
  authorize('provider', 'admin'),
  validateRequest({ params: idParamSchema }),
  startBookingHandler
);

bookingRouter.patch(
  '/:id/complete',
  authorize('provider', 'admin'),
  validateRequest({ params: idParamSchema, body: completeBookingSchema }),
  completeBookingHandler
);

bookingRouter.patch(
  '/:id/cancel',
  authorize('customer', 'provider', 'admin'),
  validateRequest({ params: idParamSchema, body: cancelBookingSchema }),
  cancelBookingHandler
);

export default bookingRouter;
