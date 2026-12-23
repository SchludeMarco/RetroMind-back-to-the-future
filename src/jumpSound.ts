// The sound of the time jump (Marco, 2026-12-16: "nach dem Druck auf den
// Knopf sollte auch ein Sound kommen"). Synthesized with Web Audio, so it
// needs no file and always matches the animation's timing in SprungScreen:
//   charge (0 – 0.9 s)    a rising, pulsing whine of the machine powering up
//   warp   (0.9 – 2.15 s) a roaring sweep of noise racing past
//   arrive (2.15 s)       a double bang, a low boom and a fading shimmer
// Own sound, no film music or film effects. Switchable in the machine
// (stored in localStorage), and silent with reduced motion.

const KEY = 'bttf.sound';
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage blocked */
  }
}

export function audio(): AudioContext | null {
  if (ctx && ctx.state !== 'closed') return ctx;
  try {
    // Safari 16.4+: play even with the iPhone's silent switch on.
    const session = (navigator as any).audioSession;
    if (session) session.type = 'playback';
  } catch {
    /* not supported */
  }
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    ctx = AC ? new AC() : null;
  } catch {
    ctx = null;
  }
  return ctx;
}

export function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = c.sampleRate * 2;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

/** Plays the whole jump. Times in seconds; call it right from the button tap. */
export function playJump(chargeS = 0.9, warpS = 1.25) {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  const t0 = c.currentTime + 0.02;
  const out = c.createGain();
  out.gain.value = 0.8;
  const comp = c.createDynamicsCompressor();
  out.connect(comp).connect(c.destination);

  // 1) Charge: two detuned saws rising, pulsing faster and faster.
  const tWarp = t0 + chargeS;
  const tArrive = tWarp + warpS;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(600, t0);
  lp.frequency.exponentialRampToValueAtTime(5000, tWarp);
  lp.frequency.exponentialRampToValueAtTime(900, tArrive);
  const whineGain = c.createGain();
  env(whineGain, t0, 0.22, 0.08, chargeS + warpS * 0.6 - 0.08, warpS * 0.4);
  const trem = c.createGain();
  trem.gain.value = 1;
  const lfo = c.createOscillator();
  const lfoDepth = c.createGain();
  lfo.frequency.setValueAtTime(6, t0);
  lfo.frequency.exponentialRampToValueAtTime(38, tWarp);
  lfoDepth.gain.value = 0.45;
  lfo.connect(lfoDepth).connect(trem.gain);
  for (const det of [-8, 9]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = det;
    o.frequency.setValueAtTime(90, t0);
    o.frequency.exponentialRampToValueAtTime(880, tWarp);
    o.frequency.exponentialRampToValueAtTime(1500, tArrive - 0.1);
    o.connect(lp);
    o.start(t0);
    o.stop(tArrive + 0.1);
  }
  lp.connect(trem).connect(whineGain).connect(out);
  lfo.start(t0);
  lfo.stop(tArrive + 0.1);

  // 2) Warp: noise swept through a band-pass, swelling to the arrival.
  const n = c.createBufferSource();
  n.buffer = noise(c);
  n.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(300, tWarp);
  bp.frequency.exponentialRampToValueAtTime(4200, tArrive);
  const roar = c.createGain();
  roar.gain.setValueAtTime(0.0001, t0);
  roar.gain.exponentialRampToValueAtTime(0.05, tWarp);
  roar.gain.exponentialRampToValueAtTime(0.55, tArrive - 0.05);
  roar.gain.exponentialRampToValueAtTime(0.0001, tArrive + 0.15);
  n.connect(bp).connect(roar).connect(out);
  n.start(t0);
  n.stop(tArrive + 0.2);

  // 3) Arrival: two quick bangs, a deep boom and a shimmering tail.
  for (const [dt, peak] of [
    [0, 0.9],
    [0.12, 0.75],
  ] as const) {
    const b = c.createBufferSource();
    b.buffer = noise(c);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;
    const g = c.createGain();
    env(g, tArrive + dt, peak, 0.004, 0.02, 0.18);
    b.connect(hp).connect(g).connect(out);
    b.start(tArrive + dt);
    b.stop(tArrive + dt + 0.3);
  }
  const boom = c.createOscillator();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(120, tArrive);
  boom.frequency.exponentialRampToValueAtTime(38, tArrive + 0.7);
  const bg = c.createGain();
  env(bg, tArrive, 0.9, 0.01, 0.05, 0.9);
  boom.connect(bg).connect(out);
  boom.start(tArrive);
  boom.stop(tArrive + 1.1);
  [1318.5, 1975.5, 2637].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = c.createGain();
    const ts = tArrive + 0.08 + i * 0.06;
    env(g, ts, 0.06, 0.01, 0.05, 1.4);
    o.connect(g).connect(out);
    o.start(ts);
    o.stop(ts + 1.6);
  });
}

/* ---------- small selection sounds ---------- */
// Marco, 2026-12-16: "Wenn ich bei Vermutungen etwas auswähle, sollte auch ein
// Ton ausgegeben werden und eine kleine Animation." Short synth blips in the
// same neon style as the jump, behind the same sound switch:
//   yes  a bright rising arpeggio with a sparkle
//   no   a falling, buzzy double "bwomp"
//   undo a soft falling blip (bet taken back)
//   tab  a tiny tick (switching Guesses / What if)
export type Pick = 'yes' | 'no' | 'undo' | 'tab';

function tone(c: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  env(g, t, peak, 0.005, dur * 0.25, dur * 0.75);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function playPick(kind: Pick) {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  const t = c.currentTime + 0.01;
  const out = c.createGain();
  out.gain.value = 0.7;
  out.connect(c.destination);

  if (kind === 'yes') {
    [659.3, 830.6, 987.8, 1318.5].forEach((f, i) => tone(c, out, i === 3 ? 'triangle' : 'square', f, f, t + i * 0.055, 0.16, i === 3 ? 0.16 : 0.07));
    tone(c, out, 'sine', 2637, 2637, t + 0.22, 0.35, 0.04);
  } else if (kind === 'no') {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    lp.connect(out);
    tone(c, lp, 'sawtooth', 330, 220, t, 0.14, 0.18);
    tone(c, lp, 'sawtooth', 220, 110, t + 0.13, 0.22, 0.2);
  } else if (kind === 'undo') {
    tone(c, out, 'triangle', 880, 440, t, 0.12, 0.08);
  } else {
    tone(c, out, 'square', 1760, 1760, t, 0.03, 0.035);
  }
}
