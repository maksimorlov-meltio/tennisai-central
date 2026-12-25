import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Mail } from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";
import { CourtBackdrop } from "@/components/courts/CourtBackdrop";
import { LegalToken } from "@/components/legal/LegalToken";
import { useT } from "@/lib/i18n";
import { DEMO_CONTACT_EMAIL, isUnresolved } from "@/lib/legal/companyDetails";

// ── Content ───────────────────────────────────────────────
// Key stems only. The strings themselves live in `landing.*` in
// src/locales/{en,es}.json, and are resolved inside the component: a
// module-level array built from `t()` would be evaluated once at import and
// then keep serving English after someone switches the language.
//
// Every line on this page describes something the running product does. No
// testimonials, no user counts, no prices, and nothing about AI while those
// features are switched off.
const ROLES = ["player", "coach", "parent", "academy"] as const;
const POINTS = ["point1", "point2", "point3"] as const;
const FEATURES = ["log", "calendar", "tournaments", "strings"] as const;
const STEPS = ["step1", "step2", "step3"] as const;

const FOOTER_LINK =
  "hover:text-foreground coarse:inline-flex coarse:min-h-11 coarse:min-w-11 coarse:items-center coarse:justify-center";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{children}</p>;
}

function SectionHead({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <Reveal className="max-w-2xl">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 text-3xl font-extrabold leading-[1.05] text-foreground md:text-4xl [text-wrap:balance]">{title}</h2>
    </Reveal>
  );
}

