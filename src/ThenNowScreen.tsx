import React, { useEffect, useMemo, useRef, useState } from 'react';
import { guestHeaders } from './embed';
import { LANG, LOCALE, tr } from './i18n';
import { playPick } from './jumpSound';
import { Header, Hint, Icon, icons } from './ui';
import { LEAP_CATS, LEAPS, fmtX, type Leap, type LeapCat, type Pair } from './thenNow';

// "Then & Now" (Marco, 2026-12-19): what used to be hard and is easy today.
// Picked on purpose from the nav. Two views: cards (then, now, a race of the
// two, a video, the look ahead) and a timeline that lines every leap up by
// year or by how big the leap was. Every card ends in a jump into its future.

const SPANS = [10, 20, 30, 50];
const VIEW_KEY = 'bf-thennow-view';
type View = 'cards' | 'timeline';
type Order = 'year' | 'size';

const t2 = (p: Pair) => (LANG === 'de' ? p[1] : p[0]);
const catLabel = (c: LeapCat) => t2(LEAP_CATS.find((x) => x.id === c)!.label);
const CAT_COLOR: Record<LeapCat, string> = {
  ai: 'var(--bf-pink)',
  daily: 'var(--bf-cyan)',
  money: 'var(--bf-yes)',
  fun: 'var(--bf-violet)',
  health: '#ff6b7d',
  science: 'var(--bf-hot)',
};

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'timeline' ? 'timeline' : 'cards';
  } catch {
    return 'cards';
  }
}

/* ---------- the race: then crawls, now flashes past ---------- */
const Race: React.FC<{ leap: Leap; reduced: boolean }> = ({ leap, reduced }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced || run) return;
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return setRun(1);
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setRun(1);
          io.disconnect();
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced, run]);
  // Bigger leaps crawl longer on the "then" side (0.9 s to 4 s).
  const slow = Math.min(4, 0.9 + Math.log10(leap.x) * 0.55);
  return (
    <div
      ref={ref}
      key={run}
      className={`bf-race ${run ? 'is-run' : ''}`}
      style={{ '--slow': `${slow}s` } as React.CSSProperties}
      aria-label={tr(`Then ${leap.thenVal[0]}, now ${leap.nowVal[0]}`, `Früher ${leap.thenVal[1]}, heute ${leap.nowVal[1]}`)}
    >
      <div className="bf-race-row is-then">
        <span className="bf-race-label">{tr('Then', 'Früher')}</span>
        <span className="bf-race-track">
          <span className="bf-race-fill" />
        </span>
        <span className="bf-mono bf-race-val">{t2(leap.thenVal)}</span>
      </div>
      <div className="bf-race-row is-now">
        <span className="bf-race-label">{tr('Now', 'Heute')}</span>
        <span className="bf-race-track">
          <span className="bf-race-fill" />
        </span>
        <span className="bf-mono bf-race-val">{t2(leap.nowVal)}</span>
      </div>
      <div className="bf-race-foot">
        <span className="bf-race-x">
          {fmtX(leap.x, LOCALE)} <small>{t2(leap.xWord)}</small>
        </span>
        {!reduced && (
          <button
            type="button"
            className="bf-link bf-small"
            onClick={() => {
              playPick('tab');
              setRun((r) => r + 1);
            }}
          >
            <Icon d={icons.reload} size={14} /> {tr('Race again', 'Nochmal rennen')}
          </button>
        )}
      </div>
    </div>
  );
};

/* ---------- a free video from Wikimedia Commons ---------- */
type Clip = { title: string; page: string; license: string; artist: string; poster?: string; sources: { src: string; type: string }[] };
const clipCache = new Map<string, Clip | null>();

