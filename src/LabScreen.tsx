import React, { useEffect, useRef, useState } from 'react';
import { tr } from './i18n';
import { Header, Hint, Icon, icons } from './ui';
import { playPick } from './jumpSound';
import { LabTheories } from './LabTheories';
import { STARTERS, dailyQuestion, useThoughts, type Path, type Thought } from './lab';
import type { FeedEntry } from './store';
import './lab.css';

// The think lab (Marco, 2026-12-25: he finds the look into the future exciting
// and is "ein großer theoretisch angehauchter Mensch"). Two halves: a question
// of your own that the on-board computer thinks through (consequences in three
// orders, three courses, the best objection), where every consequence can be
// thought further into a train of thought; and theories with dials that work
// without any AI (src/LabTheories.tsx).

const ORDER: Record<1 | 2 | 3, string> = {
  1: tr('What follows directly', 'Was direkt folgt'),
  2: tr('What follows from that', 'Was daraus folgt'),
  3: tr('What hardly anyone sees coming', 'Was kaum jemand kommen sieht'),
};
const PATHS: Record<Path['kind'], string> = {
  bright: tr('It goes well', 'Es geht gut'),
  likely: tr('Most likely', 'Am wahrscheinlichsten'),
  dark: tr('It tips over', 'Es kippt'),
};
const WAIT = [
  tr('Setting the assumption …', 'Annahme wird gesetzt …'),
  tr('Toppling the first dominoes …', 'Die ersten Dominosteine fallen …'),
  tr('Looking for consequences of the consequences …', 'Folgen der Folgen werden gesucht …'),
  tr('Looking for the best objection …', 'Das beste Gegenargument wird gesucht …'),
];

/** The question of the day, on the time jump. */
export const LabTeaser: React.FC<{ onGo: () => void }> = ({ onGo }) => (
  <button type="button" className="bf-lab-teaser" onClick={onGo}>
    <Icon d={icons.labor} size={26} />
    <span>
      <small>{tr('Today in the think lab', 'Heute im Denklabor')}</small>
      <strong>{dailyQuestion()}</strong>
    </span>
    <Icon d={icons.more} size={18} />
  </button>
);

const Waiting: React.FC<{ question: string }> = ({ question }) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setN((k) => Math.min(k + 1, WAIT.length - 1)), 3500);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="bf-card bf-lab-wait" role="status">
      <div className="bf-dominoes" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <i key={i} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>
      <strong>{question}</strong>
      <p className="bf-muted bf-small">{WAIT[n]}</p>
    </div>
  );
};

