import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  createProviderProfile,
  getActiveServiceAreas,
  getOwnProviderProfile,
  getPublicProviderById,
  listApprovedProviders,
  setProviderAvailability,
  updateOwnProviderProfile,
} from './provider.service';
import type {
  CreateProviderProfileInput,
  ListProvidersQuery,
  UpdateAvailabilityInput,
  UpdateProviderProfileInput,
} from './provider.validator';

export const createProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as CreateProviderProfileInput;
    const provider = await createProviderProfile(req.user.id, input);

    sendSuccess(res, {
      statusCode: 201,
      message: 'Provider profile created successfully and awaiting admin approval',
      data: { provider },
    });
  }
);

export const getMyProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const provider = await getOwnProviderProfile(req.user.id);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Provider profile retrieved',
      data: { provider },
    });
  }
);

export const updateMyProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as UpdateProviderProfileInput;
    const provider = await updateOwnProviderProfile(req.user.id, input);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Provider profile updated successfully',
      data: { provider },
    });
  }
);

export const updateAvailability = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { isAvailable } = req.body as UpdateAvailabilityInput;
    const provider = await setProviderAvailability(req.user.id, isAvailable);

    sendSuccess(res, {
      statusCode: 200,
      message: `Provider marked as ${isAvailable ? 'available' : 'unavailable'}`,
      data: { provider },
    });
  }
);

export const listProviders = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListProvidersQuery;
    const { providers, meta } = await listApprovedProviders(query);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Providers retrieved successfully',
      data: { providers },
      meta,
    });
  }
);

export const getProviderById = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params as { id: string };
    const provider = await getPublicProviderById(id);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Provider details retrieved',
      data: { provider },
    });
  }
);

export const listActiveAreas = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const areas = await getActiveServiceAreas();

    sendSuccess(res, {
      statusCode: 200,
      message: 'Active service areas retrieved',
      data: { areas },
    });
  }
);
