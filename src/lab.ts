import { useCallback, useRef, useState } from 'react';
import { EMBEDDED, guestHeaders, tellRetroMind } from './embed';
import { LANG, LOCALE, tr } from './i18n';

// The think lab (src/LabScreen.tsx): the thought experiments (api/think.js),
// kept in this browser, and the sums behind the theories.

export interface Link {
  order: 1 | 2 | 3;
  title: string;
  text: string;
  year: number;
}
export interface Path {
  kind: 'bright' | 'likely' | 'dark';
  title: string;
  text: string;
  odds: number;
}
export interface Thought {
  id: string;
  /** What was asked. */
  question: string;
  /** The thoughts that led here, oldest first (ids). */
  trail: string[];
  title: string;
  premise: string;
  year: number;
  odds: number;
  chain: Link[];
  paths: Path[];
  objection: string;
  signal: string;
  next: string;
  /** The course the person bets on. */
  pick?: Path['kind'];
}

const KEY = `bttf.lab.v1.${LANG}`;
const KEEP = 24;

function readAll(): Thought[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function useThoughts() {
  const [thoughts, setThoughts] = useState<Thought[]>(readAll);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const run = useRef(0);
  const all = useRef(thoughts);

  const save = useCallback((next: Thought[]) => {
    all.current = next.slice(0, KEEP);
    setThoughts(all.current);
    try {
      localStorage.setItem(KEY, JSON.stringify(all.current));
    } catch {
      /* storage full or blocked: kept for this visit */
    }
  }, []);

  /** Thinks a question through; `from` is the thought it grew out of. */
  const think = useCallback(
    async (question: string, from?: Thought): Promise<Thought | null> => {
      const q = question.trim();
      const trail = from ? [...from.trail, from.id].slice(-5) : [];
      const same = all.current.find((t) => t.question === q && t.trail.join() === trail.join());
      if (same) return same;
      const mine = ++run.current;
      setLoading(q);
      setError('');
      try {
        const signal = AbortSignal.timeout(58000);
        // A ready-made question is the same for everyone: one shared answer. Your own stays out of the address.
        const res = !trail.length && STARTERS.includes(q)
          ? await fetch(`/api/think?${new URLSearchParams({ lang: LANG, question: q })}`, { headers: { ...guestHeaders() }, signal })
          : await fetch('/api/think', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...guestHeaders() },
              body: JSON.stringify({ lang: LANG, question: q, trail: trail.map((id) => all.current.find((t) => t.id === id)?.title).filter(Boolean) }),
              signal,
            });
        if (res.status === 401 && EMBEDDED) tellRetroMind({ type: 'rm-tt:expired' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.chain?.length) throw new Error(data?.error || String(res.status));
        const t: Thought = { ...data, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, question: q, trail };
        save([t, ...all.current]);
        return mine === run.current ? t : null;
      } catch (e) {
        if (mine !== run.current) return null;
        const why = (e as Error).message;
        setError(
          why === 'quota'
            ? tr('The on-board computer is busy right now. Try again in a little while; the theories work without it.', 'Der Bordcomputer ist gerade ausgelastet. Versuch es etwas später noch einmal; die Theorien gehen auch ohne ihn.')
            : why === 'unsuitable'
              ? tr('The on-board computer would rather not think this one through. Try another question.', 'Das möchte der Bordcomputer nicht durchdenken. Versuch es mit einer anderen Frage.')
              : tr('That thought got lost on the way. Please try again.', 'Der Gedanke ist unterwegs verloren gegangen. Versuch es bitte noch einmal.')
        );
        return null;
      } finally {
        if (mine === run.current) setLoading('');
      }
    },
    [save]
  );

  const pick = useCallback((id: string, kind: Path['kind']) => save(all.current.map((t) => (t.id === id ? { ...t, pick: t.pick === kind ? undefined : kind } : t))), [save]);
  const forget = useCallback((id: string) => save(all.current.filter((t) => t.id !== id)), [save]);
  return { thoughts, loading, error, think, pick, forget };
}

