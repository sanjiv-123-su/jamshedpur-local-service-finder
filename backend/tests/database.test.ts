import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectDatabase,
  getDatabaseStatus,
  pingDatabase,
} from '../src/config/database';
import { runInTransaction } from '../src/utils/transaction';

describe('Database Configuration & Transaction Helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports disconnected database status before connection', () => {
    const status = getDatabaseStatus();

    expect(status).toEqual({
      state: 'disconnected',
      host: null,
      name: null,
      supportsTransactions: false,
    });
  });

  it('pingDatabase returns ok: false when disconnected', async () => {
    const ping = await pingDatabase();

    expect(ping).toEqual({ ok: false, latencyMs: null });
  });

  it('connectDatabase retries transient errors and succeeds', async () => {
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockRejectedValueOnce(new Error('Temporary network timeout'))
      .mockResolvedValueOnce({
        connection: { host: 'cluster.mongodb.net', name: 'jamshedpur_services' },
      } as unknown as typeof mongoose);

    await connectDatabase(2, 1);

    expect(connectSpy).toHaveBeenCalledTimes(2);
  });

  it('connectDatabase fails immediately on authentication errors without retrying', async () => {
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockRejectedValue(new Error('bad auth : authentication failed'));

    await expect(connectDatabase(3, 1)).rejects.toThrow('bad auth');
    expect(connectSpy).toHaveBeenCalledTimes(1);
  });

  it('runInTransaction throws when MongoDB is disconnected', async () => {
    await expect(runInTransaction(async () => 'ok')).rejects.toThrow(
      'Cannot start transaction: MongoDB is not connected.'
    );
  });

  it('runInTransaction executes callback inside session.withTransaction and always ends session', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined);
    const withTransaction = vi.fn(async (cb: () => Promise<void>) => {
      await cb();
    });

    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(mongoose, 'startSession').mockResolvedValue({
      withTransaction,
      endSession,
    } as unknown as mongoose.ClientSession);

    const output = await runInTransaction(async (session) => {
      expect(session).toBeDefined();
      return 'booking-created';
    });

    expect(output).toBe('booking-created');
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('runInTransaction ends session even when the operation throws', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined);
    const withTransaction = vi.fn(async (cb: () => Promise<void>) => {
      await cb();
    });

    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(mongoose, 'startSession').mockResolvedValue({
      withTransaction,
      endSession,
    } as unknown as mongoose.ClientSession);

    await expect(
      runInTransaction(async () => {
        throw new Error('Conflict detected');
      })
    ).rejects.toThrow('Conflict detected');

    expect(endSession).toHaveBeenCalledTimes(1);
  });
});
