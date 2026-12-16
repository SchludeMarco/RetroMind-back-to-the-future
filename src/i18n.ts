// Display language: American English by default, German selectable, like
// RetroMind (its lib/i18n.ts). RetroMind hands its language over as ?lang=de
// when it links here; that choice is kept in this browser.
//
// Usage: tr('Settings', 'Einstellungen'), English first, German second.

export type Lang = 'en' | 'de';

const KEY = 'retromind.lang';

function readInitial(): Lang {
  try {
    const fromLink = new URLSearchParams(window.location.search).get('lang');
    if (fromLink === 'en' || fromLink === 'de') {
      localStorage.setItem(KEY, fromLink);
      return fromLink;
    }
    const stored = localStorage.getItem(KEY);
    if (stored === 'en' || stored === 'de') return stored;
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** The language for this page load. */
export const LANG: Lang = readInitial();
export const isGerman = LANG === 'de';
/** BCP 47 locale for dates and numbers. */
export const LOCALE = isGerman ? 'de-DE' : 'en-US';

try {
  document.documentElement.lang = isGerman ? 'de' : 'en-US';
} catch {
  /* no DOM */
}

export function tr<T>(en: T, de: T): T {
  return isGerman ? de : en;
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* ignore */
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('lang');
  window.location.replace(url.toString());
}
