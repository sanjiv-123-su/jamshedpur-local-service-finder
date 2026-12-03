import { Router, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { env } from '../config/env';
import { openApiSpec } from '../config/swagger';
import adminRouter from '../modules/admin/admin.routes';
import authRouter from '../modules/auth/auth.routes';
import bookingRouter from '../modules/bookings/booking.routes';
import categoryRouter from '../modules/categories/category.routes';
import dashboardRouter from '../modules/dashboards/dashboard.routes';
import healthRouter from '../modules/health/health.routes';
import invitationRouter from '../modules/invitations/invitation.routes';
import matchingRouter from '../modules/matching/matching.routes';
import notificationRouter from '../modules/notifications/notification.routes';
import providerRouter from '../modules/providers/provider.routes';
import quotationRouter from '../modules/quotations/quotation.routes';
import reviewRouter from '../modules/reviews/review.routes';
import serviceRequestRouter from '../modules/serviceRequests/serviceRequest.routes';
import userRouter from '../modules/users/user.routes';
import { sendSuccess } from '../utils/apiResponse';

const apiRouter = Router();

apiRouter.get('/', (_req: Request, res: Response) => {
  return sendSuccess(res, {
    message: 'Jamshedpur Local Service Finder API v1',
    data: {
      environment: env.NODE_ENV,
      documentation: '/api/docs',
    },
  });
});

apiRouter.get('/docs.json', (_req: Request, res: Response) => {
  res.status(200).json(openApiSpec);
});

apiRouter.use(
  '/docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'Jamshedpur Local Service Finder API Docs',
  })
);

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/providers', providerRouter);
apiRouter.use('/categories', categoryRouter);
apiRouter.use('/requests', serviceRequestRouter);
apiRouter.use('/matching', matchingRouter);
apiRouter.use('/invitations', invitationRouter);
apiRouter.use('/quotations', quotationRouter);
apiRouter.use('/bookings', bookingRouter);
apiRouter.use('/reviews', reviewRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/dashboards', dashboardRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/health', healthRouter);

export default apiRouter;
