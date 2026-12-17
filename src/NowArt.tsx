import React from 'react';
import type { NowCat } from './store';

// Own animated neon scenes for "Now", one per category, drawn in SVG and moved
// with CSS (future.css, .bf-art). Shown when a story has no free picture, and
// small as the category badge. Own designs: no film imagery, no logos.

const COLORS: Record<NowCat, [string, string]> = {
  tech: ['#2ff3e0', '#a98bff'],
  space: ['#a98bff', '#ff3ea5'],
  science: ['#46f28c', '#2ff3e0'],
  climate: ['#ff7a1a', '#ff3ea5'],
  health: ['#ff6b7d', '#2ff3e0'],
  economy: ['#46f28c', '#ff7a1a'],
  world: ['#2ff3e0', '#ff7a1a'],
  culture: ['#ff3ea5', '#a98bff'],
};

export const catColor = (cat: NowCat) => COLORS[cat]?.[0] ?? '#2ff3e0';

const Grid: React.FC<{ c: string }> = ({ c }) => (
  <g className="bf-art-grid" stroke={c} strokeOpacity="0.45" strokeWidth="0.8">
    {[-160, -110, -70, -40, -15, 0, 15, 40, 70, 110, 160].map((x) => (
      <line key={x} x1={160 + x * 0.12} y1="120" x2={160 + x * 2.4} y2="180" />
    ))}
    <g className="bf-art-rows">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1="0" x2="320" y1={120 + i * i * 2 + i * 2} y2={120 + i * i * 2 + i * 2} />
      ))}
    </g>
  </g>
);

