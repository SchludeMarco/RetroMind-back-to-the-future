import React, { useState } from 'react';
import { tr } from './i18n';
import { Icon, icons } from './ui';
import { playPick } from './jumpSound';
import { andromedaDays, big, drake, exponential, gamma, gammaMinus1, kardashev, neighbour, num, sCurve, span, yearsToType, POWER_NOW } from './lab';

// Theories to turn yourself: every one has a dial or a choice, does the sum
// right here (no AI) and ends in a question for the thought experiments.

const YEAR = new Date().getFullYear();

const Dial: React.FC<{ label: string; value: string; min: number; max: number; step?: number; at: number; onChange: (n: number) => void }> = ({ label, value, min, max, step = 1, at, onChange }) => (
  <label className="bf-dial">
    <span>
      {label}
      <b>{value}</b>
    </span>
    <input type="range" min={min} max={max} step={step} value={at} aria-valuetext={value} onChange={(e) => onChange(Number(e.target.value))} />
  </label>
);

const Result: React.FC<{ big: string; children: React.ReactNode }> = ({ big: head, children }) => (
  <div className="bf-lab-result">
    <strong>{head}</strong>
    <p>{children}</p>
  </div>
);

/* ---------- 1. time dilation ---------- */
const SPEEDS: { beta: number; label: string }[] = [
  { beta: 7.66 / 299_792.458, label: tr('Space station (17,100 mph)', 'Raumstation (27.600 km/h)') },
  { beta: 0.1, label: tr('10% of light speed', '10 % der Lichtgeschwindigkeit') },
  { beta: 0.5, label: tr('50% of light speed', '50 % der Lichtgeschwindigkeit') },
  { beta: 0.9, label: tr('90% of light speed', '90 % der Lichtgeschwindigkeit') },
  { beta: 0.99, label: tr('99% of light speed', '99 % der Lichtgeschwindigkeit') },
  { beta: 0.999, label: tr('99.9% of light speed', '99,9 % der Lichtgeschwindigkeit') },
  { beta: 0.9999, label: tr('99.99% of light speed', '99,99 % der Lichtgeschwindigkeit') },
  { beta: 0.999999, label: tr('99.9999% of light speed', '99,9999 % der Lichtgeschwindigkeit') },
];
const Dilation: React.FC = () => {
  const [v, setV] = useState(4);
  const [years, setYears] = useState(5);
  const { beta, label } = SPEEDS[v];
  const gained = years * gammaMinus1(beta);
  return (
    <>
      <Dial label={tr('Your speed', 'Dein Tempo')} value={label} min={0} max={SPEEDS.length - 1} at={v} onChange={setV} />
      <Dial label={tr('Your trip takes', 'Deine Reise dauert')} value={tr(`${years} ${years === 1 ? 'year' : 'years'}`, `${years} ${years === 1 ? 'Jahr' : 'Jahre'}`)} min={1} max={40} at={years} onChange={setYears} />
      <Result big={tr(`Back on Earth it is ${Math.floor(YEAR + years * gamma(beta))}`, `Auf der Erde ist es ${Math.floor(YEAR + years * gamma(beta))}`)}>
        {tr(
          `You are ${years} ${years === 1 ? 'year' : 'years'} older, but you have jumped ${span(gained)} further into the future than everyone else.`,
          `Du bist ${years} ${years === 1 ? 'Jahr' : 'Jahre'} älter, aber der Sprung hat dich ${span(gained)} weiter in die Zukunft gebracht als alle anderen.`
        )}
      </Result>
    </>
  );
};