const ClipBox: React.FC<{ q: string }> = ({ q }) => {
  const [clip, setClip] = useState<Clip | null | undefined>(clipCache.get(q));
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (clipCache.has(q)) return;
    let live = true;
    setFailed(false);
    fetch(`/api/clip?f=${encodeURIComponent(q)}`, { headers: { ...guestHeaders() }, signal: AbortSignal.timeout(12000) })
      .then(async (r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(String(r.status));
        const c = (await r.json()) as Clip;
        return c?.sources?.length ? c : null;
      })
      .then((c) => {
        clipCache.set(q, c);
        if (live) setClip(c);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [q, tries]);

  if (failed)
    return (
      <div className="bf-clip is-empty">
        <p className="bf-muted bf-small">{tr('The video could not load.', 'Das Video ließ sich nicht laden.')}</p>
        <button type="button" className="bf-btn" onClick={() => setTries((n) => n + 1)}>
          <Icon d={icons.reload} size={16} />
          {tr('Try again', 'Nochmal versuchen')}
        </button>
      </div>
    );
  if (clip === undefined)
    return (
      <div className="bf-clip is-loading" aria-busy="true">
        <span className="bf-muted bf-small">{tr('Looking for a video …', 'Suche ein Video …')}</span>
      </div>
    );
  if (clip === null)
    return (
      <div className="bf-clip is-empty">
        <p className="bf-muted bf-small">{tr('No free video found for this one yet.', 'Dazu gibt es noch kein freies Video.')}</p>
      </div>
    );
  return (
    <figure className="bf-clip">
      <video controls playsInline preload="metadata" poster={clip.poster}>
        {clip.sources.map((s) => (
          <source key={s.src} src={s.src} type={s.type} />
        ))}
      </video>
      <figcaption className="bf-muted bf-small">
        {clip.title}
        {clip.artist ? ` · ${clip.artist}` : ''} · {clip.license} ·{' '}
        <a href={clip.page} target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
      </figcaption>
    </figure>
  );
};

/* ---------- one leap ---------- */
const LeapCard: React.FC<{ leap: Leap; now: number; reduced: boolean; jumpTo: (y: number) => void; flash: boolean }> = ({ leap, now, reduced, jumpTo, flash }) => {
  const [video, setVideo] = useState(false);
  const ago = now - leap.then;
  return (
    <article id={`leap-${leap.id}`} className={`bf-card bf-leap${flash ? ' is-flash' : ''}`} style={{ '--cat': CAT_COLOR[leap.cat] } as React.CSSProperties}>
      <div className="bf-leap-top">
        <span className="bf-leap-cat">{catLabel(leap.cat)}</span>
        <span className="bf-mono bf-muted">
          {leap.then} → {now} · {tr(`${ago} yrs`, `${ago} J.`)}
        </span>
      </div>
      <h3 className="bf-leap-title">{t2(leap.title)}</h3>
      <div className="bf-leap-pair">
        <div className="bf-leap-side is-then">
          <span className="bf-leap-tag">{tr(`Then · ${leap.then}`, `Früher · ${leap.then}`)}</span>
          <p>{t2(leap.was)}</p>
        </div>
        <div className="bf-leap-side is-now">
          <span className="bf-leap-tag">{tr(`Now · ${now}`, `Heute · ${now}`)}</span>
          <p>{t2(leap.is)}</p>
        </div>
      </div>
      <Race leap={leap} reduced={reduced} />
      {video && leap.clip && <ClipBox q={leap.clip} />}
      <div className="bf-leap-next">
        <span className="bf-mono bf-leap-next-year">{tr(`Next · ${leap.nextYear}`, `Als Nächstes · ${leap.nextYear}`)}</span>
        <p>{t2(leap.next)}</p>
      </div>
      <div className="bf-actions">
        {leap.clip && (
          <button
            type="button"
            className={`bf-btn ${video ? 'is-done' : ''}`}
            aria-expanded={video}
            onClick={() => {
              playPick('tab');
              setVideo((v) => !v);
            }}
          >
            <Icon d={video ? icons.close : icons.play} size={16} />
            {video ? tr('Hide video', 'Video zu') : tr('Video', 'Video')}
          </button>
        )}
        <button type="button" className="bf-btn bf-leap-jump" onClick={() => jumpTo(leap.nextYear)}>
          <Icon d={icons.sprung} size={16} />
          {tr(`Jump to ${leap.nextYear}`, `Sprung nach ${leap.nextYear}`)}
        </button>
      </div>
    </article>
  );
};

/* ---------- the timeline ---------- */
const Timeline: React.FC<{ list: Leap[]; now: number; order: Order; onPick: (id: string) => void }> = ({ list, now, order, onPick }) => {
  const maxLog = Math.log10(Math.max(...list.map((l) => l.x), 10));
  const rows = [...list].sort((a, b) => (order === 'year' ? a.then - b.then || b.x - a.x : b.x - a.x));
  let decade = -1;
  return (
    <ol className={`bf-tl is-${order}`}>
      {rows.map((l, i) => {
        const d = Math.floor(l.then / 10) * 10;
        const head = order === 'year' && d !== decade;
        decade = d;
        const w = Math.max(6, (Math.log10(l.x) / maxLog) * 100);
        return (
          <React.Fragment key={l.id}>
            {head && (
              <li className="bf-tl-decade" aria-hidden="true">
                <span className="bf-mono">{tr(`${d}s`, `${d}er`)}</span>
              </li>
            )}
            <li className="bf-tl-row" style={{ '--cat': CAT_COLOR[l.cat], '--w': `${w}%`, '--i': i } as React.CSSProperties}>
              <button type="button" onClick={() => onPick(l.id)}>
                <span className="bf-tl-dot" aria-hidden="true" />
                <span className="bf-tl-main">
                  <span className="bf-tl-line">
                    <span className="bf-mono bf-tl-year">{order === 'size' ? `#${i + 1}` : l.then}</span>
                    <span className="bf-tl-title">{t2(l.title)}</span>
                  </span>
                  <span className="bf-tl-bar">
                    <span className="bf-tl-fill" />
                    <span className="bf-mono bf-tl-x">
                      {fmtX(l.x, LOCALE)} {t2(l.xWord)}
                    </span>
                  </span>
                  <span className="bf-muted bf-tl-vals">
                    {order === 'size' && `${l.then} · `}
                    {t2(l.thenVal)} → {t2(l.nowVal)}
                  </span>
                </span>
              </button>
            </li>
          </React.Fragment>
        );
      })}
      <li className="bf-tl-today">
        <span className="bf-tl-dot" aria-hidden="true" />
        <span className="bf-mono">{tr(`Today · ${now}`, `Heute · ${now}`)}</span>
      </li>
    </ol>
  );
};

/* ---------- the screen ---------- */
export const ThenNowScreen: React.FC<{ onHelp: () => void; jumpTo: (year: number) => void }> = ({ onHelp, jumpTo }) => {
  const now = new Date().getFullYear();
  const [span, setSpan] = useState(30);
  const [cat, setCat] = useState<LeapCat | 'all'>('all');
  const [view, setViewState] = useState<View>(readView);
  const [order, setOrder] = useState<Order>('year');
  const [flash, setFlash] = useState<string | null>(null);
  const reduced = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);

  const setView = (v: View) => {
    if (v !== view) playPick('tab');
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: just not remembered */
    }
  };

  const inSpan = LEAPS.filter((l) => l.then >= now - span);
  const list = inSpan.filter((l) => cat === 'all' || l.cat === cat);
  const biggest = list.reduce<Leap | null>((m, l) => (!m || l.x > m.x ? l : m), null);

  // From the timeline into the card.
  useEffect(() => {
    if (!flash || view !== 'cards') return;
    const el = document.getElementById(`leap-${flash}`);
    el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    const t = window.setTimeout(() => setFlash(null), 1600);
    return () => window.clearTimeout(t);
  }, [flash, view, reduced]);

  return (
    <>
      <Header title={tr('Then & Now', 'Früher & heute')} chip={tr(`${list.length} leaps`, `${list.length} Sprünge`)} onHelp={onHelp} />
      <Hint area="frueher">
        {tr(
          'What used to be hard and is easy today – through AI and new technology. Pick how far back you want to look. Each card races then against now; "Video" shows a free clip, "Jump" takes the time machine to what comes next. The timeline lines everything up by year or by the size of the leap.',
          'Was früher mühsam war und heute ganz leicht geht – dank KI und neuer Technik. Wähle, wie weit du zurückschauen willst. Jede Karte lässt früher gegen heute rennen; „Video“ zeigt einen freien Clip, „Sprung“ bringt dich mit der Zeitmaschine zu dem, was als Nächstes kommt. Die Zeitleiste stellt alles nach Jahr oder nach Größe des Sprungs auf.'
        )}
      </Hint>

      <section className="bf-tn-hero" aria-live="polite">
        <div className="bf-tn-years">
          <span className="bf-tn-year is-then">{now - span}</span>
          <span className="bf-tn-arrow" aria-hidden="true" />
          <span className="bf-tn-year is-now">{now}</span>
        </div>
        <p className="bf-small">
          {biggest
            ? tr(
                `${list.length} things that got easy in the last ${span} years. Biggest leap: ${t2(biggest.title)}, ${fmtX(biggest.x, LOCALE)} ${t2(biggest.xWord)}.`,
                `${list.length} Dinge, die in den letzten ${span} Jahren leicht geworden sind. Größter Sprung: ${t2(biggest.title)}, ${fmtX(biggest.x, LOCALE)} ${t2(biggest.xWord)}.`
              )
            : tr('Nothing here for this filter yet.', 'Für diesen Filter gibt es hier noch nichts.')}
        </p>
      </section>

      <div className="bf-tn-controls">
        <span className="bf-mono bf-muted">{tr('How far back?', 'Wie weit zurück?')}</span>
        <div className="bf-segment bf-tn-span" role="radiogroup" aria-label={tr('How far back', 'Wie weit zurück')}>
          {SPANS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={s === span}
              className={s === span ? 'is-active' : ''}
              onClick={() => {
                if (s !== span) playPick('tab');
                setSpan(s);
              }}
            >
              {tr(`${s} yrs`, `${s} J.`)}
            </button>
          ))}
        </div>
        <div className="bf-tn-cats" role="group" aria-label={tr('Topic', 'Thema')}>
          {(['all', ...LEAP_CATS.map((c) => c.id)] as (LeapCat | 'all')[]).map((c) => {
            const n = c === 'all' ? inSpan.length : inSpan.filter((l) => l.cat === c).length;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={c === cat}
                disabled={n === 0}
                className={c === cat ? 'is-active' : ''}
                style={c !== 'all' ? ({ '--cat': CAT_COLOR[c] } as React.CSSProperties) : undefined}
                onClick={() => {
                  if (c !== cat) playPick('tab');
                  setCat(c);
                }}
              >
                {c === 'all' ? tr('All', 'Alle') : catLabel(c)} <span className="bf-mono">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="bf-segment bf-tn-view" role="tablist" aria-label={tr('View', 'Ansicht')}>
          <button type="button" role="tab" aria-selected={view === 'cards'} className={view === 'cards' ? 'is-active' : ''} onClick={() => setView('cards')}>
            {tr('Cards', 'Karten')}
          </button>
          <button type="button" role="tab" aria-selected={view === 'timeline'} className={view === 'timeline' ? 'is-active' : ''} onClick={() => setView('timeline')}>
            {tr('Timeline', 'Zeitleiste')}
          </button>
        </div>
      </div>

      {view === 'cards' ? (
        <div className="bf-stack" key={`${span}|${cat}`}>
          {list.map((l) => (
            <LeapCard key={l.id} leap={l} now={now} reduced={reduced} jumpTo={jumpTo} flash={flash === l.id} />
          ))}
        </div>
      ) : list.length ? (
        <section className="bf-card bf-tn-timeline" key={`${span}|${cat}|${order}`}>
          <div className="bf-section-head">
            <h2>{order === 'year' ? tr('How fast things got', 'Wie schnell alles wurde') : tr('The biggest leaps', 'Die größten Sprünge')}</h2>
          </div>
          <div className="bf-pills bf-tn-order">
            <button type="button" className={order === 'year' ? 'is-active' : ''} onClick={() => setOrder('year')}>
              {tr('By year', 'Nach Jahr')}
            </button>
            <button type="button" className={order === 'size' ? 'is-active' : ''} onClick={() => setOrder('size')}>
              {tr('By leap size', 'Nach Größe')}
            </button>
          </div>
          <p className="bf-muted bf-small">
            {tr('Bar length on a log scale: every step is ten times more. Tap a row for the card.', 'Balkenlänge logarithmisch: jeder Schritt ist zehnmal mehr. Antippen öffnet die Karte.')}
          </p>
          <Timeline
            list={list}
            now={now}
            order={order}
            onPick={(id) => {
              playPick('tab');
              setView('cards');
              setFlash(id);
            }}
          />
        </section>
      ) : null}
    </>
  );
};
