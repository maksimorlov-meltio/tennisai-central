import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How many things are waiting behind a destination. */
export interface NavBadgeCounts {
  "/trainings": number;
  "/notifications": number;
}

const ARIA_KEY: Record<keyof NavBadgeCounts, string> = {
  "/trainings": "nav.trainings.unreviewedAria",
  "/notifications": "nav.notifications.unreadAria",
};

export function NavBadge({ to, counts, className }: { to: string; counts: NavBadgeCounts; className?: string }) {
  const { t, formatBadgeCount } = useT();
  if (!(to in counts)) return null;
  const path = to as keyof NavBadgeCounts;
  const count = counts[path];
  if (count <= 0) return null;
  return (
    <span
      // Unmounts at zero, so the pulse stops when the work does.
      className={cn(
        "badge-live flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground",
        className,
      )}
      aria-label={t(ARIA_KEY[path], { count })}
    >
      {formatBadgeCount(count)}
    </span>
  );
}
