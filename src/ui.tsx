import React from 'react';
import { EMBEDDED, tellRetroMind } from './embed';
import { tr } from './i18n';
import { useHintSeen } from './store';

// Shared parts of every screen (moved out of FutureApp.tsx for "Now").

export const RETROMIND_URL = 'https://retromind.vercel.app/';

/* ---------- icons (outline, 24px grid) ---------- */
export const Icon: React.FC<{ d: React.ReactNode; size?: number }> = ({ d, size = 22 }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
export const icons = {
  frueher: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 7v5l3 2" /></>,
  jetzt: <><circle cx="12" cy="12" r="2" /><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></>,
  play: <><path d="M7 4l13 8-13 8z" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  prev: <><path d="M18 6l-8 6 8 6zM6 6v12" /></>,
  next: <><path d="M6 6l8 6-8 6zM18 6v12" /></>,
  speaker: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></>,
  sprung: <><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></>,
  fest: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /><path d="M9 15l2 2 4-4" /></>,
  vermutung: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></>,
  labor: <><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7.5 15h9" /></>,
  ausblick: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></>,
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


export const Header: React.FC<{ title: string; chip?: string; onHelp: () => void }> = ({ title, chip, onHelp }) => (
  <header className="bf-header">
    <div className="bf-header-main">
      {EMBEDDED ? (
        // Inside RetroMind: back into RetroMind with the reverse jump.
        <button type="button" className="bf-back" onClick={() => tellRetroMind({ type: 'rm-tt:close' })}>
          <Icon d={icons.back} size={14} />
          <img src="/retromind-emblem-metal.webp" alt="" width={20} height={20} />
          RetroMind
        </button>
      ) : (
        <a className="bf-back" href={RETROMIND_URL}>
          <Icon d={icons.back} size={14} />
          RetroMind
        </a>
      )}
      <span className="bf-brand-row">
        <img src="/bttf-emblem-metal.webp" alt="" width={30} height={30} />
        <span className="bf-brand">Back to the Future</span>
      </span>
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
export const Hint: React.FC<{ area: string; children: React.ReactNode }> = ({ area, children }) => {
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

