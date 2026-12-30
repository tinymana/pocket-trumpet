/**
 * The shared clock. Asks each musician for the next bar just before it starts, so they all
 * react to the same moment, then hands every note to the audio clock with exact timing.
 */
import { engine } from '../audio/engine';
import { isDominant, type Bar, type Chord } from '../music/chords';
import { Bassist } from './bass';
import { Drummer } from './drums';
import { Pianist } from './piano';
import { loadPack, Sampler, type Playing } from './sampler';
import { styleById, type BassSound, type KeysSound, type Kit, type Style } from './styles';
import { makeRng, type BarContext, type Hit, type Part, type Rng } from './types';

export type Meter = '2/4' | '3/4' | '4/4' | '5/4' | '6/8' | '7/4' | '12/8';
export const METERS: { id: Meter; beats: number; compound: boolean }[] = [
  { id: '2/4', beats: 2, compound: false }, { id: '3/4', beats: 3, compound: false }, { id: '4/4', beats: 4, compound: false }, { id: '5/4', beats: 5, compound: false },
  { id: '7/4', beats: 7, compound: false }, { id: '6/8', beats: 2, compound: true }, { id: '12/8', beats: 4, compound: true },
];

export interface BandSettings {
  styleId: string; bars: Bar[]; bpm: number; meter: Meter; swing: number; energy: number; complexity: number;
  /** 0 easy, 1 normal, 2 hard */
  difficulty: number; choruses: number; countIn: number;
  keys: KeysSound; bass: BassSound; kit: Kit; listen: boolean;
  level: Record<Part, number>; mute: Record<Part, boolean>; solo: Record<Part, boolean>; click: boolean;
}

export interface Where { state: 'stopped' | 'count' | 'playing' | 'ending'; bar: number; beat: number; beats: number; chorus: number; chord: Chord | null; next: Chord | null; count: number }
interface Slot { at: number; spb: number; bar: number; chorus: number; beats: number; chords: Bar; next: Bar; kind: Where['state'] }

const PAN: Record<Part, number> = { piano: -0.28, bass: 0.04, drums: 0.12 };
/** Set by measuring each player's loudness in every style, so the default mix sits under the horn. */
const TRIM: Record<Part, number> = { piano: 0.74, bass: 0.72, drums: 1.05 };

export function swingTime(t: number, swing: number, unit: 8 | 16): number {
  const s = swing / 100, b = Math.floor(t + 1e-6), f = t - b; const w = (x: number) => (x < 0.5 ? x * 2 * s : s + (x - 0.5) * 2 * (1 - s));
  if (unit === 8) return b + w(f); const h = f >= 0.5 - 1e-6 ? 0.5 : 0; return b + h + w((f - h) * 2) / 2;
}

export function makeBand(style: Style) { return { piano: new Pianist(style), bass: new Bassist(style), drums: new Drummer(style) }; }

/** Pure bar generation, shared by the live band and the tests. */
export function barHits(band: ReturnType<typeof makeBand>, c: BarContext): Hit[] { return [...band.drums.play(c), ...band.bass.play(c), ...band.piano.play(c)]; }

