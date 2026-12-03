import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import { getMatchingProvidersForRequest } from './matching.service';

export const getMatchingProvidersHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params as { id: string };
    const result = await getMatchingProvidersForRequest(id, req.user);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Matching providers retrieved successfully',
      data: result,
    });
  }
);
