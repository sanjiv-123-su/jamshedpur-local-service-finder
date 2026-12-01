import type { Server } from 'http';
import app from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';

let server: Server | undefined;

async function startServer(): Promise<void> {
  try {
    await connectDatabase();

    server = app.listen(env.PORT, () => {
      console.log(`====================================================`);
      console.log(`🚀 Jamshedpur Local Service Finder API Server`);
      console.log(`📡 Environment: ${env.NODE_ENV}`);
      console.log(`🔗 URL: http://localhost:${env.PORT}`);
      console.log(`🏥 Health Check: http://localhost:${env.PORT}/api/health`);
      console.log(`====================================================`);
    });
  } catch (error) {
    console.error(
      '❌ Failed to start server due to database connection error:',
      error instanceof Error ? error.message : error
    );
    process.exit(1);
  }
}

// Graceful shutdown handling
const handleShutdown = (signal: string) => {
  console.log(`\n🛑 Received ${signal}. Gracefully shutting down...`);

  const shutdown = async () => {
    try {
      await disconnectDatabase();
    } catch (err) {
      console.error('⚠️ Error closing MongoDB connection:', err);
    }
    console.log('✅ Server and database connections closed. Process exiting cleanly.');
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
    console.error('⚠️ Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

process.on('unhandledRejection', (reason: unknown) => {
  console.error('💥 Unhandled Rejection at Promise:', reason);
});

process.on('uncaughtException', (error: Error) => {
  console.error('💥 Uncaught Exception thrown:', error);
  process.exit(1);
});

void startServer();
