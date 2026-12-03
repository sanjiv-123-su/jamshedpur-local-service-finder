import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { UnauthorizedError } from '../../utils/appError';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  listProviderQuotations,
  listQuotationsForRequest,
  submitQuotation,
  withdrawQuotation,
} from './quotation.service';
import type {
  ListQuotationsQuery,
  SubmitQuotationInput,
} from './quotation.validator';

export const submitQuotationHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const input = req.body as SubmitQuotationInput;
    const quotation = await submitQuotation(req.user.id, input);

    sendSuccess(res, {
      statusCode: 201,
      message: 'Quotation submitted successfully',
      data: { quotation },
    });
  }
);

export const getMyQuotationsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const query = req.query as unknown as ListQuotationsQuery;
    const { quotations, meta } = await listProviderQuotations(req.user.id, query);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Quotations retrieved successfully',
      data: { quotations },
      meta,
    });
  }
);

export const getRequestQuotationsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { requestId } = req.params as { requestId: string };
    const quotations = await listQuotationsForRequest(requestId, req.user);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Request quotations retrieved successfully',
      data: { quotations },
    });
  }
);

export const withdrawQuotationHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params as { id: string };
    const quotation = await withdrawQuotation(id, req.user.id);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Quotation withdrawn successfully',
      data: { quotation },
    });
  }
);
