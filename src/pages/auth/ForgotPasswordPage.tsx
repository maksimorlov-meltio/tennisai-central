import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "@/api/endpoints/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { interleave, slot, useT } from "@/lib/i18n";
import { AuthHeading, AuthStatus } from "@/components/auth/AuthStatus";
import { fetchSignupPolicy } from "./signupPolicy";

/**
 * Request a password-reset link.
 *
 * The confirmation screen is deliberately non-committal: the API returns the same
 * response whether or not the address belongs to an account, and this page must
 * not leak the difference either.
 */
export default function ForgotPasswordPage() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Whether this server can send mail at all. A property of the server, the
  // same for every address, so showing it reveals nothing about any account.
  const [mailUnavailable, setMailUnavailable] = useState(false);

  // Say so before asking for an address nothing can be sent to.
  useEffect(() => {
    let cancelled = false;
    void fetchSignupPolicy().then((p) => {
      if (!cancelled && p.emailAvailable === false) setMailUnavailable(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const address = email.trim();
    if (!address) return setError(t("auth.forgot.emptyEmail"));
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(address);
      setMailUnavailable(res?.data?.emailConfigured === false);
      setSentTo(address);
      setSent(true);
    } catch (err) {
      // Only transport / rate-limit failures land here — a successful request is
      // always a generic 200, so nothing here reveals whether the account exists.
      setError(err?.message || t("auth.forgot.failed"));
    } finally {
      setLoading(false);
    }
  };


  if (sent || mailUnavailable) {
    return (
      <AuthStatus
        icon={MailCheck}
        title={mailUnavailable ? t("auth.forgot.unavailableTitle") : t("auth.forgot.sentTitle")}
      >
        {mailUnavailable ? (
          <p className="text-sm text-muted-foreground">{t("accountStatus.forgot.unavailableBody")}</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {interleave(t("auth.forgot.sentBody", { email: slot(0) }), [
              <span key="email" className="break-all font-medium text-foreground">{sentTo}</span>,
            ])}
          </p>
        )}
        <div className="flex flex-col items-center gap-2">
          <Button asChild>
            <Link to="/login">{t("auth.backToLogin")}</Link>
          </Button>
          {!mailUnavailable && (
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setError("");
              }}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline coarse:min-h-11"
            >
              {t("auth.forgot.tryAgain")}
            </button>
          )}
        </div>
      </AuthStatus>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground coarse:min-h-11"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("auth.backToLogin")}
      </Link>
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthHeading title={t("auth.forgot.title")}>{t("auth.forgot.subtitle")}</AuthHeading>
        {error && <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
        <div className="space-y-1">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder={t("auth.emailPlaceholder")}
          />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={loading || !email.trim()}>
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("auth.forgot.submitting")}
            </>
          ) : (
            t("auth.forgot.submit")
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          {t("auth.forgot.remembered")}{" "}
          <Link to="/login" className="text-primary hover:underline">
            {t("auth.signIn")}
          </Link>
        </p>
      </form>
    </div>
  );
}
