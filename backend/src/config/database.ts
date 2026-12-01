import mongoose from 'mongoose';
import { env } from './env';

const READY_STATE_MAP: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;
let transactionsSupported = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) return;

  mongoose.connection.on('error', (error: Error) => {
    console.error('❌ MongoDB runtime connection error:', error.message);
  });

  mongoose.connection.on('disconnected', () => {
    transactionsSupported = false;
    console.warn('⚠️ MongoDB disconnected.');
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

export async function connectDatabase(): Promise<void> {
  registerConnectionListeners();
  mongoose.set('strictQuery', true);

  const connection = await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });

  transactionsSupported = await checkTransactionSupport();

  console.log(
    `🍃 MongoDB connected: ${connection.connection.host}/${connection.connection.name}`
  );

  if (transactionsSupported) {
    console.log('✅ MongoDB replica set detected: transactions are supported.');
  } else {
    console.warn(
      '⚠️ Standalone MongoDB detected: multi-document transactions require a replica set (MongoDB Atlas provides this by default).'
    );
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    transactionsSupported = false;
    console.log('✅ MongoDB connection closed cleanly.');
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
