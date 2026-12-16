import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@fontsource/orbitron/latin-700.css';
import '@fontsource/orbitron/latin-900.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './future.css';
import { EMBEDDED, START_AREA, onRetroMind, tellRetroMind } from './embed';
import { LANG, LOCALE, setLang, tr } from './i18n';
import { playJump, playPick, setSoundOn, soundOn } from './jumpSound';
import {
  daysUntil,
  downloadEventReminder,
  inYears,
  isoDay,
  useBets,
  useCapsules,
  useDetail,
  useFeed,
  useHintSeen,
  useIntro,
  useSeen,
  type Bet,
  type Capsule,
  type DetailKind,
  type FeedEntry,
  type Stage,
} from './store';

// Back to the Future (Marco, 2026-12-16): the successor of RetroMind Horizon,
// as its own app and repo. "Nicht mehr um die Vergangenheit oder Gegenwart …
// sondern nur noch um die Zukunft; Vermutungen und Was-wäre-wenn an der
// Tagesordnung." It still opens inside RetroMind like one app, behind a
// time-jump animation (RetroMind's components/TimetravelPortal.tsx).
//
// Four areas: the time jump (pick how far, jump, see what waits there),
// confirmed dates and trends, guesses and what-ifs (bet on them), and the
// time capsule for your own predictions. Own look: 80s neon night, a grid
// running to the horizon, light streaks on every jump. No film logos,
// cars or characters: the look is our own.

type Tab = 'sprung' | 'fest' | 'vermutung' | 'kapsel';
const TABS: Tab[] = ['sprung', 'fest', 'vermutung', 'kapsel'];
/** Areas RetroMind's older links still ask for (from Horizon). */
const LEGACY: Record<string, Tab> = { jetzt: 'sprung', zukunft: 'fest', damals: 'vermutung' };
const RETROMIND_URL = 'https://retromind.vercel.app/';
const JUMPS = [1, 5, 10, 25, 50];

type Feed = ReturnType<typeof useFeed>;
type Caps = ReturnType<typeof useCapsules>;
type Bets = ReturnType<typeof useBets>;
type Toast = { text: string; action?: { label: string; run: () => void } };
/** An opened entry: what is shown in the detail sheet. */
type Opened = { e: FeedEntry; kind: DetailKind; onJump?: () => void };

const toTab = (s: string): Tab | null => (TABS.includes(s as Tab) ? (s as Tab) : LEGACY[s] ?? null);
const readHash = (): Tab => toTab(window.location.hash.slice(1)) ?? 'sprung';
/** The first area: ?area= from RetroMind wins over the address's #area. */
const readStart = (): Tab => toTab(START_AREA) ?? readHash();

const fmtDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString(LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

function remaining(day: string): string {
  const d = daysUntil(day);
  if (d <= 0) return tr('open', 'offen');
  if (d < 60) return tr(`${d} d left`, `noch ${d} T`);
  if (d < 730) return tr(`${Math.round(d / 30.4)} mo left`, `noch ${Math.round(d / 30.4)} M`);
  return tr(`${Math.round(d / 365.25)} yr left`, `noch ${Math.round(d / 365.25)} J`);
}

const STAGES: Record<Stage, { label: () => string; info: () => string; level: number }> = {
  fixed: {
    label: () => tr('Confirmed', 'Steht fest'),
    info: () => tr('Officially confirmed dates: launches, releases, events.', 'Offiziell bestätigte Termine: Starts, Releases, Ereignisse.'),
    level: 4,
  },
  trend: {
    label: () => tr('Emerging', 'Zeichnet sich ab'),
    info: () => tr('Trends that are clearly growing. No date yet, but a clear direction.', 'Trends, die gerade wachsen. Noch kein Termin, aber eine klare Richtung.'),
    level: 3,
  },
  guess: {
    label: () => tr('Guesses', 'Vermutungen'),
    info: () => tr('Educated guesses by the on-board computer, with how likely it thinks they are. Do you believe it?', 'Begründete Vermutungen des Bordcomputers, mit seiner Schätzung, wie wahrscheinlich sie sind. Glaubst du dran?'),
    level: 2,
  },
  whatif: {
    label: () => tr('What if', 'Was wäre wenn'),
    info: () => tr('Bold thought experiments. Clearly speculation, no promise. That is the fun of it.', 'Mutige Gedankenspiele. Klar Spekulation, kein Versprechen. Genau das ist der Spaß daran.'),
    level: 1,
  },
};

/* ---------- icons (outline, 24px grid) ---------- */
const Icon: React.FC<{ d: React.ReactNode; size?: number }> = ({ d, size = 22 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
const icons = {
  sprung: <><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></>,
  fest: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /><path d="M9 15l2 2 4-4" /></>,
  vermutung: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></>,
  kapsel: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></>,
  box: <><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" /><path d="M10 13h4" /></>,
  trophy: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></>,
  check: <><path d="M4 12l5 5L20 6" /></>,
  back: <><path d="M15 18l-6-6 6-6" /></>,
  reload: <><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7" /><path d="M12 17h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>,
  arrow: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  thumb: <><path d="M7 10v11H4V10zM7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7" /></>,
  nope: <><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></>,
  more: <><path d="M9 6l6 6-6 6" /></>,
  link: <><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
};

/* ---------- small parts ---------- */
const Level: React.FC<{ stage: Stage }> = ({ stage }) => {
  const level = STAGES[stage].level;
  return (
    <span className="bf-level" role="img" aria-label={tr(`Certainty ${level} of 4`, `Sicherheit ${level} von 4`)}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`bf-bar ${i <= level ? `is-on is-${stage}` : ''}`} />
      ))}
    </span>
  );
};

const NewMark: React.FC = () => <span className="bf-new">{tr('New', 'Neu')}</span>;

/** The three-part date readout used on every screen (an own design, not a film prop). */
const Readout: React.FC<{ label: string; value: string; tone?: 'now' | 'dest' }> = ({ label, value, tone = 'dest' }) => (
  <div className={`bf-readout is-${tone}`}>
    <span className="bf-readout-label">{label}</span>
    <span className="bf-readout-value">{value}</span>
  </div>
);