/* ---------- 2. Kardashev ---------- */
const Kardashev: React.FC = () => {
  const [g, setG] = useState(20);
  const growth = g / 1000;
  const one = yearsToType(1, growth);
  const two = yearsToType(2, growth);
  const at = kardashev(POWER_NOW);
  return (
    <>
      <div className="bf-kard" role="img" aria-label={tr(`Humanity stands at ${num(at, 2)}`, `Die Menschheit steht bei ${num(at, 2)}`)}>
        <span className="bf-kard-now" style={{ left: `${(at / 3) * 100}%` }}>{num(at, 2)}</span>
        {[1, 2, 3].map((t) => (
          <i key={t} style={{ left: `${(t / 3) * 100}%` }}>{t}</i>
        ))}
      </div>
      <Dial label={tr('Energy use grows per year', 'Energieverbrauch wächst pro Jahr')} value={`${num(g / 10, 1)} %`} min={5} max={50} step={1} at={g} onChange={setG} />
      <Result big={tr(`Type 1 around ${num(YEAR + one).replace(/\D/g, '')}`, `Typ 1 um das Jahr ${num(YEAR + one).replace(/\D/g, '')}`)}>
        {tr(
          `Then humanity would use all the energy of its planet, and about ${num(two)} years from now the whole output of its star (type 2). Type 3 would be a galaxy.`,
          `Dann würde die Menschheit die gesamte Energie ihres Planeten nutzen, in rund ${num(two)} Jahren die ihres ganzen Sterns (Typ 2). Typ 3 wäre eine Galaxie.`
        )}
      </Result>
    </>
  );
};

/* ---------- 3. Drake and Fermi ---------- */
const chance = (p: number) => (p >= 1 ? tr('always', 'immer') : tr(`1 in ${big(1 / p)}`, `1 von ${big(1 / p)}`));
const Fermi: React.FC = () => {
  const [life, setLife] = useState(-1);
  const [tech, setTech] = useState(-2);
  const [lasts, setLasts] = useState(4);
  const n = drake(10 ** life, 10 ** tech, 10 ** lasts);
  return (
    <>
      <Dial label={tr('Life begins on a suitable planet', 'Leben entsteht auf passenden Planeten')} value={chance(10 ** life)} min={-6} max={0} step={0.5} at={life} onChange={setLife} />
      <Dial label={tr('Life becomes a civilization with technology', 'Aus Leben wird eine technische Zivilisation')} value={chance(10 ** tech)} min={-6} max={0} step={0.5} at={tech} onChange={setTech} />
      <Dial label={tr('It lasts', 'Sie hält durch')} value={tr(`${big(10 ** lasts)} years`, `${big(10 ** lasts)} Jahre`)} min={2} max={9} step={0.5} at={lasts} onChange={setLasts} />
      <Result big={n >= 1.5 ? tr(`${big(n)} civilizations right now`, `${big(n)} Zivilisationen gleichzeitig`) : tr('We are probably alone', 'Wir sind wohl allein')}>
        {n >= 1.5
          ? tr(
              `In our Milky Way. The nearest would be roughly ${big(neighbour(n))} light-years away, so a question and its answer take ${big(neighbour(n) * 2)} years. So where is everybody?`,
              `In unserer Milchstraße. Die nächste wäre grob ${big(neighbour(n))} Lichtjahre weg, Frage und Antwort brauchen also ${big(neighbour(n) * 2)} Jahre. Wo sind sie dann alle?`
            )
          : tr(
              'With these numbers there is hardly ever a second one at the same time. Somewhere on the way there would be a “Great Filter” that almost nobody passes. Is it behind us or still ahead?',
              'Mit diesen Werten gibt es kaum je eine zweite zur selben Zeit. Irgendwo auf dem Weg läge ein „Großer Filter“, den fast niemand schafft. Liegt er hinter uns oder noch vor uns?'
            )}
      </Result>
    </>
  );
};

