// Inside RetroMind (as RetroMind Horizon did since 2026-12-14; Marco: "sich
// anfühlen wie eine einzige App"). RetroMind opens this app as a full-screen
// layer in its own page (an iframe, behind a time-jump animation), so nobody
// leaves RetroMind and its music keeps playing. The address then carries:
//   embed=1   – running inside RetroMind
//   theme=…   – RetroMind's current design; Back to the Future keeps its own
//               neon night look in every design (Marco, 2026-12-16: "besser
//               an Back to the Future angelegt"), so it is only remembered
//   area=…    – the area to open (sprung, fest, vermutung, kapsel)
//   gt=…      – a short-lived guest token from the guest gate (middleware.js);
//               browsers block third-party cookies in iframes, so API calls
//               send it as a header instead. It is taken out of the address
//               right away.
// Messages to RetroMind go only to RetroMind's own address.

export const PARENT_ORIGINS = ['https://retromind.vercel.app'];

const params = new URLSearchParams(window.location.search);

export const EMBEDDED = params.get('embed') === '1' && window.parent !== window;

export const THEMES = ['klassisch', 'nachtschicht', 'retro-warm', 'fotoalbum'] as const;
export type RmTheme = (typeof THEMES)[number];

const THEME_KEY = 'retromind.theme';

function readTheme(): RmTheme | null {
  const fromLink = params.get('theme');
  try {
    if (fromLink && (THEMES as readonly string[]).includes(fromLink)) {
      localStorage.setItem(THEME_KEY, fromLink);
      return fromLink as RmTheme;
    }
    const stored = localStorage.getItem(THEME_KEY);
    if (stored && (THEMES as readonly string[]).includes(stored)) return stored as RmTheme;
  } catch {
    /* storage blocked */
  }
  return fromLink && (THEMES as readonly string[]).includes(fromLink) ? (fromLink as RmTheme) : null;
}

/** RetroMind's design (not applied: this app always keeps its own look). */
export const THEME: RmTheme | null = readTheme();

const TOKEN_KEY = 'bttf.guest';
let token = '';
try {
  token = params.get('gt') || sessionStorage.getItem(TOKEN_KEY) || '';
  if (params.get('gt')) sessionStorage.setItem(TOKEN_KEY, token);
} catch {
  token = params.get('gt') || '';
}

/** The area asked for in the address (?area=), if any. */
export const START_AREA = params.get('area') || '';

// Keep the address clean: no token, no one-time hints.
if (params.has('gt') || params.has('area')) {
  const url = new URL(window.location.href);
  url.searchParams.delete('gt');
  url.searchParams.delete('area');
  window.history.replaceState(null, '', url.toString());
}

/** Headers for our own API: the guest token when running inside RetroMind. */
export function guestHeaders(): Record<string, string> {
  return token ? { 'x-tt-guest': token } : {};
}

let parentOrigin = '';
try {
  const ref = document.referrer ? new URL(document.referrer).origin : '';
  parentOrigin = PARENT_ORIGINS.includes(ref) ? ref : PARENT_ORIGINS[0];
} catch {
  parentOrigin = PARENT_ORIGINS[0];
}

export type ToRetroMind = { type: 'rm-tt:ready' } | { type: 'rm-tt:close' } | { type: 'rm-tt:expired' } | { type: 'rm-tt:area'; area: string } | { type: 'rm-tt:buzz'; pattern: number[]; tick?: boolean | 'still' }
  // The phone's voice in RetroMind's Android app (src/nowSound.ts).
  | { type: 'rm-tt:say'; id: number; text: string; lang: string }
  | { type: 'rm-tt:hush' }
  | { type: 'rm-tt:get-app' };

/** Tells RetroMind something (only when running inside it). */
export function tellRetroMind(msg: ToRetroMind) {
  if (!EMBEDDED) return;
  try {
    window.parent.postMessage(msg, parentOrigin);
  } catch {
    /* parent gone */
  }
}

// rm-tt:shown – RetroMind has just faded this app in (each time it opens);
// the start animation and sound run then (src/BootScreen.tsx).
export type FromRetroMind = { type: 'rm-tt:go'; area?: string } | { type: 'rm-tt:theme'; theme: string } | { type: 'rm-tt:shown' } | { type: 'rm-tt:hidden' }
  // Only from RetroMind's Android app: native = it can speak, update = an older APK that can't.
  | { type: 'rm-tt:voice'; state: 'native' | 'update' }
  | { type: 'rm-tt:said'; id: number; result: 'done' | 'missing' | 'failed' };

/** Listens to RetroMind (only messages from RetroMind's own address). */
export function onRetroMind(fn: (msg: FromRetroMind) => void): () => void {
  if (!EMBEDDED) return () => {};
  const handler = (e: MessageEvent) => {
    if (!PARENT_ORIGINS.includes(e.origin) || e.source !== window.parent) return;
    const d = e.data;
    if (d && typeof d === 'object' && typeof d.type === 'string' && d.type.startsWith('rm-tt:')) fn(d as FromRetroMind);
  };
  window.addEventListener('message', handler);
  return () => window.removeEventListener('message', handler);
}

/** Back to the Future keeps its own neon night look in every RetroMind design. */
export function applyTheme(_theme: string | null) {
  document.documentElement.style.background = '#07040f';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#07040f');
}
