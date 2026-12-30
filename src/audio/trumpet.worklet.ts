/// <reference path="./worklet-types.d.ts" />
import { parseBank } from './bank';
import { Biquad, Compressor, Limiter, saturate } from './dsp';
import type { VoiceMessage } from './protocol';
import { TrumpetVoice } from './voice';

class TrumpetProcessor extends AudioWorkletProcessor {
  private voice: TrumpetVoice; private eq: Biquad[] = []; private comp = new Compressor(sampleRate);
  private drive = 0; private gain = 1; private tick = 0; private peak = 0; private knock = 0; private knockT = 0;

  constructor(o: any) {
    super(o);
    this.voice = new TrumpetVoice(parseBank(o.processorOptions.bank, sampleRate), sampleRate, o.processorOptions.instrument);
    this.port.onmessage = (e) => this.on(e.data as VoiceMessage);
  }

  private on(m: VoiceMessage) {
    const v = this.voice;
    switch (m.t) {
      case 'c': v.breath = m.breath; v.lipSemis = m.lip; v.valves[0] = m.v1; v.valves[1] = m.v2; v.valves[2] = m.v3; v.vibDepth = m.vib; v.bend = m.bend; break;
      case 'on': v.strike(m.accent); break;
      case 'off': v.stop(m.how, m.length); break;
      case 'valve': v.valveClick(m.down); break;
      case 'fx': v.flutter = m.flutter; v.growl = m.growl; v.shake = m.shake; v.plunger = m.plunger; v.vibRate = m.vibRate; break;
      case 'instrument': v.setInstrument(m.instrument); break;
      case 'tone': v.tone = m.tone; break;
      case 'strip':
        while (this.eq.length < m.eq.length) this.eq.push(new Biquad());
        this.eq.length = m.eq.length; m.eq.forEach((b, i) => this.eq[i].set(sampleRate, b));
        this.comp.amount = m.comp; this.drive = m.drive; this.gain = m.gain; break;
      case 'bank': { const old = this.voice; const next = new TrumpetVoice(parseBank(m.buffer, sampleRate), sampleRate, old.instrument); next.tone = old.tone; this.voice = next; break; }
      case 'thump': this.knock = Math.max(this.knock * 0.3, m.level); this.knockT = 0; break;
      case 'panic': v.breath = 0; v.stop('release'); break;
    }
  }

  process(_: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0][0];
    this.voice.render(out);
    for (const b of this.eq) b.run(out);
    this.comp.run(out); saturate(out, this.drive);
    let p = this.peak; const g = this.gain;
    for (let i = 0; i < out.length; i++) { out[i] *= g; const a = Math.abs(out[i]); if (a > p) p = a; }
    this.peak = p;
    const feel = outputs[1]?.[0];
    if (feel) {
      if (this.knock > 0.001) for (let i = 0; i < feel.length; i++) { const t = this.knockT++ / sampleRate; feel[i] = this.knock * 0.5 * Math.sin(2 * Math.PI * (165 * t + 1.6 * (1 - Math.exp(-t * 90)))) * Math.min(1, t * 1500); this.knock *= 1 - 1 / (sampleRate * 0.013); }
      else feel.fill(0);
    }
    if (++this.tick >= 6) {
      const s = this.voice.status;
      this.port.postMessage({ sounding: s.sounding, level: s.level, peak: this.peak, effort: s.effort, midi: s.midi, reduction: this.comp.reduction });
      this.tick = 0; this.peak = 0;
    }
    return true;
  }
}

class LimiterProcessor extends AudioWorkletProcessor {
  private lim = new Limiter(sampleRate); private tick = 0; private peak = 0; private low = 1; private silent = new Float32Array(128);
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    const i = inputs[0], o = outputs[0]; const l = i[0] ?? this.silent, r = i[1] ?? l;
    this.lim.run(l, r, o[0], o[1] ?? o[0]);
    for (let n = 0; n < l.length; n++) { const a = Math.max(Math.abs(o[0][n]), Math.abs((o[1] ?? o[0])[n])); if (a > this.peak) this.peak = a; }
    this.low = Math.min(this.low, this.lim.reduction);
    if (++this.tick >= 12) { this.port.postMessage([this.peak, this.low]); this.tick = 0; this.peak = 0; this.low = 1; }
    return true;
  }
}

/** Copies whatever is plugged into it to the app while armed, in one-tenth-second blocks. */
class TapeProcessor extends AudioWorkletProcessor {
  private armed = false; private chans = 1; private buf: Float32Array[] = []; private n = 0; private size = Math.ceil((sampleRate * 0.1) / 128) * 128;
  constructor(o: any) {
    super(o); this.chans = o.processorOptions.channels; this.fresh();
    this.port.onmessage = (e) => { if (e.data === 'start') { this.fresh(); this.armed = true; this.port.postMessage({ at: currentTime }); } else { this.flush(); this.armed = false; this.port.postMessage({ end: true }); } };
  }
  private fresh() { this.buf = Array.from({ length: this.chans }, () => new Float32Array(this.size)); this.n = 0; }
  private flush() { if (!this.n) return; const b = this.buf.map((x) => x.slice(0, this.n)); this.port.postMessage({ pcm: b }, b.map((x) => x.buffer) as any); this.n = 0; }
  process(inputs: Float32Array[][]) {
    if (!this.armed) return true;
    const i = inputs[0];
    for (let c = 0; c < this.chans; c++) { const s = i[c] ?? i[0]; if (s) this.buf[c].set(s, this.n); else this.buf[c].fill(0, this.n, this.n + 128); }
    this.n += 128; if (this.n >= this.size) this.flush();
    return true;
  }
}

/**
 * Measures how hard someone is blowing at the microphone. Wind on a capsule is mostly rumble
 * below 200 Hz, where a phone speaker makes almost no sound, so the horn does not trigger itself.
 * Only a level leaves this processor. The microphone audio itself goes nowhere.
 */
class BreathProcessor extends AudioWorkletProcessor {
  private a = 0; private b = 0; private hp = 0; private sum = 0; private n = 0;
  process(inputs: Float32Array[][]) {
    const x = inputs[0][0]; if (!x) return true; const k = 1 - Math.exp((-2 * Math.PI * 190) / sampleRate), h = 1 - Math.exp((-2 * Math.PI * 18) / sampleRate);
    for (let i = 0; i < x.length; i++) { this.hp += (x[i] - this.hp) * h; this.a += (x[i] - this.hp - this.a) * k; this.b += (this.a - this.b) * k; this.sum += this.b * this.b; }
    if (++this.n >= 3) { this.port.postMessage(Math.sqrt(this.sum / (this.n * x.length))); this.n = 0; this.sum = 0; } return true;
  }
}

registerProcessor('pt-breath', BreathProcessor);
registerProcessor('pt-trumpet', TrumpetProcessor);
registerProcessor('pt-limiter', LimiterProcessor);
registerProcessor('pt-tape', TapeProcessor);
