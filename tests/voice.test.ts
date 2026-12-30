import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fft, parseBank } from '../src/audio/bank';
import { TrumpetVoice } from '../src/audio/voice';
import { INSTRUMENTS, instrumentById } from '../src/trumpet/instruments';
import { HARMONIC_SEMIS, standardWay } from '../src/trumpet/physics';

const SR = 48000, file = readFileSync('public/sound/trumpet.ptbank'), bank = parseBank(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, SR);
type Ev = [number, (v: TrumpetVoice) => void];
const finger = (w: number) => (v: TrumpetVoice) => { const s = standardWay(w)!; v.valves = [s.fingering & 1, (s.fingering >> 1) & 1, (s.fingering >> 2) & 1]; v.lipSemis = HARMONIC_SEMIS[s.harmonic]; };
function play(id: string, dur: number, evs: Ev[]) { const v = new TrumpetVoice(bank, SR, instrumentById(id)), n = Math.ceil((dur * SR) / 128), out = new Float32Array(n * 128), b = new Float32Array(128); let e = 0; for (let i = 0; i < n; i++) { while (e < evs.length && evs[e][0] * SR <= i * 128) evs[e++][1](v); v.render(b); out.set(b, i * 128); } return out; }
const hold = (w: number, breath: number): Ev[] => [[0.02, (v) => { finger(w)(v); v.breath = breath; v.strike(); }]];
const spectrum = (x: Float32Array, at: number) => { const n = 1 << 15, re = new Float64Array(n), im = new Float64Array(n), s = Math.floor(at * SR); for (let i = 0; i < n; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); fft(re, im); return re.map((r, i) => Math.hypot(r, im[i])).slice(0, n / 2); };
/** Fundamental from the peak near where it should be, refined by a parabola. */
const pitch = (x: Float32Array, midi: number) => { const s = spectrum(x, 0.4), hz = 440 * 2 ** ((midi - 69) / 12), n = 1 << 15; let best = 0, k = 0; for (let h = 1; h <= 4; h++) { const c = Math.round((hz * h * n) / SR); for (let i = c - 6; i <= c + 6; i++) if (s[i] > best) { best = s[i]; k = i; } } const a = Math.log(s[k - 1]), b = Math.log(s[k]), c = Math.log(s[k + 1]); const f = ((k + (0.5 * (a - c)) / (a - 2 * b + c)) * SR) / n; const h = Math.round(f / hz); return 1200 * Math.log2(f / h / hz); };
const rms = (x: Float32Array, a: number, b: number) => { let s = 0; const i0 = Math.floor(a * SR), i1 = Math.floor(b * SR); for (let i = i0; i < i1; i++) s += x[i] * x[i]; return 10 * Math.log10(s / (i1 - i0) + 1e-12); };
const centroid = (x: Float32Array) => { const s = spectrum(x, 0.4); let a = 0, b = 0; for (let i = 20; i < s.length; i++) { a += s[i] * i; b += s[i]; } return ((a / b) * SR) / (1 << 15); };

describe('trumpet voice', () => {
  it('sounds written C4 as concert B♭3', () => { expect(Math.abs(pitch(play('classic', 1.3, hold(60, 0.6)), 58))).toBeLessThan(4); });
  it('is in tune on every written note from low F♯ to high C', () => { for (let w = 54; w <= 84; w++) expect(Math.abs(pitch(play('classic', 1.3, hold(w, 0.6)), w - 2)), `written ${w}`).toBeLessThan(6); });
  it('runs sharp on 1-2-3 when intonation help is off', () => { const ev: Ev[] = [[0, (v) => { v.tone = { ...v.tone, assist: 0 }; }], ...hold(61, 0.6)]; expect(pitch(play('classic', 1.3, ev), 59)).toBeGreaterThan(25); });
  it('gets brighter as well as louder with more breath', () => { const p = play('classic', 1.3, hold(67, 0.15)), f = play('classic', 1.3, hold(67, 1)); expect(rms(f, 0.4, 1) - rms(p, 0.4, 1)).toBeGreaterThan(12); expect(centroid(f)).toBeGreaterThan(centroid(p) * 1.6); });
  it('speaks within 30 ms of a touch', () => { const x = play('classic', 0.6, hold(67, 0.7)), full = rms(x, 0.2, 0.5); expect(rms(x, 0.045, 0.055)).toBeGreaterThan(full - 8); });
  it('goes silent after the breath stops, and after falls and doits', () => { for (const how of ['release', 'fall', 'doit'] as const) { const x = play('lead', 2, [...hold(76, 0.9), [0.5, (v) => { v.breath = 0; v.stop(how, 0.5); }]]); expect(rms(x, 1.5, 1.9), how).toBeLessThan(-100); } });
  it('follows a finger vibrato', () => { const ev: Ev[] = hold(67, 0.6); for (let i = 0; i < 150; i++) ev.push([0.3 + i * 0.008, (v) => { v.bend = 30 * Math.sin(2 * Math.PI * 5.5 * i * 0.008); }]); const v0: number[] = []; const v = new TrumpetVoice(bank, SR, instrumentById('classic')), b = new Float32Array(128); let e = 0; for (let i = 0; i < 560; i++) { while (e < ev.length && ev[e][0] * SR <= i * 128) ev[e++][1](v); v.render(b); if (i > 180 && i < 540) v0.push((v.status.midi - 65) * 100); } expect(Math.max(...v0)).toBeGreaterThan(22); expect(Math.min(...v0)).toBeLessThan(-22); });
  it('never produces a bad sample, for any instrument with everything switched on', () => {
    for (const inst of INSTRUMENTS) { const x = play(inst.id, 1.2, [[0, (v) => { finger(84)(v); v.breath = 1; v.flutter = 1; v.growl = 1; v.shake = 5; v.bend = -500; v.valves = [0.5, 1, 0.5]; v.strike(1); }], [0.3, (v) => { v.lipSemis = 0; v.plunger = 1; v.strike(1); }], [0.6, (v) => { v.lipSemis = 48; v.valves = [0, 0, 0]; v.bend = 200; }]]); for (const s of x) if (!Number.isFinite(s) || Math.abs(s) > 3) throw new Error(`${inst.id}: ${s}`); }
  });
});
