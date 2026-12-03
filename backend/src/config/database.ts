import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

const READY_STATE_MAP: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const DEFAULT_MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1000;

let listenersRegistered = false;
let transactionsSupported = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) return;

  mongoose.connection.on('error', (error: Error) => {
    logger.error('MongoDB runtime connection error', { error: error.message });
  });

  mongoose.connection.on('disconnected', () => {
    transactionsSupported = false;
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    void checkTransactionSupport().then((supported) => {
      transactionsSupported = supported;
      logger.info('MongoDB reconnected', { supportsTransactions: supported });
    });
  });

  listenersRegistered = true;
}

async function checkTransactionSupport(): Promise<boolean> {
  const db = mongoose.connection.db;
  if (!db) return false;

  try {
    const hello = await db.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

function isAuthError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes('bad auth') ||
    message.includes('authentication failed') ||
    message.includes('auth failed')
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connectDatabase(
  maxRetries = DEFAULT_MAX_RETRIES,
  retryDelayMs = RETRY_BASE_DELAY_MS
): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  registerConnectionListeners();
  mongoose.set('strictQuery', true);

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const connection = await mongoose.connect(env.MONGODB_URI, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });

      transactionsSupported = await checkTransactionSupport();

      logger.info('MongoDB connected', {
        host: connection.connection.host,
        database: connection.connection.name,
        supportsTransactions: transactionsSupported,
      });

      if (!transactionsSupported) {
        logger.warn(
          'Standalone MongoDB detected: multi-document transactions require a replica set'
        );
      }

      return;
    } catch (error) {
      lastError = error;

      // Do not retry bad credentials; fail immediately so developer fixes .env
      if (isAuthError(error) || attempt === maxRetries) {
        break;
      }

      const waitMs = retryDelayMs * attempt;
      logger.warn('MongoDB connection attempt failed; retrying', {
        attempt,
        maxRetries,
        waitMs,
      });
      await delay(waitMs);
    }
  }

  throw lastError;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    transactionsSupported = false;
    logger.info('MongoDB connection closed cleanly');
  }
}

export async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number | null }> {
  const db = mongoose.connection.db;
  if (mongoose.connection.readyState !== 1 || !db) {
    return { ok: false, latencyMs: null };
  }

  const start = Date.now();
  try {
    await db.admin().ping();
    return { ok: true, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: null };
  }
}

export function getDatabaseStatus() {
  return {
    state: READY_STATE_MAP[mongoose.connection.readyState] ?? 'unknown',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
    supportsTransactions: transactionsSupported,
  };
}
