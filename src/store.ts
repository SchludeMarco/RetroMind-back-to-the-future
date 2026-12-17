import { useCallback, useEffect, useState } from 'react';
import { LANG, tr } from './i18n';
import { EMBEDDED, guestHeaders, tellRetroMind } from './embed';

// Everything Back to the Future keeps, in this browser (localStorage):
// time capsules, your bets on guesses and what-ifs, what was seen, and the
// cached look ahead, which is fetched fresh after a while.

export type Stage = 'fixed' | 'trend' | 'guess' | 'whatif';

export interface FeedEntry {
  date: string;
  /** The (estimated) year it lands in. */
  year: number;
  when: string;
  topic: string;
  title: string;
  note: string;
  stage: Stage;
  /** For guesses and what-ifs: the AI's estimated likelihood in percent. */
  odds?: number;
  /** For confirmed dates and trends: the article or page it comes from. */
  link?: string;
}

export interface Feed {
  today: string;
  fetchedAt: number;
  upcoming: FeedEntry[];
  sources: { uri: string; title: string }[];
  /** Headlines and launches as they are, without the AI (api/timeline.js). */
  basic?: boolean;
}

export interface Capsule {
  id: string;
  text: string;
  createdAt: string;
  opensAt: string;
  /** Set once the capsule is open and the person says how it turned out. */
  result?: 'hit' | 'miss';
  /** The title of the look-ahead entry it came from, if any. */
  source?: string;
  /** That entry as it was, so its details can still be opened later. */
  entry?: FeedEntry;
}

