import { Skeleton, ErrorState } from "@/components/ui/States";

/** Standard loading / error wrapper so every screen handles both states the same way. */
export function AsyncView({
  loading, error, onRetry, children, rows = 3,
}: { loading: boolean; error: string | null; onRetry?: () => void; children: React.ReactNode; rows?: number }) {
  if (loading)
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-20 w-full" />)}
      </div>
    );
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return <>{children}</>;
}
