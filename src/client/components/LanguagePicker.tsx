import { getLocale, LOCALE_NAMES, locales, m, setLocale } from "../i18n";

/** English / Norsk. Switching reloads the page; the room reconnects by itself. */
export function LanguagePicker({ className = "" }: { className?: string }) {
  const current = getLocale();
  return (
    <div className={`flex items-center gap-1 text-sm ${className}`} role="group" aria-label={m.language()}>
      {locales.map((locale) => (
        <button
          key={locale}
          lang={locale}
          aria-pressed={locale === current}
          className={`rounded-lg px-3 py-1.5 ${locale === current ? "bg-ink text-white" : "text-stone-600 hover:bg-stone-200"}`}
          onClick={() => locale !== current && setLocale(locale)}
        >
          {LOCALE_NAMES[locale]}
        </button>
      ))}
    </div>
  );
}
