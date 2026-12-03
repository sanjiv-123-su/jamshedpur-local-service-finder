import mongoose from 'mongoose';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../utils/appError';
import { logger } from '../../utils/logger';
import {
  type CategoryDTO,
  CategoryModel,
  type ICategoryDocument,
  toCategoryDTO,
} from './category.model';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.validator';

export const INITIAL_PILOT_CATEGORIES = [
  {
    name: 'Electrician',
    slug: 'electrician',
    description: 'Home wiring, MCB/switchboard repair, fan and inverter installation.',
    icon: 'zap',
    displayOrder: 1,
    isActive: true,
  },
  {
    name: 'Plumber',
    slug: 'plumber',
    description: 'Pipe leakages, tap fittings, bathroom fixtures, and water tank work.',
    icon: 'droplet',
    displayOrder: 2,
    isActive: true,
  },
  {
    name: 'Bike Mechanic',
    slug: 'bike-mechanic',
    description: 'Two-wheeler servicing, breakdown repairs, and engine tuning.',
    icon: 'bike',
    displayOrder: 3,
    isActive: true,
  },
] as const;

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function seedInitialCategories(): Promise<void> {
  await Promise.all(
    INITIAL_PILOT_CATEGORIES.map((category) =>
      CategoryModel.updateOne(
        { slug: category.slug },
        { $setOnInsert: category },
        { upsert: true }
      )
    )
  );
  logger.info('Initial pilot categories ensured', {
    count: INITIAL_PILOT_CATEGORIES.length,
  });
}

export async function assertActiveCategoriesExist(
  categoryIds: string[]
): Promise<mongoose.Types.ObjectId[]> {
  const objectIds = categoryIds.map((id) => new mongoose.Types.ObjectId(id));
  const activeCount = await CategoryModel.countDocuments({
    _id: { $in: objectIds },
    isActive: true,
  });

  if (activeCount !== objectIds.length) {
    throw new BadRequestError(
      'One or more selected service categories are invalid or inactive',
      undefined,
      'INVALID_CATEGORIES'
    );
  }

  return objectIds;
}

export async function listCategories(includeInactive = false): Promise<CategoryDTO[]> {
  const filter = includeInactive ? {} : { isActive: true };
  const docs = await CategoryModel.find(filter).sort({ displayOrder: 1, name: 1 });
  return docs.map((doc: ICategoryDocument) => toCategoryDTO(doc));
}

export async function getActiveCategoryById(categoryId: string): Promise<CategoryDTO> {
  const category = await CategoryModel.findOne({ _id: categoryId, isActive: true });
  if (!category) {
    throw new NotFoundError('Service category not found', 'CATEGORY_NOT_FOUND');
  }
  return toCategoryDTO(category);
}

export async function createCategory(input: CreateCategoryInput): Promise<CategoryDTO> {
  const slug = input.slug ?? slugifyCategoryName(input.name);

  const existing = await CategoryModel.findOne({
    $or: [{ name: input.name }, { slug }],
  })
    .select('_id')
    .lean();

  if (existing) {
    throw new ConflictError(
      'A category with this name or slug already exists',
      undefined,
      'DUPLICATE_CATEGORY'
    );
  }

  const category = await CategoryModel.create({
    name: input.name,
    slug,
    description: input.description,
    icon: input.icon,
    displayOrder: input.displayOrder,
    isActive: input.isActive,
  });

  logger.info('Service category created', {
    categoryId: category._id.toString(),
    slug: category.slug,
  });

  return toCategoryDTO(category);
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput
): Promise<CategoryDTO> {
  const category = await CategoryModel.findById(categoryId);
  if (!category) {
    throw new NotFoundError('Service category not found', 'CATEGORY_NOT_FOUND');
  }

  const nextName = input.name ?? category.name;
  const nextSlug = input.slug ?? category.slug;

  if (input.name !== undefined || input.slug !== undefined) {
    const conflict = await CategoryModel.findOne({
      _id: { $ne: category._id },
      $or: [{ name: nextName }, { slug: nextSlug }],
    })
      .select('_id')
      .lean();

    if (conflict) {
      throw new ConflictError(
        'Another category already uses this name or slug',
        undefined,
        'DUPLICATE_CATEGORY'
      );
    }
  }

  if (input.name !== undefined) category.name = input.name;
  if (input.slug !== undefined) category.slug = input.slug;
  if (input.description !== undefined) category.description = input.description;
  if (input.icon !== undefined) category.icon = input.icon;
  if (input.displayOrder !== undefined) category.displayOrder = input.displayOrder;
  if (input.isActive !== undefined) category.isActive = input.isActive;

  await category.save();

  logger.info('Service category updated', {
    categoryId: category._id.toString(),
    isActive: category.isActive,
  });

  return toCategoryDTO(category);
}