const FEED_KEY = `bttf.feed.v2.${LANG}`;
const CAPSULES_KEY = 'bttf.capsules';
const BETS_KEY = 'bttf.bets';
const FRESH_FOR = 6 * 60 * 60 * 1000;
const SEEN_KEY = 'bttf.seen';
const INTRO_KEY = 'bttf.intro';
const HINTS_KEY = 'bttf.hints';
const DETAIL_KEY = `bttf.detail.v1.${LANG}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: works for this visit only */
  }
}

/** Local calendar date as YYYY-MM-DD. */
export function isoDay(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** What is coming, from the AI and free sources (api/future.js). */
export function useFeed() {
  const [feed, setFeed] = useState<Feed | null>(() => read<Feed | null>(FEED_KEY, null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorKind, setErrorKind] = useState<'quota' | 'young' | 'other' | ''>('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setErrorKind('');
    try {
      // A GET per language and day, so all guests share one answer from Vercel's cache (api/timeline.js).
      const res = await fetch(`/api/future?lang=${LANG}&day=${isoDay()}`, {
        headers: { ...guestHeaders() },
        // Never keep the skeleton forever: the server answers within about 55 s at most.
        signal: AbortSignal.timeout(70000),
      });
      // Inside RetroMind the guest token is good for half a day; RetroMind then fetches a new one.
      if (res.status === 401 && EMBEDDED) tellRetroMind({ type: 'rm-tt:expired' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 || data?.error === 'quota') {
        setErrorKind('quota');
        setError(tr('The AI is busy right now, so the look ahead isn’t ready yet. Please look in again a little later.', 'Der Bordcomputer ist gerade ausgelastet, darum gibt es noch keinen Blick nach vorn. Schau etwas später noch einmal rein.'));
        return;
      }
      if (!res.ok) throw new Error(data?.message || `${res.status}`);
      if (!data.upcoming?.length) throw new Error('empty');
      // Without the AI (basic), ask again after half an hour instead of six hours.
      const next: Feed = { ...data, fetchedAt: data.basic ? Date.now() - FRESH_FOR + 30 * 60 * 1000 : Date.now() };
      write(FEED_KEY, next);
      setFeed(next);
    } catch {
      setErrorKind('other');
      setError(tr('The look ahead could not be loaded right now.', 'Der Blick nach vorn ließ sich gerade nicht laden.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!feed || Date.now() - feed.fetchedAt > FRESH_FOR || feed.today !== isoDay()) void load();
    // Only on opening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A cached "confirmed" date that has passed in the meantime is no longer the future.
  const today = isoDay();
  const shown = feed && {
    ...feed,
    upcoming: (feed.upcoming ?? []).filter((u) => u.stage !== 'fixed' || u.date > today),
  };
  return { feed: shown, loading, error, errorKind, reload: load };
}

function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  const update = useCallback(
    (fn: (prev: T) => T) =>
      setValue((prev) => {
        const next = fn(prev);
        write(key, next);
        return next;
      }),
    [key]
  );
  return [value, update] as const;
}

export function useCapsules() {
  const [capsules, update] = useStored<Capsule[]>(CAPSULES_KEY, []);
  const add = useCallback(
    (text: string, opensAt: string, source?: string, entry?: FeedEntry) =>
      update((list) =>
        source && list.some((c) => c.source === source)
          ? list
          : [
              {
                id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
                text: text.trim().slice(0, 400),
                createdAt: isoDay(),
                opensAt,
                ...(source ? { source } : {}),
                ...(entry ? { entry } : {}),
              },
              ...list,
            ]
      ),
    [update]
  );
  const resolve = useCallback(
    (id: string, result: 'hit' | 'miss') => update((list) => list.map((c) => (c.id === id ? { ...c, result } : c))),
    [update]
  );
  return { capsules, add, resolve };
}

export type Bet = 'yes' | 'no';

/** Your bets on guesses and what-ifs: title → "I believe it" or "never". Changeable. */
export function useBets() {
  const [bets, update] = useStored<Record<string, Bet>>(BETS_KEY, {});
  const bet = useCallback(
    (title: string, b: Bet) =>
      update((all) => {
        const next = { ...all };
        if (next[title] === b) delete next[title];
        else next[title] = b;
        return next;
      }),
    [update]
  );
  return { bets, bet };
}

/** The date a capsule opens: in `years` years, or on a given day. */
export function inYears(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return isoDay(d);
}

/** Days from today until a YYYY-MM-DD date (negative when it lies behind us). */
export function daysUntil(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - start) / 86400000);
}

/** A one-time calendar entry for a confirmed date (.ics, opens in the phone's calendar). */
export function downloadEventReminder(title: string, day: string) {
  const compact = day.replace(/-/g, '');
  const next = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + 1);
  const end = isoDay(next).replace(/-/g, '');
  const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`);
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RetroMind//Back to the Future//EN',
    'BEGIN:VEVENT',
    `UID:bttf-${compact}-${Date.now()}@retromind`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${compact}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(tr('From Back to the Future', 'Aus Back to the Future'))} ${window.location.origin}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'back-to-the-future.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** First visit: the short introduction, shown once and again on request. */
export function useIntro() {
  const [seen, setSeen] = useState<boolean>(() => read(INTRO_KEY, false));
  const done = useCallback(() => {
    write(INTRO_KEY, true);
    setSeen(true);
  }, []);
  return { seen, done };
}

/** The "How it works" box of each area: open on the first visit, folded afterwards. */
export function useHintSeen(area: string) {
  const [first] = useState<boolean>(() => !read<Record<string, boolean>>(HINTS_KEY, {})[area]);
  useEffect(() => {
    const all = read<Record<string, boolean>>(HINTS_KEY, {});
    if (!all[area]) write(HINTS_KEY, { ...all, [area]: true });
  }, [area]);
  return first;
}

/** Which look-ahead entries the person has already seen ("New" marks). */
export function useSeen() {
  const [seen, setSeen] = useState<Set<string>>(() => new Set(read<string[]>(SEEN_KEY, [])));
  const markSeen = useCallback((titles: string[]) => {
    setSeen((prev) => {
      const add = titles.filter((t) => !prev.has(t));
      if (!add.length) return prev;
      const next = [...prev, ...add].slice(-300);
      write(SEEN_KEY, next);
      return new Set(next);
    });
  }, []);
  return { seen, markSeen };
}

