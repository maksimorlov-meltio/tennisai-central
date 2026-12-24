// Your own ID, where people go to connect. It is how a coach and a player
// find each other; until now it was only on Profile.

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/lib/feedback";
import { useT } from "@/lib/i18n";
import type { UserRole } from "@/types";

export function MyIdCard({ publicId, role }: { publicId: string; role: UserRole }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(publicId);
      setCopied(true);
      toastSuccess("toast.profile.publicIdCopied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Blocked or unavailable: the ID is on screen and selectable.
      toastError("connections.myId.copyFailed");
    }
  };

  return (
    <section aria-labelledby="my-id-title" className="border border-primary/30 bg-primary/5 p-4">
      <h2 id="my-id-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t("connections.myId.title")}
      </h2>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <code className="min-w-0 select-all break-all font-mono text-xl font-bold tracking-wider text-foreground">{publicId}</code>
        <Button variant="outline" onClick={copy} className="min-h-11 gap-2">
          {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
          {copied ? t("connections.myId.copied") : t("connections.myId.copy")}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{t(`connections.myId.hint.${role}`)}</p>
    </section>
  );
}
