// Sound for "Now" (Marco, 2026-12-17: "mit Animationen, Bildern und Ton"):
//   tuneIn()     a radio tuning into today: a sweep through static, then three
//                short beeps (on opening the area and starting the broadcast)
//   blip()       a short signal tone when a story opens
//   bridge()     a rising whoosh from today to the year a story leads to
//   pad          a soft synth drone under the broadcast
//   speak()      the on-board computer reads a story aloud (the browser's own
//                voice, Web Speech API, or the phone's in RetroMind's Android
//                app, so it needs no key and costs nothing)
// All synthesized, own sounds; silent when "Sound off" is set in the machine.

import { useSyncExternalStore } from 'react';
import { onRetroMind, tellRetroMind } from './embed';
import { LANG } from './i18n';
import { audio, noise, soundOn } from './jumpSound';

function ready(): AudioContext | null {
  if (!soundOn()) return null;
  const c = audio();
  if (!c) return null;
  if (c.state === 'suspended') void c.resume();
  return c;
}

function beep(c: AudioContext, out: AudioNode, f: number, t: number, dur: number, peak: number, type: OscillatorType = 'square') {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function tuneIn() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + 0.02;
  const out = c.createGain();
  out.gain.value = 0.5;
  out.connect(c.destination);
  // Static through a band-pass that sweeps like a tuning dial, then fades.
  const n = c.createBufferSource();
  n.buffer = noise(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 6;
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(3200, t + 0.35);
  bp.frequency.exponentialRampToValueAtTime(900, t + 0.6);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.05);
  g.gain.setValueAtTime(0.35, t + 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  n.connect(bp).connect(g).connect(out);
  n.start(t);
  n.stop(t + 0.75);
  // A carrier whistle gliding into place.
  const o = c.createOscillator();
  const og = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(1800, t);
  o.frequency.exponentialRampToValueAtTime(880, t + 0.55);
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.05, t + 0.1);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.65);
  // Signal locked: three beeps.
  [0, 0.12, 0.24].forEach((d, i) => beep(c, out, i === 2 ? 1320 : 990, t + 0.72 + d, 0.07, 0.07));
}

export function blip() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + 0.01;
  beep(c, c.destination, 1180, t, 0.06, 0.05, 'triangle');
  beep(c, c.destination, 1760, t + 0.06, 0.08, 0.04, 'triangle');
}

export function bridge(seconds = 1.4) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + 0.02;
  const out = c.createGain();
  out.gain.value = 0.45;
  out.connect(c.destination);
  const n = c.createBufferSource();
  n.buffer = noise(c);
  const hp = c.createBiquadFilter();
  hp.type = 'bandpass';
  hp.Q.value = 2;
  hp.frequency.setValueAtTime(300, t);
  hp.frequency.exponentialRampToValueAtTime(5000, t + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.3, t + seconds * 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.15);
  n.connect(hp).connect(g).connect(out);
  n.start(t);
  n.stop(t + seconds + 0.2);
  const o = c.createOscillator();
  const og = c.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(880, t + seconds);
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.05, t + seconds * 0.9);
  og.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.1);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + seconds + 0.15);
  beep(c, out, 1568, t + seconds, 0.25, 0.06, 'sine');
  beep(c, out, 2093, t + seconds + 0.08, 0.3, 0.05, 'sine');
}

/** A soft drone under the broadcast; returns a function that fades it out. */
export function startPad(): () => void {
  const c = ready();
  if (!c) return () => {};
  const t = c.currentTime + 0.02;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.06, t + 2);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  lp.connect(out).connect(c.destination);
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.08;
  lfoGain.gain.value = 400;
  lfo.connect(lfoGain).connect(lp.frequency);
  lfo.start(t);
  // A minor-ninth chord on A, slowly detuned saws.
  const oscs = [110, 164.8, 220, 261.6, 329.6].map((f, i) => {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = (i % 2 ? 1 : -1) * 7;
    const g = c.createGain();
    g.gain.value = i === 0 ? 0.5 : 0.25;
    o.connect(g).connect(lp);
    o.start(t);
    return o;
  });
  return () => {
    const s = c.currentTime;
    out.gain.cancelScheduledValues(s);
    out.gain.setValueAtTime(out.gain.value, s);
    out.gain.exponentialRampToValueAtTime(0.0001, s + 0.8);
    [...oscs, lfo].forEach((o) => o.stop(s + 0.9));
  };
}

