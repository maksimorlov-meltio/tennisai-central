import { Link, Outlet } from "react-router-dom";
import { CourtBackdrop } from "@/components/courts/CourtBackdrop";
import { LanguageToggle } from "@/components/LanguageToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useT } from "@/lib/i18n";

// The one shell for every signed-out account page: sign in, sign up, forgotten
// and new password, e-mail verification and guardian approval. The court is
// behind, the form is a plain panel in front of it. Pages render only the
// content of the panel.
export function AuthLayout() {
  const { t } = useT();

  return (
    <div className="relative isolate flex min-h-screen flex-col bg-court-apron">
      {/* A band above the panel on a phone; the whole screen from `lg`. */}
      <CourtBackdrop layout="auth" className="-z-10 bottom-auto h-72 sm:fixed sm:bottom-0 sm:h-auto" />

      <header className="on-court">
        <div className="container flex h-16 items-center justify-between px-5 lg:px-8">
          <Link to="/" className="flex min-h-11 items-center gap-2.5">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center bg-ink">
              <span className="text-sm font-bold text-ink-foreground">T</span>
            </span>
            <span className="text-base font-bold tracking-tight text-foreground">{t("navbar.brand")}</span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col pt-28 lg:container lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:px-8 lg:pb-10 lg:pt-4">
        <p className="on-court hidden max-w-xl self-end pb-6 text-5xl font-extrabold leading-[0.98] tracking-[-0.03em] lg:block">
          {t("landing.hero.title")}
        </p>
        <main
          data-auth-panel=""
          className="w-full flex-1 border-t-4 border-primary bg-card px-5 pb-10 pt-7 text-card-foreground sm:mx-auto sm:max-w-md sm:flex-none sm:border-x sm:border-b sm:border-x-border sm:border-b-border sm:px-8 sm:pb-8 lg:mx-0 lg:w-[28rem] lg:max-w-none lg:shrink-0 [&_input]:h-11"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
