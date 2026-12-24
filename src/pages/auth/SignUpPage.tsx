import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, MailCheck, X } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ageFromIsoDate, todayUtc, toIsoDate } from "@/lib/age";
import { accountErrorMessage } from "@/lib/accountErrors";
import { FALLBACK_SIGNUP_POLICY, fetchSignupPolicy, type SignupPolicy } from "./signupPolicy";
import type { UserRole } from "@/types";
import { interleave, slot, useT } from "@/lib/i18n";
import { AuthHeading, AuthStatus } from "@/components/auth/AuthStatus";

// Only the role keys live here; the label and blurb are looked up during render
// so a language switch reaches them (a module constant would freeze to "en").
// "observer" is the parent role. A parent links to their child on the
// Connections page and reads only that child; the server requires the account
// to belong to an adult.
const roles: UserRole[] = ["player", "coach", "observer"];

/** Mirrors PARENT_MIN_AGE in server/src/auth/routes.ts. */
const PARENT_MIN_AGE = 18;

/** One live-checked rule under the password box. */
function Rule({ met, children }: { met: boolean; children: React.ReactNode }) {
  const Icon = met ? Check : X;
  return (
    <li
      className={`flex items-center gap-1.5 ${met ? "text-primary" : "text-muted-foreground"}`}
      data-met={met}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export default function SignUpPage() {
  const { signUp } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const [role, setRole] = useState<UserRole | null>(null);
  const [form, setForm] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    guardianName: "",
    guardianEmail: "",
  });
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  /** Set on success: the outcomes need different words. */
  const [done, setDone] = useState<{ awaitingGuardian: boolean; needsEmailVerification: boolean } | null>(null);

  // The age of digital consent and the password minimum are the SERVER's, not
  // this form's. Rendering starts with the fallback and corrects itself, so the
  // form is never blocked on this request.
  const [policy, setPolicy] = useState<SignupPolicy>(FALLBACK_SIGNUP_POLICY);
  useEffect(() => {
    let cancelled = false;
    void fetchSignupPolicy().then((p) => {
      if (!cancelled) setPolicy(p);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  // Derived, not stored: the age comes from the date of birth on every render,
  // so it can never drift out of step with what the field says.
  //
  // UTC, NOT the browser's local day — deliberately, because the SERVER decides
  // in UTC. East of UTC the two calendars disagree for a few hours after local
  // midnight, and if this form used the local day it would hide the guardian
  // fields on someone's 16th birthday morning while the server still counted
  // them as 15 — leaving them with an error asking for fields that are not on
  // the screen. Agreeing with the server costs a UTC+ user a couple of hours of
  // being asked for a guardian they no longer need, which is the safe direction.
  const age = form.dateOfBirth ? ageFromIsoDate(form.dateOfBirth, todayUtc()) : null;
  const dateOfBirthInvalid = form.dateOfBirth !== "" && age === null;
  const isParent = role === "observer";
  const parentTooYoung = isParent && age !== null && age < PARENT_MIN_AGE;
  // A parent account has no guardian route in: it is refused instead.
  const isMinor = !isParent && age !== null && age < policy.minorAgeThreshold;

  // Said before anyone fills the form in, not after they submit it.
  const signupClosed = policy.signupOpen === false;
  const noMinorAccounts = policy.emailAvailable === false;
  const minorBlocked = isMinor && noMinorAccounts;

  const passwordLongEnough = form.password.length >= policy.passwordMinLength;
  const passwordsMatch = form.password.length > 0 && form.password === form.confirmPassword;
  const passwordTouched = form.password.length > 0 || form.confirmPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (signupClosed || minorBlocked) return;
    if (!role) return setError(t("auth.signUp.errors.role"));
    if (!form.dateOfBirth) return setError(t("auth.signUp.errors.dateOfBirthMissing"));
    if (age === null) return setError(t("auth.signUp.errors.dateOfBirthInvalid"));
    if (parentTooYoung) return setError(t("parent.signup.tooYoung", { age: PARENT_MIN_AGE }));
    if (!passwordLongEnough)
      return setError(t("auth.signUp.errors.passwordLength", { count: policy.passwordMinLength }));
    if (form.password !== form.confirmPassword) return setError(t("auth.signUp.errors.passwordMismatch"));
    if (isMinor && (!form.guardianName.trim() || !form.guardianEmail.trim())) {
      return setError(t("auth.signUp.errors.guardianMissing"));
    }
    if (isMinor && form.guardianEmail.trim().toLowerCase() === form.email.trim().toLowerCase()) {
      return setError(t("auth.signUp.errors.guardianSameEmail"));
    }
    if (!termsAccepted) return setError(t("auth.signUp.errors.terms"));

    setLoading(true);
    try {
      const result = await signUp({
        email: form.email,
        password: form.password,
        confirmPassword: form.confirmPassword,
        firstName: form.firstName,
        lastName: form.lastName,
        role,
        dateOfBirth: form.dateOfBirth,
        // Derived from the date of birth rather than self-declared. The server
        // ignores it whenever a date of birth is present; it is still sent so an
        // older API that only understands the checkbox keeps working.
        ageConfirmed: !isMinor,
        termsAccepted,
        ...(isMinor
          ? { guardianName: form.guardianName.trim(), guardianEmail: form.guardianEmail.trim() }
          : {}),
      });
      setDone({ awaitingGuardian: isMinor, needsEmailVerification: result.needsEmailVerification });
    } catch (err) {
      setError(accountErrorMessage(err, t("auth.signUp.errors.failed"), policy.minorAgeThreshold));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    const { awaitingGuardian, needsEmailVerification } = done;
    return (
      <AuthStatus
        icon={MailCheck}
        title={
          awaitingGuardian
            ? t("auth.signUp.done.waiting")
            : needsEmailVerification
              ? t("auth.signUp.done.checkEmail")
              : t("accountStatus.signup.createdTitle")
        }
      >
        <p className="text-sm text-muted-foreground">
          {awaitingGuardian
            ? t("accountStatus.signup.guardianEmailed")
            : needsEmailVerification
              ? t("accountStatus.signup.verifyEmailed")
              : t("accountStatus.signup.canSignIn")}
        </p>
        {awaitingGuardian && needsEmailVerification && (
          <p className="text-sm text-muted-foreground">{t("accountStatus.signup.alsoVerify")}</p>
        )}
        <div className="flex flex-col items-center gap-2">
          <Button variant="outline" size="lg" className="w-full" onClick={() => navigate("/login")}>
            {t("auth.goToLogin")}
          </Button>
          {/* The resend link is about EMAIL VERIFICATION, which is not what a
              minor is waiting on — offering it here would send them chasing the
              wrong email. */}
          {!awaitingGuardian && needsEmailVerification && (
            <button
              type="button"
              onClick={() => navigate("/verify-email")}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline coarse:min-h-11"
            >
              {t("auth.signUp.done.resend")}
            </button>
          )}
        </div>
      </AuthStatus>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <AuthHeading title={t("auth.signUp.title")}>{t("auth.signUp.subtitle")}</AuthHeading>
      {(signupClosed || (noMinorAccounts && !isParent)) && (
        <p role="status" className="rounded-md border border-border bg-muted/50 p-3 text-sm text-foreground">
          {signupClosed
            ? t("accountStatus.error.signup_mail_unavailable")
            : t("accountStatus.error.guardian_mail_unavailable", { age: policy.minorAgeThreshold })}
        </p>
      )}
      {error && <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
      {/* Role selector */}
      <div className="grid gap-2 sm:grid-cols-3">
        {roles.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={role === r}
            onClick={() => setRole(r)}
            className={`min-h-14 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors sm:p-3 sm:text-center ${
              role === r
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            <div className="font-medium">{t(`auth.signUp.roles.${r}.label`)}</div>
            <div className="mt-0.5 text-xs leading-tight sm:mt-1">{t(`auth.signUp.roles.${r}.description`)}</div>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label htmlFor="firstName">{t("auth.signUp.firstName")}</Label>
          <Input id="firstName" value={form.firstName} onChange={(e) => update("firstName", e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="lastName">{t("auth.signUp.lastName")}</Label>
          <Input id="lastName" value={form.lastName} onChange={(e) => update("lastName", e.target.value)} required />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="email">{t("auth.email")}</Label>
        <Input id="email" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} required />
      </div>

      {/* Date of birth replaces the old "I am 16 or older" tick. The product
          ships ITF JUNIOR calendars, so under-16s are core users rather than an
          edge case — they need a way in, not a box they have to lie in. */}
      <div className="space-y-1">
        <Label htmlFor="dateOfBirth">{t("auth.signUp.dateOfBirth")}</Label>
        <Input
          id="dateOfBirth"
          type="date"
          value={form.dateOfBirth}
          max={toIsoDate(todayUtc())}
          onChange={(e) => update("dateOfBirth", e.target.value)}
          aria-describedby="dob-hint"
          aria-invalid={dateOfBirthInvalid || undefined}
          required
        />
        <p id="dob-hint" className="text-xs text-muted-foreground">
          {dateOfBirthInvalid
            ? t("auth.signUp.dateOfBirthInvalid")
            : isParent
              ? t("parent.signup.hint", { age: PARENT_MIN_AGE })
              : noMinorAccounts
                ? null
                : t("auth.signUp.dateOfBirthHint", { age: policy.minorAgeThreshold })}
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="password">{t("auth.password")}</Label>
        <Input
          id="password"
          type="password"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          aria-describedby="password-rules"
          required
        />
        {/* The rule, stated up front and checked as you type — rather than
            revealed only by a rejected submit. */}
        <ul id="password-rules" className="space-y-0.5 pt-0.5 text-xs" aria-live="polite">
          <Rule met={passwordLongEnough}>{t("auth.signUp.ruleLength", { count: policy.passwordMinLength })}</Rule>
          {passwordTouched && <Rule met={passwordsMatch}>{t("auth.signUp.ruleMatch")}</Rule>}
        </ul>
      </div>
      <div className="space-y-1">
        <Label htmlFor="confirmPassword">{t("auth.signUp.confirmPassword")}</Label>
        <Input id="confirmPassword" type="password" value={form.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} required />
      </div>

      {/* Shown only below the age of digital consent — which is the SERVER's
          number (GDPR leaves it to each member state: Spain 14, Germany 16). */}
      {isMinor && !minorBlocked && (
        <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-foreground">{t("auth.signUp.guardian.title")}</h3>
            <p className="text-xs text-muted-foreground">
              {t("auth.signUp.guardian.body", { age: policy.minorAgeThreshold })}
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="guardianName">{t("auth.signUp.guardian.name")}</Label>
            <Input
              id="guardianName"
              value={form.guardianName}
              onChange={(e) => update("guardianName", e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="guardianEmail">{t("auth.signUp.guardian.email")}</Label>
            <Input
              id="guardianEmail"
              type="email"
              value={form.guardianEmail}
              onChange={(e) => update("guardianEmail", e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">{t("auth.signUp.guardian.emailHint")}</p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Checkbox id="terms" checked={termsAccepted} onCheckedChange={(v) => setTermsAccepted(!!v)} />
        <Label htmlFor="terms" className="text-sm leading-snug text-muted-foreground coarse:py-3.5">
          {/* One sentence with two links in it: the copy carries {terms} and
              {privacy} as slots so Spanish can order them its own way, and the
              filled slots are split back out to hang the <Link>s on. */}
          {interleave(t("auth.signUp.terms", { terms: slot(0), privacy: slot(1) }), [
            <Link key="terms" to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:no-underline">
              {t("auth.signUp.termsLink")}
            </Link>,
            <Link key="privacy" to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:no-underline">
              {t("auth.signUp.privacyLink")}
            </Link>,
          ])}
        </Label>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading || signupClosed || minorBlocked}>{loading ? t("auth.signUp.submitting") : t("auth.signUp.submit")}</Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.signUp.haveAccount")}{" "}
        <Link to="/login" className="text-primary hover:underline coarse:inline-flex coarse:min-h-11 coarse:items-center">{t("auth.signIn")}</Link>
      </p>
    </form>
  );
}
