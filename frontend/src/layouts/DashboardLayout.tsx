import { Link, Outlet } from 'react-router-dom';
import { LayoutDashboard, LogOut } from 'lucide-react';
import type { UserRole } from '../types/auth';

interface DashboardLayoutProps {
  role: UserRole;
}

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Customer Portal',
  PROVIDER: 'Service Provider Portal',
  ADMIN: 'Admin Console',
};

export function DashboardLayout({ role }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="h-5 w-5 text-indigo-600" />
            <span className="font-semibold text-slate-900">
              {ROLE_LABELS[role]}
            </span>
          </div>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <LogOut className="h-4 w-4" />
            Exit Portal
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
