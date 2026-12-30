/**
 * The trumpet voice.
 *
 * Each harmonic is its own oscillator, all locked to one phase. Their levels come from
 * a table measured from real trumpet recordings at every effort from pianissimo to
 * fortissimo, so blowing harder moves through the player's real change of colour.
 * Real recorded note starts, flutter and breath are laid on top. Valves, slurs, falls
 * and half-valves disturb the tube the way they do on the horn.
 *
 * Plain class, no browser APIs: the worklet wraps it, and tests render it in Node.
 */
import type { SoundBank, Take } from './bank';
import type { Instrument } from '../trumpet/instruments';
import { naturalDrop } from '../trumpet/physics';

export interface Tone {
  a4: number;
  /** 0 = natural intonation of the horn, 1 = every note in tune. */
  assist: number;
  attack: number; release: number; // 0.5..2 multipliers
  air: number; valveNoise: number; brightness: number; // 1, 1, 0 = as recorded
  life: number;
  slur: number; // seconds
}

export const DEFAULT_TONE: Tone = { a4: 440, assist: 1, attack: 1, release: 1, air: 1, valveNoise: 1, brightness: 0, life: 1, slur: 0.016 };

const BLOCK = 32;
const TAU = Math.PI * 2;
const SIN_BITS = 12, SIN_N = 1 << SIN_BITS;
const SIN = new Float32Array(SIN_N + 1);
for (let i = 0; i <= SIN_N; i++) SIN[i] = Math.sin((i / SIN_N) * TAU);

const DB_LUT = new Float32Array(1601); // -140..20 dB in 0.1 steps
for (let i = 0; i <= 1600; i++) DB_LUT[i] = 10 ** ((i / 10 - 140) / 20);
const lin = (d: number) => (d <= -140 ? 0 : DB_LUT[d >= 20 ? 1600 : ((d + 140) * 10) | 0]);
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/** Frequency response tables: 24 points per octave from 100 Hz. */
const RES = 24, F0 = 100, RN = 24 * 8;
type Curve = Float32Array;
const makeCurve = (fn: (f: number) => number): Curve => Float32Array.from({ length: RN }, (_, i) => fn(F0 * 2 ** (i / RES)));
const bell = (f: number, c: number, g: number, q: number) => g * Math.exp(-0.5 * (Math.log2(f / c) * q * 1.6) ** 2);

export interface VoiceStatus { sounding: boolean; level: number; effort: number; midi: number; disturbed: number }

export class TrumpetVoice {
  // --- controls, set from outside
  breath = 0; // 0..1
  lipSemis = 24; // semitones above the pedal
  valves: [number, number, number] = [0, 0, 0]; // targets 0..1
  vibDepth = 0; vibRate = 0; // cents, Hz (0 = instrument default)
  flutter = 0; growl = 0; shake = 0; // 0..1, 0..1, semitones
  plunger = 0; // 0 closed, 1 open
  bend = 0; // cents, from the slide, a wiggling finger or a pitch wheel
  // --- setup
  private inst!: Instrument; tone: Tone = { ...DEFAULT_TONE };
  private table: Int8Array; private horn: Int8Array;
  private body: Curve = new Float32Array(RN); private muteSoft: Curve = new Float32Array(RN); private muteLoud: Curve = new Float32Array(RN);
  private wahOpen: Curve = new Float32Array(RN); private wahShut: Curve = new Float32Array(RN);
  // --- running state
  private amp: Float32Array; private ampTo: Float32Array; private row: Float32Array;
  private phase = 0; private inc = 0;
  private depth: [number, number, number] = [0, 0, 0];
  private lipNow = 24; private midi = 60;
  private effort = 0; private env = 0; // smoothed breath
  private state: 'idle' | 'on' | 'choke' | 'release' | 'fall' | 'doit' = 'idle';
  private age = 0; private gestureT = 0; private gestureLen = 0.5; private chokeT = 0; private accent = 0; private pendingAccent = 0;
  private take: Take | null = null; private takePos = 0; private lastTake = -1;
  private lifePos = 0; private vibPhase = 0; private vibDrift = 0; private bendNow = 0; private flutPhase = 0; private shakePhase = 0;
  private slurDip = 0; private slurFrom = 24; private valveDip = 0; private half = 0;
  private noisePos = 0; private noiseGain = 0; private noiseTo = 0; private noiseMix = 0;
  private tongue = 0; private tongueHp = 0; private tongueLp = 0; private seed = 12345;
  private click = 0; private clickPhase = 0; private clickF = 900; private clickDecay = 0.99;
  private dcX = 0; private dcY = 0;
  status: VoiceStatus = { sounding: false, level: 0, effort: 0, midi: 60, disturbed: 0 };

