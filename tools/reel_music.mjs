// A short, calm background track for the reels, made from scratch (no samples, so no copyright questions).
// Soft chords, a plucked arpeggio and a light beat at 96 BPM. Each article gets one of four keys,
// so the posts do not all sound the same.
//   import { writeMusic } from './reel_music.mjs'; writeMusic('out.wav', seconds, seed)
import fs from 'node:fs';

const SR = 44100;
const BPM = 96, BEAT = 60 / BPM, BAR = BEAT * 4;
// I - V - vi - IV, as semitones from the key's root
const CHORDS = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
const KEYS = [261.63, 293.66, 246.94, 277.18]; // C, D, B, C#

export function writeMusic(file, seconds, seed = 0) {
  const root = KEYS[Math.abs(seed) % KEYS.length];
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n), R = new Float32Array(n);
  const f = (semi, oct = 0) => root * Math.pow(2, semi / 12 + oct);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const bar = Math.floor(t / BAR), tb = t - bar * BAR;
    const ch = CHORDS[bar % 4];
    // pad: three notes an octave down, slow attack, slight detune for width
    const env = Math.min(1, tb / 0.6) * (0.75 + 0.25 * Math.cos(2 * Math.PI * tb / BAR));
    let padL = 0, padR = 0;
    for (const s of ch) {
      const fr = f(s, -1);
      padL += Math.sin(2 * Math.PI * fr * 0.998 * t) + 0.25 * Math.sin(4 * Math.PI * fr * t);
      padR += Math.sin(2 * Math.PI * fr * 1.002 * t) + 0.25 * Math.sin(4 * Math.PI * fr * t);
    }
    padL *= 0.045 * env; padR *= 0.045 * env;
    // pluck arpeggio on eighth notes
    const step = Math.floor(t / (BEAT / 2)), ts = t - step * (BEAT / 2);
    const pat = [0, 1, 2, 1, 0, 2, 1, 2][step % 8];
    const pf = f(ch[pat], step % 16 >= 12 ? 1 : 0);
    const pe = Math.exp(-ts * 7) * Math.min(1, ts / 0.004);
    const pl = (Math.sin(2 * Math.PI * pf * t) + 0.35 * Math.sin(4 * Math.PI * pf * t) + 0.12 * Math.sin(6 * Math.PI * pf * t)) * pe * 0.11;
    // bass on the beat
    const bt = t % BEAT;
    const bass = Math.sin(2 * Math.PI * f(ch[0], -2) * t) * Math.exp(-bt * 3) * 0.13;
    // soft kick on beats 1 and 3, hat on the off-beats
    const kt = t % (BEAT * 2);
    const kick = Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-kt * 30)) * kt) * Math.exp(-kt * 9) * 0.22;
    const ht = (t + BEAT / 2) % BEAT;
    const hat = (Math.random() * 2 - 1) * Math.exp(-ht * 60) * 0.025;
    const pan = step % 2 ? 0.35 : -0.35;
    L[i] = padL + pl * (1 - pan) * 0.8 + bass + kick + hat;
    R[i] = padR + pl * (1 + pan) * 0.8 + bass + kick + hat;
  }
  // simple echo for space, then fade in and out
  const d = Math.floor(BEAT * 0.75 * SR);
  for (let i = d; i < n; i++) { L[i] += R[i - d] * 0.22; R[i] += L[i - d] * 0.22; }
  const fin = 0.4 * SR, fout = 1.2 * SR;
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.7 / (peak || 1);
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const fade = Math.min(1, i / fin, (n - i) / fout) * g;
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * fade * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * fade * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}