const Index = () => {
  const { t } = useT();

  // The demo button is a plain mailto: — no form, no backend, nothing to
  // capture a stranger's address into. Until someone fills the constant in
  // (src/lib/legal/companyDetails.ts) it has no mailbox behind it, and the
  // page says so beside the button rather than looking like a working CTA.
  const demoAddressPending = isUnresolved(DEMO_CONTACT_EMAIL);
  const demoHref = `mailto:${DEMO_CONTACT_EMAIL}?subject=${encodeURIComponent(t("landing.demo.subject"))}`;

  return (
    <div className="bg-background">
      {/* ── Hero: looking down at a court at dusk ─────────── */}
      <section
        data-landing-hero=""
        className="on-court relative isolate flex min-h-[calc(100svh-4rem)] flex-col justify-end lg:max-h-[54rem] lg:justify-center"
      >
        <CourtBackdrop layout="hero" className="-z-10" />
        <div className="court-fade-top container max-w-7xl px-5 pb-8 pt-52 [--fade:13rem] sm:px-8 lg:py-24 [@media(max-height:700px)_and_(max-width:1023px)]:pt-24 [@media(max-height:700px)_and_(max-width:1023px)]:[--fade:6rem]">
          <div className="max-w-xl lg:max-w-[36rem]">
            <p className="animate-rise-in text-xs font-bold uppercase leading-relaxed tracking-[0.16em] text-primary [text-wrap:balance]">
              {t("landing.hero.eyebrow")}
            </p>
            <h1 className="mt-4 animate-rise-in text-[length:clamp(2.75rem,12vw,3.75rem)] font-extrabold leading-[0.95] tracking-[-0.035em] [animation-delay:60ms] [text-wrap:balance] lg:text-[length:clamp(4rem,5.6vw,5.25rem)] lg:leading-[0.94]">
              {t("landing.hero.title")}
            </h1>
            <p className="mt-5 max-w-md animate-rise-in text-base leading-relaxed text-muted-foreground [animation-delay:120ms] lg:mt-8 lg:text-xl">
              {t("landing.hero.subtitle")}
            </p>
            <div className="mt-7 flex animate-rise-in flex-col gap-3 [animation-delay:180ms] sm:flex-row lg:mt-10">
              <Button size="lg" className="h-12 px-9 font-semibold" asChild>
                <Link to="/signup">{t("landing.hero.ctaPrimary")}</Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-9 font-semibold" asChild>
                <Link to="/login">{t("landing.hero.ctaSecondary")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Who it's for ──────────────────────────────────── */}
      <section id="roles" className="scroll-mt-20 border-b border-foreground/15">
        <div className="container max-w-7xl px-5 py-16 sm:px-8 md:py-24">
          <SectionHead eyebrow={t("landing.roles.eyebrow")} title={t("landing.roles.title")} />
          {/* Each card is three rows — name, one-line summary, list — and takes
              those rows from this grid (subgrid) rather than sizing them
              itself. A summary that wraps to two lines in one card therefore
              moves the list down in every card beside it, and the three parts
              line up straight across the row at any width or language. */}
          <div className="mt-10 grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((role, i) => (
              // The card itself is always there; only its contents rise in.
              // Fading the whole card would leave a grey slab (the grid's
              // hairline colour) where a card has not been scrolled to yet.
              <article
                key={role}
                className="row-span-3 grid grid-rows-subgrid gap-y-0 border-t-4 border-primary bg-card"
              >
                <Reveal delay={i * 60} className="row-span-3 grid grid-rows-subgrid gap-y-0 px-6 pb-8 pt-6">
                  <h3 className="text-2xl font-bold text-foreground">{t(`landing.roles.${role}.title`)}</h3>
                  <p className="mt-2 text-base font-medium leading-snug text-foreground [text-wrap:balance]">
                    {t(`landing.roles.${role}.desc`)}
                  </p>
                  <ul className="mt-5 space-y-3 border-t border-border pt-5 text-sm leading-relaxed text-muted-foreground">
                    {POINTS.map((point) => (
                      <li key={point} className="flex gap-3">
                        <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 bg-primary" />
                        <span className="[text-wrap:balance]">{t(`landing.roles.${role}.${point}`)}</span>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── What's in it ──────────────────────────────────── */}
      <section id="features" className="scroll-mt-20 border-b border-foreground/15">
        <div className="container max-w-7xl px-5 py-16 sm:px-8 md:py-24">
          <SectionHead eyebrow={t("landing.features.eyebrow")} title={t("landing.features.title")} />
          <div className="mt-10 grid grid-cols-1 gap-x-10 md:grid-cols-2">
            {FEATURES.map((key, i) => (
              <Reveal key={key} delay={(i % 2) * 60} className="border-t border-border py-6">
                <h3 className="text-xl font-bold text-foreground">{t(`landing.features.${key}.title`)}</h3>
                <p className="mt-2 max-w-md text-base leading-relaxed text-muted-foreground">
                  {t(`landing.features.${key}.desc`)}
                </p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────── */}
      <section id="how-it-works" className="scroll-mt-20 border-b border-foreground/15">
        <div className="container max-w-7xl px-5 py-16 sm:px-8 md:py-24">
          <Reveal>
            <Eyebrow>{t("landing.how.eyebrow")}</Eyebrow>
            {/* A numbered list down the page on a phone; three columns side by
                side once there is room for them. */}
            <ol className="mt-6 grid gap-x-10 lg:grid-cols-3">
              {STEPS.map((key) => (
                <li
                  key={key}
                  className="grid grid-cols-[auto_1fr] gap-5 border-t border-border py-5 lg:grid-cols-1 lg:content-start lg:gap-3 lg:py-6"
                >
                  <span className="font-mono text-xl font-bold text-primary">{t(`landing.how.${key}.n`)}</span>
                  <p className="text-base leading-relaxed text-muted-foreground md:text-lg [text-wrap:pretty]">
                    <span className="font-semibold text-foreground">{t(`landing.how.${key}.lead`)}</span>{" "}
                    {t(`landing.how.${key}.desc`)}
                  </p>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* ── Access, on the court again ────────────────────── */}
      <section id="pricing" className="on-court relative isolate scroll-mt-16">
        <CourtBackdrop layout="band" className="-z-10" />
        <div className="court-fade-top container max-w-7xl px-5 pb-14 pt-44 [--fade:11rem] sm:px-8 lg:py-28">
          <Reveal className="max-w-xl">
            <Eyebrow>{t("landing.access.eyebrow")}</Eyebrow>
            <h2 className="mt-3 text-4xl font-extrabold leading-[1] md:text-6xl">{t("landing.access.title")}</h2>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t("landing.access.desc")}</p>
            <div className="mt-8">
              <Button size="lg" className="h-12 w-full px-9 font-semibold sm:w-auto" asChild>
                <Link to="/signup">{t("landing.access.cta")}</Link>
              </Button>
            </div>
            <div id="demo" className="mt-10 border-t border-border pt-6">
              <p className="text-sm leading-relaxed text-muted-foreground">{t("landing.demo.desc")}</p>
              <Button
                size="lg"
                variant="outline"
                className="mt-4 h-auto min-h-11 w-full whitespace-normal py-2 font-semibold sm:w-auto"
                asChild
              >
                <a href={demoHref}>
                  <Mail aria-hidden />
                  {t("landing.demo.cta")}
                </a>
              </Button>
              {demoAddressPending && (
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  <span>{t("landing.demo.addressPending")}</span> <span>{t("landing.demo.addressLabel")}</span>{" "}
                  <LegalToken value={DEMO_CONTACT_EMAIL} />
                </p>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────── */}
      <footer className="py-10">
        <div className="container flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-muted-foreground sm:px-8">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 bg-primary" />
            {/* Substituted by hand rather than through `t(key, { year })`:
                the translator runs every interpolated value through
                Intl.NumberFormat, which renders 2026 as "2,026". A year is
                the one number that must never be group-separated. */}
            {t("landing.footer.copyright").replace("{year}", String(new Date().getFullYear()))}
          </span>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href="#how-it-works" className={FOOTER_LINK}>{t("landing.footer.how")}</a>
            <a href="#pricing" className={FOOTER_LINK}>{t("landing.footer.access")}</a>
            <Link to="/login" className={FOOTER_LINK}>{t("landing.footer.signIn")}</Link>
            <Link to="/privacy" className={FOOTER_LINK}>{t("landing.footer.privacy")}</Link>
            <Link to="/terms" className={FOOTER_LINK}>{t("landing.footer.terms")}</Link>
            <Link to="/status" className={FOOTER_LINK}>{t("landing.footer.status")}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Index;
