import { Activity, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useHealthStatus } from '../hooks/useHealthStatus';

export function ApiStatusBanner() {
  const { data, isLoading, isError, refetch, isFetching } = useHealthStatus();

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
        <Activity className="h-4 w-4 animate-pulse text-indigo-600" />
        <span>Checking backend API connection...</span>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Backend API unreachable. Start the Express server with{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              npm run dev:backend
            </code>
            .
          </span>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          API Connected ({data.environment}) &bull; Database:{' '}
          <strong className="font-semibold">{data.database.state}</strong>
        </span>
      </div>
      <span className="text-xs text-emerald-700">
        Last checked: {new Date(data.timestamp).toLocaleTimeString()}
      </span>
    </div>
  );
}