/* ---------- the voice ---------- */

const hasWebVoice = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

/**
 * Who reads aloud (Marco, 2027-01-01: "Dieser Browser hat keine Stimme"):
 *   web      the browser's own voice
 *   native   the phone's voice, lent by RetroMind's Android app, whose WebView
 *            has no Web Speech API (lib/nativeVoice.ts there)
 *   update   RetroMind's Android app, but an older APK without the voice
 *   missing  the phone has no voice for this language installed
 *   none     a browser without a voice
 */
export type VoiceMode = 'web' | 'native' | 'update' | 'missing' | 'none';
let mode: VoiceMode = hasWebVoice ? 'web' : 'none';
const modeListeners = new Set<() => void>();
function setMode(m: VoiceMode) {
  if (m === mode) return;
  mode = m;
  modeListeners.forEach((fn) => fn());
}
export function useVoiceMode(): VoiceMode {
  return useSyncExternalStore(
    (fn) => {
      modeListeners.add(fn);
      return () => void modeListeners.delete(fn);
    },
    () => mode
  );
}

let sayId = 0;
let onSaid: ((result: 'done' | 'missing' | 'failed') => void) | null = null;
onRetroMind((msg) => {
  if (msg.type === 'rm-tt:voice' && !hasWebVoice) setMode(msg.state === 'native' ? 'native' : 'update');
  else if (msg.type === 'rm-tt:said' && msg.id === sayId) onSaid?.(msg.result);
});

/** Without a voice: long enough to read the text. */
function readingTime(text: string, onEnd: () => void): () => void {
  const t = window.setTimeout(onEnd, Math.min(12000, 2500 + text.length * 45));
  return () => window.clearTimeout(t);
}

/** The phone's voice, through RetroMind. */
function speakNative(text: string, onEnd: () => void): () => void {
  const id = ++sayId;
  let stop = () => {};
  const over = () => {
    window.clearTimeout(safety);
    onSaid = null;
  };
  // The engine may need a moment the first time.
  const safety = window.setTimeout(() => {
    over();
    onEnd();
  }, 8000 + text.length * 110);
  onSaid = (result) => {
    over();
    if (result === 'done') return onEnd();
    if (result === 'missing') setMode('missing');
    stop = readingTime(text, onEnd);
  };
  tellRetroMind({ type: 'rm-tt:say', id, text, lang: LANG });
  return () => {
    stop();
    window.clearTimeout(safety);
    if (id !== sayId || !onSaid) return;
    onSaid = null;
    tellRetroMind({ type: 'rm-tt:hush' });
  };
}

function voice(): SpeechSynthesisVoice | undefined {
  const want = LANG === 'de' ? 'de' : 'en';
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(want));
  const us = all.filter((v) => (want === 'en' ? /en[-_]us/i.test(v.lang) : true));
  const pool = us.length ? us : all;
  // Prefer the natural-sounding voices where the device has them.
  return pool.find((v) => /natural|neural|premium|enhanced|google/i.test(v.name)) ?? pool[0];
}

/** Reads the text aloud; calls onEnd when done (or right away without a voice). */
export function speak(text: string, onEnd: () => void): () => void {
  // "missing" asks again: the voice may have been installed meanwhile.
  if (soundOn() && (mode === 'native' || mode === 'missing')) return speakNative(text, onEnd);
  if (mode !== 'web' || !soundOn()) return readingTime(text, onEnd);
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANG === 'de' ? 'de-DE' : 'en-US';
  const v = voice();
  if (v) u.voice = v;
  u.rate = 1.03;
  u.pitch = 0.95;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onEnd();
  };
  u.onend = finish;
  u.onerror = finish;
  // Some browsers never fire onend: a generous safety net.
  const safety = window.setTimeout(finish, 4000 + text.length * 90);
  synth.speak(u);
  return () => {
    done = true;
    window.clearTimeout(safety);
    synth.cancel();
  };
}

export function stopSpeaking() {
  if (hasWebVoice) window.speechSynthesis.cancel();
  else if (onSaid) tellRetroMind({ type: 'rm-tt:hush' });
}
