// Said to a player at the moment a link with an adult is decided: what that
// adult will be able to see. The server's rules are in server/src/authz.ts,
// server/src/parent/ and server/src/finance/access.ts; keep the two in step.
import { useT } from "@/lib/i18n";
import type { UserRole } from "@/types";

export function LinkNotice({ role, deciding = false }: { role: UserRole; deciding?: boolean }) {
  const { t } = useT();
  if (role === "player") return null;
  return (
    <div className="mt-1 w-full space-y-1 text-xs text-muted-foreground">
      <p>{t(`connections.linkNotice.${role}`)}</p>
      {deciding && <p>{t("connections.linkNotice.decline")}</p>}
    </div>
  );
}
