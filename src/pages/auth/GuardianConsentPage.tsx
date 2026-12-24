// ============================================================================
// The page a parent or guardian lands on from the approval email.
//
// WHY IT ASKS FOR A CLICK INSTEAD OF APPROVING ON LOAD
// The email-verification page consumes its token the moment it mounts, which is
// fine for confirming an address. Consent is not that: it is a deliberate act
// by a named person, and corporate mail scanners and link prefetchers open
// links without a human ever seeing them. So the token is only spent when the
// guardian presses the button, after reading what they are agreeing to.
// ============================================================================

import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/api/client";
import type { ApiResponse } from "@/types";
import { interleave, slot, useT } from "@/lib/i18n";
import { AuthHeading, AuthStatus } from "@/components/auth/AuthStatus";

interface ConsentResult {
  childFirstName: string;
  accountRole: string;
}

type Status = "ready" | "submitting" | "approved" | "error" | "no-token";

export default function GuardianConsentPage() {
  const { t } = useT();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<Status>(token ? "ready" : "no-token");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ConsentResult | null>(null);

  const approve = async () => {
    if (!token) return;
    setStatus("submitting");
    setMessage("");
    try {
      const res = await apiClient.post<ApiResponse<ConsentResult>>("/auth/guardian-consent", { token });
      setResult(res.data ?? null);
      setMessage(res.message || t("auth.consent.approvedDefault"));
      setStatus("approved");
    } catch (err) {
      setMessage(err?.message || t("auth.consent.errorDefault"));
      setStatus("error");
    }
  };

  if (status === "approved") {
    return (
      <AuthStatus icon={CheckCircle2} title={t("auth.consent.approvedTitle")}>
        <p className="text-sm text-muted-foreground">
          {result?.childFirstName
            ? t("auth.consent.approvedNamed", {
                name: result.childFirstName,
                role: result.accountRole ? t("auth.consent.approvedRole", { role: result.accountRole }) : "",
              })
            : t("auth.consent.approvedUnnamed")}
        </p>
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="text-xs text-muted-foreground">{t("auth.consent.withdraw")}</p>
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link to="/">{t("auth.consent.goToApp")}</Link>
        </Button>
      </AuthStatus>
    );
  }

  if (status === "error" || status === "no-token") {
    return (
      <AuthStatus icon={AlertCircle} tone="problem" title={t("auth.consent.errorTitle")}>
        <p className="text-sm text-muted-foreground">
          {status === "no-token" ? t("auth.consent.noToken") : message}
        </p>
        {/* Deliberately does NOT say "sign up again": the email is already
            registered, so a second attempt is refused. There is no self-service
            way to re-issue a consent link yet — see the note in
            server/src/auth/guardianConsent.ts. */}
        <p className="text-xs text-muted-foreground">{t("auth.consent.errorHelp")}</p>
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link to="/">{t("auth.consent.goToApp")}</Link>
        </Button>
      </AuthStatus>
    );
  }

  return (
    <div className="space-y-5">
      <AuthHeading title={t("auth.consent.title")}>{t("auth.consent.subtitle")}</AuthHeading>

      <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{t("auth.consent.agreeingTitle")}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t("auth.consent.point1")}</li>
          <li>{t("auth.consent.point2")}</li>
          <li>{t("auth.consent.point3")}</li>
          <li>{t("auth.consent.point4")}</li>
        </ul>
        <p>
          {interleave(t("auth.consent.privacyNote", { privacy: slot(0) }), [
            <Link key="privacy" to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
              {t("auth.consent.privacyLink")}
            </Link>,
          ])}
        </p>
      </div>

      <Button size="lg" className="h-auto min-h-11 w-full whitespace-normal py-2" onClick={approve} disabled={status === "submitting"}>
        {status === "submitting" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          t("auth.consent.approve")
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t("auth.consent.unexpected")}</p>
    </div>
  );
}
