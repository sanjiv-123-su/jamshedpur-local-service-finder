import { Router } from 'express';
import { getHealthStatus, getReadinessStatus } from './health.controller';

const healthRouter = Router();

healthRouter.get('/', getHealthStatus);
healthRouter.get('/ready', getReadinessStatus);

export default healthRouter;
