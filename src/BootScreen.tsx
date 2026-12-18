// The start of the app (Marco, 2026-12-18: "ein klares Audiosignal … ein
// Startton. Auch gerne mit cooler Animation."). Over everything, about 2.7 s:
//   1. a thin neon line flicks on like an old screen, the grid floor rises
//   2. twelve lights of a ring around the logo switch on one by one, each
//      with a rising blip (src/bootSound.ts)
//   3. ignition: white flash, shockwave, the ring turns cyan and spins, the
//      logo pops in, the name glitches in letter by letter, "Time machine
//      ready" and the year
//   4. the whole screen rushes towards you and fades into the app
// A tap skips it. Inside RetroMind it waits until RetroMind has faded the app
// in (message rm-tt:shown), so it follows the jump's flash. If the browser
// does not allow sound yet (a fresh page without a tap), the ring waits with
// "Tap to power up", because the start sound is the point. With reduced
// motion only a calm fade, the sound stays.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from './i18n';
import { audioAllowed, playBoot } from './bootSound';
import { soundOn } from './jumpSound';

type Stage = 'standby' | 'gate' | 'run' | 'out';

const RUN_MS = 2300;
const CALM_RUN_MS = 1500;
const OUT_MS = 450;
const NAME = 'BACK TO THE FUTURE';

/** The ring: twelve arc segments on a circle of radius 46 in a 100 × 100 box. */
function segments(): string[] {
  const r = 46;
  const pt = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  return Array.from({ length: 12 }, (_, i) => `M ${pt(i * 30 + 4)} A ${r} ${r} 0 0 1 ${pt(i * 30 + 26)}`);
}

export const BootScreen: React.FC<{
  /** False while RetroMind still shows its own jump: then the screen stays dark and waits. */
  armed: boolean;
  /** Pause after arming (lets RetroMind's flash fade first). */
  delayMs: number;
  onDone: () => void;
}> = ({ armed, delayMs, onDone }) => {
  const [stage, setStage] = useState<Stage>('standby');
  const calm = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const paths = useMemo(segments, []);
  const year = new Date().getFullYear();
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  // Armed: start with sound if allowed (or if sound is off anyway), else wait for a tap.
  useEffect(() => {
    if (!armed) return;
    let gone = false;
    const t = window.setTimeout(async () => {
      if (!soundOn()) {
        if (!gone) setStage('run');
        return;
      }
      const ok = await audioAllowed();
      if (gone || stageRef.current !== 'standby') return;
      if (ok) {
        playBoot();
        setStage('run');
      } else setStage('gate');
    }, delayMs);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
  }, [armed, delayMs]);

  useEffect(() => {
    if (stage === 'run') {
      const t = window.setTimeout(() => setStage('out'), calm ? CALM_RUN_MS : RUN_MS);
      return () => window.clearTimeout(t);
    }
    if (stage === 'out') {
      const t = window.setTimeout(() => doneRef.current(), OUT_MS);
      return () => window.clearTimeout(t);
    }
  }, [stage, calm]);

  const onTap = () => {
    if (stage === 'gate') {
      // Right from the tap, so the browser lets the sound through.
      playBoot();
      navigator.vibrate?.(20);
      setStage('run');
    } else if (stage === 'run') setStage('out');
  };

  return (
    <div
      className={`bf-boot is-${stage}${calm ? ' is-calm' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={tr('Back to the Future is starting', 'Back to the Future startet')}
      onClick={onTap}
    >
      <div className="bf-boot-grid" aria-hidden="true" />
      <div className="bf-boot-line" aria-hidden="true" />
      <div className="bf-boot-core" aria-hidden="true">
        <svg className="bf-boot-ring" viewBox="0 0 100 100">
          {paths.map((d, i) => (
            <path key={i} d={d} style={{ '--i': i } as React.CSSProperties} />
          ))}
        </svg>
        <span className="bf-boot-wave" />
        <img className="bf-boot-logo" src="/bttf-logo.png" alt="" width={120} height={120} />
      </div>
      <div className="bf-boot-name" aria-hidden="true">
        {NAME.split('').map((ch, i) => (
          <span key={i} style={{ '--i': i } as React.CSSProperties}>
            {ch === ' ' ? '\u00a0' : ch}
          </span>
        ))}
      </div>
      <p className="bf-boot-sub bf-mono" role="status">
        {stage === 'gate' ? tr('Sound is waiting for you', 'Der Ton wartet auf dich') : tr(`Time machine ready · ${year} → ∞`, `Zeitmaschine bereit · ${year} → ∞`)}
      </p>
      {stage === 'gate' && (
        <button type="button" className="bf-boot-gate" autoFocus>
          ⚡ {tr('Tap to power up', 'Tippen zum Starten')}
        </button>
      )}
      <div className="bf-boot-flash" aria-hidden="true" />
    </div>
  );
};
