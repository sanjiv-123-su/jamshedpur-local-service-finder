import mongoose, { Document, Schema } from 'mongoose';

export interface ICategory {
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICategoryDocument extends ICategory, Document {
  _id: mongoose.Types.ObjectId;
}

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
}

const categorySchema = new Schema<ICategoryDocument>(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      unique: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [60, 'Category name cannot exceed 60 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters'],
    },
    icon: {
      type: String,
      trim: true,
      maxlength: [50, 'Icon identifier cannot exceed 50 characters'],
    },
    displayOrder: {
      type: Number,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Display order must be an integer',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

categorySchema.index({ isActive: 1, displayOrder: 1, name: 1 });

export function toCategoryDTO(category: ICategoryDocument): CategoryDTO {
  const dto: CategoryDTO = {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    displayOrder: category.displayOrder,
    isActive: category.isActive,
  };

  if (category.description) dto.description = category.description;
  if (category.icon) dto.icon = category.icon;

  return dto;
}

export const CategoryModel =
  (mongoose.models.Category as mongoose.Model<ICategoryDocument> | undefined) ??
  mongoose.model<ICategoryDocument>('Category', categorySchema, 'categories');
