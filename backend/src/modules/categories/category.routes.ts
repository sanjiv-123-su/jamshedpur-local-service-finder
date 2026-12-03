import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateRequest } from '../../middleware/validateRequest';
import { idParamSchema } from '../../validators/common.validator';
import {
  createCategoryHandler,
  getActiveCategories,
  getAllCategoriesAdmin,
  getCategoryById,
  updateCategoryHandler,
} from './category.controller';
import {
  createCategorySchema,
  updateCategorySchema,
} from './category.validator';

const categoryRouter = Router();

// Public routes
categoryRouter.get('/', getActiveCategories);

// Admin routes (declared before /:id)
categoryRouter.get('/admin/all', authenticate, authorize('admin'), getAllCategoriesAdmin);
categoryRouter.post(
  '/',
  authenticate,
  authorize('admin'),
  validateRequest({ body: createCategorySchema }),
  createCategoryHandler
);
categoryRouter.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validateRequest({ params: idParamSchema, body: updateCategorySchema }),
  updateCategoryHandler
);

categoryRouter.get(
  '/:id',
  validateRequest({ params: idParamSchema }),
  getCategoryById
);

export default categoryRouter;
