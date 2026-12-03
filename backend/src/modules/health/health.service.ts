import { getDatabaseStatus, pingDatabase } from '../../config/database';
import { env } from '../../config/env';

function getMemoryUsageMb() {
  const { rss, heapUsed } = process.memoryUsage();
  return {
    rss: Number((rss / 1024 / 1024).toFixed(2)),
    heapUsed: Number((heapUsed / 1024 / 1024).toFixed(2)),
  };
}

export function getLivenessHealth() {
  return {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: Number(process.uptime().toFixed(2)),
    environment: env.NODE_ENV,
    memoryUsageMb: getMemoryUsageMb(),
    database: getDatabaseStatus(),
  };
}

export async function getReadinessHealth() {
  const dbStatus = getDatabaseStatus();
  const ping = await pingDatabase();
  const ready = dbStatus.state === 'connected' && ping.ok;

  return {
    ready,
    payload: {
      status: ready ? 'ready' : 'unavailable',
      timestamp: new Date().toISOString(),
      uptime: Number(process.uptime().toFixed(2)),
      environment: env.NODE_ENV,
      database: {
        ...dbStatus,
        latencyMs: ping.latencyMs,
      },
    },
  };
}
