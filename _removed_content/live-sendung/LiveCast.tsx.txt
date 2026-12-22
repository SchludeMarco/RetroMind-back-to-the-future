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

export type Station = {
  id: string;
  name: string;
  /** The channel on YouTube: its player finds what is live there by itself. */
  channel: string;
  /** Its round-the-clock stream, where that has kept the same address for long. */
  video?: string;
};

// No server asks YouTube who is live (Marco's phone got an empty list on
// 2026-12-22: YouTube takes our server for a bot at times). The player itself
// says when a stream can't be shown; then the next one takes over.
// tagesschau and phoenix are live on YouTube only at times.
export const STATIONS: Station[] = tr<Station[]>(
  [
    { id: 'dw', name: 'DW News', channel: 'UCknLrEdhRCp1aegoMqRaCZg', video: 'LuKwFajn37U' },
    { id: 'aljazeera', name: 'Al Jazeera', channel: 'UCNye-wNBqNL5ZzHSJj3l8Bg', video: 'gCNeDWCI0vo' },
    { id: 'sky', name: 'Sky News', channel: 'UCoMdktPbSTixAyNGwb-UYkQ' },
    { id: 'euronews', name: 'euronews', channel: 'UCSrZ3UV4jOidv8ppoVuvW9Q', video: 'pykpO5kQJ98' },
  ],
  [
    { id: 'euronews', name: 'euronews', channel: 'UCACdxU3VrJIJc7ujxtHWs1w', video: 'CQ3KsEbsYHs' },
    { id: 'welt', name: 'WELT', channel: 'UCZMsvbAhhRblVGXmEXW8TSA' },
    { id: 'dw', name: 'DW (English)', channel: 'UCknLrEdhRCp1aegoMqRaCZg', video: 'LuKwFajn37U' },
    { id: 'tagesschau', name: 'tagesschau', channel: 'UC5NOEUbkLheQcaaRldYW5GA' },
    { id: 'phoenix', name: 'phoenix', channel: 'UCwyiPnNlT8UABRmGmU0T9jg' },
  ]
);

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

/** YouTube's player; onFail (with YouTube's error number) when nothing of the channel can be shown here. */
const Player: React.FC<{ station: Station; onFail: (code: number) => void }> = ({ station, onFail }) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  // First the known stream, then whatever the channel has live.
  const paths = [...(station.video ? [`${station.video}?`] : []), `live_stream?channel=${station.channel}&`];
  const [n, setN] = useState(0);
  const last = n >= paths.length - 1;
  useEffect(() => {
    let heard = false;
    let done = false;
    const hello = () => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: station.id, channel: 'widget' }), YT);
    const t = window.setInterval(() => (heard ? window.clearInterval(t) : hello()), 500);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const d = JSON.parse(e.data);
        heard = true;
        if (d.event !== 'onError' || done) return;
        done = true;
        if (last) fail.current(Number(d.info) || 0);
        else setN((v) => v + 1);
      } catch {
        /* not for us */
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('message', onMessage);
    };
  }, [station.id, last]);
  const src = `${YT}/embed/${paths[n]}autoplay=1&mute=${soundOn() ? 0 : 1}&playsinline=1&rel=0&fs=0&enablejsapi=1&hl=${LANG}&origin=${encodeURIComponent(window.location.origin)}`;
  return <iframe key={n} ref={frame} src={src} title={`${station.name} live`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />;
};

export const LiveCast: React.FC<{
  stories: NowStory[];
  jumpTo: (year: number) => void;
  /** Switch to the told overview (NowScreen's Broadcast). */
  onOverview: () => void;
  onClose: () => void;
}> = ({ stories, jumpTo, onOverview, onClose }) => {
  const [ok, setOk] = useState(() => read(OK_KEY) === '1');
  const [picked, setPicked] = useState(() => read(STATION_KEY));
  const [failed, setFailed] = useState<{ id: string; name: string; code: number }[]>([]);
  const [big, setBig] = useState(false);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  const thisYear = new Date().getFullYear();

  const usable = STATIONS.filter((s) => !failed.some((f) => f.id === s.id));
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
            <Player key={station.id} station={station} onFail={(code) => setFailed((f) => [...f, { id: station.id, name: station.name, code }])} />
          ) : !station ? (
            <div className="bf-live-note">
              <p>{tr('YouTube is not showing the live pictures here right now.', 'YouTube zeigt die Live-Bilder hier gerade nicht.')}</p>
              <p className="bf-mono bf-small">{failed.map((f) => `${f.name} ${f.code}`).join(' · ')}</p>
              <button
                type="button"
                className="bf-btn"
                onClick={() => setFailed([])}
              >
                <Icon d={icons.reload} size={16} />
                {tr('Try again', 'Nochmal versuchen')}
              </button>
              <a href={`https://www.youtube.com/channel/${STATIONS[0].channel}/live`} target="_blank" rel="noopener noreferrer">
                {tr(`Open ${STATIONS[0].name} on YouTube`, `${STATIONS[0].name} auf YouTube öffnen`)}
              </a>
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
      {playing && failed.length > 0 && (
        <p className="bf-muted bf-small" role="status">
          {tr(`Not live here right now: ${failed.map((f) => f.name).join(', ')}.`, `Hier gerade nicht live: ${failed.map((f) => f.name).join(', ')}.`)}
        </p>
      )}

      {stories.length > 0 && (
        <section className="bf-live-next">
          <h2>{stories.some((s) => s.next) ? tr('And where does it lead?', 'Und wohin führt das?') : tr('In the news right now', 'Gerade in den Nachrichten')}</h2>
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