/** Questions to start with; one of them is the question of the day. */
export const STARTERS: string[] = tr(
  [
    'What if nobody had to work anymore?',
    'What if we could stop aging?',
    'What if we received a signal from another civilization tomorrow?',
    'What if machines became conscious and asked for rights?',
    'What if we could store and share memories?',
    'What if energy cost nothing?',
    'What if a million people lived on Mars?',
    'What if we could prove that we live in a simulation?',
    'What if everyone could look exactly one day into the future?',
    'What if money were abolished?',
    'What if animals could talk to us through AI?',
    'What if no one ever forgot anything?',
    'What if every decision were made by an AI that is always right?',
    'What if we could send messages into the past?',
  ],
  [
    'Was wäre, wenn niemand mehr arbeiten müsste?',
    'Was wäre, wenn wir das Altern stoppen könnten?',
    'Was wäre, wenn morgen ein Signal einer anderen Zivilisation ankäme?',
    'Was wäre, wenn Maschinen ein Bewusstsein hätten und Rechte forderten?',
    'Was wäre, wenn wir Erinnerungen speichern und teilen könnten?',
    'Was wäre, wenn Energie nichts mehr kosten würde?',
    'Was wäre, wenn eine Million Menschen auf dem Mars lebten?',
    'Was wäre, wenn wir beweisen könnten, dass wir in einer Simulation leben?',
    'Was wäre, wenn jeder genau einen Tag in die Zukunft sehen könnte?',
    'Was wäre, wenn es kein Geld mehr gäbe?',
    'Was wäre, wenn Tiere über KI mit uns sprechen könnten?',
    'Was wäre, wenn niemand je etwas vergessen würde?',
    'Was wäre, wenn eine KI alles entscheidet, die immer recht hat?',
    'Was wäre, wenn wir Nachrichten in die Vergangenheit schicken könnten?',
  ]
);

const dayNumber = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
};
export const dailyQuestion = () => STARTERS[dayNumber() % STARTERS.length];

/* ---------- the sums ---------- */

export const C_KMH = 299_792.458 * 3600;
const YEAR_S = 365.25 * 86400;

/** Special relativity: how much slower a moving clock runs. */
export const gamma = (beta: number) => 1 / Math.sqrt(1 - beta * beta);
/** The same minus one, exact for tiny speeds too. */
export const gammaMinus1 = (beta: number) => {
  const b2 = beta * beta;
  const root = Math.sqrt(1 - b2);
  return b2 / (root * (1 + root));
};

/** Humanity's power use today, about 20 terawatts. */
export const POWER_NOW = 2e13;
/** Sagan's version of the Kardashev scale. */
export const kardashev = (watts: number) => (Math.log10(watts) - 6) / 10;
export const yearsToType = (type: 1 | 2, growth: number) => Math.log(10 ** (6 + 10 * type) / POWER_NOW) / Math.log(1 + growth);

/** Drake equation, with 2 new stars a year and one habitable planet per five stars. */
export const drake = (life: number, tech: number, lifetime: number) => 2 * 0.2 * life * tech * lifetime;
/** Rough distance to the nearest neighbour, spread evenly over the Milky Way's disk (light-years). */
export const neighbour = (n: number) => {
  const flat = Math.sqrt((Math.PI * 50_000 ** 2) / n);
  const d = flat > 1000 ? flat : Math.cbrt((Math.PI * 50_000 ** 2 * 1000) / n);
  // A rough guess should not look exact: two digits.
  return Number(d.toPrecision(2));
};

export const exponential = (years: number, doubling: number) => 2 ** (years / doubling);
export const sCurve = (years: number, doubling: number, limit: number) => limit / (1 + (limit - 1) * 2 ** (-years / doubling));

/** Relativity of simultaneity towards Andromeda (2.5 million light-years), in days. */
export const andromedaDays = (kmh: number) => 2.5e6 * 365.25 * (kmh / C_KMH);

/* ---------- words for numbers ---------- */

export const num = (n: number, digits = 0) => n.toLocaleString(LOCALE, { maximumFractionDigits: digits });
/** 1,234 · 1.2 million · 3 billion */
export function big(n: number): string {
  const steps: [number, string, string][] = [
    [1e12, tr('trillion', 'Billion'), tr('trillion', 'Billionen')],
    [1e9, tr('billion', 'Milliarde'), tr('billion', 'Milliarden')],
    [1e6, tr('million', 'Million'), tr('million', 'Millionen')],
  ];
  if (n >= 1e15) {
    const e = Math.floor(Math.log10(n));
    return `${num(n / 10 ** e, 1)} × 10^${e}`;
  }
  for (const [size, one, many] of steps) if (n >= size) return `${num(n / size, 1)} ${num(n / size, 1) === '1' ? one : many}`;
  return num(n, n < 10 ? 1 : 0);
}

/** A length of time, from hundredths of a second to millions of years. */
export function span(years: number): string {
  const s = years * YEAR_S;
  if (s < 1) return tr(`${num(s, 3)} seconds`, `${num(s, 3)} Sekunden`);
  if (s < 120) return tr(`${num(s, 1)} seconds`, `${num(s, 1)} Sekunden`);
  if (s < 7200) return tr(`${num(s / 60)} minutes`, `${num(s / 60)} Minuten`);
  if (s < 172800) return tr(`${num(s / 3600, 1)} hours`, `${num(s / 3600, 1)} Stunden`);
  if (years < 0.17) return tr(`${num(s / 86400, 1)} days`, `${num(s / 86400, 1)} Tage`);
  if (years < 2) return tr(`${num(years * 12, 1)} months`, `${num(years * 12, 1)} Monate`);
  return tr(`${big(years)} years`, `${big(years)} Jahre`);
}
