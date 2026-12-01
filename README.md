# Jamshedpur Local Service Finder

A production-quality MVP marketplace connecting customers with verified local service providers in **Jamshedpur, Jharkhand, India**.

---

## 1. Project Overview

- **Location:** Jamshedpur (Pilot Service Areas: Mango, Sakchi, Bistupur).
- **Initial Categories:** Electrician, Plumber, Bike Mechanic.
- **Architecture:** Modular Monolithic Backend (Node.js + Express + TypeScript) + Client SPA Frontend (React + Vite + TypeScript + Tailwind CSS).
- **Target Audience:** Local customers seeking rapid, reliable on-demand household and technical services from verified professionals.

---

## 2. Technology Stack

### Frontend
- **Framework:** React 18 / 19 with TypeScript
- **Bundler & Dev Server:** Vite
- **Routing:** React Router v6 / v7
- **HTTP Client:** Axios
- **Server State Management & Caching:** TanStack Query (React Query)
- **Client State Management:** Zustand
- **Form Handling & Validation:** React Hook Form + Zod
- **Styling:** Tailwind CSS

### Backend
- **Runtime:** Node.js (v20+)
- **Framework:** Express.js with TypeScript
- **Database:** MongoDB with Mongoose ODM
- **Authentication:** JWT (Access Token) + HttpOnly Secure Refresh Tokens + Bcrypt
- **Validation:** Zod schemas
- **Documentation:** Swagger / OpenAPI
- **Testing:** Vitest + Supertest

---

## 3. User Roles & Capabilities

| Role | Responsibilities & Capabilities |
| :--- | :--- |
| **Customer** | Browse service categories, search verified providers by area, submit service requests, receive and compare provider quotations, select one provider, track bookings, leave reviews upon completion, raise complaints. |
| **Service Provider** | Register, verify phone via 6-digit OTP, configure profile (categories, service areas, availability, pricing), receive matching invitations, submit one quotation per request, confirm booking availability, update service progress. |
| **Admin** | Dashboard analytics, provider approval/rejection/suspension, category management, oversee all service requests, bookings, dispute/complaint resolution, audit logs. |

---

## 4. Key Business Rules

1. **Request-Based Workflow:** Bookings originate from customer requests, not instant blind checkouts.
2. **Two-Tier Provider Verification:** Phone OTP verification is distinct from manual Admin credential approval.
3. **Invitation Matching:** Only phone-verified, admin-approved, active providers serving the requested area receive invitations.
4. **Quotations:** A provider may submit at most one quotation per request.
5. **Single Selection & Atomic Assignment:** A customer selects only one quotation; selecting a provider atomically creates the booking and closes all other pending quotations.
6. **Privacy Protection:** Customers' exact house addresses are never broadcasted to all invited providers; detailed address is only disclosed to the selected, confirmed provider.
7. **Monetary Precision:** All prices and quotations are stored in **integer paise** (₹1 = 100 paise) to prevent floating-point roundoff errors.
8. **Reviews:** Permitted only after a booking status reaches `COMPLETED`.

---

## 5. Repository Structure

```text
local service provider/
├── .gitignore             # Standard git ignore file for dependencies and secrets
├── README.md              # Root project documentation
├── package.json           # Workspace helper scripts
├── backend/               # Express.js + TypeScript REST API
│   ├── src/
│   │   ├── config/        # Environment and DB configuration
│   │   ├── modules/       # Domain modules (auth, users, providers, requests, etc.)
│   │   ├── middleware/    # Auth, error, rate-limiting, and validation middleware
│   │   ├── types/         # Global TypeScript interfaces
│   │   └── utils/         # Helper functions (hashing, tokens, logging)
│   ├── tests/             # Vitest / Supertest test suites
│   ├── package.json
│   └── tsconfig.json
└── frontend/              # React + Vite + TypeScript client application
    ├── src/
    │   ├── assets/        # Static images and icons
    │   ├── components/    # Reusable UI components
    │   ├── features/      # Feature-specific pages and components
    │   ├── hooks/         # Custom React hooks
    │   ├── layouts/       # Role-based layouts (Customer, Provider, Admin)
    │   ├── routes/        # Protected & public route definitions
    │   ├── services/      # Axios API services
    │   ├── store/         # Zustand state stores
    │   └── types/         # Frontend TypeScript types
    ├── package.json
    ├── tailwind.config.js
    └── tsconfig.json
```

---

## 6. Development Workflow Guidelines

- Each step is developed incrementally and tested before progressing.
- No dummy/mock databases for core flows; real MongoDB models and validation schemas are used.
- All code follows strict TypeScript typing without unnecessary `any` usage.
