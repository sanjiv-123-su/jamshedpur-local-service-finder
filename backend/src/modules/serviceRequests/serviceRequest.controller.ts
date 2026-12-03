import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  cancelServiceRequest,
  createServiceRequest,
  getServiceRequestByIdForUser,
  listCustomerServiceRequests,
} from './serviceRequest.service';
import type {
  CancelServiceRequestInput,
  CreateServiceRequestInput,
  ListMyRequestsQuery,
} from './serviceRequest.validator';

export const createRequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as CreateServiceRequestInput;
    const serviceRequest = await createServiceRequest(req.user.id, input);

    sendSuccess(res, {
      statusCode: 201,
      message: 'Service request created successfully',
      data: { serviceRequest },
    });
  }
);

export const getMyRequestsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const query = req.query as unknown as ListMyRequestsQuery;
    const { requests, meta } = await listCustomerServiceRequests(req.user.id, query);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service requests retrieved successfully',
      data: { requests },
      meta,
    });
  }
);

export const getRequestByIdHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params as { id: string };
    const serviceRequest = await getServiceRequestByIdForUser(id, req.user);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service request retrieved successfully',
      data: { serviceRequest },
    });
  }
);

export const cancelRequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params as { id: string };
    const input = (req.body ?? {}) as CancelServiceRequestInput;
    const serviceRequest = await cancelServiceRequest(id, req.user, input);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service request cancelled successfully',
      data: { serviceRequest },
    });
  }
);
