import { Route, Routes } from 'react-router-dom';
import { PagePlaceholder } from '../components/PagePlaceholder';
import { HomePage } from '../features/public/HomePage';
import { NotFoundPage } from '../features/public/NotFoundPage';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { PublicLayout } from '../layouts/PublicLayout';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/login"
          element={
            <PagePlaceholder
              title="Sign In"
              description="Customer, Service Provider, and Admin login form will be implemented here."
              phaseNote="Coming in Phase 7"
            />
          }
        />
        <Route
          path="/register"
          element={
            <PagePlaceholder
              title="Create Account"
              description="Customer and Service Provider registration with OTP verification will be implemented here."
              phaseNote="Coming in Phase 7"
            />
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="/customer" element={<DashboardLayout role="CUSTOMER" />}>
        <Route
          index
          element={
            <PagePlaceholder
              title="Customer Dashboard"
              description="Browse categories, create service requests, compare quotations, and track bookings."
              phaseNote="Role Route Skeleton"
            />
          }
        />
      </Route>

      <Route path="/provider" element={<DashboardLayout role="PROVIDER" />}>
        <Route
          index
          element={
            <PagePlaceholder
              title="Service Provider Dashboard"
              description="Manage profile, receive service invitations, submit quotations, and update bookings."
              phaseNote="Role Route Skeleton"
            />
          }
        />
      </Route>

      <Route path="/admin" element={<DashboardLayout role="ADMIN" />}>
        <Route
          index
          element={
            <PagePlaceholder
              title="Admin Dashboard"
              description="Approve providers, manage categories, monitor bookings, complaints, and audit logs."
              phaseNote="Role Route Skeleton"
            />
          }
        />
      </Route>
    </Routes>
  );
}
