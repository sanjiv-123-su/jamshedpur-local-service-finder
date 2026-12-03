import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize, requirePhoneVerified } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  getMyInvitationsHandler,
  respondInvitationHandler,
} from './invitation.controller';
import {
  listInvitationsQuerySchema,
  respondInvitationSchema,
} from './invitation.validator';

const invitationRouter = Router();

invitationRouter.use(authenticate, authorize('provider'), requirePhoneVerified);

invitationRouter.get(
  '/mine',
  validateRequest({ query: listInvitationsQuerySchema }),
  getMyInvitationsHandler
);

invitationRouter.patch(
  '/:id/respond',
  validateRequest({ params: idParamSchema, body: respondInvitationSchema }),
  respondInvitationHandler
);

export default invitationRouter;
