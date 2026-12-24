// Said wherever a player records spending, a string job or a session check-in: players enter,
// the coach sees it. Nobody should find that out afterwards.
import { Eye } from "lucide-react";
import { useT } from "@/lib/i18n";

export function CoachVisibilityNote({ what }: { what: "expense" | "string" | "checkin" }) {
  const { t } = useT();
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t(`quickEntry.visibility.${what}`)}</span>
    </p>
  );
}
