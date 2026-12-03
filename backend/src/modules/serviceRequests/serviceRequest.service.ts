import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import { ConflictError, NotFoundError } from '../../utils/appError';
import { logger } from '../../utils/logger';
import { assertActiveCategoriesExist } from '../categories/category.service';
import {
  closePendingInvitationsForRequest,
  dispatchInvitationsForRequest,
} from '../invitations/invitation.service';
import { closePendingQuotationsForRequest } from '../quotations/quotation.service';
import {
  type CustomerServiceRequestDTO,
  type IServiceRequestDocument,
  ServiceRequestModel,
  toCustomerServiceRequestDTO,
} from './serviceRequest.model';
import type {
  CancelServiceRequestInput,
  CreateServiceRequestInput,
  ListMyRequestsQuery,
} from './serviceRequest.validator';

export interface ServiceRequestListResult {
  requests: CustomerServiceRequestDTO[];
  meta: PaginationMeta;
}

const CANCELLABLE_REQUEST_STATUSES = ['open', 'quoted'] as const;

export interface CreatedServiceRequestDTO extends CustomerServiceRequestDTO {
  invitedProvidersCount: number;
}

export async function createServiceRequest(
  customerId: string,
  input: CreateServiceRequestInput
): Promise<CreatedServiceRequestDTO> {
  const [categoryObjectId] = await assertActiveCategoriesExist([input.categoryId]);

  const requestDoc = await ServiceRequestModel.create({
    customerId: new mongoose.Types.ObjectId(customerId),
    categoryId: categoryObjectId,
    area: input.area,
    title: input.title,
    description: input.description,
    preferredTimeSlot: input.preferredTimeSlot,
    budgetPaise: input.budgetPaise,
    landmark: input.landmark,
    fullAddress: input.fullAddress,
    status: 'open',
  });

  const invitedProvidersCount = await dispatchInvitationsForRequest(requestDoc);

  logger.info('Service request created', {
    requestId: requestDoc._id.toString(),
    customerId,
    categoryId: input.categoryId,
    area: input.area,
    invitedProvidersCount,
  });

  return {
    ...toCustomerServiceRequestDTO(requestDoc),
    invitedProvidersCount,
  };
}

export async function listCustomerServiceRequests(
  customerId: string,
  query: ListMyRequestsQuery
): Promise<ServiceRequestListResult> {
  const filter: Record<string, unknown> = {
    customerId: new mongoose.Types.ObjectId(customerId),
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    ServiceRequestModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    ServiceRequestModel.countDocuments(filter),
  ]);

  return {
    requests: docs.map((doc: IServiceRequestDocument) =>
      toCustomerServiceRequestDTO(doc)
    ),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getServiceRequestByIdForUser(
  requestId: string,
  user: AuthenticatedUser
): Promise<CustomerServiceRequestDTO> {
  const requestDoc = await ServiceRequestModel.findById(requestId);
  if (!requestDoc) {
    throw new NotFoundError('Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  assertOwnershipOrAdmin(user, requestDoc.customerId.toString());

  return toCustomerServiceRequestDTO(requestDoc);
}

export async function cancelServiceRequest(
  requestId: string,
  user: AuthenticatedUser,
  input: CancelServiceRequestInput
): Promise<CustomerServiceRequestDTO> {
  const requestDoc = await ServiceRequestModel.findById(requestId);
  if (!requestDoc) {
    throw new NotFoundError('Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  assertOwnershipOrAdmin(user, requestDoc.customerId.toString());

  if (
    !CANCELLABLE_REQUEST_STATUSES.includes(
      requestDoc.status as (typeof CANCELLABLE_REQUEST_STATUSES)[number]
    )
  ) {
    throw new ConflictError(
      `Cannot cancel a service request with status '${requestDoc.status}'`,
      undefined,
      'REQUEST_NOT_CANCELLABLE'
    );
  }

  requestDoc.status = 'cancelled';
  requestDoc.cancelledAt = new Date();
  if (input.reason) {
    requestDoc.cancellationReason = input.reason;
  }

  await requestDoc.save();
  await closePendingInvitationsForRequest(requestDoc._id);
  await closePendingQuotationsForRequest(requestDoc._id);

  logger.info('Service request cancelled', {
    requestId: requestDoc._id.toString(),
    cancelledBy: user.id,
  });

  return toCustomerServiceRequestDTO(requestDoc);
}
