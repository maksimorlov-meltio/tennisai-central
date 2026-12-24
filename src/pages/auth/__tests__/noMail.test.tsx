// What the sign-up, sign-in, reset and verification screens say on a server
// that cannot send mail: never that something was emailed, and what can be done.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import en from "@/locales/en.json";
import { ApiError } from "@/api/client";
import { LocaleProvider } from "@/lib/i18n";
import es from "@/locales/es.json";
import { todayUtc, toIsoDate } from "@/lib/age";
import SignUpPage from "@/pages/auth/SignUpPage";
import LoginPage from "@/pages/auth/LoginPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import VerifyEmailPage from "@/pages/auth/VerifyEmailPage";

if (!("ResizeObserver" in globalThis)) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const signUp = vi.fn();
const login = vi.fn();
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ signUp, login }) }));

let policy: Record<string, unknown> = {};
vi.mock("@/api/client", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@/api/client")),
  apiClient: { get: vi.fn(async () => ({ data: policy })), post: vi.fn() },
}));

const A = en.accountStatus;

async function show(page: React.ReactNode) {
  render(
    <LocaleProvider>
      <MemoryRouter>{page}</MemoryRouter>
    </LocaleProvider>,
  );
  await act(async () => {});
}
const dobForAge = (years: number) => {
  const t = todayUtc();
  return toIsoDate({ year: t.year - years, month: t.month, day: t.day });
};
const setDob = (years: number) =>
  fireEvent.change(screen.getByLabelText(en.auth.signUp.dateOfBirth), { target: { value: dobForAge(years) } });
const submit = () => screen.getByRole("button", { name: en.auth.signUp.submit });

beforeEach(() => {
  localStorage.setItem("tennisai_locale", "en");
  policy = { minorAgeThreshold: 14, passwordMinLength: 8, signupOpen: true, emailAvailable: false };
  signUp.mockReset();
  login.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("sign-up", () => {
  const notice = A.error.guardian_mail_unavailable.replace(/\{age\}/g, "14");

  it("says before anything is typed that under-14s cannot join yet", async () => {
    await show(<SignUpPage />);
    expect(screen.getByRole("status")).toHaveTextContent(notice);
  });

  it("asks a 13-year-old for no guardian and will not submit", async () => {
    await show(<SignUpPage />);
    setDob(13);
    expect(screen.queryByLabelText(en.auth.signUp.guardian.name)).toBeNull();
    expect(submit()).toBeDisabled();
    setDob(15);
    expect(submit()).toBeEnabled();
  });

  it("says when nobody can sign up at all, in Spanish too", async () => {
    policy = { ...policy, signupOpen: false };
    localStorage.setItem("tennisai_locale", "es");
    await show(<SignUpPage />);
    expect(screen.getByRole("status")).toHaveTextContent(es.accountStatus.error.signup_mail_unavailable);
    expect(screen.getByRole("button", { name: es.auth.signUp.submit })).toBeDisabled();
  });

  it("does not head an adult's success screen 'Check your email'", async () => {
    signUp.mockResolvedValue({ needsEmailVerification: false });
    await show(<SignUpPage />);
    fireEvent.click(screen.getByText(en.auth.signUp.roles.player.label));
    setDob(30);
    fireEvent.change(screen.getByLabelText(en.auth.password), { target: { value: "long-enough-now" } });
    fireEvent.change(screen.getByLabelText(en.auth.signUp.confirmPassword), { target: { value: "long-enough-now" } });
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => void fireEvent.submit(submit().closest("form")!));
    expect(screen.getByRole("heading", { name: A.signup.createdTitle })).toBeInTheDocument();
    expect(screen.getByText(A.signup.canSignIn)).toBeInTheDocument();
    expect(screen.queryByText(en.auth.signUp.done.checkEmail)).toBeNull();
    expect(screen.queryByText(en.auth.signUp.done.resend)).toBeNull();
  });
});

describe("sign-in", () => {
  async function attempt(error: ApiError) {
    login.mockRejectedValue(error);
    await show(<LoginPage />);
    await act(async () => void fireEvent.submit(screen.getByLabelText(en.auth.email).closest("form")!));
  }

  it("does not send a child to look for an email that was never sent", async () => {
    await attempt(new ApiError(423, "x", "guardian_consent_not_sent"));
    expect(screen.getByRole("status")).toHaveTextContent(A.error.guardian_consent_not_sent);
    expect(screen.queryByText(en.auth.login.guardian.hint)).toBeNull();
  });

  it("keeps the inbox hint when a link really was sent", async () => {
    await attempt(new ApiError(423, "x", "guardian_consent_pending"));
    expect(screen.getByText(en.auth.login.guardian.hint)).toBeInTheDocument();
  });

  it("offers no resend when the server cannot send", async () => {
    await attempt(new ApiError(403, "x", "email_unverified_no_mail"));
    expect(screen.queryByRole("link", { name: en.auth.login.resend })).toBeNull();
  });
});

describe("reset and verification", () => {
  it("says up front that no reset link can be sent, and that the coach cannot do it", async () => {
    await show(<ForgotPasswordPage />);
    expect(screen.getByText(A.forgot.unavailableBody)).toBeInTheDocument();
    expect(screen.queryByLabelText(en.auth.email)).toBeNull();
  });

  it("does not claim a verification link was sent", async () => {
    await show(<VerifyEmailPage />);
    expect(screen.getByText(A.verify.noMailBody)).toBeInTheDocument();
    expect(screen.queryByText(en.auth.verify.promptBody)).toBeNull();
  });
});
