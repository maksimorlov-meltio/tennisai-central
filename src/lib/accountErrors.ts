import { t } from "@/lib/i18n";

/** Server refusal codes that have their own wording in both languages. */
const CODES = new Set([
  "signup_mail_unavailable",
  "guardian_mail_unavailable",
  "verification_send_failed",
  "guardian_send_failed",
  "guardian_consent_pending",
  "guardian_consent_not_sent",
  "guardian_consent_expired",
  "email_unverified_no_mail",
]);

/** The translated sentence for a failed sign-up or sign-in, else the server's own. */
export function accountErrorMessage(err: unknown, fallback: string, age?: number): string {
  const e = (err ?? {}) as { status?: number; code?: string; message?: string };
  if (e.status === 429) return t("accountStatus.error.too_many_attempts");
  if (e.code && CODES.has(e.code)) return t(`accountStatus.error.${e.code}`, { age: age ?? "" });
  return e.message || fallback;
}
