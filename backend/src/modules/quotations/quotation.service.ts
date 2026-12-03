import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { PaginationMeta } from '../../types/api';
import type { AuthenticatedUser } from '../../types/express';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/appError';
import { logger } from '../../utils/logger';
import { InvitationModel } from '../invitations/invitation.model';
import { type IProviderDocument, ProviderModel } from '../providers/provider.model';
import { ServiceRequestModel } from '../serviceRequests/serviceRequest.model';
import {
  type IQuotationDocument,
  type QuotationStatus,
  QuotationModel,
} from './quotation.model';
import type {
  ListQuotationsQuery,
  SubmitQuotationInput,
} from './quotation.validator';

export interface ProviderSummaryForQuote {
  id: string;
  displayName: string;
  experienceYears: number;
  ratingAverage: number;
  totalReviews: number;
  completedBookingsCount: number;
}

export interface QuotationDTO {
  id: string;
  requestId: string;
  invitationId: string;
  providerId: string;
  quotedAmountPaise: number;
  estimatedDurationMinutes: number;
  notes?: string;
  status: QuotationStatus;
  withdrawnAt?: Date;
  createdAt: Date;
  provider?: ProviderSummaryForQuote;
}

export interface QuotationListResult {
  quotations: QuotationDTO[];
  meta: PaginationMeta;
}

const QUOTABLE_REQUEST_STATUSES = ['open', 'quoted'] as const;

function toQuotationDTO(
  doc: IQuotationDocument,
  providerDoc?: Partial<IProviderDocument> | null
): QuotationDTO {
  const dto: QuotationDTO = {
    id: doc._id.toString(),
    requestId: doc.requestId.toString(),
    invitationId: doc.invitationId.toString(),
    providerId:
      providerDoc?._id?.toString() ?? doc.providerId.toString(),
    quotedAmountPaise: doc.quotedAmountPaise,
    estimatedDurationMinutes: doc.estimatedDurationMinutes,
    status: doc.status,
    createdAt: doc.createdAt,
  };

  if (doc.notes) dto.notes = doc.notes;
  if (doc.withdrawnAt) dto.withdrawnAt = doc.withdrawnAt;

  if (providerDoc && providerDoc._id && providerDoc.displayName) {
    dto.provider = {
      id: providerDoc._id.toString(),
      displayName: providerDoc.displayName,
      experienceYears: providerDoc.experienceYears ?? 0,
      ratingAverage: providerDoc.ratingAverage ?? 0,
      totalReviews: providerDoc.totalReviews ?? 0,
      completedBookingsCount: providerDoc.completedBookingsCount ?? 0,
    };
  }

  return dto;
}