const Subject: React.FC<{ cat: NowCat; a: string; b: string }> = ({ cat, a, b }) => {
  switch (cat) {
    case 'tech':
      return (
        <g transform="translate(160 78)">
          <rect className="bf-art-pulse" x="-26" y="-26" width="52" height="52" rx="6" fill="none" stroke={a} strokeWidth="2.4" />
          <rect x="-14" y="-14" width="28" height="28" rx="3" fill={a} fillOpacity="0.18" stroke={a} strokeWidth="1.4" />
          {[-16, -6, 4, 14].map((p) => (
            <g key={p} stroke={b} strokeWidth="1.6" strokeLinecap="round">
              <line x1={p} y1="-26" x2={p} y2="-38" />
              <line x1={p} y1="26" x2={p} y2="38" />
              <line x1="-26" y1={p} x2="-38" y2={p} />
              <line x1="26" y1={p} x2="38" y2={p} />
            </g>
          ))}
          {[0, 1, 2, 3].map((i) => (
            <path key={i} className="bf-art-trace" style={{ '--d': `${i * 0.6}s` } as React.CSSProperties}
              d={['M38 -16 H70 V-40 H110', 'M-38 4 H-80 V24 H-120', 'M4 38 V56 H60', 'M-6 -38 V-54 H-70'][i]}
              fill="none" stroke={a} strokeWidth="1.6" strokeDasharray="10 120" />
          ))}
        </g>
      );
    case 'space':
      return (
        <g>
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} className="bf-art-twinkle" style={{ '--d': `${(i % 6) * 0.4}s` } as React.CSSProperties} cx={(i * 53) % 320} cy={(i * 29) % 100 + 6} r={i % 4 ? 0.9 : 1.6} fill="#fff" />
          ))}
          <g transform="translate(205 70)">
            <circle r="30" fill={a} fillOpacity="0.25" stroke={a} strokeWidth="2" />
            <ellipse className="bf-art-spin-slow" rx="52" ry="11" fill="none" stroke={b} strokeWidth="2" transform="rotate(-18)" />
          </g>
          <g className="bf-art-rocket">
            <path d="M0 -10 L5 4 L0 2 L-5 4 Z" fill="#fff" />
            <path d="M0 4 L0 30" stroke={b} strokeWidth="3" strokeLinecap="round" strokeOpacity="0.8" />
          </g>
        </g>
      );
    case 'science':
      return (
        <g transform="translate(160 76)">
          <circle r="7" fill={a} className="bf-art-pulse" />
          {[0, 60, 120].map((r, i) => (
            <g key={r} transform={`rotate(${r})`}>
              <ellipse rx="52" ry="16" fill="none" stroke={i === 1 ? b : a} strokeWidth="1.6" strokeOpacity="0.8" />
              <circle className="bf-art-orbit" style={{ '--d': `${i * -0.7}s` } as React.CSSProperties} r="3.5" fill="#fff">
                <animateMotion dur={`${2.4 + i * 0.5}s`} repeatCount="indefinite" path="M52 0 A52 16 0 1 1 -52 0 A52 16 0 1 1 52 0" />
              </circle>
            </g>
          ))}
        </g>
      );
    case 'climate':
      return (
        <g>
          <circle className="bf-art-pulse" cx="160" cy="92" r="40" fill={a} fillOpacity="0.85" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="110" y={98 + i * 7} width="100" height="3" fill="#07040f" />
          ))}
          {[0, 1, 2].map((i) => (
            <path key={i} className="bf-art-wave" style={{ '--d': `${i * -1.1}s` } as React.CSSProperties}
              d="M-40 0 Q -20 -8 0 0 T 40 0 T 80 0 T 120 0 T 160 0 T 200 0 T 240 0 T 280 0 T 320 0 T 360 0 T 400 0"
              transform={`translate(0 ${126 + i * 12})`} fill="none" stroke={i === 1 ? b : '#2ff3e0'} strokeWidth="2" strokeOpacity={0.9 - i * 0.2} />
          ))}
        </g>
      );
    case 'health':
      return (
        <g>
          <path className="bf-art-ecg" d="M0 80 H90 L104 80 L112 52 L122 112 L132 36 L142 96 L150 80 H220 L230 70 L238 80 H320"
            fill="none" stroke={a} strokeWidth="2.6" strokeLinejoin="round" strokeDasharray="420" />
          <g transform="translate(250 40)" className="bf-art-spin-slow">
            {Array.from({ length: 7 }, (_, i) => (
              <line key={i} x1={-14 * Math.cos(i * 0.9)} y1={i * 8 - 24} x2={14 * Math.cos(i * 0.9)} y2={i * 8 - 24} stroke={b} strokeWidth="2" strokeLinecap="round" />
            ))}
          </g>
        </g>
      );
    case 'economy':
      return (
        <g>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} className="bf-art-bar" style={{ '--d': `${i * 0.15}s` } as React.CSSProperties}
              x={88 + i * 26} y={110 - (18 + ((i * 37) % 50) + i * 6)} width="16" height={18 + ((i * 37) % 50) + i * 6} rx="2" fill={i % 2 ? b : a} fillOpacity="0.75" />
          ))}
          <path className="bf-art-ecg" d="M80 96 L114 80 L140 88 L170 60 L196 68 L236 30" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="240" />
          <circle cx="236" cy="30" r="4" fill="#fff" className="bf-art-pulse" />
        </g>
      );
    case 'world':
      return (
        <g transform="translate(160 76)">
          <circle r="46" fill={a} fillOpacity="0.1" stroke={a} strokeWidth="2" />
          {[-30, -12, 6, 24].map((y) => (
            <ellipse key={y} cy={y * 0.9} rx={Math.sqrt(46 * 46 - y * y)} ry="5" fill="none" stroke={a} strokeOpacity="0.5" strokeWidth="1" />
          ))}
          <g className="bf-art-globe">
            {[0, 1, 2, 3].map((i) => (
              <ellipse key={i} rx="46" ry="46" fill="none" stroke={b} strokeWidth="1.2" strokeOpacity="0.8" style={{ '--d': `${i * -1}s` } as React.CSSProperties} className="bf-art-meridian" />
            ))}
          </g>
          <circle className="bf-art-ping" r="5" fill="none" stroke="#fff" strokeWidth="1.5" cx="14" cy="-12" />
        </g>
      );
    case 'culture':
    default:
      return (
        <g>
          {Array.from({ length: 13 }, (_, i) => (
            <rect key={i} className="bf-art-eq" style={{ '--d': `${(i * 0.13) % 0.9}s` } as React.CSSProperties}
              x={72 + i * 14} y="40" width="9" height="72" rx="3" fill={i % 3 ? a : b} />
          ))}
        </g>
      );
  }
};

export const NowArt: React.FC<{ cat: NowCat; className?: string }> = ({ cat, className }) => {
  const [a, b] = COLORS[cat] ?? COLORS.world;
  const id = `bf-sky-${cat}`;
  return (
    <svg className={`bf-art is-${cat} ${className ?? ''}`} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#07040f" />
          <stop offset="0.6" stopColor="#1b1131" />
          <stop offset="0.68" stopColor={b} stopOpacity="0.45" />
          <stop offset="0.7" stopColor="#07040f" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#${id})`} />
      <Grid c={a} />
      <Subject cat={cat} a={a} b={b} />
    </svg>
  );
};
