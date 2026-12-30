/**
 * Owns the audio graph. One instance for the life of the app, outside React.
 *
 *  trumpet voice (worklet) ─ pan ─┬─ dry ───────────────┐
 *                                 ├─ reverb ─ return ────┤
 *                                 └─ delay ── return ────┼─ master ─ limiter (worklet) ─ out
 *  band ─ band bus ─ reverb send ────────────────────────┘
 *
 * The trumpet's own path has no look-ahead nodes before the limiter, so what a finger
 * does is heard after the device's output delay plus about 1.5 ms.
 */
import type { Instrument } from '../trumpet/instruments';
import type { EqBand } from './dsp';
import type { Ending, VoiceMessage, VoiceReport } from './protocol';
import type { Tone } from './voice';
import workletUrl from './trumpet.worklet.ts?worker&url';

export type Space = 'dry' | 'room' | 'club' | 'hall';

export interface FxSettings {
  space: Space; reverb: number; // 0..1
  delay: number; delayTime: number; feedback: number; delaySync: boolean;
  eq: EqBand[]; comp: number; drive: number; pan: number; volume: number;
}

export interface Meters { voice: VoiceReport; out: number; limited: number }

const SPACES: Record<Exclude<Space, 'dry'>, { t60: number; pre: number; bright: number; early: number[]; width: number }> = {
  room: { t60: 0.55, pre: 0.006, bright: 5200, early: [7, 11, 17, 23, 29], width: 0.6 },
  club: { t60: 1.05, pre: 0.012, bright: 3600, early: [9, 14, 21, 27, 38, 46], width: 0.8 },
  hall: { t60: 2.5, pre: 0.028, bright: 4400, early: [19, 28, 37, 49, 61, 77], width: 1 },
};

export class Engine {
  ctx!: AudioContext;
  private voice!: AudioWorkletNode; private pan!: StereoPannerNode; private dry!: GainNode;
  private verb!: ConvolverNode; private verbSend!: GainNode; private verbReturn!: GainNode;
  private delay!: DelayNode; private delaySend!: GainNode; private fb!: GainNode; private delayTone!: BiquadFilterNode;
  private trumpetVol!: GainNode; private master!: GainNode; private limiter!: AudioWorkletNode;
  /** Everything the band, metronome and drones play into. */
  bandBus!: GainNode; bandVerb!: GainNode; clickBus!: GainNode; takeBus!: GainNode;
  readonly meters: Meters = { voice: { sounding: false, level: 0, peak: 0, effort: 0, midi: 58, reduction: 0 }, out: 0, limited: 1 };
  private starting: Promise<void> | null = null; private bankBuffer: ArrayBuffer | null = null;
  private spaces = new Map<Space, AudioBuffer>(); private space: Space | null = null;
  ready = false;
  onstate: (() => void) | null = null; onfail: ((message: string) => void) | null = null;

  /** Downloads the sound bank ahead of the first tap. */
  async preload(base: string) {
    if (!this.bankBuffer) {
      const r = await fetch(base + 'sound/trumpet.ptbank');
      if (!r.ok) throw new Error('The trumpet sound could not be loaded. Check your connection and reload.');
      this.bankBuffer = await r.arrayBuffer();
    }
  }

  /** Must be called from a tap or key press the first time: browsers keep audio off until then. */
  start(base: string, instrument: Instrument): Promise<void> {
    if (this.starting) { if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume(); return this.starting; }
    // iPhone: play through the speaker even with the ring switch on silent.
    const session = (navigator as any).audioSession; if (session) try { session.type = 'playback'; } catch { /* older Safari */ }
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    void this.ctx.resume();
    this.starting = this.build(base, instrument).catch((e) => { this.starting = null; void this.ctx.close(); throw e; });
    return this.starting;
  }

