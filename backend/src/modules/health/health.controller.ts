import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { getLivenessHealth, getReadinessHealth } from './health.service';

export function getHealthStatus(_req: Request, res: Response): void {
  res.status(200).json(getLivenessHealth());
}

export const getReadinessStatus = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const { ready, payload } = await getReadinessHealth();
    res.status(ready ? 200 : 503).json(payload);
  }
);
