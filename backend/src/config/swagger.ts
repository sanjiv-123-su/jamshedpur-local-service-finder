import { env } from './env';

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Jamshedpur Local Service Finder API',
    version: '1.0.0',
    description:
      'REST API for the Jamshedpur Local Service Finder marketplace (Electrician, Plumber, Bike Mechanic across Mango, Sakchi, and Bistupur).',
  },
  servers: [
    {
      url: '/',
      description: 'Current Origin',
    },
    {
      url: `http://localhost:${env.PORT}`,
      description: 'Local Development Server',
    },
  ],
  tags: [
    { name: 'System', description: 'API metadata endpoints' },
    { name: 'Health', description: 'Liveness and readiness probes' },
    { name: 'Auth', description: 'Registration, authentication, and OTP verification' },
    { name: 'Users', description: 'Authenticated user profile and password management' },
    { name: 'Providers', description: 'Service provider discovery and profile management' },
    { name: 'Categories', description: 'Service categories browsing and admin management' },
    { name: 'ServiceRequests', description: 'Customer service request lifecycle' },
    { name: 'Matching', description: 'Provider eligibility matching for service requests' },
    { name: 'Invitations', description: 'Provider request invitations and responses' },
    { name: 'Quotations', description: 'Provider quotations and customer comparison' },
    { name: 'Bookings', description: 'Accepted quotation bookings and job lifecycle' },
    { name: 'Reviews', description: 'Verified customer reviews and provider rating aggregation' },
    { name: 'Notifications', description: 'In-app user notifications and unread tracking' },
    { name: 'Dashboards', description: 'Customer and provider dashboard summaries' },
    { name: 'Admin', description: 'Admin moderation, user management, and platform analytics' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Short-lived JWT access token issued at login',
      },
    },
    schemas: {
      ErrorDetail: {
        type: 'object',
        properties: {
          field: { type: 'string', example: 'phone' },
          message: { type: 'string', example: 'Phone number must be a valid 10-digit Indian mobile number' },
        },
        required: ['message'],
      },
      ApiErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          details: {
            type: 'array',
            items: { $ref: '#/components/schemas/ErrorDetail' },
          },
        },
        required: ['success', 'message', 'code'],
      },
      DatabaseHealth: {
        type: 'object',
        properties: {
          state: { type: 'string', example: 'connected' },
          host: { type: 'string', nullable: true, example: 'cluster.mongodb.net' },
          name: { type: 'string', nullable: true, example: 'jamshedpur_services' },
          supportsTransactions: { type: 'boolean', example: true },
          latencyMs: { type: 'number', nullable: true, example: 42 },
        },
        required: ['state', 'supportsTransactions'],
      },
      HealthStatusResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', example: 'healthy' },
          timestamp: { type: 'string', format: 'date-time' },
          uptime: { type: 'number', example: 12.34 },
          environment: { type: 'string', example: 'development' },
          memoryUsageMb: {
            type: 'object',
            properties: {
              rss: { type: 'number', example: 64.5 },
              heapUsed: { type: 'number', example: 32.1 },
            },
          },
          database: { $ref: '#/components/schemas/DatabaseHealth' },
        },
      },
      ReadinessStatusResponse: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['ready', 'unavailable'] },
          timestamp: { type: 'string', format: 'date-time' },
          uptime: { type: 'number', example: 12.34 },
          environment: { type: 'string', example: 'development' },
          database: { $ref: '#/components/schemas/DatabaseHealth' },
        },
      },
      RegisterRequest: {
        type: 'object',
        required: ['fullName', 'email', 'phone', 'password'],
        properties: {
          fullName: { type: 'string', example: 'Ravi Kumar' },
          email: { type: 'string', format: 'email', example: 'ravi@example.com' },
          phone: { type: 'string', example: '9876543210' },
          password: { type: 'string', format: 'password', example: 'Pass1234' },
          role: { type: 'string', enum: ['customer', 'provider'], default: 'customer' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['identifier', 'password'],
        properties: {
          identifier: {
            type: 'string',
            example: 'ravi@example.com',
            description: 'Registered email address or 10-digit Indian phone number',
          },
          password: { type: 'string', format: 'password', example: 'Pass1234' },
        },
      },
      SafeUser: {
        type: 'object',
        properties: {
          id: { type: 'string', example: '65a1b2c3d4e5f67890123456' },
          fullName: { type: 'string', example: 'Ravi Kumar' },
          email: { type: 'string', example: 'ravi@example.com' },
          phone: { type: 'string', example: '9876543210' },
          role: { type: 'string', enum: ['customer', 'provider', 'admin'] },
          isPhoneVerified: { type: 'boolean', example: false },
          accountStatus: { type: 'string', enum: ['active', 'suspended'] },
          preferredArea: { type: 'string', enum: ['Mango', 'Sakchi', 'Bistupur'], nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/api': {
      get: {
        tags: ['System'],
        summary: 'API metadata',
        description: 'Returns API welcome metadata and documentation path.',
        responses: {
          '200': {
            description: 'API index payload',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Jamshedpur Local Service Finder API v1' },
                    data: {
                      type: 'object',
                      properties: {
                        environment: { type: 'string', example: 'development' },
                        documentation: { type: 'string', example: '/api/docs' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new customer or service provider',
        description:
          'Creates a customer or provider account. Admin registration is strictly forbidden on public endpoints.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RegisterRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'User registered successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'User registered successfully' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/SafeUser' },
                        accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs...' },
                      },
                    },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Validation failed',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
          '409': {
            description: 'Email or phone number already registered',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in with email or phone number',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Login successful' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/SafeUser' },
                        accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs...' },
                      },
                    },
                  },
                },
              },
            },
          },
          '400': {
            description: 'Validation failed',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
          '401': {
            description: 'Invalid credentials',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
          '403': {
            description: 'Account suspended',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh cookie and issue a new access token',
        description:
          'Reads the HttpOnly refreshToken cookie, rotates the authSession record, and returns a new access token.',
        responses: {
          '200': {
            description: 'Session refreshed successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Session refreshed successfully' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/SafeUser' },
                        accessToken: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIs...' },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Missing, invalid, expired, or reused refresh token',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Log out of current session',
        description: 'Revokes the current refresh session in MongoDB and clears the HttpOnly cookie.',
        responses: {
          '200': {
            description: 'Logged out successfully',
          },
        },
      },
    },
    '/api/auth/logout-all': {
      post: {
        tags: ['Auth'],
        summary: 'Log out from all active devices/sessions',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'All active sessions revoked',
          },
          '401': {
            description: 'Authentication required',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/auth/otp/send': {
      post: {
        tags: ['Auth'],
        summary: 'Send 6-digit phone verification OTP',
        description:
          'Generates a 6-digit OTP (5-minute expiry, 5 max attempts) and stores only its bcrypt hash.',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'OTP sent successfully' },
          '400': { description: 'Phone already verified' },
          '429': { description: 'Resend cooldown or rate limit active' },
        },
      },
    },
    '/api/auth/otp/verify': {
      post: {
        tags: ['Auth'],
        summary: 'Verify 6-digit phone OTP',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['otp'],
                properties: {
                  otp: { type: 'string', example: '482910' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Phone number verified successfully' },
          '400': { description: 'Invalid or expired OTP' },
          '429': { description: 'Maximum 5 attempts exceeded' },
        },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a password-reset OTP',
        description:
          'Sends a 6-digit password reset OTP if an active account matches. Always returns 200 to prevent account enumeration.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['identifier'],
                properties: {
                  identifier: { type: 'string', example: 'ravi@example.com' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Uniform confirmation message' },
          '400': { description: 'Invalid identifier format' },
        },
      },
    },
    '/api/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password using OTP and revoke active sessions',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['identifier', 'otp', 'newPassword'],
                properties: {
                  identifier: { type: 'string', example: 'ravi@example.com' },
                  otp: { type: 'string', example: '482910' },
                  newPassword: { type: 'string', format: 'password', example: 'NewPass123' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Password reset and all active sessions revoked' },
          '400': { description: 'Invalid/expired OTP or weak password' },
          '429': { description: 'Maximum OTP attempts exceeded' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get currently authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Authenticated user retrieved',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean', example: true },
                    message: { type: 'string', example: 'Authenticated user retrieved' },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/SafeUser' },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Missing, invalid, or expired access token',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiErrorResponse' },
              },
            },
          },
        },
      },
    },
    '/api/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get authenticated user profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'User profile retrieved' },
          '401': { description: 'Authentication required' },
        },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update authenticated user profile',
        description:
          'Updates fullName, preferredArea, or phone. Changing phone resets isPhoneVerified to false.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  fullName: { type: 'string', example: 'Ravi Kumar Sharma' },
                  phone: { type: 'string', example: '9876543219' },
                  preferredArea: { type: 'string', enum: ['Mango', 'Sakchi', 'Bistupur'] },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Profile updated successfully' },
          '400': { description: 'Validation failed' },
          '409': { description: 'Phone number already in use' },
        },
      },
    },
    '/api/users/me/password': {
      patch: {
        tags: ['Users'],
        summary: 'Change current password and revoke active sessions',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: {
                  currentPassword: { type: 'string', format: 'password' },
                  newPassword: { type: 'string', format: 'password' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Password updated successfully' },
          '401': { description: 'Current password incorrect' },
        },
      },
    },
    '/api/providers': {
      get: {
        tags: ['Providers'],
        summary: 'List approved, active, phone-verified providers',
        parameters: [
          { name: 'categoryId', in: 'query', schema: { type: 'string' } },
          { name: 'area', in: 'query', schema: { type: 'string', enum: ['Mango', 'Sakchi', 'Bistupur'] } },
          { name: 'availableOnly', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          '200': { description: 'Paginated approved provider list' },
        },
      },
    },
    '/api/providers/active-areas': {
      get: {
        tags: ['Providers'],
        summary: 'List Jamshedpur areas with active, approved, available providers',
        responses: {
          '200': { description: 'Active service areas retrieved' },
        },
      },
    },
    '/api/providers/profile': {
      post: {
        tags: ['Providers'],
        summary: 'Create provider profile (provider role required)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Provider profile created in pending status' },
          '409': { description: 'Provider profile already exists' },
        },
      },
      patch: {
        tags: ['Providers'],
        summary: 'Update own provider profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Provider profile updated' },
        },
      },
    },
    '/api/providers/profile/me': {
      get: {
        tags: ['Providers'],
        summary: 'Get own provider profile',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Own provider profile retrieved' },
        },
      },
    },
    '/api/providers/availability': {
      patch: {
        tags: ['Providers'],
        summary: 'Toggle provider availability (requires verified phone)',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Availability updated' },
          '403': { description: 'Phone not verified or insufficient role' },
        },
      },
    },
    '/api/providers/{id}': {
      get: {
        tags: ['Providers'],
        summary: 'Get public provider details by ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Provider details retrieved' },
          '404': { description: 'Provider not found or not approved' },
        },
      },
    },
    '/api/categories': {
      get: {
        tags: ['Categories'],
        summary: 'List active service categories',
        responses: { '200': { description: 'Active categories retrieved' } },
      },
      post: {
        tags: ['Categories'],
        summary: 'Create a service category (admin only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Category created' },
          '409': { description: 'Duplicate category name or slug' },
        },
      },
    },
    '/api/categories/admin/all': {
      get: {
        tags: ['Categories'],
        summary: 'List all categories including inactive (admin only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'All categories retrieved' } },
      },
    },
    '/api/categories/{id}': {
      get: {
        tags: ['Categories'],
        summary: 'Get active category by ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Category retrieved' }, '404': { description: 'Not found' } },
      },
      patch: {
        tags: ['Categories'],
        summary: 'Update category details or active status (admin only)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Category updated' } },
      },
    },
    '/api/requests': {
      post: {
        tags: ['ServiceRequests'],
        summary: 'Create a service request (verified customer only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Service request created' },
          '400': { description: 'Validation error or invalid category' },
          '403': { description: 'Phone not verified or insufficient role' },
        },
      },
    },
    '/api/requests/mine': {
      get: {
        tags: ['ServiceRequests'],
        summary: 'List own service requests (customer only)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Service requests retrieved' } },
      },
    },
    '/api/requests/{id}': {
      get: {
        tags: ['ServiceRequests'],
        summary: 'Get service request details (owner or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Service request retrieved' }, '403': { description: 'Forbidden' } },
      },
    },
    '/api/requests/{id}/cancel': {
      patch: {
        tags: ['ServiceRequests'],
        summary: 'Cancel an open or quoted service request (owner or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Service request cancelled' },
          '409': { description: 'Request cannot be cancelled in current status' },
        },
      },
    },
    '/api/matching/requests/{id}/providers': {
      get: {
        tags: ['Matching'],
        summary: 'Preview eligible providers matching a service request',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Matching providers retrieved' },
          '403': { description: 'Forbidden' },
          '404': { description: 'Service request not found' },
        },
      },
    },
    '/api/invitations/mine': {
      get: {
        tags: ['Invitations'],
        summary: 'List invitations for the authenticated verified provider (hides customer fullAddress)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Invitations retrieved' } },
      },
    },
    '/api/invitations/{id}/respond': {
      patch: {
        tags: ['Invitations'],
        summary: 'Accept or decline a service request invitation',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Invitation status updated' },
          '409': { description: 'Already responded or request no longer open' },
        },
      },
    },
    '/api/quotations': {
      post: {
        tags: ['Quotations'],
        summary: 'Submit one quotation for an invited service request (verified, approved provider)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Quotation submitted' },
          '409': { description: 'Duplicate quotation or request closed' },
        },
      },
    },
    '/api/quotations/mine': {
      get: {
        tags: ['Quotations'],
        summary: 'List own submitted quotations (provider)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Quotations retrieved' } },
      },
    },
    '/api/quotations/request/{requestId}': {
      get: {
        tags: ['Quotations'],
        summary: 'Compare quotations for a service request (customer owner or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'requestId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Request quotations retrieved' } },
      },
    },
    '/api/quotations/{id}/withdraw': {
      patch: {
        tags: ['Quotations'],
        summary: 'Withdraw a pending quotation (provider owner)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Quotation withdrawn' } },
      },
    },
    '/api/bookings': {
      post: {
        tags: ['Bookings'],
        summary: 'Accept a quotation and create a confirmed booking',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Quotation accepted and booking confirmed' },
          '403': { description: 'Forbidden or phone not verified' },
          '409': { description: 'Quotation or request is no longer bookable' },
        },
      },
      get: {
        tags: ['Bookings'],
        summary: 'List bookings for the authenticated customer, provider, or admin',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Bookings retrieved' } },
      },
    },
    '/api/bookings/{id}': {
      get: {
        tags: ['Bookings'],
        summary: 'Get booking details (participant or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Booking retrieved' } },
      },
    },
    '/api/bookings/{id}/start': {
      patch: {
        tags: ['Bookings'],
        summary: 'Mark a confirmed booking as in progress (assigned provider or admin)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Booking started' } },
      },
    },
    '/api/bookings/{id}/complete': {
      patch: {
        tags: ['Bookings'],
        summary: 'Complete a booking and increment provider completed count',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Booking completed' } },
      },
    },
    '/api/bookings/{id}/cancel': {
      patch: {
        tags: ['Bookings'],
        summary: 'Cancel a confirmed booking with a reason',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Booking cancelled' } },
      },
    },
    '/api/reviews': {
      post: {
        tags: ['Reviews'],
        summary: 'Submit a verified review for a completed booking',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Review submitted and provider rating updated' },
          '409': { description: 'Booking not completed or duplicate review' },
        },
      },
    },
    '/api/reviews/mine': {
      get: {
        tags: ['Reviews'],
        summary: 'List reviews authored by customer or received by provider',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Reviews retrieved' } },
      },
    },
    '/api/reviews/provider/{providerId}': {
      get: {
        tags: ['Reviews'],
        summary: 'List public reviews for a provider',
        parameters: [{ name: 'providerId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Provider reviews retrieved' } },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List notifications for the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Notifications retrieved' } },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Get unread notification count',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Unread count retrieved' } },
      },
    },
    '/api/notifications/read-all': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark all unread notifications as read',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Notifications marked as read' } },
      },
    },
    '/api/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark a notification as read',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Notification marked as read' } },
      },
    },
    '/api/dashboards/customer': {
      get: {
        tags: ['Dashboards'],
        summary: 'Get customer dashboard summary (requests, bookings, spend, unread alerts)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Customer dashboard retrieved' } },
      },
    },
    '/api/dashboards/provider': {
      get: {
        tags: ['Dashboards'],
        summary: 'Get provider dashboard summary (invitations, quotes, bookings, earnings)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Provider dashboard retrieved' } },
      },
    },
    '/api/admin/analytics': {
      get: {
        tags: ['Admin'],
        summary: 'Get platform-wide analytics across Jamshedpur pilot areas',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Analytics retrieved' } },
      },
    },
    '/api/admin/providers': {
      get: {
        tags: ['Admin'],
        summary: 'List provider profiles for moderation',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Providers retrieved' } },
      },
    },
    '/api/admin/providers/{id}/moderate': {
      patch: {
        tags: ['Admin'],
        summary: 'Approve, reject, or suspend a provider profile',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Provider moderated' } },
      },
    },
    '/api/admin/users': {
      get: {
        tags: ['Admin'],
        summary: 'List platform users',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Users retrieved' } },
      },
    },
    '/api/admin/users/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: 'Activate or suspend a user account',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'User status updated' } },
      },
    },
    '/api/admin/reviews/{id}/moderate': {
      patch: {
        tags: ['Admin'],
        summary: 'Hide or restore a review and recalculate provider rating',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Review moderated' } },
      },
    },
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness health check',
        description: 'Returns server uptime, memory usage, and current database status.',
        responses: {
          '200': {
            description: 'Server is alive',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthStatusResponse' },
              },
            },
          },
        },
      },
    },
    '/api/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Database readiness check',
        description: 'Pings MongoDB and returns 200 when ready or 503 when unavailable.',
        responses: {
          '200': {
            description: 'Server and database are ready for traffic',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReadinessStatusResponse' },
              },
            },
          },
          '503': {
            description: 'Database is disconnected or unreachable',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ReadinessStatusResponse' },
              },
            },
          },
        },
      },
    },
  },
} as const;