/* ---------- 4. exponential or S-curve ---------- */
const LIMIT = 1000;
const Growth: React.FC = () => {
  const [doubling, setDoubling] = useState(2);
  const [years, setYears] = useState(20);
  const e = exponential(years, doubling);
  const s = sCurve(years, doubling, LIMIT);
  // Both curves against the height of the limit; the exponential leaves the picture.
  const line = (f: (t: number) => number) =>
    Array.from({ length: 61 }, (_, i) => [(i / 60) * 300, 110 - (f((i / 60) * years) / (LIMIT * 1.15)) * 104] as const)
      .filter(([, y]) => y > -60)
      .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join('');
  return (
    <>
      <svg className="bf-curves" viewBox="0 0 300 112" role="img" aria-label={tr('Exponential growth and S-curve compared', 'Exponentielles Wachstum und S-Kurve im Vergleich')}>
        <path d={`M0 ${110 - 104 / 1.15}H300`} className="is-limit" />
        <path d={line((t) => exponential(t, doubling))} className="is-exp" />
        <path d={line((t) => sCurve(t, doubling, LIMIT))} className="is-s" />
      </svg>
      <div className="bf-legend">
        <span><i className="bf-strip-key is-trend" />{tr('exponential', 'exponentiell')}</span>
        <span><i className="bf-strip-key is-fixed" />{tr('S-curve with a limit at ×1,000', 'S-Kurve mit Grenze bei ×1.000')}</span>
      </div>
      <Dial label={tr('Doubles every', 'Verdoppelt sich alle')} value={tr(`${num(doubling, 1)} ${doubling === 1 ? 'year' : 'years'}`, `${num(doubling, 1)} ${doubling === 1 ? 'Jahr' : 'Jahre'}`)} min={0.5} max={10} step={0.5} at={doubling} onChange={setDoubling} />
      <Dial label={tr('You look ahead', 'Du schaust voraus')} value={tr(`${years} years`, `${years} Jahre`)} min={5} max={50} at={years} onChange={setYears} />
      <Result big={tr(`×${big(e)} or ×${big(s)}`, `×${big(e)} oder ×${big(s)}`)}>
        {tr(
          'At first both curves look the same. That is the trap: in the middle of a boom nobody can tell from the data alone which of the two they are on.',
          'Am Anfang sehen beide Kurven gleich aus. Das ist die Falle: Mitten im Boom kann niemand allein an den Daten ablesen, auf welcher der beiden er gerade sitzt.'
        )}
      </Result>
    </>
  );
};

/* ---------- 5. how much longer? ---------- */
const THINGS: { icon: string; name: string; age: number }[] = [
  { icon: '📱', name: tr('Smartphones with touchscreens', 'Smartphones mit Touchscreen'), age: YEAR - 2007 },
  { icon: '🌐', name: tr('The World Wide Web', 'Das World Wide Web'), age: YEAR - 1991 },
  { icon: '⚽', name: tr('Soccer with fixed rules', 'Fußball mit festen Regeln'), age: YEAR - 1863 },
  { icon: '📖', name: tr('Printed books in Europe', 'Der Buchdruck in Europa'), age: YEAR - 1450 },
  { icon: '✍️', name: tr('Writing', 'Die Schrift'), age: YEAR + 3200 },
  { icon: '🧍', name: tr('Homo sapiens', 'Der Homo sapiens'), age: 300_000 },
];
const Lindy: React.FC = () => {
  const [i, setI] = useState(1);
  const { age, name } = THINGS[i];
  return (
    <>
      <div className="bf-lab-picks" role="group" aria-label={tr('What', 'Was')}>
        {THINGS.map((t, k) => (
          <button key={t.name} type="button" aria-pressed={k === i} className={k === i ? 'is-active' : ''} onClick={() => setI(k)}>
            <span aria-hidden="true">{t.icon}</span> {t.name}
          </button>
        ))}
      </div>
      <Result big={tr(`Another ${big(age / 3)} to ${big(age * 3)} years`, `Noch ${big(age / 3)} bis ${big(age * 3)} Jahre`)}>
        {tr(
          `${name}: about ${big(age)} years old. If today is a random moment in its life, it lasts that long with a chance of 50%, and with 95% between ${big(age / 39)} and ${big(age * 39)} years. The old outlives the new.`,
          `${name}: etwa ${big(age)} Jahre alt. Ist heute ein zufälliger Moment in dieser Lebenszeit, bleibt mit 50 % Wahrscheinlichkeit so viel übrig, mit 95 % zwischen ${big(age / 39)} und ${big(age * 39)} Jahre. Das Alte überlebt das Neue.`
        )}
      </Result>
    </>
  );
};

