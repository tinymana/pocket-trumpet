/** The tape machine: plays a session's tracks and records new ones on the same clock. */
import { engine, type Engine } from '../audio/engine';
import { click, conductor } from '../band/conductor';
import { startBand } from '../band/session';
import { player } from '../trumpet/player';
import type { TakeBreath, TakeNote } from './files';
import { peaksOf, sessions, uid, type Session, type Track } from './session';

const cache = new Map<string, AudioBuffer>();
export async function bufferOf(t: Track): Promise<AudioBuffer> {
  let b = cache.get(t.id);
  if (!b) { const ch = await sessions.loadAudio(t.id); b = engine.ctx.createBuffer(ch.length, Math.max(1, ch[0].length), t.rate); ch.forEach((c, i) => b!.copyToChannel(c as Float32Array<ArrayBuffer>, i)); cache.set(t.id, b); }
  return b;
}
export const forget = (id: string) => cache.delete(id);
export const lengthOf = (s: Session) => s.tracks.reduce((m, t) => Math.max(m, t.offset + t.frames / t.rate), 0);
export const audible = (s: Session, t: Track) => !t.mute && (!s.tracks.some((q) => q.solo) || t.solo);

interface Live { src: AudioBufferSourceNode; g: GainNode; p: StereoPannerNode; v: GainNode; id: string }
let playing: { nodes: Live[]; from: number; at: number; timer: number } | null = null;
const subs = new Set<() => void>(); const tell = () => subs.forEach((f) => f());

export const deck = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  get playing() { return !!playing; },
  get position() { return playing ? Math.max(0, engine.ctx.currentTime - playing.at - ((engine.ctx as any).outputLatency || 0)) + playing.from : 0; },
  /** Starts every track together at an exact time. Tracks keep the offset they were recorded with. */
  async play(s: Session, from = 0, at?: number) {
    deck.stop(); const bufs = await Promise.all(s.tracks.map(bufferOf)); const c = engine.ctx, T = at ?? c.currentTime + 0.06;
    const nodes = s.tracks.map((t, i) => {
      const src = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), v = c.createGain(); src.buffer = bufs[i]; g.gain.value = audible(s, t) ? t.gain : 0; p.pan.value = t.pan; v.gain.value = t.kind === 'trumpet' ? t.verb * 0.6 : 0;
      src.connect(g).connect(p).connect(engine.takeBus); p.connect(v).connect(engine.verbIn);
      const start = t.offset - from; if (start >= 0) src.start(T + start); else if (-start < bufs[i].duration) src.start(T, -start); return { src, g, p, v, id: t.id };
    });
    playing = { nodes, from, at: T, timer: at ? 0 : window.setTimeout(() => deck.stop(), Math.max(0, lengthOf(s) - from + 0.3) * 1000) }; tell();
  },
  mix(s: Session) {
    if (!playing) return; const now = engine.ctx.currentTime;
    for (const n of playing.nodes) { const t = s.tracks.find((q) => q.id === n.id); if (t) { n.g.gain.setTargetAtTime(audible(s, t) ? t.gain : 0, now, 0.02); n.p.pan.setTargetAtTime(t.pan, now, 0.02); n.v.gain.setTargetAtTime(t.kind === 'trumpet' ? t.verb * 0.6 : 0, now, 0.02); } }
  },
  stop() { if (!playing) return; clearTimeout(playing.timer); for (const n of playing.nodes) { try { n.src.stop(); } catch { /* not started */ } n.p.disconnect(); n.v.disconnect(); } playing = null; tell(); },
};

export interface RecordOptions { band: boolean; click: boolean; countIn: boolean }
interface Tap { node: AudioWorkletNode; what: Parameters<Engine['tap']>[0]; parts: Float32Array[][]; at: number; done: Promise<void> }

function arm(what: Tap['what'], channels: 1 | 2): Tap {
  const node = engine.tap(what, channels); const t: Tap = { node, what, parts: [], at: 0, done: Promise.resolve() };
  t.done = new Promise((res) => { node.port.onmessage = (e) => { if (e.data.pcm) t.parts.push(e.data.pcm); else if (e.data.end) res(); else if (e.data.at !== undefined) t.at = e.data.at; }; });
  return t;
}
const join = (parts: Float32Array[][], ch: number) => Array.from({ length: ch }, (_, c) => { const o = new Float32Array(parts.reduce((n, p) => n + p[c].length, 0)); let i = 0; for (const p of parts) { o.set(p[c], i); i += p[c].length; } return o; });

export class Recording {
  /** The session's time 0 on the audio clock. Everything recorded or played refers to it. */
  zero = 0;
  private taps: Tap[] = []; private notes: TakeNote[] = []; private breath: TakeBreath[] = []; private offs: (() => void)[] = []; private timer = 0; private openNote: TakeNote | null = null;
  constructor(public session: Session, public options: RecordOptions) {}

