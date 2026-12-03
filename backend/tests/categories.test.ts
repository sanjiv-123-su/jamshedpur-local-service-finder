import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/app';
import { CategoryModel } from '../src/modules/categories/category.model';
import {
  INITIAL_PILOT_CATEGORIES,
  seedInitialCategories,
} from '../src/modules/categories/category.service';
import { UserModel } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Category Module (/api/categories)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(userId: mongoose.Types.ObjectId, role: 'customer' | 'admin') {
    return vi.spyOn(UserModel, 'findById').mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role,
          accountStatus: 'active',
          isPhoneVerified: true,
        }),
      }),
    } as never);
  }

  it('GET /api/categories returns active categories sorted by displayOrder', async () => {
    const catId = new mongoose.Types.ObjectId();
    const findSpy = vi.spyOn(CategoryModel, 'find').mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        {
          _id: catId,
          name: 'Electrician',
          slug: 'electrician',
          description: 'Wiring & electrical repairs',
          icon: 'zap',
          displayOrder: 1,
          isActive: true,
        },
      ]),
    } as never);

    const res = await request(app).get('/api/categories');

    expect(res.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({ isActive: true });
    expect(res.body.data.categories).toEqual([
      {
        id: catId.toString(),
        name: 'Electrician',
        slug: 'electrician',
        description: 'Wiring & electrical repairs',
        icon: 'zap',
        displayOrder: 1,
        isActive: true,
      },
    ]);
  });

  it('GET /api/categories/:id returns 404 when category is missing or inactive', async () => {
    vi.spyOn(CategoryModel, 'findOne').mockResolvedValue(null);

    const res = await request(app).get(
      `/api/categories/${new mongoose.Types.ObjectId().toString()}`
    );

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('CATEGORY_NOT_FOUND');
  });

  it('POST /api/categories requires admin role and auto-generates slug', async () => {
    const customerId = new mongoose.Types.ObjectId();
    mockUser(customerId, 'customer');

    const forbiddenRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`)
      .send({ name: 'Plumber' });
    expect(forbiddenRes.status).toBe(403);

    const adminId = new mongoose.Types.ObjectId();
    const catId = new mongoose.Types.ObjectId();
    mockUser(adminId, 'admin');

    vi.spyOn(CategoryModel, 'findOne').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      }),
    } as never);

    vi.spyOn(CategoryModel, 'create').mockImplementation(
      async (doc: Record<string, unknown>) =>
        ({
          _id: catId,
          ...doc,
        }) as never
    );

    const res = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({
        name: 'Bike Mechanic',
        description: 'Two-wheeler servicing and repair',
        displayOrder: 3,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.category).toMatchObject({
      id: catId.toString(),
      name: 'Bike Mechanic',
      slug: 'bike-mechanic',
      displayOrder: 3,
      isActive: true,
    });
  });

  it('PATCH /api/categories/:id updates category details for admin', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const catId = new mongoose.Types.ObjectId();
    const save = vi.fn().mockResolvedValue(undefined);
    mockUser(adminId, 'admin');

    vi.spyOn(CategoryModel, 'findById').mockResolvedValue({
      _id: catId,
      name: 'Plumber',
      slug: 'plumber',
      displayOrder: 2,
      isActive: true,
      save,
    } as never);

    const res = await request(app)
      .patch(`/api/categories/${catId.toString()}`)
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`)
      .send({ isActive: false, displayOrder: 5 });

    expect(res.status).toBe(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(res.body.data.category.isActive).toBe(false);
    expect(res.body.data.category.displayOrder).toBe(5);
  });

  it('seedInitialCategories upserts Electrician, Plumber, and Bike Mechanic idempotently', async () => {
    const updateSpy = vi
      .spyOn(CategoryModel, 'updateOne')
      .mockResolvedValue({ acknowledged: true } as never);

    await seedInitialCategories();

    expect(updateSpy).toHaveBeenCalledTimes(INITIAL_PILOT_CATEGORIES.length);
    expect(INITIAL_PILOT_CATEGORIES.map((c) => c.name)).toEqual([
      'Electrician',
      'Plumber',
      'Bike Mechanic',
    ]);
  });
});
