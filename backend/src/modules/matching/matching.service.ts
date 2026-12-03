import mongoose from 'mongoose';
import { assertOwnershipOrAdmin } from '../../middleware/authorize';
import type { AuthenticatedUser } from '../../types/express';
import { NotFoundError } from '../../utils/appError';
import {
  type IProviderDocument,
  ProviderModel,
  type PublicProviderDTO,
  toPublicProviderDTO,
} from '../providers/provider.model';
import { ServiceRequestModel } from '../serviceRequests/serviceRequest.model';
import { type PilotArea, UserModel } from '../users/user.model';

export interface MatchingCriteria {
  categoryId: mongoose.Types.ObjectId | string;
  area: PilotArea;
  excludeUserId?: mongoose.Types.ObjectId | string;
}

export interface MatchingPreviewResult {
  requestId: string;
  area: PilotArea;
  categoryId: string;
  totalMatches: number;
  providers: PublicProviderDTO[];
}

/**
 * Finds all eligible providers matching a category & area (Business Rules 3, 4 & 5):
 * active user, phone OTP verified, admin approved, and currently available.
 */
export async function findEligibleProvidersForCriteria(
  criteria: MatchingCriteria
): Promise<IProviderDocument[]> {
  const userFilter: Record<string, unknown> = {
    role: 'provider',
    accountStatus: 'active',
    isPhoneVerified: true,
  };

  if (criteria.excludeUserId) {
    userFilter._id = { $ne: new mongoose.Types.ObjectId(criteria.excludeUserId) };
  }

  const eligibleUsers = await UserModel.find(userFilter).select('_id').lean();
  if (eligibleUsers.length === 0) {
    return [];
  }

  const eligibleUserIds = eligibleUsers.map((u) => u._id);

  return ProviderModel.find({
    userId: { $in: eligibleUserIds },
    approvalStatus: 'approved',
    isAvailable: true,
    categories: new mongoose.Types.ObjectId(criteria.categoryId),
    serviceAreas: criteria.area,
  }).sort({ ratingAverage: -1, completedBookingsCount: -1 });
}

export async function getMatchingProvidersForRequest(
  requestId: string,
  user: AuthenticatedUser
): Promise<MatchingPreviewResult> {
  const requestDoc = await ServiceRequestModel.findById(requestId);
  if (!requestDoc) {
    throw new NotFoundError('Service request not found', 'SERVICE_REQUEST_NOT_FOUND');
  }

  assertOwnershipOrAdmin(user, requestDoc.customerId.toString());

  const providers = await findEligibleProvidersForCriteria({
    categoryId: requestDoc.categoryId,
    area: requestDoc.area,
    excludeUserId: requestDoc.customerId,
  });

  return {
    requestId: requestDoc._id.toString(),
    area: requestDoc.area,
    categoryId: requestDoc.categoryId.toString(),
    totalMatches: providers.length,
    providers: providers.map((p) => toPublicProviderDTO(p)),
  };
}
