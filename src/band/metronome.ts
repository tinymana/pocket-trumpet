import { engine } from '../audio/engine';
import { click } from './conductor';

/** A free-running click that keeps going while you move between screens. */
let timer = 0, next = 0, beat = 0; let bpm = 90, beats = 4, sub = 1; const subs = new Set<() => void>();
export const metronome = {
  get on() { return timer !== 0; }, get bpm() { return bpm; }, get beats() { return beats; }, get sub() { return sub; },
  set(o: { bpm?: number; beats?: number; sub?: number }) { bpm = o.bpm ?? bpm; beats = o.beats ?? beats; sub = o.sub ?? sub; subs.forEach((f) => f()); },
  start() { metronome.stop(); next = engine.ctx.currentTime + 0.1; beat = 0; const tick = () => { while (next < engine.ctx.currentTime + (document.hidden ? 1.4 : 0.15)) { click(next, beat % (beats * sub) === 0); if (sub > 1 && beat % sub !== 0) { /* the softer click already marks it */ } next += 60 / bpm / sub; beat++; } }; tick(); timer = window.setInterval(tick, 30); subs.forEach((f) => f()); },
  stop() { clearInterval(timer); timer = 0; subs.forEach((f) => f()); },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
let nodes: { g: GainNode; o: OscillatorNode[] } | null = null;
/** A soft organ-like drone: the root with its octave and fifth, to tune against. */
export const drone = {
  play(concert: number, a4: number) { drone.stop(); const c = engine.ctx, g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.05, c.currentTime + 0.4); g.connect(engine.bandBus); let m = concert; while (m > 57) m -= 12; const f = a4 * 2 ** ((m - 69) / 12); nodes = { g, o: [[1, 1], [2, 0.6], [3, 0.35], [4, 0.2], [1.003, 0.4]].map(([k, a]) => { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f * k; q.gain.value = a; o.connect(q).connect(g); o.start(); return o; }) }; },
  stop() { if (!nodes) return; const { g, o } = nodes, t = engine.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.1); o.forEach((x) => x.stop(t + 0.6)); nodes = null; },
};
