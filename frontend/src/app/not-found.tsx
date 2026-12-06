import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="py-10">
        <EmptyState
          imageKey="e5Error404"
          title="This link doesn't lead anywhere."
          description="Flows are private and reachable only by their exact link or QR code. Ask the person who sent it to share a fresh one."
        />
        <div className="mt-6 text-center">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-river-700 px-6 text-sm font-semibold text-white dark:text-[#071317]"
          >
            Back to RiveFlow home
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