/** What a detail is about: a look-ahead entry (by its stage) or your own prediction. */
export type DetailKind = Stage | 'own';

export interface Detail {
  intro: string;
  sections: { head: string; text: string }[];
}

/**
 * The details behind one entry (api/detail.js), asked for when it is opened
 * and kept in this browser, so opening it again is instant.
 */
export function useDetail(kind: DetailKind, e: FeedEntry) {
  const key = `${kind}|${e.title}`;
  const [detail, setDetail] = useState<Detail | null>(() => read<Record<string, Detail>>(DETAIL_KEY, {})[key] ?? null);
  const [loading, setLoading] = useState(!detail);
  const [error, setError] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (detail) return;
    let live = true;
    setLoading(true);
    setError('');
    const q = new URLSearchParams({ lang: LANG, kind, title: e.title, note: e.note || '', when: e.when || '', topic: e.topic || '' });
    if (typeof e.odds === 'number') q.set('odds', String(e.odds));
    fetch(`/api/detail?${q}`, { headers: { ...guestHeaders() }, signal: AbortSignal.timeout(35000) })
      .then(async (res) => {
        if (res.status === 401 && EMBEDDED) tellRetroMind({ type: 'rm-tt:expired' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.sections?.length) throw new Error(data?.error || String(res.status));
        return data as Detail;
      })
      .then((d) => {
        if (!live) return;
        const all = read<Record<string, Detail>>(DETAIL_KEY, {});
        // Keep the last 80 opened details.
        const kept = Object.fromEntries([...Object.entries(all).filter(([k]) => k !== key), [key, d]].slice(-80));
        write(DETAIL_KEY, kept);
        setDetail(d);
      })
      .catch((err: Error) => {
        if (!live) return;
        setError(
          err.message === 'quota'
            ? tr('The on-board computer is busy right now. Try again in a moment.', 'Der Bordcomputer ist gerade ausgelastet. Versuch es gleich noch einmal.')
            : tr('The details could not be loaded right now.', 'Die Details ließen sich gerade nicht laden.')
        );
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
    // Asks again only for another entry or on "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tries]);

  return { detail, loading, error, retry: () => setTries((t) => t + 1) };
}

/* ---------- Now: what is happening, and where it leads (api/now.js) ---------- */

export type NowCat = 'tech' | 'space' | 'science' | 'climate' | 'health' | 'economy' | 'world' | 'culture';

export interface NowStory {
  id: string;
  cat: NowCat;
  topic: string;
  title: string;
  summary: string;
  why: string;
  date: string;
  link: string;
  source: string;
  /** A freely licensed Wikipedia picture; without it the app draws its own scene. */
  image?: { src: string; page: string; file: string };
  /** The on-board computer's guess of where it leads. */
  next?: { title: string; note: string; year: number; when: string; odds: number };
}

export interface NowFeed {
  today: string;
  fetchedAt: number;
  stories: NowStory[];
  basic?: boolean;
}

const NOW_KEY = `bttf.now.v1.${LANG}`;
const NOW_FRESH = 3 * 60 * 60 * 1000;

export function useNow() {
  const [now, setNow] = useState<NowFeed | null>(() => read<NowFeed | null>(NOW_KEY, null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/now?lang=${LANG}&day=${isoDay()}`, { headers: { ...guestHeaders() }, signal: AbortSignal.timeout(65000) });
      if (res.status === 401 && EMBEDDED) tellRetroMind({ type: 'rm-tt:expired' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.stories?.length) throw new Error(String(res.status));
      const next: NowFeed = { ...data, fetchedAt: data.basic ? Date.now() - NOW_FRESH + 20 * 60 * 1000 : Date.now() };
      write(NOW_KEY, next);
      setNow(next);
    } catch {
      setError(tr('The signal from today is not coming through right now.', 'Das Signal aus dem Heute kommt gerade nicht durch.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!now || Date.now() - now.fetchedAt > NOW_FRESH) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { now, loading, error, reload: load };
}
