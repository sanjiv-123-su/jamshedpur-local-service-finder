import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticate } from '../src/middleware/authenticate';
import {
  assertOwnershipOrAdmin,
  authorize,
  requirePhoneVerified,
} from '../src/middleware/authorize';
import { errorHandler } from '../src/middleware/errorHandler';
import { UserModel, type UserRole } from '../src/modules/users/user.model';
import { signAccessToken } from '../src/utils/jwt';

describe('Role-Based Authorization & Verification Middleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createAuthzTestApp() {
    const testApp = express();

    testApp.get('/admin-only', authenticate, authorize('admin'), (_req, res) => {
      res.status(200).json({ success: true, scope: 'admin' });
    });

    testApp.get(
      '/customer-or-admin',
      authenticate,
      authorize('customer', 'admin'),
      (_req, res) => {
        res.status(200).json({ success: true, scope: 'customer-or-admin' });
      }
    );

    testApp.post(
      '/verified-provider',
      authenticate,
      authorize('provider'),
      requirePhoneVerified,
      (_req, res) => {
        res.status(200).json({ success: true, scope: 'verified-provider' });
      }
    );

    testApp.get('/missing-auth-middleware', authorize('customer'), (_req, res) => {
      res.status(200).json({ success: true });
    });

    testApp.use(errorHandler);
    return testApp;
  }

  function mockUserLookup(userId: mongoose.Types.ObjectId, role: UserRole, isPhoneVerified = false) {
    vi.spyOn(UserModel, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: userId,
          role,
          accountStatus: 'active',
          isPhoneVerified,
        }),
      }),
    } as never);
  }

  const testApp = createAuthzTestApp();

  it('allows admin on admin-only route and blocks customer/provider with 403 INSUFFICIENT_ROLE', async () => {
    const adminId = new mongoose.Types.ObjectId();
    mockUserLookup(adminId, 'admin', true);
    const adminRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${signAccessToken(adminId.toString(), 'admin')}`);
    expect(adminRes.status).toBe(200);

    const customerId = new mongoose.Types.ObjectId();
    mockUserLookup(customerId, 'customer', true);
    const customerRes = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);
    expect(customerRes.status).toBe(403);
    expect(customerRes.body.code).toBe('INSUFFICIENT_ROLE');
  });

  it('supports multiple allowed roles in authorize()', async () => {
    const customerId = new mongoose.Types.ObjectId();
    mockUserLookup(customerId, 'customer', true);
    const okRes = await request(testApp)
      .get('/customer-or-admin')
      .set('Authorization', `Bearer ${signAccessToken(customerId.toString(), 'customer')}`);
    expect(okRes.status).toBe(200);

    const providerId = new mongoose.Types.ObjectId();
    mockUserLookup(providerId, 'provider', true);
    const blockedRes = await request(testApp)
      .get('/customer-or-admin')
      .set('Authorization', `Bearer ${signAccessToken(providerId.toString(), 'provider')}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('INSUFFICIENT_ROLE');
  });

  it('enforces phone OTP verification via requirePhoneVerified', async () => {
    const providerId = new mongoose.Types.ObjectId();

    mockUserLookup(providerId, 'provider', false);
    const unverifiedRes = await request(testApp)
      .post('/verified-provider')
      .set('Authorization', `Bearer ${signAccessToken(providerId.toString(), 'provider')}`);
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.code).toBe('PHONE_NOT_VERIFIED');

    mockUserLookup(providerId, 'provider', true);
    const verifiedRes = await request(testApp)
      .post('/verified-provider')
      .set('Authorization', `Bearer ${signAccessToken(providerId.toString(), 'provider')}`);
    expect(verifiedRes.status).toBe(200);
  });

  it('returns 401 if authorize() runs without authenticate middleware', async () => {
    const res = await request(testApp).get('/missing-auth-middleware');
    expect(res.status).toBe(401);
  });

  it('assertOwnershipOrAdmin allows owner or admin and blocks other users', () => {
    expect(() =>
      assertOwnershipOrAdmin(
        { id: 'user-1', role: 'customer', isPhoneVerified: true },
        'user-1'
      )
    ).not.toThrow();

    expect(() =>
      assertOwnershipOrAdmin(
        { id: 'admin-1', role: 'admin', isPhoneVerified: true },
        'user-1'
      )
    ).not.toThrow();

    expect(() =>
      assertOwnershipOrAdmin(
        { id: 'user-2', role: 'customer', isPhoneVerified: true },
        'user-1'
      )
    ).toThrow('You do not have permission');

    expect(() => assertOwnershipOrAdmin(undefined, 'user-1')).toThrow(
      'Authentication required'
    );
  });
});
