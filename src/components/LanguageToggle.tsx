import { Button } from "@/components/ui/button";
import { useT, SUPPORTED_LOCALES } from "@/lib/i18n";

/** Small icon-button toggle between the two supported locales, for signed-out
 * pages: they have no account menu to hang a fuller switcher off. */
export function LanguageToggle() {
  const { t, locale, setLocale } = useT();
  const nextLocale = SUPPORTED_LOCALES[(SUPPORTED_LOCALES.indexOf(locale) + 1) % SUPPORTED_LOCALES.length];

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setLocale(nextLocale)}
      aria-label={t("language.switchAria")}
      title={t("language.switchAria")}
      className="text-xs font-bold uppercase"
    >
      {locale}
    </Button>
  );
}
