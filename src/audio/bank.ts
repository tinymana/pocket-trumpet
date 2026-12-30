/** Reads a .ptbank file (see docs/SOUND.md) into typed arrays the voice can use. */

export interface Take { midi: number; gain: Int8Array; cents: Int8Array; effort: number; t70: number }
export interface Steady { midi: number; loud: number; amp: Int8Array; cents: Int8Array }

export interface SoundBank {
  name: string; source: string; license: string; recordings: number;
  harmonics: number; layers: number; zones: number[]; tableScale: number;
  tables: Record<string, Int8Array>;
  phase: Float32Array;
  muteGrid: number[]; mutes: Record<string, number[][]>;
  attack: { harmonics: number; frames: number; hop: number; scale: number; takes: Take[] };
  steady: { harmonics: number; frames: number; hop: number; scale: number; takes: Steady[] };
  /** Breath noise loops, soft and loud, unit = level relative to a full tone. */
  breath: [Float32Array, Float32Array];
}

export function parseBank(buf: ArrayBuffer, sampleRate: number): SoundBank {
  const u8 = new Uint8Array(buf);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'PTBK') throw new Error('This file is not a Pocket Trumpet sound bank.');
  const len = new DataView(buf).getUint32(4, true);
  // The header is plain ASCII. TextDecoder does not exist on the audio thread.
  let text = ''; for (let i = 8; i < 8 + len; i += 4096) text += String.fromCharCode(...u8.subarray(i, Math.min(8 + len, i + 4096)));
  const h = JSON.parse(text);
  if (h.version !== 1) throw new Error(`This sound bank is version ${h.version}. This app reads version 1.`);
  const base = 8 + len;
  const i8 = (off: number, n: number) => new Int8Array(buf, base + off, n);
  const tn = h.zones.length * h.layers * h.harmonics;
  const tables: Record<string, Int8Array> = {};
  for (const k of Object.keys(h.tables)) tables[k] = i8(h.tables[k], tn);
  const an = h.attack.frames * h.attack.harmonics, sn = h.steady.frames * h.steady.harmonics;
  return {
    name: h.name, source: h.source, license: h.license, recordings: h.recordings,
    harmonics: h.harmonics, layers: h.layers, zones: h.zones, tableScale: h.tableScale, tables,
    phase: Float32Array.from(h.phase), muteGrid: h.muteGrid, mutes: h.mutes,
    attack: { ...h.attack, takes: h.attack.takes.map((t: any) => ({ ...t, gain: i8(t.gain, an), cents: i8(t.cents, h.attack.frames) })) },
    steady: { ...h.steady, takes: h.steady.takes.map((t: any) => ({ ...t, amp: i8(t.amp, sn), cents: i8(t.cents, h.steady.frames) })) },
    breath: [noiseLoop(h.breath.centres, h.breath.soft, sampleRate, 1), noiseLoop(h.breath.centres, h.breath.loud, sampleRate, 2)],
  };
}

/** Noise with the measured breath spectrum, built once in the frequency domain so it loops without a seam. */
function noiseLoop(centres: number[], levels: number[], sr: number, seed: number): Float32Array {
  const n = 1 << 16;
  const re = new Float64Array(n), im = new Float64Array(n);
  let s = seed * 7919;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 1; i < n / 2; i++) {
    const f = (i * sr) / n;
    const x = Math.log2(f / centres[0]) * 3;
    const a = Math.max(0, Math.min(centres.length - 1, x)), j = Math.min(centres.length - 2, Math.floor(a));
    let d = levels[j] + (levels[j + 1] - levels[j]) * (a - j);
    if (x < 0) d += x * 6;
    if (x > centres.length - 1) d -= (x - centres.length + 1) * 6;
    // third-octave level to per-bin amplitude
    const bins = Math.max(1, (f * 0.2316 * n) / sr);
    const m = 10 ** (d / 20) * Math.sqrt(2 / bins) * 0.5;
    const p = rnd() * 2 * Math.PI;
    re[i] = m * Math.cos(p); im[i] = m * Math.sin(p); re[n - i] = re[i]; im[n - i] = -im[i];
  }
  fft(re, im);
  return Float32Array.from(re);
}

export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
