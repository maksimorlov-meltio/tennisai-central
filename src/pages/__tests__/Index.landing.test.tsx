// The public landing page.
//
// Every assertion matches against the value in the locale bundle rather than a
// literal typed here: `t()` falls back to returning the KEY when a lookup
// misses, so a test written against a hard-coded English sentence would pass
// happily while the page rendered "landing.hero.title" to a visitor. Comparing
// against en.json / es.json is what actually proves the key resolves.

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LocaleProvider } from "@/lib/i18n";
import en from "@/locales/en.json";
import es from "@/locales/es.json";
import { DEMO_CONTACT_EMAIL } from "@/lib/legal/companyDetails";
import Index from "@/pages/Index";

function renderLanding(locale: "en" | "es") {
  localStorage.setItem("tennisai_locale", locale);
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <Index />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  cleanup();
  // The translator keeps the active locale in a module-level variable, so a
  // Spanish test would otherwise leak into whatever renders next.
  localStorage.setItem("tennisai_locale", "en");
  render(
    <LocaleProvider>
      <span />
    </LocaleProvider>,
  );
  cleanup();
  localStorage.clear();
});

describe("landing page — English", () => {
  it("renders the hero, and no unresolved translation key anywhere on the page", () => {
    const { container } = renderLanding("en");

    expect(screen.getByRole("heading", { level: 1, name: en.landing.hero.title })).toBeInTheDocument();
    expect(screen.getByText(en.landing.hero.subtitle)).toBeInTheDocument();
    // A missed key renders as the key itself — "landing.foo.bar".
    expect(container.textContent).not.toMatch(/\blanding\.[a-z]/i);
  });

  it("puts the headline on a drawn court, with a ball over it and no image file", () => {
    const { container } = renderLanding("en");

    const hero = screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement;
    const backdrop = hero.querySelector('[data-court-backdrop="hero"]');
    expect(backdrop).not.toBeNull();
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    expect(backdrop?.querySelector("[data-court-plan]")).not.toBeNull();
    // Text on the court takes the court's tokens.
    expect(hero).toHaveClass("on-court");
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('[class*="animate-"] [data-court-plan]')).toBeNull();
    // One ball, over the hero; the closing band has none.
    expect(container.querySelectorAll("[data-court-ball]")).toHaveLength(1);
    expect(hero.querySelector("[data-court-ball]")).not.toBeNull();
  });

  it("offers sign-up and sign-in from the hero", () => {
    renderLanding("en");

    const hero = within(screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement);
    expect(hero.getByRole("link", { name: en.landing.hero.ctaPrimary })).toHaveAttribute("href", "/signup");
    expect(hero.getByRole("link", { name: en.landing.hero.ctaSecondary })).toHaveAttribute("href", "/login");
  });

  it("renders every section: roles, features, how it works, access", () => {
    const { container } = renderLanding("en");

    expect(screen.getByRole("heading", { name: en.landing.roles.title })).toBeInTheDocument();
    for (const key of ["log", "calendar", "tournaments", "strings"] as const) {
      expect(screen.getByRole("heading", { name: en.landing.features[key].title })).toBeInTheDocument();
    }
    for (const step of [en.landing.how.step1, en.landing.how.step2, en.landing.how.step3]) {
      expect(screen.getByText(step.lead)).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: en.landing.access.title })).toBeInTheDocument();
    // The landing page carries no section about junior players; the rules
    // for under-age accounts are explained where they apply, at sign-up and
    // in the privacy notice.
    expect(screen.queryByText(/junior|under-18/i)).toBeNull();
    // The in-page links in the header and footer still have somewhere to land.
    for (const id of ["how-it-works", "pricing", "demo"]) {
      expect(container.querySelector(`#${id}`)).not.toBeNull();
    }
  });

  it("describes all four roles, the academy among them", () => {
    renderLanding("en");

    for (const key of ["player", "coach", "parent", "academy"] as const) {
      const role = en.landing.roles[key];
      const card = screen.getByRole("heading", { name: role.title }).closest("article");
      expect(card).not.toBeNull();
      for (const line of [role.desc, role.point1, role.point2, role.point3]) {
        expect(within(card as HTMLElement).getByText(line)).toBeInTheDocument();
      }
    }
  });

  // AI features are switched off and payments are out of scope, so the page
  // must promise neither.
  it("claims no AI feature and quotes no price", () => {
    for (const bundle of [en, es]) {
      const copy = JSON.stringify(bundle.landing).replace(/Tennis AI/g, "");
      expect(copy).not.toMatch(/\bAI\b|\bIA\b|[€$]\s?\d|\d\s?€/);
    }
  });

  it("offers the demo as a mailto: built from the DEMO_CONTACT_EMAIL constant, with a prefilled subject", () => {
    renderLanding("en");

    const cta = screen.getByRole("link", { name: new RegExp(en.landing.demo.cta, "i") });
    const href = cta.getAttribute("href") ?? "";
    expect(href.startsWith(`mailto:${DEMO_CONTACT_EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(href.split("subject=")[1])).toBe(en.landing.demo.subject);
  });

  it("says out loud that the demo address is still a placeholder", () => {
    renderLanding("en");

    expect(screen.getByText(en.landing.demo.addressPending)).toBeInTheDocument();
    expect(screen.getByText(DEMO_CONTACT_EMAIL)).toBeInTheDocument();
  });

  it("links the footer to the privacy policy, the terms and the status page", () => {
    renderLanding("en");

    const footer = document.querySelector("footer");
    expect(footer).not.toBeNull();
    const hrefs = Array.from((footer as HTMLElement).querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/privacy", "/terms", "/status", "/login"]));
  });

  it("puts the current year in the copyright line rather than a frozen one", () => {
    renderLanding("en");

    const expected = en.landing.footer.copyright.replace("{year}", String(new Date().getFullYear()));
    // The line also holds the accent square, so the text is split across nodes.
    const footer = document.querySelector("footer") as HTMLElement;
    expect(footer.textContent).toContain(expected);
  });
});

describe("landing page — Spanish", () => {
  it("renders the Spanish hero and role cards, with no key left unresolved", () => {
    const { container } = renderLanding("es");

    expect(screen.getByRole("heading", { level: 1, name: es.landing.hero.title })).toBeInTheDocument();
    expect(screen.getByText(es.landing.hero.subtitle)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: es.landing.roles.coach.title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: es.landing.access.title })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\blanding\.[a-z]/i);
  });

  it("prefills the demo subject in Spanish", () => {
    renderLanding("es");

    const cta = screen.getByRole("link", { name: new RegExp(es.landing.demo.cta, "i") });
    const href = cta.getAttribute("href") ?? "";
    expect(decodeURIComponent(href.split("subject=")[1])).toBe(es.landing.demo.subject);
  });
});
