import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { guestHeaders, onRetroMind, tellRetroMind } from './embed';
import { LANG, tr } from './i18n';
import { stopSpeaking } from './nowSound';
import { soundOn } from './jumpSound';
import type { NowStory } from './store';
import { Icon, icons } from './ui';

// "Start broadcast" shows real live news video (Marco, 2026-12-22: "sollte
// doch ein Video kommen damit man einfach live verfolgen kann was gerade
// abgeht"): the live streams that news channels put on YouTube themselves, in
// YouTube's own player (api/live.js knows who is live right now). RetroMind's
// music pauses meanwhile. Below the picture stand today's stories with the
// look ahead, so the live picture stays a launch pad into the future.

export type Station = { id: string; name: string; video: string; title: string };

/** The channels that are live now; null while asking. */
export function useStations(): { stations: Station[] | null; reload: () => void; stale: () => boolean } {
  const at = useRef(0);
  const [stations, setStations] = useState<Station[] | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let gone = false;
    fetch(`/api/live?lang=${LANG}`, { headers: guestHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d) => {
        if (gone) return;
        at.current = Date.now();
        setStations(Array.isArray(d?.stations) ? d.stations : []);
      });
    return () => {
      gone = true;
    };
  }, [n]);
  return {
    stations,
    // Live streams end: ask again after a while, and when nothing was found.
    stale: () => !!stations && (!stations.length || Date.now() - at.current > 15 * 60_000),
    reload: () => {
      setStations(null);
      setN((v) => v + 1);
    },
  };
}

// YouTube only loads after the guest has agreed once in this browser.
const OK_KEY = 'bf.youtube';
const STATION_KEY = 'bf.station';
const read = (k: string) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
const write = (k: string, v: string) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    /* only for this visit */
  }
};

const YT = 'https://www.youtube-nocookie.com';

/** YouTube's player; onFail when YouTube says the stream can't be shown here. */
const Player: React.FC<{ station: Station; onFail: () => void }> = ({ station, onFail }) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => {
    let heard = false;
    const hello = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: station.id, channel: 'widget' }), YT);
    const t = window.setInterval(() => (heard ? window.clearInterval(t) : hello()), 500);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const d = JSON.parse(e.data);
        heard = true;
        if (d.event === 'onError') fail.current();
      } catch {
        /* not for us */
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('message', onMessage);
    };
  }, [station.id]);
  const src = `${YT}/embed/${encodeURIComponent(station.video)}?autoplay=1&mute=${soundOn() ? 0 : 1}&playsinline=1&rel=0&fs=0&enablejsapi=1&hl=${LANG}&origin=${encodeURIComponent(window.location.origin)}`;
  return <iframe ref={frame} src={src} title={`${station.name}: ${station.title}`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />;
};

