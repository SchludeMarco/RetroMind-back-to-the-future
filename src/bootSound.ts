// The start sound (Marco, 2026-12-18: "Beim Start der App … sollte ein klares
// Audiosignal kommen, beziehungsweise ein Startton. Auch gerne mit cooler
// Animation."). Synthesized like the jump, own sound, timed to BootScreen:
//   power-up (0 – 0.9 s)  a low hum swelling under twelve rising blips, one
//                         for each light of the ring as it switches on
//   ignition (0.9 s)      a bright synth chord with a deep boom and a burst
//                         of air, then a sparkling three-note chime
// Behind the same "Sound on/off" switch as all other sounds.

import { audio, noise, soundOn } from './jumpSound';

/** When the ring's lights switch on and when it ignites (seconds), shared with the CSS. */
export const BOOT_TICK0 = 0.15;
export const BOOT_TICK_STEP = 0.055;
export const BOOT_IGNITE = 0.9;

/**
 * Whether the browser lets us play right now. Inside RetroMind (with its
 * permission) or after a tap it does; a freshly opened page often does not,
 * and then resume() never settles, hence the time limit.
 */
export async function audioAllowed(waitMs = 350): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  if (c.state === 'running') return true;
  try {
    await Promise.race([c.resume(), new Promise((r) => window.setTimeout(r, waitMs))]);
  } catch {
    /* refused */
  }
  return (c.state as string) === 'running';
}

function env(g: GainNode, t: number, peak: number, attack: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
}

/** Plays the start sound; call it when the animation starts (or right from a tap). */
export function playBoot() {
  if (!soundOn()) return;
  const c = audio();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => {});
  try {
    const t0 = c.currentTime + 0.03;
    const tHit = t0 + BOOT_IGNITE;
    const out = c.createGain();
    out.gain.value = 1;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 8;
    out.connect(comp).connect(c.destination);

    // Power-up hum: a low saw rising and opening up towards the ignition.
    const hum = c.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(55, t0);
    hum.frequency.exponentialRampToValueAtTime(110, tHit);
    const humLp = c.createBiquadFilter();
    humLp.type = 'lowpass';
    humLp.frequency.setValueAtTime(200, t0);
    humLp.frequency.exponentialRampToValueAtTime(1800, tHit);
    const humG = c.createGain();
    humG.gain.setValueAtTime(0.0001, t0);
    humG.gain.exponentialRampToValueAtTime(0.16, tHit - 0.05);
    humG.gain.exponentialRampToValueAtTime(0.0001, tHit + 0.12);
    hum.connect(humLp).connect(humG).connect(out);
    hum.start(t0);
    hum.stop(tHit + 0.2);

    // Twelve blips climbing an A major pentatonic, one per light.
    const scale = [440, 493.9, 554.4, 659.3, 740];
    for (let i = 0; i < 12; i++) {
      const f = scale[i % 5] * Math.pow(2, Math.floor(i / 5));
      const ts = t0 + BOOT_TICK0 + i * BOOT_TICK_STEP;
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const g = c.createGain();
      env(g, ts, 0.05 + i * 0.004, 0.004, 0.07);
      o.connect(g).connect(out);
      o.start(ts);
      o.stop(ts + 0.09);
    }

    // Ignition: a burst of air sweeping down …
    const n = c.createBufferSource();
    n.buffer = noise(c);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(5000, tHit);
    bp.frequency.exponentialRampToValueAtTime(400, tHit + 0.6);
    const ng = c.createGain();
    env(ng, tHit, 0.45, 0.005, 0.6);
    n.connect(bp).connect(ng).connect(out);
    n.start(tHit);
    n.stop(tHit + 0.7);

    // … a deep boom …
    const boom = c.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(130, tHit);
    boom.frequency.exponentialRampToValueAtTime(40, tHit + 0.8);
    const bg = c.createGain();
    env(bg, tHit, 0.85, 0.008, 1.0);
    boom.connect(bg).connect(out);
    boom.start(tHit);
    boom.stop(tHit + 1.1);

    // … and a wide, bright chord (A major add9), its filter closing slowly.
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(7000, tHit);
    lp.frequency.exponentialRampToValueAtTime(900, tHit + 1.6);
    const chord = c.createGain();
    env(chord, tHit, 0.2, 0.012, 1.8);
    lp.connect(chord).connect(out);
    [220, 277.2, 329.6, 493.9, 554.4].forEach((f) => {
      for (const det of [-9, 9]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(lp);
        o.start(tHit);
        o.stop(tHit + 2);
      }
    });

    // The chime: three sparkling notes.
    [1318.5, 1760, 2217.5].forEach((f, i) => {
      const ts = tHit + 0.14 + i * 0.09;
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = c.createGain();
      env(g, ts, 0.09, 0.01, 1.1);
      o.connect(g).connect(out);
      o.start(ts);
      o.stop(ts + 1.2);
    });
  } catch {
    /* no sound then */
  }
}
