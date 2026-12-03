import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import { requestLogger } from './middleware/requestLogger';
import apiRouter from './routes';

const app: Application = express();

// Trust first reverse-proxy hop (e.g., Render) so rate limiting uses real client IP
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// Cross-Origin Resource Sharing
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Cookie parser for refresh token cookies
app.use(cookieParser());

// Correlation ID and structured HTTP request logging
app.use(requestLogger);

// Root welcome route
app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    message: 'Welcome to Jamshedpur Local Service Finder API',
    status: 'online',
    version: '1.0.0',
    documentation: '/api/docs',
  });
});

// Rate-limited API routes
app.use('/api', apiRateLimiter, apiRouter);

// 404 handler for unknown routes
app.use(notFoundHandler);

// Central error handler
app.use(errorHandler);

export default app;