export const LiveCast: React.FC<{
  stations: Station[] | null;
  reload: () => void;
  stories: NowStory[];
  jumpTo: (year: number) => void;
  /** Switch to the told overview (NowScreen's Broadcast). */
  onOverview: () => void;
  onClose: () => void;
}> = ({ stations, reload, stories, jumpTo, onOverview, onClose }) => {
  const [ok, setOk] = useState(() => read(OK_KEY) === '1');
  const [picked, setPicked] = useState(() => read(STATION_KEY));
  const [failed, setFailed] = useState<string[]>([]);
  const [big, setBig] = useState(false);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  const thisYear = new Date().getFullYear();

  const usable = (stations ?? []).filter((s) => !failed.includes(s.id));
  const station = usable.find((s) => s.id === picked) ?? usable[0];
  const playing = ok && !!station;

  useEffect(() => {
    stopSpeaking();
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && closeFn.current();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // RetroMind puts this app away (its frame stays loaded): stop the video.
    const off = onRetroMind((m) => m.type === 'rm-tt:hidden' && closeFn.current());
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      off();
    };
  }, []);

  // RetroMind's music makes room while the video plays.
  useEffect(() => {
    if (!playing) return;
    tellRetroMind({ type: 'rm-tt:music', hold: true });
    return () => tellRetroMind({ type: 'rm-tt:music', hold: false });
  }, [playing]);

  const allow = (yes: boolean) => {
    write(OK_KEY, yes ? '1' : '');
    setOk(yes);
    if (!yes) setBig(false);
  };

  return createPortal(
    <div className="bf-app bf-cast bf-live" role="dialog" aria-modal="true" aria-label={tr('Live broadcast', 'Live-Sendung')} style={{ '--cat': 'var(--bf-pink)' } as React.CSSProperties}>
      <div className="bf-cast-top">
        <span className="bf-mono">
          <i className="bf-live-dot" /> {tr('LIVE', 'LIVE')}
          {station ? ` · ${station.name}` : ''}
        </span>
        <button type="button" className="bf-icon-btn" onClick={onClose} aria-label={tr('Close', 'Schließen')}>
          <Icon d={icons.close} size={20} />
        </button>
      </div>

      <div className={`bf-live-stage ${big && playing ? 'is-big' : ''}`}>
        {playing && (
          <div className="bf-live-bar">
            <button type="button" onClick={() => setBig(!big)} aria-pressed={big}>
              <Icon d={big ? icons.close : icons.big} size={18} />
              {big ? tr('Smaller', 'Kleiner') : tr('Full screen', 'Großes Bild')}
            </button>
          </div>
        )}
        <div className="bf-live-screen">
          {playing ? (
            <Player key={station.video} station={station} onFail={() => setFailed((f) => [...f, station.id])} />
          ) : stations === null ? (
            <div className="bf-live-note" aria-busy="true">
              <div className="bf-tuning" aria-hidden="true">
                {Array.from({ length: 24 }, (_, k) => (
                  <i key={k} style={{ '--k': k } as React.CSSProperties} />
                ))}
              </div>
              <p>{tr('Looking for live channels …', 'Suche Live-Sender …')}</p>
            </div>
          ) : !station ? (
            <div className="bf-live-note">
              <p>{tr('No channel can be reached right now.', 'Gerade ist kein Sender erreichbar.')}</p>
              <button
                type="button"
                className="bf-btn"
                onClick={() => {
                  setFailed([]);
                  reload();
                }}
              >
                <Icon d={icons.reload} size={16} />
                {tr('Try again', 'Nochmal versuchen')}
              </button>
            </div>
          ) : (
            <div className="bf-live-note">
              <button type="button" className="bf-primary" onClick={() => allow(true)}>
                <Icon d={icons.play} size={18} />
                {tr('Switch on the live picture', 'Live-Bild einschalten')}
              </button>
              <p className="bf-small">
                {tr('The video comes from YouTube (Google). YouTube then gets your IP address and may store data in your browser. We only ask once. ', 'Das Video kommt von YouTube (Google). YouTube bekommt dann deine IP-Adresse und kann Daten im Browser speichern. Wir fragen nur einmal. ')}
                <a href={`https://retromind.vercel.app/${tr('privacy', 'datenschutz')}.html`} target="_blank" rel="noopener noreferrer">
                  {tr('Privacy', 'Datenschutz')}
                </a>
              </p>
            </div>
          )}
        </div>
      </div>

      {usable.length > 1 && (
        <div className="bf-pills bf-live-stations" role="group" aria-label={tr('Channel', 'Sender')}>
          {usable.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s === station}
              className={s === station ? 'is-active' : ''}
              onClick={() => {
                write(STATION_KEY, s.id);
                setPicked(s.id);
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {playing && station.title && <p className="bf-muted bf-small">{station.title}</p>}

      {stories.length > 0 && (
        <section className="bf-live-next">
          <h2>{tr('And where does it lead?', 'Und wohin führt das?')}</h2>
          {stories.map((s) => (
            <details key={s.id}>
              <summary>
                <span>{s.title}</span>
                {s.next && <span className="bf-mono">{s.next.year > thisYear ? s.next.year : tr('SOON', 'BALD')}</span>}
              </summary>
              {s.summary && <p>{s.summary}</p>}
              {s.next && (
                <p className="bf-live-guess">
                  {s.next.title} <span className="bf-mono">({tr(`${s.next.odds}% likely`, `${s.next.odds} % wahrscheinlich`)})</span>
                </p>
              )}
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
            </details>
          ))}
          <button type="button" className="bf-btn" onClick={onOverview}>
            <Icon d={icons.speaker} size={16} />
            {tr('Have the stories told instead', 'Meldungen lieber erzählen lassen')}
          </button>
        </section>
      )}
      {ok && (
        <button type="button" className="bf-live-off" onClick={() => allow(false)}>
          {tr('Stop loading YouTube', 'YouTube nicht mehr laden')}
        </button>
      )}
    </div>,
    document.body
  );
};