  constructor(private bank: SoundBank, private sr: number, inst: Instrument) {
    const K = bank.harmonics;
    this.amp = new Float32Array(K); this.ampTo = new Float32Array(K); this.row = new Float32Array(K);
    this.table = bank.tables.trumpet; this.horn = bank.tables.horn ?? bank.tables.trumpet;
    this.setInstrument(inst);
  }

  setInstrument(inst: Instrument) {
    this.inst = inst;
    this.body = makeCurve((f) => inst.tilt * Math.log2(f / inst.pivot) * (f > inst.pivot ? 1 : 0.35) + inst.peaks.reduce((s, p) => s + bell(f, p.f, p.g, p.q), 0));
    const g = this.bank.muteGrid;
    const measured = (row: number[]) => makeCurve((f) => {
      const x = clamp(Math.log(f / g[0]) / Math.log(g[g.length - 1] / g[0]), 0, 1) * (g.length - 1), i = Math.min(g.length - 2, x | 0);
      return row[i] + (row[i + 1] - row[i]) * (x - i);
    });
    const m = this.bank.mutes;
    if (inst.mute === 'harmon' || inst.mute === 'straight') { this.muteSoft = measured(m[inst.mute][0]); this.muteLoud = measured(m[inst.mute][1]); }
    else if (inst.mute === 'cup') {
      // A cup traps everything above about 2.5 kHz and leaves a soft bump near 1 kHz.
      const c = makeCurve((f) => -5 * Math.exp(-f / 260) + bell(f, 950, 5, 1.2) - 9 * Math.log2(Math.max(1, f / 1700)));
      this.muteSoft = c; this.muteLoud = c;
    } else { this.muteSoft = new Float32Array(RN); this.muteLoud = this.muteSoft; }
    if (inst.mute === 'plunger') {
      this.wahShut = makeCurve((f) => -4 + bell(f, 620, 9, 1.3) - 11 * Math.log2(Math.max(1, f / 800)));
      this.wahOpen = makeCurve((f) => bell(f, 1500, 4.5, 1) - 1.5 * Math.log2(Math.max(1, f / 3500)));
    }
  }

  // --------------------------------------------------------------- events

  /** Starts a note, or re-tongues the one that is sounding. accent 0..1 */
  strike(accent = 0) {
    if ((this.state === 'on' || this.state === 'fall' || this.state === 'doit') && this.status.level > 0.003) {
      this.state = 'choke'; this.chokeT = 0; this.pendingAccent = accent; return;
    }
    this.begin(accent);
  }

  stop(kind: 'release' | 'fall' | 'doit' = 'release', length = 0.45) {
    if (this.state !== 'on' && this.state !== 'choke') return;
    if (this.state === 'choke') { this.breath = 0; this.state = 'release'; this.gestureT = 0; return; }
    this.state = kind; this.gestureT = 0; this.gestureLen = length;
  }

  valveClick(down: boolean) {
    this.click = (down ? 1 : 0.55) * (0.8 + this.rand() * 0.4);
    this.clickF = (down ? 780 : 1250) * (0.92 + this.rand() * 0.16); this.clickPhase = 0;
    this.clickDecay = Math.exp(-1 / (this.sr * (down ? 0.0045 : 0.0028)));
  }

  private begin(accent: number) {
    this.accent = accent; this.age = 0; this.state = 'on'; this.env = clamp(this.breath, 0.02, 1);
    this.effort = this.breathToEffort(this.env);
    for (let i = 0; i < 3; i++) this.depth[i] = this.valves[i];
    this.lipNow = this.lipSemis; this.slurDip = 0; this.valveDip = 0;
    this.take = this.pickTake(); this.takePos = 0;
    this.tongue = 0.5 + 0.5 * this.env + accent * 0.6;
    this.vibPhase = this.rand(); this.lifePos = this.rand() * this.bank.steady.frames;
  }

