/** Plays notes on the real instrument, valves and all, so a learner can watch and listen. */
import { settings } from '../store/settings';
import { player } from '../trumpet/player';
import type { StaffNote } from '../ui/Staff';

let timers: number[] = []; let running = false; let finish: (() => void) | null = null;
export const demo = {
  get running() { return running; },
  play(notes: StaffNote[], bpm: number, onStep?: (i: number) => void): Promise<void> {
    demo.stop(); running = true; const spb = 60000 / bpm; let t = 60; const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    return new Promise((res) => {
      finish = res;
      notes.forEach((n, i) => { const len = n.beats * spb; later(t, () => { onStep?.(i); if (n.written === null) return; player.finger(n.written); player.blow(settings.get().source === 'pad' ? 0.6 : 0.55); }); if (n.written !== null) later(t + Math.max(80, len * 0.88 - 20), () => player.stop()); t += len; });
      later(t + 60, () => demo.stop());
    });
  },
  stop() { timers.forEach(clearTimeout); timers = []; if (running) { running = false; player.stop(); player.valves = [0, 0, 0]; player.aim(player.lip); } const f = finish; finish = null; f?.(); },
};
