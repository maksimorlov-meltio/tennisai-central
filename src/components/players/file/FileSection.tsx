// One block of the player file. It owns its own loading, error and empty
// state, so a request that fails takes down this block and nothing else.
import type { ReactNode } from "react";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { ErrorState, LoadingState } from "@/components/ui/shared";

interface FileSectionProps {
  /** Anchor the at-a-glance tiles jump to. */
  id: string;
  title: string;
  description?: string;
  icon: ReactNode;
  action?: ReactNode;
  isLoading: boolean;
  error: unknown;
  errorMessage: string;
  onRetry: () => void;
  /** Said instead of `children` when the player has entered nothing here. */
  empty: string | null;
  children: ReactNode;
}

export function FileSection({ id, title, description, icon, action, isLoading, error, errorMessage, onRetry, empty, children }: FileSectionProps) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-20">
      <DashboardCard title={title} description={description} icon={icon} action={action}>
        {isLoading ? (
          <LoadingState className="py-0" rows={2} />
        ) : error ? (
          <ErrorState className="py-4" error={error} message={errorMessage} onRetry={onRetry} />
        ) : empty ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          children
        )}
      </DashboardCard>
    </section>
  );
}