/* ---------- 6. is the future already there? ---------- */
const Andromeda: React.FC = () => {
  const [kmh, setKmh] = useState(5);
  const shift = span(andromedaDays(kmh) / 365.25);
  return (
    <>
      <Dial label={tr('You move toward Andromeda at', 'Du bewegst dich auf Andromeda zu mit')} value={tr(`${num(kmh / 1.609344)} mph`, `${num(kmh)} km/h`)} min={1} max={300} at={kmh} onChange={setKmh} />
      <Result big={tr(`Your “now” there: ${shift} later`, `Dein „Jetzt“ dort: ${shift} später`)}>
        {tr(
          'Later than for someone standing still next to you. In relativity there is no shared “now”. For one of you an event there has already happened, for the other it has not. So is the future already as real as the place next door?',
          'Später als für jemanden, der neben dir stehen bleibt. In der Relativitätstheorie gibt es kein gemeinsames „Jetzt“: Für den einen ist etwas dort schon passiert, für den anderen noch nicht. Ist die Zukunft also längst so wirklich wie der Ort nebenan?'
        )}
      </Result>
    </>
  );
};

/* ---------- 7. the grandfather paradox ---------- */
const WAYS: { name: string; head: string; text: string }[] = [
  {
    name: tr('It fails', 'Es misslingt'),
    head: tr('One single, fixed story', 'Eine einzige, feste Geschichte'),
    text: tr(
      'Novikov’s self-consistency: whatever you do in the past was always part of it. The train is late, the letter never arrives. No paradox, but how free is your will then?',
      'Nowikows Selbstkonsistenz: Was du in der Vergangenheit tust, gehörte schon immer dazu. Der Zug hat Verspätung, der Brief kommt nie an. Kein Paradox, aber wie frei ist dann dein Wille?'
    ),
  },
  {
    name: tr('A new branch', 'Ein neuer Zweig'),
    head: tr('Many worlds', 'Viele Welten'),
    text: tr(
      'You change something, and from then on a second story runs. Your own stays untouched, so nothing contradicts itself. The price: you can never repair your own past, only somebody else’s.',
      'Du änderst etwas, und ab da läuft eine zweite Geschichte. Deine eigene bleibt unberührt, nichts widerspricht sich. Der Preis: Du kannst nie deine eigene Vergangenheit reparieren, nur die von jemand anderem.'
    ),
  },
  {
    name: tr('Forbidden', 'Verboten'),
    head: tr('Nature protects the past', 'Die Natur schützt die Vergangenheit'),
    text: tr(
      'Hawking’s chronology protection: the laws of physics prevent any machine that goes backward. That is only a conjecture so far. Forward is allowed, as the first theory here shows.',
      'Hawkings Chronologieschutz: Die Naturgesetze verhindern jede Maschine, die rückwärts fährt. Bisher ist das nur eine Vermutung. Vorwärts ist erlaubt, das zeigt die erste Theorie hier.'
    ),
  },
];
const Paradox: React.FC = () => {
  const [i, setI] = useState(0);
  return (
    <>
      <p className="bf-small">{tr('You travel back and prevent your grandparents from ever meeting. What happens?', 'Du reist zurück und verhinderst, dass deine Großeltern sich je treffen. Was passiert?')}</p>
      <div className="bf-lab-picks is-three" role="group" aria-label={tr('Your answer', 'Deine Antwort')}>
        {WAYS.map((w, k) => (
          <button key={w.name} type="button" aria-pressed={k === i} className={k === i ? 'is-active' : ''} onClick={() => setI(k)}>{w.name}</button>
        ))}
      </div>
      <Result big={WAYS[i].head}>{WAYS[i].text}</Result>
    </>
  );
};

