import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LOCALE, tr } from './i18n';
import { NowArt, catColor } from './NowArt';
import { blip, bridge, speak, startPad, stopSpeaking, tuneIn, useVoiceMode } from './nowSound';
import { playPick, soundOn } from './jumpSound';
import { tellRetroMind } from './embed';
import { daysUntil, isoDay, type Bet, type FeedEntry, type NowCat, type NowStory, useNow } from './store';
import { Header, Hint, Icon, icons } from './ui';

// "Now" (Marco, 2026-12-17: "die aktuellen Ereignisse sollten näher
// beleuchtet und auch dargestellt werden! Natürlich auch mit Animationen,
// Bildern und Ton!"). The present as the launch pad: what is happening right
// now, told by the on-board computer, with a picture or an own animated scene,
// and for every story a bridge into the year it probably leads to, from where
// the guest can jump. "Have it told" (Broadcast) plays all stories like a news
// show from the future: pictures, captions, a voice and a soft synth
// underneath. The live news video moved into RetroMind's wall calendar
// "Gegenwart" (Marco, 2026-12-22).

/** Why nothing can be heard, and what helps (only while the sound is on). */
const VoiceNote: React.FC = () => {
  const mode = useVoiceMode();
  if (!soundOn() || mode === 'web' || mode === 'native') return null;
  if (mode === 'update')
    return (
      <div className="bf-voice-note">
        <p className="bf-muted bf-small">{tr('The voice comes with the new RetroMind app. Install it once, then it reads to you.', 'Die Stimme kommt mit der neuen RetroMind-App. Einmal installieren, dann wird vorgelesen.')}</p>
        <button type="button" className="bf-btn bf-btn-hot" onClick={() => tellRetroMind({ type: 'rm-tt:get-app' })}>
          <Icon d={icons.speaker} size={16} />
          {tr('Get the new app', 'Neue App laden')}
        </button>
      </div>
    );
  return (
    <p className="bf-muted bf-small bf-cast-note">
      {mode === 'missing'
        ? tr('Your phone has no English voice yet. Install it in the phone’s settings under “Text-to-speech output”.', 'Deinem Handy fehlt noch die deutsche Stimme. Du installierst sie in den Handy-Einstellungen unter „Text-in-Sprache-Ausgabe“.')
        : tr('This browser has no voice, so the captions run on their own.', 'Dieser Browser hat keine Stimme, darum laufen die Texte von allein.')}
    </p>
  );
};

type NowData = ReturnType<typeof useNow>;

const CAT_LABEL: Record<NowCat, () => string> = {
  tech: () => tr('Tech', 'Technik'),
  space: () => tr('Space', 'Raumfahrt'),
  science: () => tr('Science', 'Wissenschaft'),
  climate: () => tr('Climate', 'Klima'),
  health: () => tr('Health', 'Gesundheit'),
  economy: () => tr('Economy', 'Wirtschaft'),
  world: () => tr('World', 'Welt'),
  culture: () => tr('Culture', 'Kultur'),
};

