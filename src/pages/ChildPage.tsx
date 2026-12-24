// ============================================================
// "My child" (route: /child, parents only).
//
// The child in view is in the URL (?child=<id>), so a parent of two can link
// to either. An id that is not one of theirs falls back to the first child —
// and the server refuses it regardless.
// ============================================================

import { useSearchParams, Link } from "react-router-dom";
import { Users } from "lucide-react";
import { ChildSections } from "@/components/parent/ChildSections";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { EmptyState, ErrorState, ReadOnlyBadge } from "@/components/ui/shared";
import { useParentChildren } from "@/hooks/api/parent";
import { useT } from "@/lib/i18n";

export default function ChildPage() {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const { data: children = [], isLoading, error, refetch } = useParentChildren();

  if (isLoading) return <PageSkeleton variant="dashboard" />;
  if (error) return <ErrorState error={error} message={t("parent.loadError")} onRetry={() => void refetch()} />;

  const child = children.find((c) => c.id === params.get("child")) ?? children[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-foreground">
          {child ? `${child.firstName} ${child.lastName}` : t("parent.nav")}
        </h1>
        <ReadOnlyBadge />
      </div>

      {children.length > 1 && (
        <div role="group" aria-label={t("parent.picker")} className="flex flex-wrap gap-2">
          {children.map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={c.id === child.id ? "default" : "outline"}
              aria-pressed={c.id === child.id}
              onClick={() => setParams({ child: c.id }, { replace: true })}
            >
              {c.firstName} {c.lastName}
            </Button>
          ))}
        </div>
      )}

      {child ? (
        <ChildSections key={child.id} child={child} />
      ) : (
        <EmptyState
          icon={<Users className="h-6 w-6 text-muted-foreground" />}
          title={t("parent.none.title")}
          description={t("parent.none.description")}
          action={
            <Button asChild>
              <Link to="/connections">{t("parent.none.action")}</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
