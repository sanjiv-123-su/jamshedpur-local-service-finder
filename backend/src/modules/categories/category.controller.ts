import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  createCategory,
  getActiveCategoryById,
  listCategories,
  updateCategory,
} from './category.service';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.validator';

export const getActiveCategories = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const categories = await listCategories(false);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service categories retrieved',
      data: { categories },
    });
  }
);

export const getAllCategoriesAdmin = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const categories = await listCategories(true);

    sendSuccess(res, {
      statusCode: 200,
      message: 'All service categories retrieved',
      data: { categories },
    });
  }
);

export const getCategoryById = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params as { id: string };
    const category = await getActiveCategoryById(id);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service category retrieved',
      data: { category },
    });
  }
);

export const createCategoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const input = req.body as CreateCategoryInput;
    const category = await createCategory(input);

    sendSuccess(res, {
      statusCode: 201,
      message: 'Service category created successfully',
      data: { category },
    });
  }
);

export const updateCategoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params as { id: string };
    const input = req.body as UpdateCategoryInput;
    const category = await updateCategory(id, input);

    sendSuccess(res, {
      statusCode: 200,
      message: 'Service category updated successfully',
      data: { category },
    });
  }
);
