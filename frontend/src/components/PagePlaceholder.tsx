import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface PagePlaceholderProps {
  title: string;
  description: string;
  phaseNote: string;
}

export function PagePlaceholder({
  title,
  description,
  phaseNote,
}: PagePlaceholderProps) {
  return (
    <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
        {phaseNote}
      </span>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-slate-600">{description}</p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>
    </section>
  );
}