const Header: React.FC<{ title: string; chip?: string; onHelp: () => void }> = ({ title, chip, onHelp }) => (
  <header className="bf-header">
    <div className="bf-header-main">
      {EMBEDDED ? (
        // Inside RetroMind: back into RetroMind with the reverse jump.
        <button type="button" className="bf-back" onClick={() => tellRetroMind({ type: 'rm-tt:close' })}>
          <Icon d={icons.back} size={14} />
          <img src="/retromind-icon.webp" alt="" width={18} height={18} />
          RetroMind
        </button>
      ) : (
        <a className="bf-back" href={RETROMIND_URL}>
          <Icon d={icons.back} size={14} />
          RetroMind
        </a>
      )}
      <span className="bf-brand">Back to the Future</span>
      <h1>{title}</h1>
    </div>
    <div className="bf-header-side">
      {chip && <span className="bf-chip">{chip}</span>}
      <button type="button" className="bf-icon-btn" onClick={onHelp} aria-label={tr('How it works', 'So funktioniert’s')}>
        <Icon d={icons.help} size={20} />
      </button>
    </div>
  </header>
);

/** "How it works" for one area: open on the first visit, folded afterwards. */
const Hint: React.FC<{ area: Tab; children: React.ReactNode }> = ({ area, children }) => {
  const first = useHintSeen(area);
  return (
    <details className="bf-hint" open={first}>
      <summary>
        <Icon d={icons.info} size={16} />
        {tr('How it works here', 'So geht’s hier')}
      </summary>
      <div className="bf-hint-body">{children}</div>
    </details>
  );
};

const Loading: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="bf-stack" aria-busy="true">
    <p className="bf-muted bf-small">{tr('The on-board computer is scanning the future (a few seconds) …', 'Der Bordcomputer tastet die Zukunft ab (ein paar Sekunden) …')}</p>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="bf-card bf-skeleton" />
    ))}
  </div>
);

const FeedError: React.FC<{ feed: Feed; go: (t: Tab) => void }> = ({ feed, go }) => (
  <div className="bf-card bf-error">
    <p>{feed.error}</p>
    <p className="bf-muted bf-small">{tr('Your time capsule works without the on-board computer.', 'Deine Zeitkapsel geht auch ohne Bordcomputer.')}</p>
    <div className="bf-actions">
      {feed.errorKind !== 'young' && (
        <button type="button" className="bf-btn" onClick={feed.reload}>
          <Icon d={icons.reload} size={16} />
          {tr('Try again', 'Nochmal versuchen')}
        </button>
      )}
      <button type="button" className="bf-btn" onClick={() => go('kapsel')}>
        {tr('To the time capsule', 'Zur Zeitkapsel')}
      </button>
    </div>
  </div>
);

/** One look-ahead card, for every stage. */
const FutureCard: React.FC<{
  e: FeedEntry;
  fresh: boolean;
  kept: boolean;
  bet?: Bet;
  onBet?: (b: Bet) => void;
  toCapsule: (e: FeedEntry) => void;
  remind: (e: FeedEntry) => void;
  onOpen: (e: FeedEntry) => void;
}> = ({ e, fresh, kept, bet, onBet, toCapsule, remind, onOpen }) => {
  const speculative = e.stage === 'guess' || e.stage === 'whatif';
  // Tone and a small burst when you place a bet (tap again takes it back, quietly).
  const [fx, setFx] = useState<{ kind: Bet; n: number } | null>(null);
  const pick = (b: Bet) => {
    if (!onBet) return;
    const undo = bet === b;
    playPick(undo ? 'undo' : b);
    setFx(undo ? null : { kind: b, n: Date.now() });
    onBet(b);
  };
  // Label and burst sit side by side in one button, so their keys must differ
  // (the same key left old labels behind: "Glaub ich Glaub ich", 2026-12-16).
  const burst = (b: Bet) =>
    fx?.kind === b && (
      <span key={`fx-${fx.n}`} className={`bf-pick-fx is-${b}`} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ '--a': `${i * 45 + 22}deg` } as React.CSSProperties} />
        ))}
      </span>
    );
  return (
    <article className={`bf-card bf-future is-${e.stage}`}>
      {fx && <span key={fx.n} className={`bf-card-fx is-${fx.kind}`} aria-hidden="true" />}
      {/* Every entry opens its details (Marco, 2026-12-16: "will ich da draufklicken können"). */}
      <button type="button" className="bf-card-open" onClick={() => onOpen(e)} aria-label={tr(`More about: ${e.title}`, `Mehr zu: ${e.title}`)}>
        <span className="bf-card-top">
          <span className="bf-card-left">
            <span className={`bf-mono bf-when is-${e.stage}`}>{e.date && e.stage === 'fixed' ? fmtDay(e.date) : e.when || e.year}</span>
            {fresh && <NewMark />}
          </span>
          <Level stage={e.stage} />
        </span>
        <h3>{e.title}</h3>
        {e.note && <span className="bf-muted bf-card-note">{e.note}</span>}
        <span className={`bf-more is-${e.stage}`}>
          {tr('More about it', 'Mehr dazu')}
          <Icon d={icons.more} size={14} />
        </span>
      </button>
      {speculative && typeof e.odds === 'number' && (
        <div className="bf-odds" aria-label={tr(`On-board computer: ${e.odds} percent likely`, `Bordcomputer: ${e.odds} Prozent wahrscheinlich`)}>
          <span className="bf-odds-track">
            <span className={`bf-odds-fill is-${e.stage}`} style={{ width: `${e.odds}%` }} />
          </span>
          <span className="bf-mono">{e.odds}%</span>
        </div>
      )}
      <div className="bf-actions">
        {e.stage === 'fixed' && e.date && (
          <button type="button" className="bf-btn" onClick={() => remind(e)}>
            <Icon d={icons.bell} size={16} />
            {tr('Remind me', 'Erinnern')}
          </button>
        )}
        {speculative && onBet && (
          <>
            <button type="button" aria-pressed={bet === 'yes'} className={`bf-btn bf-pick ${bet === 'yes' ? 'is-yes' : ''}`} onClick={() => pick('yes')}>
              <span key={`label-${fx?.kind === 'yes' ? fx.n : 0}`} className={`bf-pick-label ${fx?.kind === 'yes' ? 'is-pop' : ''}`}>
                <Icon d={icons.thumb} size={16} />
                {tr('I believe it', 'Glaub ich')}
              </span>
              {burst('yes')}
            </button>
            <button type="button" aria-pressed={bet === 'no'} className={`bf-btn bf-pick ${bet === 'no' ? 'is-no' : ''}`} onClick={() => pick('no')}>
              <span key={`label-${fx?.kind === 'no' ? fx.n : 0}`} className={`bf-pick-label ${fx?.kind === 'no' ? 'is-shake' : ''}`}>
                <Icon d={icons.nope} size={16} />
                {tr('Never', 'Niemals')}
              </span>
              {burst('no')}
            </button>
          </>
        )}
        <button type="button" className={`bf-btn ${kept ? 'is-done' : ''}`} disabled={kept} onClick={() => toCapsule(e)}>
          <Icon d={kept ? icons.check : icons.box} size={16} />
          {kept ? tr('In your capsule', 'In deiner Kapsel') : tr('Time capsule', 'Zeitkapsel')}
        </button>
      </div>
    </article>
  );
};