const ThoughtView: React.FC<{
  t: Thought;
  trail: Thought[];
  kept: boolean;
  onTrail: (t: Thought) => void;
  onThink: (question: string, from: Thought) => void;
  onPick: (k: Path['kind']) => void;
  onKeep: () => void;
  onJump: (year: number) => void;
}> = ({ t, trail, kept, onTrail, onThink, onPick, onKeep, onJump }) => (
  <div className="bf-thought">
    {trail.length > 0 && (
      <nav className="bf-trail" aria-label={tr('Train of thought', 'Gedankenfaden')}>
        {trail.map((p) => (
          <button key={p.id} type="button" onClick={() => onTrail(p)}>
            <Icon d={icons.back} size={14} />
            {p.title}
          </button>
        ))}
      </nav>
    )}
    <section className="bf-card bf-future is-whatif">
      <span className="bf-mono bf-when is-whatif">
        {tr(`conceivable from ${t.year} · ${t.odds}% likely`, `denkbar ab ${t.year} · ${t.odds} % wahrscheinlich`)}
      </span>
      <h2 className="bf-detail-title">{t.title}</h2>
      <p>{t.premise}</p>
    </section>

    {([1, 2, 3] as const).map((order) => {
      const items = t.chain.filter((c) => c.order === order);
      if (!items.length) return null;
      return (
        <section key={order} className={`bf-order is-${order}`}>
          <h3>{ORDER[order]}</h3>
          {items.map((c) => (
            <article key={c.title} className="bf-card">
              <span className="bf-mono bf-muted">{tr(`around ${c.year}`, `um ${c.year}`)}</span>
              <h4>{c.title}</h4>
              <p>{c.text}</p>
              <button type="button" className="bf-link" onClick={() => onThink(c.title, t)} aria-label={tr(`Think further: ${c.title}`, `Weiterdenken: ${c.title}`)}>
                {tr('Think further', 'Weiterdenken')} <Icon d={icons.arrow} size={14} />
              </button>
            </article>
          ))}
        </section>
      );
    })}

    <section className="bf-card">
      <h3 className="bf-lab-h">{tr('Which way will it go?', 'Wie geht es aus?')}</h3>
      <p className="bf-muted bf-small">{tr('Tap the course you believe in.', 'Tippe auf den Verlauf, an den du glaubst.')}</p>
      <div className="bf-paths">
        {t.paths.map((p) => (
          <button key={p.kind} type="button" className={`is-${p.kind}${t.pick === p.kind ? ' is-picked' : ''}`} aria-pressed={t.pick === p.kind} onClick={() => onPick(p.kind)}>
            <span className="bf-path-top">
              <small>{PATHS[p.kind]}</small>
              <b className="bf-mono">{t.pick === p.kind && '✓ '}{p.odds} %</b>
            </span>
            <span className="bf-path-bar"><i style={{ width: `${p.odds}%` }} /></span>
            <strong>{p.title}</strong>
            <span>{p.text}</span>
          </button>
        ))}
      </div>
    </section>

    <section className="bf-card">
      <h3 className="bf-lab-h">{tr('The strongest objection', 'Das stärkste Gegenargument')}</h3>
      <p>{t.objection}</p>
      <h3 className="bf-lab-h is-second">{tr('How you would notice it today', 'Woran du es heute schon merkst')}</h3>
      <p>{t.signal}</p>
    </section>

    {t.next && (
      <section className="bf-card bf-next">
        <button type="button" className="bf-next-btn" onClick={() => onThink(t.next, t)}>
          <span>{t.next}</span>
          <span className="bf-next-go">
            {tr('Next thought', 'Nächster Gedanke')} <Icon d={icons.arrow} size={16} />
          </span>
        </button>
      </section>
    )}
    <div className="bf-actions">
      {/* The machine reaches 100 years ahead. */}
      {t.year <= new Date().getFullYear() + 100 && (
        <button type="button" className="bf-btn" onClick={() => onJump(t.year)}>
          <Icon d={icons.sprung} size={16} />
          {tr(`Jump to ${t.year}`, `Sprung nach ${t.year}`)}
        </button>
      )}
      <button type="button" className={`bf-btn ${kept ? 'is-done' : ''}`} disabled={kept} onClick={onKeep}>
        <Icon d={kept ? icons.check : icons.box} size={16} />
        {kept ? tr('In your capsule', 'In deiner Kapsel') : tr('Time capsule', 'Zeitkapsel')}
      </button>
    </div>
    <p className="bf-muted bf-small">{tr('Thought up by the on-board computer. Speculation, no promise.', 'Vom Bordcomputer erdacht. Spekulation, kein Versprechen.')}</p>
  </div>
);

