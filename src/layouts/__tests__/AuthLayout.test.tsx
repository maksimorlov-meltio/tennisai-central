// The one shell behind every signed-out account page.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthLayout } from "@/layouts/AuthLayout";
import LoginPage from "@/pages/auth/LoginPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/auth/ResetPasswordPage";
import VerifyEmailPage from "@/pages/auth/VerifyEmailPage";
import GuardianConsentPage from "@/pages/auth/GuardianConsentPage";
import { LocaleProvider } from "@/lib/i18n";
import en from "@/locales/en.json";

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ login: vi.fn() }) }));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LocaleProvider>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/guardian-consent" element={<GuardianConsentPage />} />
          </Route>
        </Routes>
      </LocaleProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe("auth shell", () => {
  it.each([
    ["/login", en.auth.login.title],
    ["/forgot-password", en.auth.forgot.title],
    ["/reset-password?token=x", en.auth.reset.title],
    ["/reset-password", en.auth.reset.noTokenTitle],
    ["/verify-email", en.auth.verify.promptTitle],
    ["/guardian-consent?token=x", en.auth.consent.title],
    ["/guardian-consent", en.auth.consent.errorTitle],
  ])("puts %s in the panel, in front of the court, under one h1", (path, title) => {
    const { container } = renderAt(path);

    expect(container.querySelectorAll('[data-court-backdrop="auth"]')).toHaveLength(1);
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("offers the way home, the language and the theme on every page", () => {
    renderAt("/login");
    const header = within(screen.getByRole("banner"));

    expect(header.getByRole("link", { name: en.navbar.brand })).toHaveAttribute("href", "/");
    expect(header.getByRole("button", { name: en.language.switchAria })).toBeInTheDocument();
    expect(header.getByRole("button", { name: en.common.theme.toggle })).toBeInTheDocument();
  });
});
