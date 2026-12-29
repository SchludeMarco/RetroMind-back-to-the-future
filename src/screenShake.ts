// The screen shakes along with every vibration (Marco, 2026-12-29: "Das
// Feedback müsste … viel stärker sein und zusätzlich eine Bildschirm
// Vibration auslösen"). lib/haptics.ts calls it with the same pattern, so
// hand and eye feel the same thing; the vibration switch turns off both, and
// prefers-reduced-motion keeps the picture still.
//
// Moving the whole page in one piece would tear everything fixed (bars,
// dialogs, the start screen) out of its place, because a moved element
// becomes the frame of the fixed ones inside it. So only pieces without
// anything fixed inside move, and the fixed layers each on their own.

const STEP_MS = 32;
const MAX_PX = 13;
const MAX_PIECES = 80;
/** From the length of a buzz to pixels: a tap about 3, the jolt all 13. */
const strength = (ms: number) => Math.min(MAX_PX, 2.5 + ms / 45);

/** A tick (scrolling, sliders, typing) only trembles, so one can still read. */
const TICK_PX = 2;
/** Ticks come many times a second: they reuse the pieces found this recently. */
const REUSE_MS = 1500;

let running: Animation[] = [];

export function stopShake() {
  running.forEach((a) => a.cancel());
  running = [];
}

type Piece = { el: Element; covers: boolean };
let found: { at: number; list: Piece[] } = { at: -REUSE_MS, list: [] };

function pieces(): Piece[] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const fixed = new Set<Element>();
  const around = new Set<Element>();
  document.body.querySelectorAll('*').forEach((el) => {
    if (el instanceof SVGElement || getComputedStyle(el).position !== 'fixed') return;
    fixed.add(el);
    for (let p = el.parentElement; p && !around.has(p); p = p.parentElement) around.add(p);
  });
  const out: Piece[] = [];
  const visit = (el: Element) => {
    if (out.length >= MAX_PIECES || el instanceof SVGElement) return;
    const r = el.getBoundingClientRect();
    const seen = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < h && r.right > 0 && r.left < w;
    if (fixed.has(el)) {
      const covers = r.width >= w - 1 && r.height >= h - 1;
      // A small one with a fixed one inside stays where it is.
      if (seen && (covers || !around.has(el))) out.push({ el, covers });
    } else if (around.has(el)) Array.from(el.children).forEach(visit);
    else if (seen) out.push({ el, covers: false });
  };
  Array.from(document.body.children).forEach(visit);
  found = { at: performance.now(), list: out };
  return out;
}

/** Shakes for a pattern of milliseconds on, off, on, … */
export function shakeScreen(pattern: number[], tick = false) {
  if (typeof document === 'undefined' || document.hidden || !document.body?.animate) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopShake();
  const total = pattern.reduce((a, b) => a + b, 0);
  if (!total) return;
  const steps: { at: number; x: number; y: number }[] = [{ at: 0, x: 0, y: 0 }];
  let t = 0;
  let side = 1;
  let most = 0;
  pattern.forEach((ms, i) => {
    if (i % 2 === 0) {
      const px = tick ? TICK_PX : strength(ms);
      most = Math.max(most, px);
      for (let s = STEP_MS / 2; s < ms; s += STEP_MS) {
        const left = 1 - 0.65 * (s / ms);
        side = -side;
        steps.push({ at: t + s, x: side * px * left, y: (Math.random() - 0.5) * 1.4 * px * left });
      }
      steps.push({ at: t + ms, x: 0, y: 0 });
    } else steps.push({ at: t + ms, x: 0, y: 0 });
    t += ms;
  });
  const frames = steps.map((s) => ({ offset: Math.min(1, s.at / total), translate: `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px` }));
  const list = tick && performance.now() - found.at < REUSE_MS ? found.list.filter((p) => p.el.isConnected) : pieces();
  for (const { el, covers } of list) {
    // Added to whatever already moves the piece.
    running.push(el.animate(frames, { duration: total, composite: 'add' }));
    // A layer over the whole screen grows a little, so no edge shows.
    if (covers) {
      const big = String(1 + (2.2 * most) / Math.min(window.innerWidth, window.innerHeight));
      running.push(el.animate([{ scale: '1' }, { scale: big, offset: 0.06 }, { scale: big, offset: 0.9 }, { scale: '1' }], { duration: total }));
    }
  }
}
