import mongoose from 'mongoose';
import type { PaginationMeta } from '../../types/api';
import { ConflictError, NotFoundError } from '../../utils/appError';
import { logger } from '../../utils/logger';
import { PILOT_AREAS } from '../../validators/common.validator';
import { assertActiveCategoriesExist } from '../categories/category.service';
import { UserModel, type PilotArea } from '../users/user.model';
import {
  type IProviderDocument,
  type OwnProviderDTO,
  ProviderModel,
  type PublicProviderDTO,
  toOwnProviderDTO,
  toPublicProviderDTO,
} from './provider.model';
import type {
  CreateProviderProfileInput,
  ListProvidersQuery,
  UpdateProviderProfileInput,
} from './provider.validator';

export interface ProviderListResult {
  providers: PublicProviderDTO[];
  meta: PaginationMeta;
}

async function getEligibleUserIds(): Promise<mongoose.Types.ObjectId[]> {
  const users = await UserModel.find({
    role: 'provider',
    accountStatus: 'active',
    isPhoneVerified: true,
  })
    .select('_id')
    .lean();

  return users.map((u) => u._id);
}

export async function createProviderProfile(
  userId: string,
  input: CreateProviderProfileInput
): Promise<OwnProviderDTO> {
  const existing = await ProviderModel.findOne({ userId })
    .select('_id')
    .lean();

  if (existing) {
    throw new ConflictError(
      'Provider profile already exists for this account',
      undefined,
      'PROVIDER_PROFILE_EXISTS'
    );
  }

  const categoryObjectIds = await assertActiveCategoriesExist(input.categories);

  const provider = await ProviderModel.create({
    userId: new mongoose.Types.ObjectId(userId),
    displayName: input.displayName,
    bio: input.bio,
    categories: categoryObjectIds,
    serviceAreas: input.serviceAreas,
    experienceYears: input.experienceYears,
    baseVisitChargePaise: input.baseVisitChargePaise,
    isAvailable: input.isAvailable,
    approvalStatus: 'pending',
  });

  logger.info('Provider profile created', {
    providerId: provider._id.toString(),
    userId,
  });

  return toOwnProviderDTO(provider);
}

export async function getOwnProviderProfile(userId: string): Promise<OwnProviderDTO> {
  const provider = await ProviderModel.findOne({ userId });
  if (!provider) {
    throw new NotFoundError('Provider profile not found', 'PROVIDER_PROFILE_NOT_FOUND');
  }

  return toOwnProviderDTO(provider);
}

export async function updateOwnProviderProfile(
  userId: string,
  input: UpdateProviderProfileInput
): Promise<OwnProviderDTO> {
  const provider = await ProviderModel.findOne({ userId });
  if (!provider) {
    throw new NotFoundError('Provider profile not found', 'PROVIDER_PROFILE_NOT_FOUND');
  }

  if (input.displayName !== undefined) provider.displayName = input.displayName;
  if (input.bio !== undefined) provider.bio = input.bio;
  if (input.categories !== undefined) {
    provider.categories = await assertActiveCategoriesExist(input.categories);
  }
  if (input.serviceAreas !== undefined) provider.serviceAreas = input.serviceAreas;
  if (input.experienceYears !== undefined) {
    provider.experienceYears = input.experienceYears;
  }
  if (input.baseVisitChargePaise !== undefined) {
    provider.baseVisitChargePaise = input.baseVisitChargePaise;
  }
  if (input.isAvailable !== undefined) provider.isAvailable = input.isAvailable;

  await provider.save();

  logger.info('Provider profile updated', {
    providerId: provider._id.toString(),
    userId,
  });

  return toOwnProviderDTO(provider);
}

export async function setProviderAvailability(
  userId: string,
  isAvailable: boolean
): Promise<OwnProviderDTO> {
  return updateOwnProviderProfile(userId, { isAvailable });
}

export async function listApprovedProviders(
  query: ListProvidersQuery
): Promise<ProviderListResult> {
  const eligibleUserIds = await getEligibleUserIds();

  if (eligibleUserIds.length === 0) {
    return {
      providers: [],
      meta: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
    };
  }

  const filter: Record<string, unknown> = {
    userId: { $in: eligibleUserIds },
    approvalStatus: 'approved',
  };

  if (query.categoryId) {
    filter.categories = new mongoose.Types.ObjectId(query.categoryId);
  }
  if (query.area) {
    filter.serviceAreas = query.area;
  }
  if (query.availableOnly !== undefined) {
    filter.isAvailable = query.availableOnly;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    ProviderModel.find(filter)
      .sort({ ratingAverage: -1, completedBookingsCount: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    ProviderModel.countDocuments(filter),
  ]);

  return {
    providers: docs.map((doc: IProviderDocument) => toPublicProviderDTO(doc)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function getPublicProviderById(
  providerId: string
): Promise<PublicProviderDTO> {
  const provider = await ProviderModel.findOne({
    _id: providerId,
    approvalStatus: 'approved',
  });

  if (!provider) {
    throw new NotFoundError('Service provider not found', 'PROVIDER_NOT_FOUND');
  }

  const owner = await UserModel.findOne({
    _id: provider.userId,
    role: 'provider',
    accountStatus: 'active',
    isPhoneVerified: true,
  })
    .select('_id')
    .lean();

  if (!owner) {
    throw new NotFoundError('Service provider not found', 'PROVIDER_NOT_FOUND');
  }

  return toPublicProviderDTO(provider);
}

export async function getActiveServiceAreas(): Promise<PilotArea[]> {
  const eligibleUserIds = await getEligibleUserIds();
  if (eligibleUserIds.length === 0) {
    return [];
  }

  const areas = await ProviderModel.distinct('serviceAreas', {
    userId: { $in: eligibleUserIds },
    approvalStatus: 'approved',
    isAvailable: true,
  });

  return PILOT_AREAS.filter((area) => areas.includes(area));
}