export const LabScreen: React.FC<{
  onHelp: () => void;
  /** A question brought along from another area. */
  seed?: { question: string; n: number };
  kept: (title: string) => boolean;
  toCapsule: (e: FeedEntry) => void;
  jumpTo: (year: number) => void;
}> = ({ onHelp, seed, kept, toCapsule, jumpTo }) => {
  const [part, setPart] = useState<'think' | 'theory'>('think');
  const { thoughts, loading, error, think, pick, forget } = useThoughts();
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [mix, setMix] = useState(0);
  const last = useRef<{ q: string; from?: Thought } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const open = thoughts.find((t) => t.id === openId) ?? null;
  const daily = dailyQuestion();
  // Three more to choose from, others with every tap on "Others".
  const rest = STARTERS.filter((s) => s !== daily);
  const shown = [0, 1, 2].map((i) => rest[(mix * 3 + i) % rest.length]);

  const up = () => window.setTimeout(() => top.current?.scrollIntoView({ block: 'start' }), 30);
  const run = async (q: string, from?: Thought) => {
    if (loading || q.trim().length < 4) return;
    playPick('tab');
    last.current = { q, from };
    setPart('think');
    setOpenId(null);
    up();
    const t = await think(q, from);
    if (t) {
      setOpenId(t.id);
      setText('');
      up();
    }
  };
  const runRef = useRef(run);
  runRef.current = run;
  const seeded = useRef(0);
  useEffect(() => {
    if (!seed || seeded.current === seed.n) return;
    seeded.current = seed.n;
    void runRef.current(seed.question);
  }, [seed]);

  return (
    <>
      <Header title={tr('Think lab', 'Denklabor')} onHelp={onHelp} />
      <div ref={top} className="bf-segment bf-lab-top" role="tablist" aria-label={tr('Kind', 'Art')}>
        {(['think', 'theory'] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={part === p}
            className={part === p ? 'is-active is-whatif' : ''}
            onClick={() => {
              if (part !== p) playPick('tab');
              setPart(p);
            }}
          >
            {p === 'think' ? tr('Thought experiments', 'Gedankenspiele') : tr('Theories', 'Theorien')}
          </button>
        ))}
      </div>

      {part === 'theory' ? (
        <LabTheories onThink={(q) => void run(q)} />
      ) : loading ? (
        <Waiting question={loading} />
      ) : open ? (
        <>
          <button type="button" className="bf-link bf-lab-back" onClick={() => setOpenId(null)}>
            <Icon d={icons.back} size={14} /> {tr('New question', 'Neue Frage')}
          </button>
          <ThoughtView
            key={open.id}
            t={open}
            trail={open.trail.map((id) => thoughts.find((t) => t.id === id)).filter((t): t is Thought => !!t)}
            kept={kept(open.title)}
            onTrail={(t) => {
              setOpenId(t.id);
              up();
            }}
            onThink={(q, from) => void run(q, from)}
            onPick={(k) => {
              playPick(open.pick === k ? 'undo' : 'yes');
              pick(open.id, k);
            }}
            onKeep={() => toCapsule({ date: '', year: open.year, when: `${open.year}?`, topic: '', title: open.title, note: open.premise, stage: 'whatif', odds: open.odds })}
            onJump={jumpTo}
          />
        </>
      ) : (
        <>
          <Hint area="labor">
            {tr(
              'Ask a “What if …”. The on-board computer thinks it through: consequences in three steps, three possible courses, the best objection. Tap “Think further” on any consequence and follow the thread as far as you like. Under “Theories” you turn the dials yourself.',
              'Stell ein „Was wäre, wenn …“. Der Bordcomputer denkt es zu Ende: Folgen in drei Stufen, drei mögliche Verläufe, das beste Gegenargument. Bei jeder Folge kannst du „Weiterdenken“ und dem Faden folgen, so weit du willst. Unter „Theorien“ drehst du selbst an den Reglern.'
            )}
          </Hint>
          {error && (
            <div className="bf-card bf-error" role="alert">
              <p>{error}</p>
              <div className="bf-actions">
                <button type="button" className="bf-btn" onClick={() => last.current && void run(last.current.q, last.current.from)}>
                  <Icon d={icons.reload} size={16} /> {tr('Try again', 'Nochmal versuchen')}
                </button>
                <button type="button" className="bf-btn" onClick={() => setPart('theory')}>{tr('To the theories', 'Zu den Theorien')}</button>
              </div>
            </div>
          )}
          <form
            className="bf-card bf-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run(text);
            }}
          >
            <label htmlFor="bf-lab-q">{tr('Your thought experiment', 'Dein Gedankenspiel')}</label>
            <textarea id="bf-lab-q" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('What if …', 'Was wäre, wenn …')} />
            <button type="submit" className="bf-primary" disabled={text.trim().length < 4}>
              <Icon d={icons.labor} size={18} /> {tr('Think it through', 'Zu Ende denken')}
            </button>
          </form>
          <section>
            <div className="bf-section-head">
              <h2>{tr('Or start with one of these', 'Oder fang damit an')}</h2>
              <button type="button" className="bf-link" onClick={() => setMix((m) => m + 1)}>{tr('Others', 'Andere')}</button>
            </div>
            <div className="bf-stack bf-lab-starters">
              {[daily, ...shown].map((q, i) => (
                <button key={q} type="button" className={`bf-card${i === 0 ? ' is-daily' : ''}`} onClick={() => void run(q)}>
                  {i === 0 && <small>{tr('Question of the day', 'Frage des Tages')}</small>}
                  {q}
                </button>
              ))}
            </div>
          </section>
          {thoughts.length > 0 && (
            <section>
              <div className="bf-section-head">
                <h2>{tr('Your thoughts so far', 'Deine Gedanken bisher')}</h2>
              </div>
              <ul className="bf-lab-past">
                {thoughts.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => { setOpenId(t.id); up(); }}>
                      <span className="bf-mono is-hot">{t.year}</span>
                      <span>{t.title}</span>
                    </button>
                    <button type="button" className="bf-lab-del" onClick={() => forget(t.id)} aria-label={tr(`Delete: ${t.title}`, `Löschen: ${t.title}`)}>
                      <Icon d={icons.close} size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
};