  private async build(base: string, instrument: Instrument) {
    const c = this.ctx;
    await Promise.all([this.preload(base), c.audioWorklet.addModule(workletUrl)]);
    this.voice = new AudioWorkletNode(c, 'pt-trumpet', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1], processorOptions: { bank: this.bankBuffer!.slice(0), instrument } });
    // The first report proves the audio thread is alive. Without this check a failure there would be silent.
    const alive = new Promise<void>((res, rej) => {
      this.voice.port.onmessage = (e) => { res(); Object.assign(this.meters.voice, e.data); };
      this.voice.onprocessorerror = () => { const err = new Error('The sound engine stopped. Reload the page to start it again.'); rej(err); this.onfail?.(err.message); };
      setTimeout(() => (c.state === 'running' ? rej(new Error('The sound engine did not start. Reload the page and try again.')) : res()), 4000);
    });
    this.limiter = new AudioWorkletNode(c, 'pt-limiter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    this.limiter.port.onmessage = (e) => { this.meters.out = Math.max(e.data[0], this.meters.out * 0.82); this.meters.limited = e.data[1]; };
    this.trumpetVol = c.createGain(); this.pan = c.createStereoPanner(); this.dry = c.createGain(); this.master = c.createGain();
    this.verb = c.createConvolver(); this.verbSend = c.createGain(); this.verbReturn = c.createGain(); this.verbSend.gain.value = 0;
    this.delay = c.createDelay(2); this.delaySend = c.createGain(); this.delaySend.gain.value = 0; this.fb = c.createGain(); this.fb.gain.value = 0.3;
    this.delayTone = c.createBiquadFilter(); this.delayTone.type = 'lowpass'; this.delayTone.frequency.value = 2600;
    this.bandBus = c.createGain(); this.bandVerb = c.createGain(); this.bandVerb.gain.value = 0.16; this.clickBus = c.createGain();
    this.voice.connect(this.trumpetVol).connect(this.pan);
    this.voice.connect(this.master, 1); // the valve thump goes straight out
    this.pan.connect(this.dry).connect(this.master);
    this.pan.connect(this.verbSend).connect(this.verb); this.verb.connect(this.verbReturn).connect(this.master);
    this.pan.connect(this.delaySend).connect(this.delay).connect(this.delayTone); this.delayTone.connect(this.fb).connect(this.delay); this.delayTone.connect(this.master); this.delayTone.connect(this.verbSend);
    this.bandBus.connect(this.master); this.bandBus.connect(this.bandVerb).connect(this.verb);
    this.takeBus = c.createGain(); this.takeBus.connect(this.master); this.clickBus.connect(this.master);
    this.master.connect(this.limiter).connect(c.destination);
    c.onstatechange = () => this.onstate?.();
    await alive; this.ready = true;
  }

  // ----------------------------------------------------------------- playing

  post(m: VoiceMessage) { if (this.ready) this.voice.port.postMessage(m); }
  control(breath: number, lip: number, v: [number, number, number], vib: number, bend: number) { this.post({ t: 'c', breath, lip, v1: v[0], v2: v[1], v3: v[2], vib, bend }); }
  strike(accent = 0) { this.post({ t: 'on', accent }); }
  end(how: Ending = 'release', length = 0.45) { this.post({ t: 'off', how, length }); }
  setInstrument(instrument: Instrument) { this.post({ t: 'instrument', instrument }); }
  setTone(tone: Tone) { this.post({ t: 'tone', tone }); }
  loadBank(buffer: ArrayBuffer) { this.bankBuffer = buffer; this.post({ t: 'bank', buffer: buffer.slice(0) }); }

  // ----------------------------------------------------------------- effects

  setFx(fx: FxSettings, bpm = 0) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.02);
    this.post({ t: 'strip', eq: fx.eq, comp: fx.comp, drive: fx.drive, gain: 1 });
    set(this.trumpetVol.gain, fx.volume ** 1.6 * 1.15); set(this.pan.pan, fx.pan);
    if (fx.space !== 'dry' && fx.space !== this.space) { this.verb.buffer = this.impulse(fx.space); this.space = fx.space; }
    set(this.verbSend.gain, fx.space === 'dry' ? 0 : fx.reverb ** 1.5 * 0.9);
    set(this.bandVerb.gain, fx.space === 'dry' ? 0 : 0.14);
    set(this.delaySend.gain, fx.delay ** 1.4 * 0.7); set(this.fb.gain, Math.min(0.75, fx.feedback));
    set(this.delay.delayTime, Math.min(1.9, fx.delaySync && bpm ? (60 / bpm) * 0.75 : fx.delayTime));
  }

  impulseFor(s: Exclude<Space, 'dry'>) { return this.impulse(s); }

  setMaster(v: number) { if (this.ready) this.master.gain.setTargetAtTime(v ** 1.6 * 1.1, this.ctx.currentTime, 0.02); }
  setBandLevel(v: number) { if (this.ready) this.bandBus.gain.setTargetAtTime(v ** 1.6, this.ctx.currentTime, 0.03); }
  setClickLevel(v: number) { if (this.ready) this.clickBus.gain.setTargetAtTime(v ** 1.5, this.ctx.currentTime, 0.02); }

  /** A room built from scratch: a handful of early reflections, then a tail whose highs die first. */
  private impulse(s: Exclude<Space, 'dry'>): AudioBuffer {
    const have = this.spaces.get(s); if (have) return have;
    const { t60, pre, bright, early, width } = SPACES[s], sr = this.ctx.sampleRate, n = Math.ceil(sr * (t60 * 1.15 + pre));
    const b = this.ctx.createBuffer(2, n, sr); let seed = 4711; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 0) / 2147483648) - 1; };
    const mono = new Float32Array(n); for (let i = 0; i < n; i++) mono[i] = rnd();
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0, lp2 = 0; const p0 = Math.floor(pre * sr);
      for (let i = p0; i < n; i++) {
        const t = (i - p0) / sr, env = 10 ** ((-3 * t) / t60), build = Math.min(1, t / 0.018);
        const cut = bright * Math.exp((-1.6 * t) / t60) + 500, a = 1 - Math.exp((-2 * Math.PI * cut) / sr);
        const w = rnd() * width + mono[i] * (1 - width); lp += (w - lp) * a; lp2 += (lp - lp2) * a; d[i] = lp2 * env * build;
      }
      let hp = 0; for (let i = 0; i < n; i++) { hp += (d[i] - hp) * 0.02; d[i] -= hp; } // no rumble
      early.forEach((ms, j) => { const at = Math.floor(((ms + (ch ? 1.7 : 0) * ((j % 3) - 1)) / 1000) * sr); const g = 0.42 * 0.8 ** j * (j % 2 === ch ? 1 : 0.7); for (let k = 0; k < 24 && at + k < n; k++) d[at + k] += g * Math.exp(-k / 5) * (k ? 0.5 : 1) * (j % 3 === 1 ? -1 : 1) * 0.5; });
      let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g;
    }
    this.spaces.set(s, b); return b;
  }

  // ----------------------------------------------------------------- recording taps

  get verbIn(): AudioNode { return this.verb; }

  /** Taps: "mix" is exactly what goes to the speakers, "trumpet" the horn with its strip, "band" the band alone. */
  tap(what: 'mix' | 'trumpet' | 'band', channels: 1 | 2): AudioWorkletNode {
    const n = new AudioWorkletNode(this.ctx, 'pt-tape', { numberOfInputs: 1, numberOfOutputs: 1, processorOptions: { channels }, channelCount: channels, channelCountMode: 'explicit' });
    (what === 'mix' ? this.limiter : what === 'trumpet' ? this.trumpetVol : this.bandBus).connect(n); n.connect(this.ctx.destination); // outputs silence, keeps the node running
    return n;
  }
  untap(what: 'mix' | 'trumpet' | 'band', n: AudioWorkletNode) { try { (what === 'mix' ? this.limiter : what === 'trumpet' ? this.trumpetVol : this.bandBus).disconnect(n); n.disconnect(); } catch { /* already gone */ } }

  /** Seconds between a touch reaching the audio thread and sound leaving the device, as the browser reports it. */
  get latency() { return this.ready ? (this.ctx.baseLatency || 0) + ((this.ctx as any).outputLatency || 0) + 0.0015 : 0; }
}

export const engine = new Engine();
