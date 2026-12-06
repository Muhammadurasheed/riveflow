'use client';

import { PublicLayout } from '@/components/layouts/public-layout';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';

export default function GlobalRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PublicLayout>
      <div className="py-12">
        <ErrorBoundaryView onRetry={reset} />
      </div>
    </PublicLayout>
  );
}