/* ---------- details of one entry ---------- */
// Opens from every place an entry shows up: the cards after a jump, the
// lights on "The road ahead", both lists, and opened time capsules.
const DetailSheet: React.FC<
  Opened & {
    kept: boolean;
    bet?: Bet;
    onBet: (b: Bet) => void;
    toCapsule: (e: FeedEntry) => void;
    remind: (e: FeedEntry) => void;
    onClose: () => void;
  }
> = ({ e, kind, onJump, kept, bet, onBet, toCapsule, remind, onClose }) => {
  const { detail, loading, error, retry } = useDetail(kind, e);
  const own = kind === 'own';
  const speculative = !own && (e.stage === 'guess' || e.stage === 'whatif');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="bf-sheet-back" role="dialog" aria-modal="true" aria-labelledby="bf-detail-title" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className={`bf-sheet bf-detail ${own ? 'is-own' : `is-${e.stage}`}`}>
        <div className="bf-detail-top">
          <span className="bf-card-left">
            <span className={`bf-mono bf-when ${own ? 'is-hot' : `is-${e.stage}`}`}>
              {own ? tr(`Opens ${e.year}`, `Geht auf ${e.year}`) : e.date && e.stage === 'fixed' ? fmtDay(e.date) : e.when || e.year}
            </span>
            <span className="bf-detail-kind">{own ? tr('Your prediction', 'Deine Prognose') : STAGES[e.stage].label()}</span>
          </span>
          <button ref={closeRef} type="button" className="bf-icon-btn" onClick={onClose} aria-label={tr('Close', 'Schließen')}>
            <Icon d={icons.close} size={20} />
          </button>
        </div>
        <h2 id="bf-detail-title" className="bf-detail-title">{e.title}</h2>
        {e.note && <p className="bf-muted">{e.note}</p>}
        {speculative && typeof e.odds === 'number' && (
          <div className="bf-odds">
            <span className="bf-odds-track">
              <span className={`bf-odds-fill is-${e.stage}`} style={{ width: `${e.odds}%` }} />
            </span>
            <span className="bf-mono">{tr(`${e.odds}% likely`, `${e.odds} % wahrscheinlich`)}</span>
          </div>
        )}

        {detail ? (
          <div className="bf-detail-body">
            {detail.intro && <p className="bf-detail-intro">{detail.intro}</p>}
            {detail.sections.map((s) => (
              <section key={s.head}>
                <h3 className={`bf-detail-head ${own ? 'is-hot' : `is-${e.stage}`}`}>{s.head}</h3>
                <p>{s.text}</p>
              </section>
            ))}
            <p className="bf-muted bf-small">
              {speculative || own
                ? tr('Written by the on-board computer. Speculation, no promise.', 'Vom Bordcomputer geschrieben. Spekulation, kein Versprechen.')
                : tr('Background by the on-board computer; the date itself comes from the source.', 'Hintergrund vom Bordcomputer; der Termin selbst stammt aus der Quelle.')}
            </p>
          </div>
        ) : loading ? (
          <div className="bf-stack" aria-busy="true">
            <p className="bf-muted bf-small">{tr('The on-board computer is looking closer …', 'Der Bordcomputer schaut genauer hin …')}</p>
            <div className="bf-detail-skel" />
            <div className="bf-detail-skel" />
            <div className="bf-detail-skel is-short" />
          </div>
        ) : (
          <div className="bf-card bf-error">
            {!own && <p className={`bf-info is-${e.stage}`}>{STAGES[e.stage].info()}</p>}
            <p>{error}</p>
            <div className="bf-actions">
              <button type="button" className="bf-btn" onClick={retry}>
                <Icon d={icons.reload} size={16} />
                {tr('Try again', 'Nochmal versuchen')}
              </button>
            </div>
          </div>
        )}

        <div className="bf-actions bf-detail-actions">
          {!own && e.stage === 'fixed' && e.date && (
            <button type="button" className="bf-btn" onClick={() => remind(e)}>
              <Icon d={icons.bell} size={16} />
              {tr('Remind me', 'Erinnern')}
            </button>
          )}
          {speculative && (
            <>
              <button type="button" aria-pressed={bet === 'yes'} className={`bf-btn bf-pick ${bet === 'yes' ? 'is-yes' : ''}`} onClick={() => {
                  playPick(bet === 'yes' ? 'undo' : 'yes');
                  onBet('yes');
                }}>
                <span className="bf-pick-label">
                  <Icon d={icons.thumb} size={16} />
                  {tr('I believe it', 'Glaub ich')}
                </span>
              </button>
              <button type="button" aria-pressed={bet === 'no'} className={`bf-btn bf-pick ${bet === 'no' ? 'is-no' : ''}`} onClick={() => {
                  playPick(bet === 'no' ? 'undo' : 'no');
                  onBet('no');
                }}>
                <span className="bf-pick-label">
                  <Icon d={icons.nope} size={16} />
                  {tr('Never', 'Niemals')}
                </span>
              </button>
            </>
          )}
          {!own && (
            <button type="button" className={`bf-btn ${kept ? 'is-done' : ''}`} disabled={kept} onClick={() => toCapsule(e)}>
              <Icon d={kept ? icons.check : icons.box} size={16} />
              {kept ? tr('In your capsule', 'In deiner Kapsel') : tr('Time capsule', 'Zeitkapsel')}
            </button>
          )}
          {onJump && (
            <button
              type="button"
              className="bf-btn"
              onClick={() => {
                onClose();
                onJump();
              }}
            >
              <Icon d={icons.sprung} size={16} />
              {tr(`Jump toward ${e.year}`, `Richtung ${e.year} springen`)}
            </button>
          )}
          {e.link && (
            <a className="bf-btn" href={e.link} target="_blank" rel="noopener noreferrer">
              <Icon d={icons.link} size={16} />
              {tr('Source', 'Quelle')}
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- introduction ---------- */
const Intro: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const steps = [
    { icon: icons.sprung, title: tr('Time jump: pick how far', 'Zeitsprung: wähl, wie weit'), text: tr('1, 5, 10, 25 or 50 years ahead. Jump, and see what probably waits there.', '1, 5, 10, 25 oder 50 Jahre nach vorn. Spring, und sieh, was dort wahrscheinlich wartet.') },
    { icon: icons.fest, title: tr('Confirmed: what is already set', 'Steht fest: was schon feststeht'), text: tr('Launches, releases, events with a date, and trends that are clearly coming. Get a calendar reminder.', 'Starts, Releases, Termine mit Datum und Trends, die klar kommen. Hol dir eine Kalender-Erinnerung.') },
    { icon: icons.vermutung, title: tr('Guesses & what if', 'Vermutungen & Was wäre wenn'), text: tr('The on-board computer speculates, with a likelihood. You say “I believe it” or “Never”.', 'Der Bordcomputer spekuliert, mit Wahrscheinlichkeit. Du sagst „Glaub ich“ oder „Niemals“.') },
    { icon: icons.kapsel, title: tr('Time capsule: your own predictions', 'Zeitkapsel: deine eigenen Prognosen'), text: tr('Seal what you expect for 1 to 25 years. It stays hidden until then. Hits earn fortune-teller points.', 'Verschließ, was du erwartest, für 1 bis 25 Jahre. Bis dahin bleibt es verborgen. Treffer bringen Hellseher-Punkte.') },
  ];
  return (
    <div className="bf-sheet-back" role="dialog" aria-modal="true" aria-labelledby="bf-intro-title">
      <div className="bf-sheet">
        <div className="bf-sheet-head">
          <img className="bf-sheet-logo" src="/bttf-logo.png" alt="" width={160} height={160} />
          <h2 id="bf-intro-title">Back to the Future</h2>
          <p className="bf-muted bf-small">{tr('Only forward from here. Nothing about yesterday, everything about tomorrow.', 'Ab hier nur noch nach vorn. Nichts über gestern, alles über morgen.')}</p>
        </div>
        <ol className="bf-steps">
          {steps.map((s, i) => (
            <li key={i}>
              <span className="bf-step-icon">
                <Icon d={s.icon} size={20} />
              </span>
              <span>
                <strong>{s.title}</strong>
                <span className="bf-muted bf-small">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className="bf-primary" onClick={onDone}>
          {tr('Start the engine', 'Motor an')}
        </button>
        <button type="button" className="bf-link bf-lang" onClick={() => setLang(LANG === 'de' ? 'en' : 'de')}>
          {LANG === 'de' ? 'Switch to English' : 'Auf Deutsch umstellen'}
        </button>
      </div>
    </div>
  );
};

/* ---------- the time jump ---------- */
interface ScreenProps {
  go: (t: Tab) => void;
  onHelp: () => void;
  open: (o: Opened) => void;
}

type JumpPhase = 'idle' | 'charge' | 'warp' | 'arrived';

const SprungScreen: React.FC<ScreenProps & { feed: Feed; caps: Caps; bets: Bets; unseen: number; toCapsule: (e: FeedEntry) => void; remind: (e: FeedEntry) => void; seen: ReturnType<typeof useSeen> }> = ({
  go,
  onHelp,
  open,
  feed: f,
  caps,
  bets,
  unseen,
  toCapsule,
  remind,
  seen,
}) => {
  const now = new Date().getFullYear();
  const [jump, setJump] = useState(10);
  const [phase, setPhase] = useState<JumpPhase>('idle');
  const [shown, setShown] = useState(now);
  const [arrivedAt, setArrivedAt] = useState<number | null>(null);
  // The full-screen time tunnel over everything while jumping (until the flash has faded).
  const [portal, setPortal] = useState(false);
  const [sound, setSound] = useState(soundOn);
  const timers = useRef<number[]>([]);
  const reduced = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  // From where you arrived you jump on; "Back to today" starts over.
  const base = arrivedAt ?? now;
  const target = Math.min(base + jump, now + 100);
  const arrivalRef = useRef<HTMLElement>(null);
  const all = f.feed?.upcoming ?? [];
  const inCapsule = new Set(caps.capsules.map((c) => c.source).filter(Boolean));

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const start = () => {
    if (phase === 'charge' || phase === 'warp') return;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const from = base;
    if (reduced) {
      setShown(target);
      setArrivedAt(target);
      setPhase('arrived');
      return;
    }
    setPhase('charge');
    setPortal(true);
    playJump(0.9, 1.25);
    navigator.vibrate?.(30);
    timers.current.push(
      window.setTimeout(() => {
        setPhase('warp');
        navigator.vibrate?.([20, 40, 60]);
        // The year counter rolls, fast at first, then settles.
        const steps = 18;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const eased = 1 - Math.pow(1 - t, 3);
          timers.current.push(window.setTimeout(() => setShown(Math.round(from + (target - from) * eased)), i * 55));
        }
      }, 900),
      window.setTimeout(() => {
        setArrivedAt(target);
        setShown(target);
        setPhase('arrived');
      }, 2150),
      window.setTimeout(() => setPortal(false), 2950),
      window.setTimeout(() => arrivalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 2700)
    );
  };

  // What waits there: entries around the arrival year (a window that grows with the jump).
  const there = useMemo(() => {
    if (arrivedAt == null) return [];
    const span = Math.max(1, Math.round((arrivedAt - now) / 5));
    const near = all.filter((e) => Math.abs(e.year - arrivedAt) <= span);
    const pool = near.length ? near : all;
    return [...pool].sort((a, b) => Math.abs(a.year - arrivedAt) - Math.abs(b.year - arrivedAt)).slice(0, near.length ? 5 : 3);
  }, [all, arrivedAt, now]);

  const [seenAtOpen] = useState(() => new Set(seen.seen));
  const opened = caps.capsules.filter((c) => c.opensAt <= isoDay() && !c.result).length;
  const sealed = caps.capsules.filter((c) => c.opensAt > isoDay()).length;
  const speculative = all.filter((e) => e.stage === 'guess' || e.stage === 'whatif');
  const unbet = speculative.filter((e) => !bets.bets[e.title]).length;

  let step: { text: string; label: string; to: Tab } | null = null;
  if (opened) step = { text: tr('A time capsule has opened. Did you call it?', 'Eine Zeitkapsel ist aufgegangen. Lagst du richtig?'), label: tr('Open capsule', 'Kapsel öffnen'), to: 'kapsel' };
  else if (unseen && f.feed) step = { text: tr(`${unseen} new looks ahead are waiting.`, `${unseen} neue Blicke nach vorn warten.`), label: tr('Confirmed', 'Steht fest'), to: 'fest' };
  else if (unbet) step = { text: tr(`${unbet} guesses are waiting for your bet.`, `${unbet} Vermutungen warten auf deinen Tipp.`), label: tr('Place bets', 'Jetzt tippen'), to: 'vermutung' };
  else if (!sealed) step = { text: tr('Seal your first own prediction.', 'Verschließ deine erste eigene Prognose.'), label: tr('Write one', 'Prognose schreiben'), to: 'kapsel' };

  // The strip from now to 2100: every entry a light, tap one to jump close to it.
  const END = Math.max(Math.ceil((now + 70) / 10) * 10, 2100);
  const pos = (y: number) => Math.min(100, Math.max(0, ((y - now) / (END - now)) * 100));

  return (
    <>
      <Header title={tr('Time jump', 'Zeitsprung')} chip={tr('forward only', 'nur vorwärts')} onHelp={onHelp} />
      <Hint area="sprung">
        {tr(
          'Pick how far you want to go and tap the big button. The machine charges, the counter races, and you arrive: below you see what probably waits there. Jump again from there or go back to today.',
          'Wähl, wie weit du willst, und tipp auf den großen Knopf. Die Maschine lädt, der Zähler rast, und du kommst an: darunter siehst du, was dort wahrscheinlich wartet. Spring von dort weiter oder zurück ins Heute.'
        )}
      </Hint>

      <section className={`bf-machine is-${phase}`} aria-label={tr('Time machine', 'Zeitmaschine')}>
        <div className="bf-streaks" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ '--i': i } as React.CSSProperties} />
          ))}
        </div>
        <div className="bf-grid" aria-hidden="true" />
        <div className="bf-readouts">
          <Readout label={tr('DESTINATION', 'ZIEL')} value={String(phase === 'idle' ? target : shown)} />
          <Readout label={arrivedAt != null && phase !== 'idle' ? tr('YOU ARE IN', 'DU BIST IN') : arrivedAt != null ? tr('FROM', 'START') : tr('TODAY', 'HEUTE')} value={String(phase === 'arrived' ? arrivedAt : base)} tone="now" />
        </div>
        <div className="bf-charge" aria-hidden="true">
          <span />
        </div>
        <div className="bf-jumps" role="group" aria-label={tr('How far', 'Wie weit')}>
          {JUMPS.map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={jump === y}
              className={jump === y ? 'is-active' : ''}
              disabled={phase === 'charge' || phase === 'warp'}
              onClick={() => {
                setJump(y);
                if (phase === 'arrived') setPhase('idle');
              }}
            >
              +{y}
            </button>
          ))}
        </div>
        <button type="button" className="bf-engage" onClick={start} disabled={phase === 'charge' || phase === 'warp'}>
          <Icon d={icons.sprung} size={20} />
          {phase === 'charge' ? tr('Charging …', 'Lädt …') : phase === 'warp' ? tr('Jumping …', 'Springt …') : tr(`Jump to ${target}`, `Sprung nach ${target}`)}
        </button>
        <button
          type="button"
          className="bf-sound"
          aria-pressed={sound}
          onClick={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
        >
          {sound ? tr('🔊 Sound on', '🔊 Sound an') : tr('🔇 Sound off', '🔇 Sound aus')}
        </button>
        <div className="bf-flash" aria-hidden="true" />
      </section>

      {portal &&
        createPortal(
          <div className={`bf-app bf-tunnel is-${phase}`} aria-hidden="true">
            <div className="bf-tunnel-rays" />
            <div className="bf-tunnel-rings">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} style={{ '--i': i } as React.CSSProperties} />
              ))}
            </div>
            <div className="bf-tunnel-sparks">
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i} style={{ '--a': `${i * 15 + (i % 3) * 5}deg`, '--d': `${(i % 5) * -0.09}s` } as React.CSSProperties} />
              ))}
            </div>
            <div className="bf-tunnel-year">
              <small>{phase === 'arrived' ? tr('ARRIVED', 'ANGEKOMMEN') : phase === 'warp' ? tr('JUMPING', 'SPRUNG') : tr('CHARGING', 'LÄDT')}</small>
              <strong>{phase === 'arrived' ? arrivedAt : shown}</strong>
            </div>
            <div className="bf-tunnel-flash" />
          </div>,
          document.body
        )}

      {phase === 'arrived' && arrivedAt != null && (
        <section className="bf-arrival" aria-live="polite" ref={arrivalRef}>
          <div className="bf-section-head">
            <h2>{tr(`Welcome to ${arrivedAt}`, `Willkommen in ${arrivedAt}`)}</h2>
            <button
              type="button"
              className="bf-link"
              onClick={() => {
                setArrivedAt(null);
                setShown(now);
                setPhase('idle');
              }}
            >
              {tr('Back to today', 'Zurück ins Heute')}
            </button>
          </div>
          {there.length ? (
            <div className="bf-stack">
              {there.map((e) => (
                <FutureCard
                  key={e.title}
                  e={e}
                  fresh={!seenAtOpen.has(e.title)}
                  kept={inCapsule.has(e.title)}
                  bet={bets.bets[e.title]}
                  onBet={(b) => bets.bet(e.title, b)}
                  toCapsule={toCapsule}
                  remind={remind}
                  onOpen={(x) => open({ e: x, kind: x.stage })}
                />
              ))}
            </div>
          ) : f.loading ? (
            <Loading rows={2} />
          ) : f.error ? (
            <FeedError feed={f} go={go} />
          ) : (
            <p className="bf-muted">{tr('Nothing on the radar out here yet. Write your own prediction for this year.', 'Hier draußen ist noch nichts auf dem Radar. Schreib deine eigene Prognose für dieses Jahr.')}</p>
          )}
        </section>
      )}

      <section className="bf-card bf-next" aria-label={tr('Your next step', 'Dein nächster Schritt')}>
        <span className="bf-mono is-hot">{tr('YOUR NEXT STEP', 'DEIN NÄCHSTER SCHRITT')}</span>
        {step ? (
          <button type="button" className="bf-next-btn" onClick={() => go(step!.to)}>
            <span>{step.text}</span>
            <span className="bf-next-go">
              {step.label}
              <Icon d={icons.arrow} size={16} />
            </span>
          </button>
        ) : (
          <p>{tr('All done for now. The on-board computer looks ahead again every day.', 'Für jetzt ist alles erledigt. Der Bordcomputer schaut jeden Tag neu nach vorn.')}</p>
        )}
      </section>

      <section className="bf-card bf-strip-card" aria-label={tr('The road ahead', 'Die Strecke vor dir')}>
        <div className="bf-section-head">
          <h2>{tr('The road ahead', 'Die Strecke vor dir')}</h2>
          <span className="bf-mono bf-muted">{now} → {END}</span>
        </div>
        <div className="bf-strip">
          <span className="bf-strip-line" />
          {all.map((e) => (
            <button
              key={e.title}
              type="button"
              className={`bf-strip-dot is-${e.stage}`}
              style={{ left: `${pos(e.year)}%` }}
              title={`${e.year}: ${e.title}`}
              aria-label={`${e.year}: ${e.title}`}
              onClick={() => {
                // A light opens its entry; from there you can still jump close to it.
                playPick('tab');
                open({
                  e,
                  kind: e.stage,
                  onJump: () => {
                    const best = JUMPS.reduce((a, b) => (Math.abs(now + b - e.year) < Math.abs(now + a - e.year) ? b : a));
                    setJump(best);
                    setArrivedAt(null);
                    setShown(now);
                    setPhase('idle');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  },
                });
              }}
            />
          ))}
        </div>
        <div className="bf-legend">
          {(['fixed', 'trend', 'guess', 'whatif'] as Stage[]).map((s) => (
            <span key={s}>
              <i className={`bf-strip-key is-${s}`} />
              {STAGES[s].label()}
            </span>
          ))}
        </div>
      </section>
    </>
  );
};

