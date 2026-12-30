import type { Bar, Chord } from '../music/chords';

export type Part = 'piano' | 'bass' | 'drums';
export type Rng = () => number;

/** t and d are in beats from the start of the bar. raw = already placed, do not swing it. */
export interface Hit { part: Part; k: string; m?: number; t: number; d: number; v: number; raw?: boolean; push?: number }

export interface BarContext {
  bar: Bar; next: Bar; index: number; form: number; chorus: number; lastChorus: boolean; phraseEnd: boolean; sectionEnd: boolean; topOfForm: boolean;
  beats: number; bpm: number;
  /** 0..1: how hard the band is playing right now (setting, arc of the tune and what the soloist does). */
  energy: number;
  /** 0..1: how adventurous each player is allowed to be. */
  complexity: number;
  /** 0..1: how busy the soloist was over the last couple of bars, and how long they have been resting (beats). */
  soloist: number; resting: number;
  rng: Rng;
}

export const chordAt = (c: BarContext, beat: number): Chord => { if (beat >= c.beats) return c.next[0]; return c.bar[Math.min(c.bar.length - 1, Math.floor((beat / c.beats) * c.bar.length + 1e-6))]; };
export const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
export const chance = (r: Rng, p: number) => r() < p;
export function weighted<T>(r: Rng, xs: readonly { w: number; x: T }[]): T { let s = 0; for (const q of xs) s += q.w; let v = r() * s; for (const q of xs) { v -= q.w; if (v <= 0) return q.x; } return xs[xs.length - 1].x; }
export function makeRng(seed: number): Rng { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Which beat of a four-beat pattern to use for each beat of the bar, so any meter keeps its downbeat and its turnaround. */
export function meterMap(beats: number, bar: number): number[] {
  switch (beats) { case 2: return bar % 2 ? [2, 3] : [0, 1]; case 3: return [0, 1, 2]; case 5: return [0, 1, 2, 0, 3]; case 6: return [0, 1, 2, 0, 1, 3]; case 7: return [0, 1, 2, 3, 0, 1, 3]; default: return [0, 1, 2, 3]; }
}
