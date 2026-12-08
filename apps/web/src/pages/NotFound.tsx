import { Compass } from 'lucide-react';
import { LinkButton } from '../components/ui';

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <Compass className="mx-auto size-10 text-slate-400" />
      <h1 className="mt-4 text-2xl font-semibold text-slate-900">Page not found</h1>
      <p className="mt-2 text-slate-500">The page you were looking for does not exist or has moved.</p>
      <div className="mt-6 flex justify-center gap-2">
        <LinkButton to="/">Home</LinkButton>
        <LinkButton to="/verify" variant="secondary">
          Verify a certificate
        </LinkButton>
      </div>
    </div>
  );
}