  private pickTake(): Take {
    const midi = this.concertPitch(); const T = this.bank.attack.takes;
    let best = 0, score = 1e9;
    for (let i = 0; i < T.length; i++) {
      const s = Math.abs(T[i].midi - midi) * 0.12 + Math.abs(T[i].effort - this.effort) * 1.6 + this.rand() * 0.5 + (i === this.lastTake ? 3 : 0);
      if (s < score) { score = s; best = i; }
    }
    this.lastTake = best; return T[best];
  }

  // --------------------------------------------------------------- helpers

  private rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return (this.seed >>> 0) / 4294967296; }
  private breathToEffort(b: number) { const e = this.inst.effort; return e[0] + (e[1] - e[0]) * Math.pow(b, 1.15) + this.accent * 0.12 * Math.exp(-this.age * 9); }

  private concertPitch(): number {
    const [a, b, c] = this.depth;
    const et = 2 * a + b + 3 * c, real = naturalDrop(a, b, c), assist = this.tone.assist;
    return 48 + this.inst.transposition + this.lipNow - (et * assist + real * (1 - assist));
  }

  private at(c: Curve, x: number) { const i = x | 0; return i >= RN - 1 ? c[RN - 1] - (x - RN + 1) * 0.6 : c[i] + (c[i + 1] - c[i]) * (x - i); }

  // --------------------------------------------------------------- control block

  private control() {
    const { bank, inst, tone } = this;
    const dt = BLOCK / this.sr, K = bank.harmonics;
    const active = this.state !== 'idle';
    this.age += dt;

    // breath: quick to follow, never zippy
    const target = this.breath;
    this.env += (target - this.env) * (1 - Math.exp(-dt / (target > this.env ? 0.014 : 0.022)));
    const eTarget = this.breathToEffort(this.env);
    this.effort += (eTarget - this.effort) * (1 - Math.exp(-dt / 0.01));

    // valves take about 18 ms to travel. In between, the tube leaks and the tone sags.
    let travel = 0, half = 0;
    for (let i = 0; i < 3; i++) {
      const d = this.valves[i] - this.depth[i], step = dt / 0.018;
      this.depth[i] += clamp(d, -step, step);
      const x = this.depth[i], leak = 4 * x * (1 - x);
      if (Math.abs(d) > 0.001) travel = Math.max(travel, leak);
      half = Math.max(half, Math.abs(d) < 0.001 ? leak : 0);
    }
    this.half += (half - this.half) * (1 - Math.exp(-dt / 0.012));
    this.valveDip += (travel - this.valveDip) * (1 - Math.exp(-dt / (travel > this.valveDip ? 0.002 : 0.009)));

    // lip: a slur to another harmonic squeezes the tone for a moment, more for a wider jump
    const jump = Math.abs(this.lipSemis - this.slurFrom);
    if (jump > 1.2) { this.slurDip = Math.min(1, Math.max(this.slurDip, 0.22 + jump * 0.05)); this.slurFrom = this.lipSemis; }
    else this.slurFrom += (this.lipSemis - this.slurFrom) * 0.2;
    this.slurDip *= Math.exp(-dt / 0.016);
    this.lipNow += (this.lipSemis - this.lipNow) * (1 - Math.exp(-dt / Math.max(0.002, tone.slur * 0.55)));

    let midi = this.concertPitch();
    this.bendNow += (this.bend - this.bendNow) * (1 - Math.exp(-dt / 0.009));
    let extraDb = 0, dark = 0, cents = this.bendNow;

    // vibrato: the recorded player swings about 6 Hz, and the tone swells with the pitch
    const depth = this.vibDepth;
    if (depth > 0) {
      this.vibDrift += ((this.rand() - 0.5) * 0.9 - this.vibDrift) * 0.02;
      this.vibPhase += dt * ((this.vibRate || inst.vibratoRate) * (1 + this.vibDrift * 0.25)); this.vibPhase -= Math.floor(this.vibPhase);
      const s = Math.sin(this.vibPhase * TAU);
      cents += s * depth; extraDb += s * depth * 0.035; dark -= s * depth * 0.012;
    }
    if (this.shake > 0) { this.shakePhase += dt * 6.6; this.shakePhase -= Math.floor(this.shakePhase); midi += this.shake * clamp(Math.sin(this.shakePhase * TAU) * 1.8 + 0.5, 0, 1); }
    if (inst.scoop && this.age < 0.25) cents -= inst.scoop * Math.exp(-this.age / 0.055);

    // recorded unsteadiness of a held note
    const st = bank.steady; const life = tone.life;
    this.lifePos += dt / st.hop; if (this.lifePos >= st.frames) this.lifePos -= st.frames;
    const lp = this.lifePos | 0, lf = this.lifePos - lp, lq = (lp + 1) % st.frames;
    let s0 = 0, best = 1e9; const loud = this.effort > 0.42 ? 1 : 0;
    for (let i = 0; i < st.takes.length; i++) { const t = st.takes[i]; const s = Math.abs(t.midi - midi) + (t.loud === loud ? 0 : 40); if (s < best) { best = s; s0 = i; } }
    const steady = st.takes[s0]; const sk = st.harmonics;
    const settle = clamp((this.age - 0.05) / 0.12, 0, 1) * life;
    cents += (steady.cents[lp] * (1 - lf) + steady.cents[lq] * lf) * st.scale * settle * 0.8;

    // recorded note start
    const at = bank.attack; const take = this.take;
    let ap = -1, af = 0;
    if (take && this.state === 'on') {
      this.takePos += (dt / at.hop) * inst.attack * tone.attack * (1 + this.accent * 0.3);
      if (this.takePos >= at.frames - 1) this.take = null;
      else { ap = this.takePos | 0; af = this.takePos - ap; cents += (take.cents[ap] * (1 - af) + take.cents[ap + 1] * af) * at.scale * 0.6; }
    }

    // endings
    let relDb = 0, relTilt = 0;
    if (this.state === 'choke') {
      this.chokeT += dt; relDb = -46 * (this.chokeT / 0.011); relTilt = -0.4 * (this.chokeT / 0.011);
      if (this.chokeT >= 0.011) this.begin(this.pendingAccent);
    } else if (this.state === 'release') {
      this.gestureT += dt; const x = this.gestureT / (0.075 * tone.release);
      relDb = -34 * x - 10 * x * x; relTilt = -0.55 * x; cents -= 14 * x;
      if (relDb < -96) this.state = 'idle';
    } else if (this.state === 'fall' || this.state === 'doit') {
      this.gestureT += dt; const x = this.gestureT / this.gestureLen;
      if (this.state === 'fall') {
        // the lip lets go: the pitch tumbles through the harmonics below
        const drop = 13 * Math.pow(x, 1.45); midi -= drop + 0.55 * Math.sin(drop * 2.1) * Math.min(1, drop / 2);
        relDb = -5 * x - 26 * x ** 3; relTilt = -0.3 * x;
      } else { midi += 7.5 * (1 - Math.exp(-2.6 * x)) + 0.25 * Math.sin(x * 40) * x; relDb = -3 * x - 30 * x ** 2.4; relTilt = -0.12 * x; }
      if (x > 0.95) relDb -= (x - 0.95) * 420;
      if (x >= 1.2) this.state = 'idle';
    }

    // slot physics: off the centre of the groove the horn resists and dulls
    this.midi = midi + cents / 100;
    const f = tone.a4 * 2 ** ((this.midi - 69) / 12);
    const disturb = Math.min(1, this.valveDip * 0.5 + this.slurDip);
    // small bends swell with the pitch, as a lip vibrato does; big ones fight the horn
    const bendAway = Math.min(2.2, Math.max(0, Math.abs(this.bendNow) - 55) / 100); extraDb += clamp(this.bendNow, -55, 55) * 0.032; dark -= clamp(this.bendNow, -55, 55) * 0.001;
    extraDb += -6.5 * disturb - 6.5 * this.half - 2 * bendAway; dark += 0.32 * disturb + 0.42 * this.half + 0.12 * bendAway;

    // roughness
    if (this.flutter > 0) {
      this.flutPhase += dt * (24 + this.vibDrift * 6); this.flutPhase -= Math.floor(this.flutPhase);
      const w = Math.pow(0.5 - 0.5 * Math.cos(this.flutPhase * TAU), 1.6); extraDb -= 15 * this.flutter * (1 - w); dark += 0.35 * this.flutter * (1 - w);
    }

    // level follows effort over about 28 dB: wide enough to phrase, narrow enough for a phone or a stage
    const e = clamp(this.effort, 0, 1.2);
    const levelDb = active ? -28 + 28 * Math.pow(clamp(this.env, 0, 1), 0.56) + this.accent * 3 * Math.exp(-this.age * 10) : -140;
    const speaks = this.env < 0.05 ? (this.env - 0.05) * 500 : 0; // below this only air comes out
    const master = levelDb + extraDb + relDb + speaks + inst.gain - 12.5;

    // read the effort table: two pitches, two layers
    const Z = bank.zones, L = bank.layers; let z = 0; while (z < Z.length - 2 && this.midi > Z[z + 1]) z++;
    const zf = clamp((this.midi - Z[z]) / (Z[z + 1] - Z[z]), 0, 1);
    const lx = clamp(e, 0, 1) * (L - 1), l = Math.min(L - 2, lx | 0); const lfrac = lx - l + Math.max(0, e - 1) * (L - 1);
    const a00 = (z * L + l) * K, a01 = a00 + K, a10 = a00 + L * K, a11 = a10 + K, ts = bank.tableScale;
    const T = this.table, H = this.horn, hb = inst.horn;
    const lf0 = Math.log2(f / F0) * RES, nyq = Math.min(17500, this.sr * 0.46);
    const ak = at.harmonics; const muteMix = clamp(e * 1.3, 0, 1); const wah = inst.mute === 'plunger'; const hasMute = inst.mute !== 'none' && !wah;
    let sum = 0;
    for (let k = 0; k < K; k++) {
      const fk = f * (k + 1);
      if (fk > nyq) { this.ampTo[k] = 0; this.row[k] = -140; continue; }
      let d = ((T[a00 + k] * (1 - lfrac) + T[a01 + k] * lfrac) * (1 - zf) + (T[a10 + k] * (1 - lfrac) + T[a11 + k] * lfrac) * zf) * ts;
      if (hb > 0) d += hb * (((H[a00 + k] * (1 - lfrac) + H[a01 + k] * lfrac) * (1 - zf) + (H[a10 + k] * (1 - lfrac) + H[a11 + k] * lfrac) * zf) * ts - d);
      const x = Math.max(0, lf0 + LOG2K[k] * RES);
      d += this.at(this.body, x);
      if (hasMute) d += this.at(this.muteSoft, x) * (1 - muteMix) + this.at(this.muteLoud, x) * muteMix;
      if (wah) d += this.at(this.wahShut, x) * (1 - this.plunger) + this.at(this.wahOpen, x) * this.plunger;
      if (tone.brightness) d += tone.brightness * 2.2 * (x / RES - 3.4);
      d -= dark * k * 2.1 + (relTilt < 0 ? -relTilt * k * 1.7 : 0);
      if (ap >= 0) { const q = Math.min(k, ak - 1); d += (take!.gain[ap * ak + q] * (1 - af) + take!.gain[(ap + 1) * ak + q] * af) * at.scale; }
      if (settle > 0) { const q = Math.min(k, sk - 1); d += (steady.amp[lp * sk + q] * (1 - lf) + steady.amp[lq * sk + q] * lf) * st.scale * settle; }
      this.row[k] = d;
      const v = lin(d + master); this.ampTo[k] = v; sum += v * v;
    }
    // breath noise: rises with effort, and shows most when the tone is disturbed or barely speaking
    const airy = inst.air * tone.air;
    const subtone = this.env > 0.004 && this.state === 'on' ? lin(-52 + 24 * Math.min(1, this.env / 0.045)) * Math.max(0, 1 - this.env / 0.1) : 0;
    this.noiseTo = active ? (lin(levelDb - 12.5 + relDb + inst.gain) * (1 + 2.5 * disturb + 1.8 * this.half) + subtone * 6) * airy * 1.25 : 0;
    this.noiseMix = clamp(e * 1.2, 0, 1);

    this.status.level = Math.sqrt(sum); this.status.sounding = active && this.status.level > 0.0006; this.status.effort = e; this.status.midi = this.midi; this.status.disturbed = disturb;
    return f / this.sr;
  }

  // --------------------------------------------------------------- audio

  render(out: Float32Array) {
    const K = this.bank.harmonics, n = out.length; let i = 0;
    out.fill(0);
    while (i < n) {
      const m = Math.min(BLOCK, n - i);
      if (this.state === 'idle' && this.status.level < 1e-6 && this.noiseGain < 1e-7) {
        // keep valves and lips moving silently so the next note starts from the right place
        for (let v = 0; v < 3; v++) this.depth[v] = this.valves[v];
        this.lipNow = this.lipSemis; this.slurFrom = this.lipSemis; this.status.sounding = false; this.status.level = 0; this.env = 0;
        this.status.midi = this.concertPitch(); this.valveDip = 0; this.half = 0;
      } else {
        const inc1 = this.control(), inc0 = this.inc || inc1, dinc = (inc1 - inc0) / m, p0 = this.phase, ph = this.bank.phase;
        for (let k = 0; k < K; k++) {
          let a = this.amp[k]; const b = this.ampTo[k];
          if (a < 1e-7 && b < 1e-7) { this.amp[k] = b; continue; }
          const da = (b - a) / m, h = k + 1;
          let p = p0 * h + ph[k] / TAU + 0.25; p -= Math.floor(p);
          let inc = inc0 * h; const di = dinc * h;
          for (let j = i; j < i + m; j++) {
            const x = p * SIN_N, q = x | 0; const s = SIN[q];
            out[j] += (s + (SIN[q + 1] - s) * (x - q)) * a;
            a += da; p += inc; if (p >= 1) p -= 1; inc += di;
          }
          this.amp[k] = b;
        }
        // breath, gated by the lips opening once per cycle
        const [n0, n1] = this.bank.breath, mask = n0.length - 1; let g = this.noiseGain; const dg = (this.noiseTo - g) / m; let p = p0, inc = inc0;
        for (let j = i; j < i + m; j++) {
          const q = this.noisePos++ & mask; const w = n0[q] * (1 - this.noiseMix) + n1[q] * this.noiseMix; const x = (p * SIN_N) | 0;
          out[j] += w * g * (0.75 + 0.45 * SIN[x & (SIN_N - 1)]);
          g += dg; p += inc; if (p >= 1) p -= 1; inc += dinc;
        }
        this.noiseGain = this.noiseTo; this.phase = p; this.inc = inc1;
      }
      // tongue: a few milliseconds of high-passed air
      if (this.tongue > 0.002) {
        const dec = Math.exp(-1 / (this.sr * 0.0035)); const lv = 0.011 * this.tone.air * (0.4 + this.env);
        for (let j = i; j < i + m; j++) { const w = this.rand() * 2 - 1; this.tongueLp += (w - this.tongueLp) * 0.55; const hp = this.tongueLp - this.tongueHp; this.tongueHp += hp * 0.2; out[j] += hp * this.tongue * lv; this.tongue *= dec; }
      }
      if (this.click > 0.002) {
        const lv = 0.0085 * this.tone.valveNoise, w = this.clickF / this.sr;
        for (let j = i; j < i + m; j++) {
          this.clickPhase += w; const c = this.clickPhase; const s = SIN[((c - Math.floor(c)) * SIN_N) | 0] + 0.6 * SIN[((c * 2.76 - Math.floor(c * 2.76)) * SIN_N) | 0];
          out[j] += (s + (this.rand() - 0.5) * 1.4) * this.click * lv; this.click *= this.clickDecay;
        }
      }
      i += m;
    }
    if (this.growl > 0) { // sung note under the played one
      const g = this.growl * 0.55;
      for (let j = 0; j < n; j++) { const t = (this.growlPhase += (this.inc * 0.6674)); if (t > 1) this.growlPhase -= 1; out[j] *= 1 - g + g * (1 + SIN[(this.growlPhase * SIN_N) | 0]); }
    }
    for (let j = 0; j < n; j++) { const x = out[j]; const y = x - this.dcX + 0.9975 * this.dcY; this.dcX = x; this.dcY = y; out[j] = y; }
  }
  private growlPhase = 0;

  get instrument() { return this.inst; }

  /** Written note the horn is set to right now, for displays. */
  get writtenMidi() { return this.status.midi - this.inst.transposition; }
}

const LOG2K = Float32Array.from({ length: 128 }, (_, k) => Math.log2(k + 1));