const THEORIES: { id: string; icon: string; title: string; hook: string; Body: React.FC; ask: string }[] = [
  {
    id: 'dilation', icon: '🚀', Body: Dilation,
    title: tr('The time machine that really works', 'Die Zeitmaschine, die es wirklich gibt'),
    hook: tr('Time dilation: whoever flies fast travels into the future.', 'Zeitdilatation: Wer schnell fliegt, reist in die Zukunft.'),
    ask: tr('What if people could fly into the future at almost light speed, but never return?', 'Was wäre, wenn Menschen fast mit Lichtgeschwindigkeit in die Zukunft fliegen könnten, aber nie zurück?'),
  },
  {
    id: 'now', icon: '🌌', Body: Andromeda,
    title: tr('Is the future already there?', 'Gibt es die Zukunft schon?'),
    hook: tr('The Andromeda paradox: a few steps shift the “now”.', 'Das Andromeda-Paradoxon: Ein paar Schritte verschieben das „Jetzt“.'),
    ask: tr('What if it were proven that the future is already fixed?', 'Was wäre, wenn bewiesen würde, dass die Zukunft längst feststeht?'),
  },
  {
    id: 'paradox', icon: '🔁', Body: Paradox,
    title: tr('The grandfather paradox', 'Das Großvater-Paradoxon'),
    hook: tr('Three ways out. Which one do you believe?', 'Drei Auswege. Welchem glaubst du?'),
    ask: tr('What if every trip into the past created a new world?', 'Was wäre, wenn jede Reise in die Vergangenheit eine neue Welt erzeugt?'),
  },
  {
    id: 'fermi', icon: '👽', Body: Fermi,
    title: tr('Where is everybody?', 'Wo sind sie alle?'),
    hook: tr('Drake equation and Fermi paradox: set the odds yourself.', 'Drake-Gleichung und Fermi-Paradoxon: Stell die Chancen selbst ein.'),
    ask: tr('What if the Great Filter still lies ahead of us?', 'Was wäre, wenn der Große Filter noch vor uns liegt?'),
  },
  {
    id: 'kardashev', icon: '☀️', Body: Kardashev,
    title: tr('How far will humanity get?', 'Wie weit kommt die Menschheit?'),
    hook: tr('The Kardashev scale measures civilizations by their energy.', 'Die Kardaschow-Skala misst Zivilisationen an ihrer Energie.'),
    ask: tr('What if humanity built a swarm of solar collectors around the sun?', 'Was wäre, wenn die Menschheit einen Schwarm aus Kollektoren um die Sonne baut?'),
  },
  {
    id: 'growth', icon: '📈', Body: Growth,
    title: tr('Explosion or plateau?', 'Explosion oder Plateau?'),
    hook: tr('Why forecasts about technology so often miss.', 'Warum Prognosen über Technik so oft danebenliegen.'),
    ask: tr('What if AI stopped getting better from tomorrow on?', 'Was wäre, wenn KI ab morgen nicht mehr besser würde?'),
  },
  {
    id: 'lindy', icon: '⏳', Body: Lindy,
    title: tr('How much longer will it last?', 'Wie lange gibt es das noch?'),
    hook: tr('Gott’s estimate: the age alone tells you something.', 'Gotts Schätzung: Schon das Alter verrät etwas.'),
    ask: tr('What if the internet disappeared within ten years?', 'Was wäre, wenn das Internet in zehn Jahren verschwindet?'),
  },
];

export const LabTheories: React.FC<{ onThink: (question: string) => void }> = ({ onThink }) => {
  const [open, setOpen] = useState<string | null>('dilation');
  return (
    <div className="bf-stack bf-stage-in">
      {THEORIES.map(({ id, icon, title, hook, Body, ask }) => {
        const on = open === id;
        return (
          <article key={id} className={`bf-card bf-theory${on ? ' is-open' : ''}`}>
            <button
              type="button"
              className="bf-theory-head"
              aria-expanded={on}
              onClick={() => {
                playPick('tab');
                setOpen(on ? null : id);
              }}
            >
              <span className="bf-theory-icon" aria-hidden="true">{icon}</span>
              <span>
                <strong>{title}</strong>
                <small>{hook}</small>
              </span>
              <Icon d={icons.more} size={18} />
            </button>
            {on && (
              <div className="bf-theory-body">
                <Body />
                <button type="button" className="bf-next-btn bf-theory-ask" onClick={() => onThink(ask)}>
                  <span>{ask}</span>
                  <span className="bf-next-go">
                    {tr('Think it through', 'Zu Ende denken')}
                    <Icon d={icons.arrow} size={16} />
                  </span>
                </button>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
