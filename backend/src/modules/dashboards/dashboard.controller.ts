import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getCustomerDashboard,
  getProviderDashboard,
} from './dashboard.service';

export const getCustomerDashboardHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const dashboard = await getCustomerDashboard(req.user!);

    return sendSuccess(res, {
      message: 'Customer dashboard fetched successfully',
      data: { dashboard },
    });
  }
);

export const getProviderDashboardHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const dashboard = await getProviderDashboard(req.user!);

    return sendSuccess(res, {
      message: 'Provider dashboard fetched successfully',
      data: { dashboard },
    });
  }
);
