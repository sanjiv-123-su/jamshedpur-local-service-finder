import type { Server } from 'http';
import app from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './utils/logger';

let server: Server | undefined;

async function startServer(): Promise<void> {
  try {
    await connectDatabase();

    server = app.listen(env.PORT, () => {
      logger.info('Jamshedpur Local Service Finder API Server started', {
        environment: env.NODE_ENV,
        url: `http://localhost:${env.PORT}`,
        healthCheck: `http://localhost:${env.PORT}/api/health`,
      });
    });
  } catch (error) {
    logger.error('Failed to start server due to database connection error', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

// Graceful shutdown handling
const handleShutdown = (signal: string) => {
  logger.info('Shutdown signal received', { signal });

  const shutdown = async () => {
    try {
      await disconnectDatabase();
    } catch (err) {
      logger.error('Error closing MongoDB connection', { err });
    }
    logger.info('Server and database connections closed cleanly');
    process.exit(0);
  };

  if (server) {
    server.close(() => {
      void shutdown();
    });
  } else {
    void shutdown();
  }

  // Force shutdown if cleanup takes too long
  setTimeout(() => {
    logger.error('Forced shutdown: connections did not close in time');
    process.exit(1);
  }, 10000);
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise rejection', { reason });
});

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception thrown', { err: error });
  process.exit(1);
});

void startServer();