function ago(day: string): string {
  if (!day) return '';
  const d = -daysUntil(day);
  if (d <= 0) return tr('today', 'heute');
  if (d === 1) return tr('yesterday', 'gestern');
  if (d < 7) return tr(`${d} days ago`, `vor ${d} Tagen`);
  return new Date(`${day}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

/** The look ahead of a story as an entry for the time capsule and bets. */
export const storyEntry = (s: NowStory): FeedEntry | null =>
  s.next ? { date: '', year: s.next.year, when: s.next.when, topic: s.topic, title: s.next.title, note: s.next.note, stage: 'guess', odds: s.next.odds } : null;

/* ---------- pictures ---------- */
const Visual: React.FC<{ s: NowStory; big?: boolean; drift?: boolean }> = ({ s, big, drift }) => {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`bf-now-visual ${big ? 'is-big' : ''} ${drift ? 'is-drift' : ''}`} style={{ '--cat': catColor(s.cat) } as React.CSSProperties}>
      {s.image && !broken ? (
        <img src={s.image.src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <NowArt cat={s.cat} />
      )}
      <span className="bf-now-scan" aria-hidden="true" />
      <span className="bf-now-badge">
        <i className="bf-live-dot" />
        {CAT_LABEL[s.cat]?.() ?? s.topic}
      </span>
    </div>
  );
};

/** Today → the year it leads to, as a light running along a line. */
const Bridge: React.FC<{ s: NowStory; compact?: boolean }> = ({ s, compact }) => {
  if (!s.next) return null;
  const now = new Date().getFullYear();
  return (
    <span className={`bf-bridge ${compact ? 'is-compact' : ''}`}>
      <span className="bf-mono bf-bridge-now">{tr('TODAY', 'HEUTE')}</span>
      <span className="bf-bridge-line" aria-hidden="true">
        <i />
      </span>
      <span className="bf-mono bf-bridge-year">{s.next.year > now ? s.next.year : tr('SOON', 'BALD')}</span>
    </span>
  );
};

/* ---------- the ticker ---------- */
export const Ticker: React.FC<{ stories: NowStory[]; onOpen?: (s: NowStory) => void }> = ({ stories, onOpen }) => {
  if (!stories.length) return null;
  const row = (dup: boolean) =>
    stories.map((s) => (
      <button key={`${dup ? 'b' : 'a'}-${s.id}`} type="button" tabIndex={dup ? -1 : 0} aria-hidden={dup || undefined} onClick={() => onOpen?.(s)}>
        <i style={{ background: catColor(s.cat) }} />
        {s.title}
      </button>
    ));
  return (
    <div className="bf-ticker" aria-label={tr('Headlines', 'Schlagzeilen')}>
      <span className="bf-ticker-tag">
        <i className="bf-live-dot" />
        {tr('NOW', 'JETZT')}
      </span>
      <div className="bf-ticker-track" style={{ '--n': stories.length } as React.CSSProperties}>
        <div className="bf-ticker-run">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </div>
  );
};

/** On the time jump: a strip of today's headlines that leads into "Now". */
export const NowTeaser: React.FC<{ onGo: () => void }> = ({ onGo }) => {
  const { now } = useNow();
  if (!now?.stories.length) return null;
  return (
    <section className="bf-card bf-now-teaser">
      <Ticker stories={now.stories} onOpen={onGo} />
      <button type="button" className="bf-next-btn" onClick={onGo}>
        <span>{tr('Today is the launch pad: see what is happening and where it leads.', 'Das Heute ist die Startrampe: sieh, was gerade passiert und wohin es führt.')}</span>
        <span className="bf-next-go">
          {tr('To Now', 'Zu Jetzt')}
          <Icon d={icons.arrow} size={16} />
        </span>
      </button>
    </section>
  );
};

/* ---------- one story ---------- */
const StoryCard: React.FC<{ s: NowStory; hero?: boolean; i: number; onOpen: (s: NowStory) => void }> = ({ s, hero, i, onOpen }) => (
  <article className={`bf-card bf-story ${hero ? 'is-hero' : ''}`} style={{ '--i': i, '--cat': catColor(s.cat) } as React.CSSProperties}>
    <button type="button" className="bf-card-open" onClick={() => onOpen(s)} aria-label={tr(`More about: ${s.title}`, `Mehr zu: ${s.title}`)}>
      <Visual s={s} big={hero} drift={hero} />
      <span className="bf-story-body">
        <span className="bf-mono bf-muted">
          {ago(s.date)}
          {s.source ? ` · ${s.source}` : ''}
        </span>
        <h3>{s.title}</h3>
        {hero && s.summary && <span className="bf-muted bf-card-note">{s.summary}</span>}
        {s.next && (
          <span className="bf-story-next">
            <Bridge s={s} compact={!hero} />
            <span className="bf-story-next-title">{s.next.title}</span>
          </span>
        )}
        <span className="bf-more is-guess">
          {tr('Look closer', 'Genauer hinsehen')}
          <Icon d={icons.more} size={14} />
        </span>
      </span>
    </button>
  </article>
);

const StorySheet: React.FC<{
  s: NowStory;
  bet?: Bet;
  onBet: (b: Bet) => void;
  kept: boolean;
  toCapsule: (e: FeedEntry) => void;
  jumpTo: (year: number) => void;
  onClose: () => void;
}> = ({ s, bet, onBet, kept, toCapsule, jumpTo, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [reading, setReading] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const entry = storyEntry(s);
  const thisYear = new Date().getFullYear();
  const closeFn = useRef(onClose);
  closeFn.current = onClose;

  useEffect(() => {
    closeRef.current?.focus();
    blip();
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && closeFn.current();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      stopRef.current();
    };
  }, []);

  const read = () => {
    if (reading) {
      stopRef.current();
      setReading(false);
      return;
    }
    setReading(true);
    const text = [s.title, s.summary, s.why, s.next ? tr(`Where it leads: ${s.next.title}. ${s.next.note}`, `Wohin das führt: ${s.next.title}. ${s.next.note}`) : '']
      .filter(Boolean)
      .join(' ');
    stopRef.current = speak(text, () => setReading(false));
  };

  return (
    <div className="bf-sheet-back" role="dialog" aria-modal="true" aria-labelledby="bf-story-title" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="bf-sheet bf-detail bf-story-sheet" style={{ '--cat': catColor(s.cat) } as React.CSSProperties}>
        <div className="bf-story-sheet-top">
          <Visual s={s} big drift />
          <button ref={closeRef} type="button" className="bf-icon-btn bf-story-close" onClick={onClose} aria-label={tr('Close', 'Schließen')}>
            <Icon d={icons.close} size={20} />
          </button>
        </div>
        <span className="bf-mono bf-muted">
          {ago(s.date)}
          {s.source ? ` · ${s.source}` : ''}
        </span>
        <h2 id="bf-story-title" className="bf-detail-title">{s.title}</h2>
        {s.summary && <p className="bf-detail-intro">{s.summary}</p>}
        {s.why && (
          <section>
            <h3 className="bf-detail-head is-fixed">{tr('Why it matters', 'Warum das wichtig ist')}</h3>
            <p>{s.why}</p>
          </section>
        )}
        {s.next && (
          <section className="bf-story-future">
            <h3 className="bf-detail-head is-guess">{tr('Where it leads', 'Wohin das führt')}</h3>
            <Bridge s={s} />
            <p className="bf-story-future-title">{s.next.title}</p>
            {s.next.note && <p className="bf-muted">{s.next.note}</p>}
            <div className="bf-odds">
              <span className="bf-odds-track">
                <span className="bf-odds-fill is-guess" style={{ width: `${s.next.odds}%` }} />
              </span>
              <span className="bf-mono">{tr(`${s.next.odds}% likely`, `${s.next.odds} % wahrscheinlich`)}</span>
            </div>
            <p className="bf-muted bf-small">{tr('A guess by the on-board computer, no promise.', 'Eine Vermutung des Bordcomputers, kein Versprechen.')}</p>
          </section>
        )}

        <VoiceNote />
        <div className="bf-actions bf-detail-actions">
          <button type="button" className={`bf-btn ${reading ? 'is-done' : ''}`} onClick={read} aria-pressed={reading}>
            <Icon d={reading ? icons.pause : icons.speaker} size={16} />
            {reading ? tr('Stop', 'Stopp') : tr('Read aloud', 'Vorlesen')}
          </button>
          {s.next && s.next.year > thisYear && (
            <button
              type="button"
              className="bf-btn bf-btn-hot"
              onClick={() => {
                onClose();
                jumpTo(s.next!.year);
              }}
            >
              <Icon d={icons.sprung} size={16} />
              {tr(`Jump to ${s.next.year}`, `Sprung nach ${s.next.year}`)}
            </button>
          )}
          {entry && (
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
              <button type="button" className={`bf-btn ${kept ? 'is-done' : ''}`} disabled={kept} onClick={() => toCapsule(entry)}>
                <Icon d={kept ? icons.check : icons.box} size={16} />
                {kept ? tr('In your capsule', 'In deiner Kapsel') : tr('Time capsule', 'Zeitkapsel')}
              </button>
            </>
          )}
          <a className="bf-btn" href={s.link} target="_blank" rel="noopener noreferrer">
            <Icon d={icons.link} size={16} />
            {tr('Source', 'Quelle')}
          </a>
        </div>
        {s.image && (
          <p className="bf-muted bf-small bf-credit">
            {tr('Picture: ', 'Bild: ')}
            <a href={s.image.file} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
            {tr(' (free license, from the Wikipedia article ', ' (freie Lizenz, aus dem Wikipedia-Artikel ')}
            <a href={s.image.page} target="_blank" rel="noopener noreferrer">{decodeURIComponent(s.image.page.split('/wiki/')[1] || '').replace(/_/g, ' ')}</a>)
          </p>
        )}
      </div>
    </div>
  );
};

/* ---------- the broadcast ---------- */
/** A number that counts from `from` to `to` (the year on the bridge). */
const Counter: React.FC<{ from: number; to: number; ms: number }> = ({ from, to, ms }) => {
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms]);
  return <>{v}</>;
};

type Seg = 'story' | 'future';

const Broadcast: React.FC<{ stories: NowStory[]; jumpTo: (year: number) => void; onClose: () => void }> = ({ stories, jumpTo, onClose }) => {
  const [i, setI] = useState(0);
  const [seg, setSeg] = useState<Seg>('story');
  const [playing, setPlaying] = useState(true);
  const s = stories[i];
  const now = new Date().getFullYear();
  const padStop = useRef<() => void>(() => {});
  const closeFn = useRef(onClose);
  closeFn.current = onClose;

  useEffect(() => {
    tuneIn();
    padStop.current = startPad();
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && closeFn.current();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      padStop.current();
      stopSpeaking();
    };
  }, []);

  const advance = () => {
    if (seg === 'story' && s.next) {
      setSeg('future');
      return;
    }
    if (i + 1 < stories.length) {
      setI(i + 1);
      setSeg('story');
    } else setPlaying(false);
  };

  useEffect(() => {
    if (!playing || !s) return;
    if (seg === 'future') bridge(1.3);
    const text =
      seg === 'story'
        ? [s.title, s.summary, s.why].filter(Boolean).join(' ')
        : tr(
            `Where it leads. ${s.next!.when || s.next!.year}: ${s.next!.title}. The on-board computer puts it at ${s.next!.odds} percent.`,
            `Wohin das führt. ${s.next!.when || s.next!.year}: ${s.next!.title}. Der Bordcomputer schätzt ${s.next!.odds} Prozent.`
          );
    // Let the picture and the bridge land before the voice starts, and keep
    // every screen up long enough to read, even if the voice ends early or fails.
    let cancel = () => {};
    let hold = 0;
    const began = Date.now();
    const minMs = seg === 'future' ? 6000 : 8000;
    const t = window.setTimeout(
      () => (cancel = speak(text, () => (hold = window.setTimeout(advance, Math.max(0, minMs - (Date.now() - began)))))),
      seg === 'future' ? 1500 : 700
    );
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(hold);
      cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, seg, playing]);

  const go = (d: number) => {
    stopSpeaking();
    const n = Math.min(Math.max(i + d, 0), stories.length - 1);
    setI(n);
    setSeg('story');
    setPlaying(true);
  };

  if (!s) return null;
  const total = stories.length;
  return createPortal(
    <div className="bf-app bf-cast" role="dialog" aria-modal="true" aria-label={tr('Broadcast from today', 'Sendung aus dem Heute')} style={{ '--cat': catColor(s.cat) } as React.CSSProperties}>
      <div className="bf-cast-progress" aria-hidden="true">
        {stories.map((x, k) => (
          <span key={x.id} className={k < i ? 'is-done' : k === i ? (playing ? `is-on is-${seg}` : 'is-on is-paused') : ''} />
        ))}
      </div>
      <div className="bf-cast-top">
        <span className="bf-mono">
          <i className="bf-live-dot" /> {tr('ON AIR', 'AUF SENDUNG')} · {i + 1}/{total}
        </span>
        <button type="button" className="bf-icon-btn" onClick={onClose} aria-label={tr('Close', 'Schließen')}>
          <Icon d={icons.close} size={20} />
        </button>
      </div>

      <div key={`${s.id}-${seg}`} className={`bf-cast-stage is-${seg}`}>
        {seg === 'story' ? (
          <>
            <Visual s={s} big drift />
            <div className="bf-cast-text">
              <span className="bf-mono bf-muted">
                {ago(s.date)}
                {s.source ? ` · ${s.source}` : ''}
              </span>
              <h2>{s.title}</h2>
              {s.summary && <p>{s.summary}</p>}
              {s.why && <p className="bf-cast-why">{s.why}</p>}
            </div>
          </>
        ) : (
          <div className="bf-cast-future">
            <div className="bf-cast-warp" aria-hidden="true">
              {Array.from({ length: 16 }, (_, k) => (
                <span key={k} style={{ '--k': k } as React.CSSProperties} />
              ))}
            </div>
            <span className="bf-mono bf-muted">{tr('WHERE IT LEADS', 'WOHIN DAS FÜHRT')}</span>
            <strong className="bf-cast-year">
              <Counter from={now} to={Math.max(now, s.next!.year)} ms={1300} />
            </strong>
            <h2>{s.next!.title}</h2>
            {s.next!.note && <p className="bf-muted">{s.next!.note}</p>}
            <div className="bf-odds">
              <span className="bf-odds-track">
                <span className="bf-odds-fill is-guess" style={{ width: `${s.next!.odds}%` }} />
              </span>
              <span className="bf-mono">{tr(`${s.next!.odds}% likely`, `${s.next!.odds} % wahrscheinlich`)}</span>
            </div>
            {s.next!.year > now && (
              <button
                type="button"
                className="bf-primary"
                onClick={() => {
                  onClose();
                  jumpTo(s.next!.year);
                }}
              >
                <Icon d={icons.sprung} size={18} />
                {tr(`Jump to ${s.next!.year}`, `Sprung nach ${s.next!.year}`)}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="bf-cast-controls">
        <button type="button" className="bf-icon-btn" onClick={() => go(-1)} disabled={i === 0} aria-label={tr('Previous', 'Zurück')}>
          <Icon d={icons.prev} size={20} />
        </button>
        <button
          type="button"
          className="bf-cast-play"
          onClick={() => {
            if (playing) stopSpeaking();
            if (!playing && i === total - 1 && seg === 'future') {
              setI(0);
              setSeg('story');
            }
            setPlaying(!playing);
          }}
          aria-label={playing ? tr('Pause', 'Pause') : tr('Play', 'Abspielen')}
        >
          <Icon d={playing ? icons.pause : icons.play} size={26} />
        </button>
        <button type="button" className="bf-icon-btn" onClick={() => go(1)} disabled={i === total - 1} aria-label={tr('Next', 'Weiter')}>
          <Icon d={icons.next} size={20} />
        </button>
      </div>
      {!soundOn() && <p className="bf-muted bf-small bf-cast-note">{tr('Sound is off (switch in the time machine), so the captions run on their own.', 'Sound ist aus (Schalter in der Zeitmaschine), darum laufen die Texte von allein.')}</p>}
      <VoiceNote />
    </div>,
    document.body
  );
};

/* ---------- the screen ---------- */
export const NowScreen: React.FC<{
  onHelp: () => void;
  jumpTo: (year: number) => void;
  toCapsule: (e: FeedEntry) => void;
  bets: Record<string, Bet>;
  bet: (title: string, b: Bet) => void;
  kept: (title: string) => boolean;
}> = ({ onHelp, jumpTo, toCapsule, bets, bet, kept }) => {
  const n: NowData = useNow();
  const stories = n.now?.stories ?? [];
  const [open, setOpen] = useState<NowStory | null>(null);
  const [cast, setCast] = useState(false);
  const [cat, setCat] = useState<NowCat | 'all'>('all');

  // The radio tunes into today when the area opens (once per visit).
  useEffect(() => {
    if (!(window as any).__bfTuned) {
      (window as any).__bfTuned = true;
      tuneIn();
    }
  }, []);

  const cats = useMemo(() => [...new Set(stories.map((s) => s.cat))], [stories]);
  const shown = cat === 'all' ? stories : stories.filter((s) => s.cat === cat);
  const stamp = n.now ? new Date(n.now.fetchedAt).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <>
      <Header title={tr('Now', 'Jetzt')} chip={n.now && n.now.today === isoDay() ? tr(`signal ${stamp}`, `Signal ${stamp}`) : undefined} onHelp={onHelp} />
      <Hint area="jetzt">
        {tr(
          'What is happening right now, picked and retold by the on-board computer, and for every story where it probably leads. Tap a story to look closer, have it read aloud, bet on the look ahead or jump straight into that year. “Have it told” plays the stories like a news show from the future.',
          'Was gerade passiert, ausgewählt und nacherzählt vom Bordcomputer, und zu jeder Meldung, wohin sie wahrscheinlich führt. Tipp eine Meldung an, um genauer hinzusehen, sie vorlesen zu lassen, auf den Blick nach vorn zu tippen oder direkt in das Jahr zu springen. „Erzählen lassen“ spielt die Meldungen ab wie Nachrichten aus der Zukunft.'
        )}
      </Hint>

      <Ticker stories={stories} onOpen={setOpen} />

      {stories.length > 0 && (
        <>
          <button
            type="button"
            className="bf-cast-start"
            onClick={() => {
              playPick('tab');
              setCast(true);
            }}
          >
            <span className="bf-cast-start-wave" aria-hidden="true">
              {Array.from({ length: 5 }, (_, k) => (
                <i key={k} style={{ '--k': k } as React.CSSProperties} />
              ))}
            </span>
            <span>
              <strong>{tr('Have it told', 'Erzählen lassen')}</strong>
              <span className="bf-small">{tr(`${stories.length} stories with a look ahead`, `${stories.length} Meldungen mit Blick nach vorn`)}</span>
            </span>
            <Icon d={icons.play} size={22} />
          </button>

          {cats.length > 2 && (
            <div className="bf-pills bf-now-filter" role="group" aria-label={tr('Topic', 'Thema')}>
              <button type="button" aria-pressed={cat === 'all'} className={cat === 'all' ? 'is-active' : ''} onClick={() => setCat('all')}>
                {tr('All', 'Alle')}
              </button>
              {cats.map((c) => (
                <button key={c} type="button" aria-pressed={cat === c} className={cat === c ? 'is-active' : ''} onClick={() => setCat(c)}>
                  <i className="bf-pill-dot" style={{ background: catColor(c) }} />
                  {CAT_LABEL[c]()}
                </button>
              ))}
            </div>
          )}

          <div key={cat} className="bf-stack bf-now-list">
            {shown.map((s, k) => (
              <StoryCard key={s.id} s={s} i={k} hero={k === 0} onOpen={setOpen} />
            ))}
          </div>
          {n.now?.basic && (
            <p className="bf-muted bf-small">{tr('The on-board computer is taking a break, so here are the headlines as they are, without a look ahead.', 'Der Bordcomputer macht gerade Pause, darum hier die Schlagzeilen, wie sie sind, noch ohne Blick nach vorn.')}</p>
          )}
          <p className="bf-muted bf-small">
            {tr(
              'Retold by the on-board computer from news feeds (source on each story); the look ahead is speculation. Pictures: free images from Wikipedia, otherwise our own animations.',
              'Vom Bordcomputer aus Nachrichten-Feeds nacherzählt (Quelle an jeder Meldung); der Blick nach vorn ist Spekulation. Bilder: freie Bilder aus Wikipedia, sonst eigene Animationen.'
            )}
          </p>
        </>
      )}

      {!stories.length && n.loading && (
        <div className="bf-stack" aria-busy="true">
          <div className="bf-tuning" aria-hidden="true">
            {Array.from({ length: 24 }, (_, k) => (
              <i key={k} style={{ '--k': k } as React.CSSProperties} />
            ))}
          </div>
          <p className="bf-muted bf-small">{tr('Tuning into today … the on-board computer is reading the news (a few seconds).', 'Empfange das Heute … der Bordcomputer liest die Nachrichten (ein paar Sekunden).')}</p>
          <div className="bf-card bf-skeleton is-tall" />
          <div className="bf-card bf-skeleton" />
        </div>
      )}
      {!stories.length && !n.loading && n.error && (
        <div className="bf-card bf-error">
          <p>{n.error}</p>
          <div className="bf-actions">
            <button type="button" className="bf-btn" onClick={n.reload}>
              <Icon d={icons.reload} size={16} />
              {tr('Try again', 'Nochmal versuchen')}
            </button>
          </div>
        </div>
      )}

      {open && (
        <StorySheet
          key={open.id}
          s={open}
          bet={open.next ? bets[open.next.title] : undefined}
          onBet={(b) => open.next && bet(open.next.title, b)}
          kept={!!open.next && kept(open.next.title)}
          toCapsule={toCapsule}
          jumpTo={jumpTo}
          onClose={() => setOpen(null)}
        />
      )}
      {cast && <Broadcast stories={stories} jumpTo={jumpTo} onClose={() => setCast(false)} />}
    </>
  );
};
