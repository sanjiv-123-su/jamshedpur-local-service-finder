import { Link } from 'react-router-dom';
import { MapPin, ShieldCheck, Wrench } from 'lucide-react';
import { ApiStatusBanner } from '../../components/ApiStatusBanner';

const PILOT_CATEGORIES = [
  {
    name: 'Electrician',
    description: 'Wiring repairs, fan installation, MCB & inverter maintenance.',
  },
  {
    name: 'Plumber',
    description: 'Pipe leakages, tap fittings, bathroom & water tank work.',
  },
  {
    name: 'Bike Mechanic',
    description: 'Two-wheeler servicing, breakdown assistance & tuning.',
  },
];

export function HomePage() {
  return (
    <div className="space-y-10">
      <ApiStatusBanner />

      <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <MapPin className="h-3.5 w-3.5" />
            Jamshedpur Pilot &bull; Mango, Sakchi, Bistupur
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Trusted Local Service Providers in Jamshedpur
          </h1>
          <p className="mt-4 text-base text-slate-600">
            Submit a service request, compare quotations from verified local
            professionals, and book with transparent pricing.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/register"
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              Create Account
            </Link>
            <Link
              to="/login"
              className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">
            Initial Service Categories
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            OTP &amp; Admin Verified Providers
          </span>
        </div>

        <div className="grid gap-6 sm:grid-cols-3">
          {PILOT_CATEGORIES.map((category) => (
            <div
              key={category.name}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Wrench className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                {category.name}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                {category.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
