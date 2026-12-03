import mongoose, { ClientSession } from 'mongoose';

/**
 * Executes a database operation inside a MongoDB multi-document transaction.
 * Automatically retries transient transaction conflicts and always closes the session.
 */
export async function runInTransaction<T>(
  operation: (session: ClientSession) => Promise<T>
): Promise<T> {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('Cannot start transaction: MongoDB is not connected.');
  }

  const session = await mongoose.startSession();
  let result!: T;

  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
