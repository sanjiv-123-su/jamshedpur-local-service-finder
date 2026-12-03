import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  getUnreadCountHandler,
  listMyNotificationsHandler,
  markAllNotificationsReadHandler,
  markNotificationReadHandler,
} from './notification.controller';
import { listNotificationsQuerySchema } from './notification.validator';

const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get(
  '/',
  validateRequest({ query: listNotificationsQuerySchema }),
  listMyNotificationsHandler
);

notificationRouter.get('/unread-count', getUnreadCountHandler);

notificationRouter.patch('/read-all', markAllNotificationsReadHandler);

notificationRouter.patch(
  '/:id/read',
  validateRequest({ params: idParamSchema }),
  markNotificationReadHandler
);

export default notificationRouter;