  async begin() {
    const c = engine.ctx, s = this.session, o = this.options, spb = 60 / s.bpm, layered = s.tracks.length > 0;
    await Promise.all(s.tracks.map(bufferOf));
    if (o.band && !layered) { conductor.guest = false; await startBand(); this.zero = conductor.startedAt; }
    else {
      this.zero = c.currentTime + 0.15 + (o.click && o.countIn ? 4 * spb : 0); if (layered) await deck.play(s, 0, this.zero);
      if (o.click) { let n = o.countIn ? -4 : 0; this.timer = window.setInterval(() => { while (this.zero + n * spb < c.currentTime + 0.2) { if (this.zero + n * spb > c.currentTime) click(this.zero + n * spb, ((n % 4) + 4) % 4 === 0); n++; } }, 40); }
    }
    this.taps.push(arm('trumpet', 1)); if (o.band && !layered) this.taps.push(arm('band', 2)); for (const t of this.taps) t.node.port.postMessage('start');
    this.offs.push(player.onNote((e) => {
      const t = e.at - this.zero;
      if (e.type === 'on') { this.openNote = { t, d: 0.1, m: e.written + player.instrument.transposition, v: e.velocity }; this.notes.push(this.openNote); } else if (this.openNote) { this.openNote.d = Math.max(0.03, t - this.openNote.t); this.openNote = null; }
    }));
    let last = 0; this.offs.push(player.onControl((e) => { if (e.at - last > 0.02) { last = e.at; this.breath.push({ t: e.at - this.zero, b: e.breath }); } }));
  }
  get time() { return engine.ctx.currentTime - this.zero; }

  async end(): Promise<Session> {
    clearInterval(this.timer); this.offs.forEach((f) => f()); player.stop(); if (this.openNote) this.openNote.d = Math.max(0.03, this.time - this.openNote.t);
    // let the last note ring out before the tape stops
    await new Promise((r) => setTimeout(r, 220)); for (const t of this.taps) t.node.port.postMessage('stop');
    await Promise.all(this.taps.map((t) => Promise.race([t.done, new Promise<void>((r) => setTimeout(r, 800))])));
    const wasBand = this.taps.some((t) => t.what === 'band'); if (conductor.playing) conductor.stop(); deck.stop();
    const c = engine.ctx, s = this.session, lag = (c as any).outputLatency || 0; const tracks: Track[] = []; const nth = s.tracks.filter((t) => t.kind === 'trumpet').length + 1;
    for (const t of this.taps) {
      engine.untap(t.what, t.node); const isBand = t.what === 'band'; let ch = join(t.parts, isBand ? 2 : 1); if (!ch[0]?.length) continue;
      // A player follows what they hear, which is one output delay late. Slide the take back so it lines up.
      const shift = !isBand && (s.tracks.length > 0 || wasBand || this.options.click) ? lag : 0; let offset = t.at - this.zero - shift;
      if (offset < 0) { const cut = Math.min(ch[0].length - 1, Math.round(-offset * c.sampleRate)); ch = ch.map((x) => x.slice(cut)); offset = 0; }
      const id = uid(); await sessions.saveAudio(id, ch);
      tracks.push({ id, name: isBand ? 'Band' : `Trumpet ${nth}`, kind: isBand ? 'band' : 'trumpet', channels: isBand ? 2 : 1, rate: c.sampleRate, frames: ch[0].length, offset, gain: 1, pan: 0, mute: false, solo: false, verb: isBand ? 0 : 0.3, peaks: peaksOf(ch), notes: isBand ? [] : this.notes.filter((n) => n.t - shift >= -0.05).map((n) => ({ ...n, t: Math.max(0, n.t - shift) })), breath: isBand ? [] : this.breath.filter((b) => b.t >= shift).map((b) => ({ t: b.t - shift, b: b.b })) });
    }
    const next = { ...s, tracks: [...s.tracks, ...tracks] }; await sessions.save(next); return next;
  }
}

/** Renders the session to stereo, faster than real time, with the loudest peak just under full scale. */
export async function mixdown(s: Session, only?: string): Promise<{ ch: Float32Array[]; rate: number }> {
  const list = s.tracks.filter((t) => (only ? t.id === only : audible(s, t))); if (!list.length) throw new Error('Every track is muted. Unmute one to export.');
  const rate = list[0].rate, len = Math.ceil((lengthOf(s) + (only ? 0 : 1.8)) * rate); const c = new OfflineAudioContext(2, len, rate); const bufs = await Promise.all(list.map(bufferOf));
  const verb = c.createConvolver(); verb.buffer = engine.impulseFor('hall'); verb.connect(c.destination);
  list.forEach((t, i) => {
    const src = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); src.buffer = bufs[i]; g.gain.value = only ? 1 : t.gain; p.pan.value = only ? 0 : t.pan; src.connect(g).connect(p).connect(c.destination);
    if (!only && t.kind === 'trumpet' && t.verb > 0) { const v = c.createGain(); v.gain.value = t.verb * 0.6; p.connect(v).connect(verb); } src.start(t.offset);
  });
  const out = await c.startRendering(); const ch = [out.getChannelData(0), out.getChannelData(1)]; let pk = 0; for (const x of ch) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > pk) pk = a; }
  const g = pk > 0 ? 0.944 / pk : 1; for (const x of ch) for (let i = 0; i < x.length; i++) x[i] *= g; return { ch, rate };
}
