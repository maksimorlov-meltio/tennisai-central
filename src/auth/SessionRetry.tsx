import { RefreshCw } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

/** Shown while a stored session cannot be checked. Nobody has been signed out. */
export function SessionRetry() {
  const { restoreProblem, retryRestore, logout } = useAuth();
  const { t } = useT();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div role="status" className="max-w-sm space-y-4 text-center">
        <RefreshCw className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold text-foreground">{t("accountStatus.restore.title")}</h1>
        <p className="text-sm text-muted-foreground">{t(`accountStatus.restore.${restoreProblem ?? "server"}`)}</p>
        <p className="text-sm text-muted-foreground">{t("accountStatus.restore.kept")}</p>
        <div className="flex justify-center gap-2">
          <Button onClick={retryRestore}>{t("accountStatus.restore.retry")}</Button>
          <Button variant="outline" onClick={() => void logout()}>{t("accountStatus.restore.signOut")}</Button>
        </div>
      </div>
    </div>
  );
}