/* ---------- lists ---------- */
const ListScreen: React.FC<
  ScreenProps & {
    area: 'fest' | 'vermutung';
    feed: Feed;
    caps: Caps;
    bets: Bets;
    seen: ReturnType<typeof useSeen>;
    toCapsule: (e: FeedEntry) => void;
    remind: (e: FeedEntry) => void;
  }
> = ({ area, go, onHelp, open, feed: f, caps, bets, seen, toCapsule, remind }) => {
  const pair: Stage[] = area === 'fest' ? ['fixed', 'trend'] : ['guess', 'whatif'];
  const [stage, setStage] = useState<Stage>(pair[0]);
  const [seenAtOpen] = useState(() => new Set(seen.seen));
  const all = (f.feed?.upcoming ?? []).filter((u) => pair.includes(u.stage));
  const items = all.filter((u) => u.stage === stage);
  const inCapsule = new Set(caps.capsules.map((c) => c.source).filter(Boolean));
  const { markSeen } = seen;
  const shownRef = useRef<string[]>([]);
  shownRef.current = all.map((u) => u.title);
  useEffect(() => () => markSeen(shownRef.current), [markSeen]);

  const yes = all.filter((e) => bets.bets[e.title] === 'yes').length;
  const no = all.filter((e) => bets.bets[e.title] === 'no').length;

  return (
    <>
      <Header
        title={area === 'fest' ? tr('Already set', 'Steht fest') : tr('Guesses & what if', 'Vermutungen')}
        chip={area === 'vermutung' ? tr(`${yes} yes · ${no} never`, `${yes} ja · ${no} niemals`) : undefined}
        onHelp={onHelp}
      />
      <Hint area={area}>
        {area === 'fest'
          ? tr(
              'Above you choose: “Confirmed” are official dates, “Emerging” are clear trends without a date. “Remind me” downloads a calendar entry, “Time capsule” seals it until it is due.',
              'Oben wählst du: „Steht fest“ sind offizielle Termine, „Zeichnet sich ab“ klare Trends ohne Termin. „Erinnern“ lädt einen Kalendereintrag, „Zeitkapsel“ verschließt es bis zum Stichtag.'
            )
          : tr(
              'This is speculation, and meant to be. The bar shows how likely the on-board computer thinks it is. Tap “I believe it” or “Never” (tap again to take it back), or seal it in your time capsule to check later.',
              'Das hier ist Spekulation, und soll es auch sein. Der Balken zeigt, wie wahrscheinlich der Bordcomputer es hält. Tipp „Glaub ich“ oder „Niemals“ (nochmal tippen nimmt es zurück), oder verschließ es in deiner Zeitkapsel, um später nachzusehen.'
            )}
      </Hint>
      <div className="bf-segment" role="tablist" aria-label={tr('Kind', 'Art')}>
        {pair.map((s) => {
          const fresh = all.filter((u) => u.stage === s && !seenAtOpen.has(u.title)).length;
          return (
            <button key={s} type="button" role="tab" aria-selected={s === stage} className={s === stage ? `is-active is-${s}` : ''} onClick={() => {
                if (s !== stage) playPick('tab');
                setStage(s);
              }}>
              {STAGES[s].label()}
              {fresh > 0 && s !== stage && <span className="bf-seg-dot" aria-label={tr('new', 'neu')} />}
            </button>
          );
        })}
      </div>
      <p className={`bf-info is-${stage}`}>{STAGES[stage].info()}</p>
      {f.feed?.basic && area === 'fest' && (
        <p className="bf-muted bf-small">{tr('The on-board computer is taking a break, so here are the next launches as they are.', 'Der Bordcomputer macht gerade Pause, darum hier die nächsten Starts, wie sie sind.')}</p>
      )}

      {items.length ? (
        <div key={stage} className="bf-stack bf-stage-in">
          {items.map((e) => (
            <FutureCard
              key={e.title}
              e={e}
              fresh={!seenAtOpen.has(e.title)}
              kept={inCapsule.has(e.title)}
              bet={bets.bets[e.title]}
              onBet={(b) => bets.bet(e.title, b)}
              toCapsule={toCapsule}
              remind={remind}
              onOpen={(x) => open({ e: x, kind: x.stage })}
            />
          ))}
        </div>
      ) : f.loading ? (
        <Loading />
      ) : f.error ? (
        <FeedError feed={f} go={go} />
      ) : (
        <p className="bf-muted">{tr('Nothing here right now.', 'Gerade nichts hier.')}</p>
      )}

      {area === 'fest' && f.feed && f.feed.sources.length > 0 && (
        <details className="bf-sources">
          <summary>{tr('Sources', 'Quellen')}</summary>
          <ul>
            {f.feed.sources.map((s) => (
              <li key={s.uri}>
                <a href={s.uri} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
};

/* ---------- time capsule ---------- */
const KapselScreen: React.FC<ScreenProps & { draft: string; setDraft: (s: string) => void; caps: Caps; notify: (t: Toast) => void; upcoming: FeedEntry[] }> = ({
  onHelp,
  open: openDetail,
  draft,
  setDraft,
  caps,
  notify,
  upcoming,
}) => {
  const [years, setYears] = useState(1);
  const today = isoDay();
  const sealed = caps.capsules.filter((c) => c.opensAt > today);
  const open = caps.capsules.filter((c) => c.opensAt <= today);
  const points = caps.capsules.filter((c) => c.result === 'hit').length;

  const seal = () => {
    if (!draft.trim()) return;
    const opens = inYears(years);
    caps.add(draft, opens);
    setDraft('');
    notify({ text: tr(`Sealed until ${fmtDay(opens)}. It opens here on that day.`, `Verschlossen bis ${fmtDay(opens)}. An dem Tag geht sie hier auf.`) });
  };

  // An opened capsule shows the entry it came from, or the on-board computer's view on your own prediction.
  const details = (c: Capsule) => {
    const e = c.entry ?? (c.source ? upcoming.find((u) => u.title === c.source) : undefined);
    if (e) return openDetail({ e, kind: e.stage });
    const year = Number(c.opensAt.slice(0, 4));
    openDetail({ e: { date: '', year, when: String(year), topic: '', title: c.source || c.text, note: '', stage: 'guess' }, kind: 'own' });
  };

  const label = (c: Capsule) => (c.source ? tr('From the look ahead', 'Aus dem Blick nach vorn') : tr('Your prediction', 'Deine Prognose'));

  return (
    <>
      <Header title={tr('Time capsule', 'Zeitkapsel')} chip={tr(`${sealed.length} sealed`, `${sealed.length} versiegelt`)} onHelp={onHelp} />
      <Hint area="kapsel">
        {tr(
          'Write down what you expect of the future and choose when the capsule opens. Until then the text stays hidden, even from you. On that day it opens here and you say whether you were right; each hit is a fortune-teller point.',
          'Schreib auf, was du von der Zukunft erwartest, und wähle, wann die Kapsel aufgeht. Bis dahin bleibt der Text verborgen, auch für dich. An dem Tag geht sie hier auf, und du sagst, ob du richtig lagst; jeder Treffer ist ein Hellseher-Punkt.'
        )}
      </Hint>
      <section className="bf-card bf-form">
        <label htmlFor="bf-tipp">{tr('I predict that …', 'Ich sage voraus, dass …')}</label>
        <textarea
          id="bf-tipp"
          rows={3}
          maxLength={400}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={tr('… cars park themselves everywhere.', '… Autos überall von selbst einparken.')}
        />
        <span className="bf-field-label">{tr('The capsule opens', 'Die Kapsel geht auf')}</span>
        <div className="bf-pills" role="group" aria-label={tr('The capsule opens', 'Die Kapsel geht auf')}>
          {[1, 5, 10, 25].map((y) => (
            <button key={y} type="button" aria-pressed={years === y} className={years === y ? 'is-active' : ''} onClick={() => setYears(y)}>
              {y === 1 ? tr('in 1 year', 'in 1 Jahr') : tr(`in ${y} years`, `in ${y} Jahren`)}
            </button>
          ))}
        </div>
        <button type="button" className="bf-primary" disabled={!draft.trim()} onClick={seal}>
          <Icon d={icons.kapsel} size={18} />
          {tr('Seal capsule', 'Kapsel verschließen')}
        </button>
        {!draft.trim() && <p className="bf-muted bf-small">{tr('Write something first, then you can seal it.', 'Erst etwas schreiben, dann lässt sie sich verschließen.')}</p>}
      </section>

      {open.length > 0 && (
        <section>
          <div className="bf-section-head">
            <h2>{tr('Opened', 'Aufgegangen')}</h2>
          </div>
          <div className="bf-stack">
            {open.map((c) => (
              <article key={c.id} className="bf-card bf-opened">
                <span className="bf-mono bf-muted">
                  {label(c)} · {tr('sealed', 'versiegelt')} {fmtDay(c.createdAt)}
                </span>
                <button type="button" className="bf-card-open bf-capsule-open" onClick={() => details(c)}>
                  <span className="bf-capsule-text">„{c.text}“</span>
                  <span className="bf-more">
                    {tr('More about it', 'Mehr dazu')}
                    <Icon d={icons.more} size={14} />
                  </span>
                </button>
                {c.result ? (
                  <span className={`bf-verdict is-${c.result}`}>{c.result === 'hit' ? tr('Came true', 'Eingetroffen') : tr('Missed', 'Daneben')}</span>
                ) : (
                  <>
                    <p className="bf-ask">{tr('Did it come true?', 'Ist es eingetroffen?')}</p>
                    <div className="bf-guess">
                      <button type="button" onClick={() => caps.resolve(c.id, 'hit')}>{tr('Came true', 'Eingetroffen')}</button>
                      <button type="button" onClick={() => caps.resolve(c.id, 'miss')}>{tr('Missed', 'Daneben')}</button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="bf-section-head">
          <h2>{tr('Sealed capsules', 'Verschlossene Kapseln')}</h2>
        </div>
        {sealed.length ? (
          <div className="bf-stack">
            {sealed.map((c) => (
              <div key={c.id} className="bf-card bf-sealed">
                <span className="bf-lock">
                  <Icon d={icons.kapsel} size={16} />
                </span>
                <span className="bf-sealed-text">
                  <strong>{label(c)}</strong>
                  <span className="bf-mono bf-muted">
                    {tr('hidden until', 'verborgen bis')} {fmtDay(c.opensAt)}
                  </span>
                </span>
                <span className="bf-mono is-hot">{remaining(c.opensAt)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="bf-muted bf-small">{tr('No capsule yet. Your first prediction goes in above.', 'Noch keine Kapsel. Deine erste Prognose kommt oben hinein.')}</p>
        )}
      </section>

      <section className="bf-card bf-board">
        <div className="bf-board-head">
          <Icon d={icons.trophy} />
          <h2>{tr('Fortune-teller points', 'Hellseher-Punkte')}</h2>
          <span className="bf-mono is-hot">{points}</span>
        </div>
        <p className="bf-small">{tr('One point for every capsule that came true.', 'Ein Punkt für jede Kapsel, die eingetroffen ist.')}</p>
      </section>
    </>
  );
};

/* ---------- app ---------- */
export const FutureApp: React.FC = () => {
  const [tab, setTab] = useState<Tab>(readStart);
  const [draft, setDraft] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [warpKey, setWarpKey] = useState(0);
  const feed = useFeed();
  const caps = useCapsules();
  const bets = useBets();
  const seen = useSeen();
  const intro = useIntro();
  const [showIntro, setShowIntro] = useState(() => !intro.seen);
  const [opened, setOpened] = useState<Opened | null>(null);

  useEffect(() => {
    const onHash = () => setTab(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Inside RetroMind: say "ready" (RetroMind then fades the layer in), and
  // follow RetroMind when it opens an area.
  useEffect(() => {
    if (window.location.hash.slice(1) !== tab) window.history.replaceState(null, '', `#${tab}`);
    tellRetroMind({ type: 'rm-tt:ready' });
    return onRetroMind((msg) => {
      const t = msg.type === 'rm-tt:go' && msg.area ? toTab(msg.area) : null;
      if (t) {
        setTab(t);
        window.history.replaceState(null, '', `#${t}`);
        window.scrollTo({ top: 0 });
      }
    });
    // Once, on start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const go = (t: Tab) => {
    if (t !== tab) setWarpKey((k) => k + 1);
    setTab(t);
    if (window.location.hash !== `#${t}`) window.history.replaceState(null, '', `#${t}`);
    window.scrollTo({ top: 0 });
  };

  // Into the capsule: confirmed dates open on their day, the rest in their year (at most 25 years ahead).
  const toCapsule = (e: FeedEntry) => {
    const now = new Date().getFullYear();
    const opens = e.stage === 'fixed' && e.date ? e.date : `${Math.min(Math.max(e.year, now + 1), now + 25)}-${isoDay().slice(5)}`;
    caps.add(tr(`This will happen: ${e.title}`, `Das tritt ein: ${e.title}`), opens, e.title, e);
    setToast({
      text: tr(`In your time capsule until ${fmtDay(opens)}.`, `Bis ${fmtDay(opens)} in deiner Zeitkapsel.`),
      action: { label: tr('Show', 'Ansehen'), run: () => go('kapsel') },
    });
  };

  const remind = (e: FeedEntry) => {
    downloadEventReminder(e.title, e.date);
    setToast({ text: tr('Calendar file downloaded. Open it and your phone adds the date.', 'Kalenderdatei geladen. Öffne sie, dann trägt dein Handy den Termin ein.') });
  };

  const upcoming = feed.feed?.upcoming ?? [];
  const unseenOf = (stages: Stage[]) => upcoming.filter((u) => stages.includes(u.stage) && !seen.seen.has(u.title)).length;
  const unseen = upcoming.filter((u) => !seen.seen.has(u.title)).length;
  const openCapsules = caps.capsules.filter((c) => c.opensAt <= isoDay() && !c.result).length;

  const nav = useMemo(
    () => [
      { id: 'sprung' as Tab, label: tr('Jump', 'Zeitsprung') },
      { id: 'fest' as Tab, label: tr('Confirmed', 'Steht fest') },
      { id: 'vermutung' as Tab, label: tr('Guesses', 'Vermutungen') },
      { id: 'kapsel' as Tab, label: tr('Capsule', 'Zeitkapsel') },
    ],
    []
  );
  const dot: Partial<Record<Tab, boolean>> = {
    fest: unseenOf(['fixed', 'trend']) > 0,
    vermutung: unseenOf(['guess', 'whatif']) > 0,
    kapsel: openCapsules > 0,
  };
  const shared = { go, onHelp: () => setShowIntro(true), open: setOpened };

  return (
    <div className={`bf-app${EMBEDDED ? ' is-embedded' : ''}`}>
      <div className="bf-sky" aria-hidden="true" />
      <main className="bf-main" key={warpKey}>
        {tab === 'sprung' && <SprungScreen {...shared} feed={feed} caps={caps} bets={bets} unseen={unseen} seen={seen} toCapsule={toCapsule} remind={remind} />}
        {(tab === 'fest' || tab === 'vermutung') && (
          <ListScreen key={tab} {...shared} area={tab} feed={feed} caps={caps} bets={bets} seen={seen} toCapsule={toCapsule} remind={remind} />
        )}
        {tab === 'kapsel' && <KapselScreen {...shared} draft={draft} setDraft={setDraft} caps={caps} notify={setToast} upcoming={upcoming} />}
      </main>
      {toast && (
        <div className="bf-toast" role="status">
          <Icon d={icons.check} size={16} />
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="bf-toast-action"
              onClick={() => {
                toast.action!.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
      <nav className="bf-nav" aria-label={tr('Areas', 'Bereiche')}>
        {nav.map((n) => (
          <button key={n.id} type="button" aria-current={tab === n.id ? 'page' : undefined} className={tab === n.id ? 'is-active' : ''} onClick={() => go(n.id)}>
            <span className="bf-nav-icon">
              <Icon d={icons[n.id]} />
              {dot[n.id] && tab !== n.id && <span className="bf-nav-dot" aria-label={tr('something new', 'etwas Neues')} />}
            </span>
            {n.label}
          </button>
        ))}
      </nav>
      {opened && (
        <DetailSheet
          key={`${opened.kind}|${opened.e.title}`}
          {...opened}
          kept={caps.capsules.some((c) => c.source === opened.e.title)}
          bet={bets.bets[opened.e.title]}
          onBet={(b) => bets.bet(opened.e.title, b)}
          toCapsule={toCapsule}
          remind={remind}
          onClose={() => setOpened(null)}
        />
      )}
      {showIntro && (
        <Intro
          onDone={() => {
            intro.done();
            setShowIntro(false);
          }}
        />
      )}
    </div>
  );
};
