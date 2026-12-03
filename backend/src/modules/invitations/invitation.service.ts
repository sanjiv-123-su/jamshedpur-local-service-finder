import mongoose from 'mongoose';
import type { PaginationMeta } from '../../types/api';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/appError';
import { logger } from '../../utils/logger';
import { findEligibleProvidersForCriteria } from '../matching/matching.service';
import {
  type IServiceRequestDocument,
  type ProviderPreviewServiceRequestDTO,
  ServiceRequestModel,
  toProviderPreviewServiceRequestDTO,
} from '../serviceRequests/serviceRequest.model';
import {
  type IInvitationDocument,
  type InvitationStatus,
  InvitationModel,
} from './invitation.model';
import type {
  ListInvitationsQuery,
  RespondInvitationInput,
} from './invitation.validator';

export interface ProviderInvitationDTO {
  id: string;
  requestId: string;
  providerId: string;
  status: InvitationStatus;
  respondedAt?: Date;
  declineReason?: string;
  createdAt: Date;
  request?: ProviderPreviewServiceRequestDTO;
}

export interface InvitationListResult {
  invitations: ProviderInvitationDTO[];
  meta: PaginationMeta;
}

const ACTIVE_REQUEST_STATUSES = ['open', 'quoted'] as const;

function toProviderInvitationDTO(
  invitation: IInvitationDocument,
  requestDoc?: IServiceRequestDocument | null
): ProviderInvitationDTO {
  const dto: ProviderInvitationDTO = {
    id: invitation._id.toString(),
    requestId:
      requestDoc?._id.toString() ?? invitation.requestId.toString(),
    providerId: invitation.providerId.toString(),
    status: invitation.status,
    createdAt: invitation.createdAt,
  };

  if (invitation.respondedAt) dto.respondedAt = invitation.respondedAt;
  if (invitation.declineReason) dto.declineReason = invitation.declineReason;
  if (requestDoc) {
    dto.request = toProviderPreviewServiceRequestDTO(requestDoc);
  }

  return dto;
}

/**
 * Matches all eligible providers and creates idempotent invitations (Rules 5 & 8).
 */
export async function dispatchInvitationsForRequest(
  requestDoc: IServiceRequestDocument
): Promise<number> {
  const providers = await findEligibleProvidersForCriteria({
    categoryId: requestDoc.categoryId,
    area: requestDoc.area,
    excludeUserId: requestDoc.customerId,
  });

  if (providers.length === 0) {
    return 0;
  }

  const bulkOps = providers.map((provider) => ({
    updateOne: {
      filter: {
        requestId: requestDoc._id,
        providerId: provider._id,
      },
      update: {
        $setOnInsert: {
          requestId: requestDoc._id,
          providerId: provider._id,
          providerUserId: provider.userId,
          status: 'pending',
        },
      },
      upsert: true,
    },
  }));

  const result = await InvitationModel.bulkWrite(bulkOps, { ordered: false });

  logger.info('Service request invitations dispatched', {
    requestId: requestDoc._id.toString(),
    matchedCount: providers.length,
    invitedCount: result.upsertedCount,
  });

  return result.upsertedCount;
}

export async function listProviderInvitations(
  providerUserId: string,
  query: ListInvitationsQuery
): Promise<InvitationListResult> {
  const filter: Record<string, unknown> = {
    providerUserId: new mongoose.Types.ObjectId(providerUserId),
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    InvitationModel.find(filter)
      .populate('requestId')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    InvitationModel.countDocuments(filter),
  ]);

  const invitations = docs.map((doc) => {
    const populatedRequest =
      doc.requestId && typeof doc.requestId === 'object' && 'fullAddress' in doc.requestId
        ? (doc.requestId as unknown as IServiceRequestDocument)
        : null;
    return toProviderInvitationDTO(doc, populatedRequest);
  });

  return {
    invitations,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function respondToInvitation(
  invitationId: string,
  providerUserId: string,
  input: RespondInvitationInput
): Promise<ProviderInvitationDTO> {
  const invitation = await InvitationModel.findById(invitationId);
  if (!invitation) {
    throw new NotFoundError('Invitation not found', 'INVITATION_NOT_FOUND');
  }

  if (invitation.providerUserId.toString() !== providerUserId) {
    throw new ForbiddenError(
      'You do not have permission to respond to this invitation',
      'FORBIDDEN'
    );
  }

  if (invitation.status !== 'pending') {
    throw new ConflictError(
      `Invitation has already been ${invitation.status}`,
      undefined,
      'INVITATION_ALREADY_RESPONDED'
    );
  }

  const requestDoc = await ServiceRequestModel.findById(invitation.requestId);
  if (
    !requestDoc ||
    !ACTIVE_REQUEST_STATUSES.includes(
      requestDoc.status as (typeof ACTIVE_REQUEST_STATUSES)[number]
    )
  ) {
    throw new ConflictError(
      'This service request is no longer open for responses',
      undefined,
      'REQUEST_NO_LONGER_OPEN'
    );
  }

  invitation.status = input.action === 'accept' ? 'accepted' : 'declined';
  invitation.respondedAt = new Date();
  if (input.action === 'decline' && input.reason) {
    invitation.declineReason = input.reason;
  }

  await invitation.save();

  logger.info('Provider responded to invitation', {
    invitationId: invitation._id.toString(),
    requestId: requestDoc._id.toString(),
    action: input.action,
  });

  return toProviderInvitationDTO(invitation, requestDoc);
}

export async function closePendingInvitationsForRequest(
  requestId: mongoose.Types.ObjectId,
  session?: mongoose.ClientSession
): Promise<void> {
  await InvitationModel.updateMany(
    { requestId, status: 'pending' },
    { status: 'closed' },
    session ? { session } : undefined
  );
}
