import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import {
  getCustomerDashboardHandler,
  getProviderDashboardHandler,
} from './dashboard.controller';

const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get(
  '/customer',
  authorize('customer', 'admin'),
  getCustomerDashboardHandler
);

dashboardRouter.get(
  '/provider',
  authorize('provider', 'admin'),
  getProviderDashboardHandler
);

export default dashboardRouter;
