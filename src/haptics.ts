import { EMBEDDED, tellRetroMind } from './embed';

// The phone answers every tap with a buzz one can feel (Marco, 2026-12-29:
// "es sollte eigentlich immer vibrieren bei irgendeiner Aktion"). Inside
// RetroMind the buzz goes to RetroMind (lib/haptics.ts there): its Android
// app buzzes stronger, and its vibration switch counts here too.

// A phone's motor needs a moment to get going, so short ones are stretched.
const feelable = (ms: number) => (ms > 0 && ms < 80 ? Math.round(40 + ms * 0.5) : ms);
let busyUntil = 0;

export function vibrate(pattern: number | number[]) {
  const p = (Array.isArray(pattern) ? pattern : [pattern]).map((ms, i) => (i % 2 ? ms : feelable(ms)));
  busyUntil = Date.now() + p.reduce((a, b) => a + b, 0);
  if (EMBEDDED) {
    tellRetroMind({ type: 'rm-tt:buzz', pattern: p });
    return;
  }
  try {
    navigator.vibrate?.(p);
  } catch {
    /* some browsers refuse without a user gesture */
  }
}

const TAPPABLE =
  'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="option"], summary, label, select, input[type="checkbox"], input[type="radio"]';
let installed = false;

/** Every tap and slider of the app, wired up once. */
export function installTapFeel() {
  if (installed) return;
  installed = true;
  const soft = (ms: number) => {
    // Never cuts off a bigger buzz still running.
    if (Date.now() >= busyUntil) vibrate(ms);
  };
  const reacts = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    const el = target.closest<HTMLElement>(TAPPABLE);
    if (el) return !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true';
    return getComputedStyle(target).cursor === 'pointer';
  };
  let down: { x: number; y: number; at: number } | null = null;
  const passive = { capture: true, passive: true } as const;
  document.addEventListener(
    'pointerdown',
    (e) => {
      down = e.pointerType !== 'mouse' && reacts(e.target) ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
    },
    passive
  );
  // Only once the finger lifts without moving, so scrolling stays quiet.
  document.addEventListener(
    'pointerup',
    (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12 && performance.now() - down.at < 900) soft(8);
      down = null;
    },
    passive
  );
  document.addEventListener('pointercancel', () => (down = null), passive);
  let lastTick = 0;
  document.addEventListener(
    'input',
    (e) => {
      if (!(e.target instanceof HTMLInputElement) || e.target.type !== 'range') return;
      const now = performance.now();
      if (now - lastTick < 110) return;
      lastTick = now;
      soft(1);
    },
    passive
  );
}