export class Conductor {
  settings!: BandSettings;
  private style!: Style; private band!: ReturnType<typeof makeBand>; private rng: Rng = makeRng(1);
  private samplers: Partial<Record<Part | 'perc', Sampler>> = {}; private gains: Partial<Record<Part, GainNode>> = {}; private tone: Partial<Record<Part, BiquadFilterNode>> = {};
  private loaded = ''; private timer = 0; private nextAt = 0; private index = 0; private countLeft = 0; private slots: Slot[] = []; private running = false; private ended = false;
  private lastBass: Playing | null = null; private openHat: Playing | null = null; private resolved: Bar[] = [];
  private onsets: number[] = []; private loud = 0.5; private lastHeard = -1;
  private listeners = new Set<() => void>();
  /** Audio time of the first count-in beat. */
  startedAt = 0;
  /** True while a lesson, not the jam screen, is using the band. */
  guest = false;
  get playing() { return this.running; }
  subscribe(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private tell() { this.listeners.forEach((f) => f()); }

  /** Called on every note the soloist starts. */
  hear(breath: number) { if (!this.running) return; const t = engine.ctx.currentTime; this.onsets.push(t); this.loud += (breath - this.loud) * 0.25; this.lastHeard = t; }
  private stillSounding = () => engine.meters.voice.sounding;

  async prepare(s: BandSettings, base: string) {
    const c = engine.ctx; const names = { piano: s.keys, bass: s.bass, drums: s.kit }; const key = JSON.stringify(names);
    if (this.loaded !== key) {
      const [p, b, d, x] = await Promise.all([loadPack(c, base, names.piano), loadPack(c, base, names.bass), loadPack(c, base, names.drums), loadPack(c, base, 'percussion')]);
      for (const part of ['piano', 'bass', 'drums'] as Part[]) if (!this.gains[part]) {
        const g = c.createGain(), pan = c.createStereoPanner(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; pan.pan.value = PAN[part]; f.connect(g).connect(pan).connect(engine.bandBus); this.gains[part] = g; this.tone[part] = f;
      }
      this.samplers = { piano: new Sampler(c, this.tone.piano!, p.items), bass: new Sampler(c, this.tone.bass!, b.items), drums: new Sampler(c, this.tone.drums!, d.items), perc: new Sampler(c, this.tone.drums!, x.items) };
      this.loaded = key;
    }
    this.apply(s);
  }

  /** Mixer moves are instant. Musical changes take effect at the next bar. */
  apply(s: BandSettings) {
    const was = this.settings; this.settings = s; const style = styleById(s.styleId);
    if (!this.style || this.style.id !== style.id) { this.style = style; this.band = makeBand(style); }
    if (!was || was.bars !== s.bars || was.difficulty !== s.difficulty) this.resolved = s.bars;
    const anySolo = s.solo.piano || s.solo.bass || s.solo.drums;
    for (const p of ['piano', 'bass', 'drums'] as Part[]) {
      const on = !s.mute[p] && (!anySolo || s.solo[p]); this.gains[p]?.gain.setTargetAtTime(on ? s.level[p] ** 1.6 * TRIM[p] * 1.5 * (style.lofi ? 1.45 : 1) * (p === 'drums' && style.time !== 'groove' && style.time !== 'shuffle' ? 1.55 : 1) : 0, engine.ctx.currentTime, 0.02);
      this.tone[p]?.frequency.setTargetAtTime(style.lofi ? (p === 'drums' ? 5200 : p === 'piano' ? 2600 : 1600) : p === 'bass' ? 5200 : 18000, engine.ctx.currentTime, 0.05);
    }
  }

  start() {
    this.stop(true); const s = this.settings; const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0; this.rng = makeRng(seed); this.band = makeBand(this.style);
    this.index = 0; this.countLeft = s.countIn; this.slots = []; this.running = true; this.ended = false; this.onsets = []; this.loud = 0.5; this.lastHeard = -1;
    this.nextAt = this.startedAt = engine.ctx.currentTime + 0.12; this.tick(); this.timer = window.setInterval(() => this.tick(), 30); this.tell();
  }

  stop(silent = false) {
    if (this.timer) clearInterval(this.timer); this.timer = 0; const was = this.running; this.running = false; this.slots = [];
    if (was) { const t = engine.ctx.currentTime; for (const p of Object.values(this.samplers)) p?.hush(t); }
    if (!silent) this.tell();
  }

  private tick() {
    const now = engine.ctx.currentTime; const ahead = document.hidden ? 1.5 : 0.24;
    while (this.running && !this.ended && this.nextAt - now < ahead) this.oneBar();
    const last = this.slots[this.slots.length - 1];
    if (this.ended && last && now > last.at + last.spb * last.beats) this.stop();
    if (this.slots.length > 6) this.slots.splice(0, this.slots.length - 6);
  }

  private meter() { return METERS.find((m) => m.id === this.settings.meter)!; }

  private oneBar() {
    const s = this.settings, m = this.meter(), at = this.nextAt, spb = 60 / s.bpm, beats = m.beats; const n = this.resolved.length;
    const push = (kind: Where['state'], bar: number, chorus: number, chords: Bar, next: Bar) => this.slots.push({ at, spb, bar, chorus, beats, chords, next, kind });
    this.nextAt = at + beats * spb;
    if (this.countLeft > 0) {
      const left = this.countLeft--; push('count', 0, 0, this.resolved[0], this.resolved[0]);
      for (let b = 0; b < beats; b++) if (left === 1 || b % 2 === 0 || beats === 3) this.samplers.drums?.play('rim', undefined, b === 0 ? 0.9 : 0.6, at + b * spb);
      return;
    }
    const form = this.index % n, chorus = Math.floor(this.index / n); const total = s.choruses;
    if (total > 0 && chorus >= total) { this.finale(at, spb); push('ending', 0, chorus - 1, [this.home()], [this.home()]); return; }
    if (form === 0 && this.index > 0) this.resolved = this.reharmonise(chorus);
    const lastChorus = total > 0 && chorus === total - 1; const now = engine.ctx.currentTime;
    this.onsets = this.onsets.filter((t) => now - t < 4); const rate = this.onsets.length / 4; const resting = this.stillSounding() ? 0 : this.lastHeard < 0 ? 4 : (now - this.lastHeard) / spb;
    const arc = 0.05 * Math.min(4, chorus) + (lastChorus ? 0.08 : 0) - (this.index < 4 ? 0.06 : 0);
    const react = s.listen && this.lastHeard >= 0 ? (this.loud - 0.55) * 0.5 : 0;
    const cap = s.difficulty === 0 ? 0.35 : 1;
    const ctx: BarContext = {
      bar: this.resolved[form], next: this.resolved[(form + 1) % n], index: this.index, form, chorus, lastChorus, beats, bpm: s.bpm,
      phraseEnd: (form + 1) % 4 === 0, sectionEnd: form === n - 1 || (n > 8 && (form + 1) % 8 === 0), topOfForm: form === 0,
      energy: Math.max(0.12, Math.min(1, s.energy + arc + react)), complexity: Math.min(cap, s.complexity + (s.difficulty === 2 ? 0.15 : 0)), soloist: s.listen ? Math.min(1, rate / 5) : 0.4, resting: s.listen ? resting : 0, rng: this.rng,
    };
    push('playing', form, chorus, ctx.bar, ctx.next);
    const swing = m.compound ? 66.7 : s.swing > 58 ? 50 + (s.swing - 50) * Math.min(1, Math.max(0.55, 1.5 - s.bpm / 420)) : s.swing; const unit = m.compound ? 8 : this.style.unit;
    for (const h of barHits(this.band, ctx)) this.schedule(h, at, spb, swing, unit);
    if (s.click) for (let b = 0; b < beats; b++) click(at + b * spb, b === 0);
    this.index++;
  }

  private schedule(h: Hit, at: number, spb: number, swing: number, unit: 8 | 16) {
    const pos = h.raw ? h.t : swingTime(h.t, swing, unit); const lay = this.style.lay; const ms = h.part === 'drums' && (h.k === 'snare' || h.k === 'rim') && this.style.time === 'groove' ? lay.snare : lay[h.part];
    const human = (this.rng() + this.rng() - 1) * (h.part === 'drums' ? 0.004 : 0.006); const t = Math.max(engine.ctx.currentTime, at + pos * spb + ms / 1000 + human + (h.push ?? 0)); const S = this.samplers;
    if (h.part === 'drums') {
      if (h.k.startsWith('perc:')) { S.perc?.play(h.k.slice(5), undefined, h.v, t); return; }
      const d = S.drums!; let k = h.k; if (!d.has(k)) k = k === 'bell' ? 'ride' : k === 'openhat' ? 'hat' : k; if (!d.has(k)) return;
      if ((k === 'hat' || k === 'foot') && this.openHat) { d.damp(this.openHat, t, 0.05); this.openHat = null; }
      const p = d.play(k, undefined, h.v, t, k === 'stir' ? h.d * spb : 0, 0.25); if (k === 'openhat') this.openHat = p; return;
    }
    const end = (h.raw ? h.t + h.d : swingTime(h.t + h.d, swing, unit)) - pos;
    if (h.part === 'bass') { if (this.lastBass) S.bass!.damp(this.lastBass, t, 0.035); this.lastBass = S.bass!.play('note', h.m!, h.v, t, Math.max(0.05, end * spb), 0.09); return; }
    S.piano!.play('note', h.m!, h.v, t, Math.max(0.08, end * spb), this.settings.keys === 'grand' ? 0.16 : 0.1);
  }

  private home(): Chord { const c = this.settings.bars[this.settings.bars.length - 1][0]; const first = this.settings.bars[0][0]; const k = c.root === first.root ? c : first; return { root: k.root, quality: k.quality === '7' && this.style.comp !== 'shuffle' ? '6' : k.quality }; }

  private finale(at: number, spb: number) {
    const ch = this.home(), S = this.samplers; const hold = Math.min(4, spb * 4); this.ended = true;
    for (const [k, v] of [['crash', 0.75], ['kick', 0.85]] as const) S.drums?.play(k, undefined, v, at); if (this.lastBass) S.bass?.damp(this.lastBass, at, 0.04);
    S.bass?.play('note', 28 + ((ch.root - 28 + 120) % 12), 0.9, at, hold, 0.5); this.band.piano.voice(ch, { complexity: Math.min(0.8, this.settings.complexity) }).forEach((m, i) => S.piano?.play('note', m, 0.72, at + i * 0.018, hold, 0.8));
    this.nextAt = at + hold + 1;
  }

  /** On hard, later choruses swap some dominants for their tritone partner. */
  private reharmonise(chorus: number): Bar[] {
    if (this.settings.difficulty < 2 || chorus < 1) return this.settings.bars; const r = this.rng;
    return this.settings.bars.map((b, i, all) => b.map((c, j) => { const next = b[j + 1] ?? all[(i + 1) % all.length][0]; return isDominant(c.quality) && (c.root + 5) % 12 === next.root && r() < 0.3 ? { root: (c.root + 6) % 12, quality: '7#11' as const } : c; }));
  }

  /** Where the music is right now, corrected for the time sound takes to leave the device. */
  where(): Where {
    const off: Where = { state: 'stopped', bar: 0, beat: 0, beats: this.settings ? this.meter().beats : 4, chorus: 0, chord: null, next: null, count: 0 }; if (!this.running) return off;
    const now = engine.ctx.currentTime - ((engine.ctx as any).outputLatency || 0); let s: Slot | undefined; for (const q of this.slots) if (q.at <= now) s = q; if (!s) return { ...off, state: 'count' };
    const beat = Math.min(s.beats - 0.001, (now - s.at) / s.spb); const i = Math.min(s.chords.length - 1, Math.floor((beat / s.beats) * s.chords.length)); let left = 0; if (s.kind === 'count') for (const q of this.slots) if (q.kind === 'count' && q.at > s.at) left++;
    return { state: s.kind, bar: s.bar, beat, beats: s.beats, chorus: s.chorus, chord: s.chords[i], next: s.chords[i + 1] ?? s.next[0], count: left };
  }
  get chart() { return this.resolved; }
}

let ticks: AudioBuffer[] | null = null;
/** A dry woodblock-like click on its own bus. */
export function click(at: number, strong: boolean) {
  const c = engine.ctx;
  ticks ??= [1650, 1100].map((f) => { const b = c.createBuffer(1, Math.ceil(c.sampleRate * 0.05), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; d[i] = (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.71 * t)) * Math.exp(-t * 130) * 0.5; } return b; });
  const s = c.createBufferSource(); s.buffer = ticks[strong ? 0 : 1]; s.connect(engine.clickBus); s.start(at);
}

export const conductor = new Conductor();