export async function submitQuotation(
  providerUserId: string,
  input: SubmitQuotationInput
): Promise<QuotationDTO> {
  const provider = await ProviderModel.findOne({
    userId: new mongoose.Types.ObjectId(providerUserId),
  });

  if (!provider) {
    throw new NotFoundError('Provider profile not found', 'PROVIDER_PROFILE_NOT_FOUND');
  }

  if (provider.approvalStatus !== 'approved') {
    throw new ForbiddenError(
      'Your provider profile must be approved by an admin before submitting quotations',
      'PROVIDER_NOT_APPROVED'
    );
  }

  const requestDoc = await ServiceRequestModel.findById(input.requestId);
  if (!requestDoc) {
    throw new NotFoundError('Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  if (
    !QUOTABLE_REQUEST_STATUSES.includes(
      requestDoc.status as (typeof QUOTABLE_REQUEST_STATUSES)[number]
    )
  ) {
    throw new ConflictError(
      'This service request is no longer accepting quotations',
      undefined,
      'REQUEST_NO_LONGER_OPEN'
    );
  }

  const invitation = await InvitationModel.findOne({
    requestId: requestDoc._id,
    providerId: provider._id,
  });

  if (!invitation || !['pending', 'accepted'].includes(invitation.status)) {
    throw new ForbiddenError(
      'You do not have an active invitation for this service request',
      'NO_ACTIVE_INVITATION'
    );
  }

  const existingQuote = await QuotationModel.findOne({
    requestId: requestDoc._id,
    providerId: provider._id,
  })
    .select('_id')
    .lean();

  if (existingQuote) {
    throw new ConflictError(
      'You have already submitted a quotation for this service request',
      undefined,
      'DUPLICATE_QUOTATION'
    );
  }

  const quotation = await QuotationModel.create({
    requestId: requestDoc._id,
    invitationId: invitation._id,
    providerId: provider._id,
    providerUserId: new mongoose.Types.ObjectId(providerUserId),
    quotedAmountPaise: input.quotedAmountPaise,
    estimatedDurationMinutes: input.estimatedDurationMinutes,
    notes: input.notes,
    status: 'pending',
  });

  if (invitation.status === 'pending') {
    invitation.status = 'accepted';
    invitation.respondedAt = new Date();
    await invitation.save();
  }

  if (requestDoc.status === 'open') {
    await ServiceRequestModel.updateOne(
      { _id: requestDoc._id, status: 'open' },
      { status: 'quoted' }
    );
  }

  logger.info('Provider submitted quotation', {
    quotationId: quotation._id.toString(),
    requestId: requestDoc._id.toString(),
    providerId: provider._id.toString(),
    quotedAmountPaise: input.quotedAmountPaise,
  });

  return toQuotationDTO(quotation, provider);
}

export async function listProviderQuotations(
  providerUserId: string,
  query: ListQuotationsQuery
): Promise<QuotationListResult> {
  const filter: Record<string, unknown> = {
    providerUserId: new mongoose.Types.ObjectId(providerUserId),
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    QuotationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    QuotationModel.countDocuments(filter),
  ]);

  return {
    quotations: docs.map((doc) => toQuotationDTO(doc)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function listQuotationsForRequest(
  requestId: string,
  user: AuthenticatedUser
): Promise<QuotationDTO[]> {
  const requestDoc = await ServiceRequestModel.findById(requestId);
  if (!requestDoc) {
    throw new NotFoundError('Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  assertOwnershipOrAdmin(user, requestDoc.customerId.toString());

  const docs = await QuotationModel.find({
    requestId: requestDoc._id,
    status: { $ne: 'withdrawn' },
  })
    .populate(
      'providerId',
      'displayName experienceYears ratingAverage totalReviews completedBookingsCount'
    )
    .sort({ quotedAmountPaise: 1, createdAt: 1 });

  return docs.map((doc) => {
    const populatedProvider =
      doc.providerId &&
      typeof doc.providerId === 'object' &&
      'displayName' in doc.providerId
        ? (doc.providerId as unknown as Partial<IProviderDocument>)
        : null;
    return toQuotationDTO(doc, populatedProvider);
  });
}

export async function withdrawQuotation(
  quotationId: string,
  providerUserId: string
): Promise<QuotationDTO> {
  const quotation = await QuotationModel.findById(quotationId);
  if (!quotation) {
    throw new NotFoundError('Quotation not found', 'QUOTATION_NOT_FOUND');
  }

  if (quotation.providerUserId.toString() !== providerUserId) {
    throw new ForbiddenError(
      'You do not have permission to withdraw this quotation',
      'FORBIDDEN'
    );
  }

  if (quotation.status !== 'pending') {
    throw new ConflictError(
      `Cannot withdraw a quotation with status '${quotation.status}'`,
      undefined,
      'QUOTATION_NOT_WITHDRAWABLE'
    );
  }

  quotation.status = 'withdrawn';
  quotation.withdrawnAt = new Date();
  await quotation.save();

  logger.info('Provider withdrew quotation', {
    quotationId: quotation._id.toString(),
    providerUserId,
  });

  return toQuotationDTO(quotation);
}

export async function closePendingQuotationsForRequest(
  requestId: mongoose.Types.ObjectId,
  excludeQuotationId?: mongoose.Types.ObjectId,
  session?: mongoose.ClientSession
): Promise<void> {
  const filter: Record<string, unknown> = {
    requestId,
    status: 'pending',
  };

  if (excludeQuotationId) {
    filter._id = { $ne: excludeQuotationId };
  }

  await QuotationModel.updateMany(
    filter,
    { status: 'closed' },
    session ? { session } : undefined
  );
}
