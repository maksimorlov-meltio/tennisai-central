import { Link, useLocation } from "react-router-dom";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useT } from "@/lib/i18n";

export function Navbar() {
  const location = useLocation();
  const isLanding = location.pathname === "/";
  const { t } = useT();

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b",
        // On the landing page the bar is part of the court; elsewhere it is paper.
        isLanding
          ? "on-court border-border bg-background"
          : "border-border/50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
      )}
    >
      <div className="container flex h-16 items-center justify-between px-4 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 coarse:min-h-11">
          <div aria-hidden className={cn("flex h-7 w-7 shrink-0 items-center justify-center", isLanding ? "bg-ink" : "bg-primary")}>
            <span className={cn("text-sm font-bold", isLanding ? "text-ink-foreground" : "text-primary-foreground")}>T</span>
          </div>
          <span className="whitespace-nowrap text-base font-bold tracking-tight text-foreground">
            {t("navbar.brand")}
          </span>
        </Link>

        {isLanding && (
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
            <a href="#how-it-works" className="hover:text-foreground coarse:inline-flex coarse:min-h-11 coarse:items-center">{t("navbar.howItWorks")}</a>
            <a href="#pricing" className="hover:text-foreground coarse:inline-flex coarse:min-h-11 coarse:items-center">{t("navbar.access")}</a>
          </nav>
        )}

        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageToggle />
          <ThemeToggle />
          {/* Tighter side padding below `sm`: "Iniciar sesión" is wider than
              "Sign in", and at 320 px the bar otherwise runs 4 px past the
              screen edge in Spanish. */}
          <Button variant="ghost" size="sm" className="px-2 sm:px-3" asChild>
            <Link to="/login">{t("navbar.signIn")}</Link>
          </Button>
          <Button size="sm" className="hidden sm:inline-flex" asChild>
            <Link to="/signup">{t("navbar.getStarted")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
