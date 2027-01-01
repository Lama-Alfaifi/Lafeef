import { SkeletonCard, ErrorState } from "@/components/ui/States";

/**
 * Standard loading/error wrapper. Loading announces via aria-busy and shows
 * card-shaped skeletons; error replaces content with a retry affordance.
 * Empty/success states stay with the page (they are domain-specific).
 */
export function AsyncView({
  loading, error, onRetry, children, rows = 3,
}: { loading: boolean; error: string | null; onRetry?: () => void; children: React.ReactNode; rows?: number }) {
  if (loading)
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: rows }, (_, i) => <SkeletonCard key={i} />)}
      </div>
    );
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return <>{children}</>;
}
