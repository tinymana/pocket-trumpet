/**
 * How a three-valve brass instrument decides what note comes out.
 *
 * Shared by the audio worklet, the screens and the lessons, so what you see is
 * always computed from the same rules as what you hear. No browser APIs here.
 *
 * Pitches are "written" (what a trumpet player reads) unless a name says concert.
 */

/** Bit mask of pressed valves: 1 = first, 2 = second, 4 = third. */
export type Fingering = number;

/** Semitones above the pedal note, for each harmonic, as the nearest written note. */
export const HARMONIC_SEMIS: Record<number, number> = {
  1: 0, 2: 12, 3: 19, 4: 24, 5: 28, 6: 31, 7: 34, 8: 36, 9: 38, 10: 40, 12: 43, 14: 46, 16: 48,
};

/** Written MIDI number of the open pedal note (C3). */
export const WRITTEN_PEDAL = 48;

export const LOWEST_WRITTEN = 54; // F#3
export const HIGH_C = 84; // C6

const VALVE_SEMIS = [2, 1, 3];

/**
 * Extra tubing per valve, as a fraction of the open tube. The first and second
 * are cut for their own note; the third is cut long so that 2+3 is in tune.
 * Added tubing does not add up in semitones, which is why 1+3 and 1+2+3 run sharp.
 */
const VALVE_LENGTH = [0.12246, 0.05946, 0.20046];

export function valveSemis(f: Fingering): number {
  return (f & 1 ? VALVE_SEMIS[0] : 0) + (f & 2 ? VALVE_SEMIS[1] : 0) + (f & 4 ? VALVE_SEMIS[2] : 0);
}

/** Semitones the tube really drops for valve depths 0..1. */
export function naturalDrop(d1: number, d2: number, d3: number): number {
  return 12 * Math.log2(1 + VALVE_LENGTH[0] * d1 + VALVE_LENGTH[1] * d2 + VALVE_LENGTH[2] * d3);
}

/** Cents a fingering sits above (+) or below (-) equal temperament, before the player corrects it. */
export function fingeringTendency(f: Fingering, harmonic: number): number {
  const drop = naturalDrop(f & 1, (f >> 1) & 1, (f >> 2) & 1);
  const real = 12 * Math.log2(harmonic) - drop;
  return 100 * (real - (HARMONIC_SEMIS[harmonic] - valveSemis(f)));
}

export function writtenNote(f: Fingering, harmonic: number): number {
  return WRITTEN_PEDAL + HARMONIC_SEMIS[harmonic] - valveSemis(f);
}

export const ALL_FINGERINGS: Fingering[] = [0, 2, 1, 3, 6, 5, 7, 4];

export function fingeringName(f: Fingering): string {
  if (!f) return 'Open';
  return [f & 1 ? '1' : '', f & 2 ? '2' : '', f & 4 ? '3' : ''].filter(Boolean).join('-');
}

export interface Way { fingering: Fingering; harmonic: number; cents: number }

/**
 * Standard fingerings, F#3 to C7. Checked against the harmonic model in
 * tests/physics.test.ts, and the harmonic is the one players use for that note.
 */
const STANDARD: Record<number, [Fingering, number]> = {
  54: [7, 2], 55: [5, 2], 56: [6, 2], 57: [3, 2], 58: [1, 2], 59: [2, 2], 60: [0, 2],
  61: [7, 3], 62: [5, 3], 63: [6, 3], 64: [3, 3], 65: [1, 3], 66: [2, 3], 67: [0, 3],
  68: [6, 4], 69: [3, 4], 70: [1, 4], 71: [2, 4], 72: [0, 4],
  73: [3, 5], 74: [1, 5], 75: [2, 5], 76: [0, 5],
  77: [1, 6], 78: [2, 6], 79: [0, 6],
  80: [6, 8], 81: [3, 8], 82: [1, 8], 83: [2, 8], 84: [0, 8],
  85: [3, 10], 86: [1, 10], 87: [2, 10], 88: [0, 10],
  89: [1, 12], 90: [2, 12], 91: [0, 12],
  92: [6, 16], 93: [3, 16], 94: [1, 16], 95: [2, 16], 96: [0, 16],
};

export function standardWay(written: number): Way | null {
  const s = STANDARD[written];
  if (s) return { fingering: s[0], harmonic: s[1], cents: fingeringTendency(s[0], s[1]) };
  // pedal tones: C3 down to F#2
  if (written <= WRITTEN_PEDAL && written >= WRITTEN_PEDAL - 6) {
    const f = [0, 2, 1, 3, 6, 5, 7][WRITTEN_PEDAL - written];
    return { fingering: f, harmonic: 1, cents: fingeringTendency(f, 1) };
  }
  return null;
}

/** Every fingering that produces a written note, standard one first, then the best in tune. */
export function waysToPlay(written: number, maxHarmonic = 12): Way[] {
  const std = standardWay(written);
  const out: Way[] = [];
  for (const h of Object.keys(HARMONIC_SEMIS).map(Number)) {
    if (h > maxHarmonic || h < 2) continue;
    for (const f of ALL_FINGERINGS) {
      if (writtenNote(f, h) === written) out.push({ fingering: f, harmonic: h, cents: fingeringTendency(f, h) });
    }
  }
  const isStd = (w: Way) => !!std && w.fingering === std.fingering && w.harmonic === std.harmonic;
  // The third valve alone and the seventh harmonic exist but are rescue choices.
  const cost = (w: Way) => (isStd(w) ? -1000 : 0) + Math.abs(w.cents) + (w.harmonic === 7 ? 40 : 0);
  return out.sort((a, b) => cost(a) - cost(b));
}

// ------------------------------------------------------------------ embouchure

export type Register = 'standard' | 'extended' | 'full';

/** The harmonics the lip can lock on to, low to high. */
export function lipSlots(register: Register, pedals = false, seventh = false): number[] {
  const s = register === 'standard' ? [2, 3, 4, 5, 6, 8] : register === 'extended' ? [2, 3, 4, 5, 6, 8, 9, 10, 12] : [2, 3, 4, 5, 6, 8, 9, 10, 12, 16];
  if (seventh) s.splice(s.indexOf(8), 0, 7);
  if (pedals) s.unshift(1);
  return s;
}

/** Semitones above the pedal for a harmonic. natural=1 uses the real harmonic, 0 equal temperament. */
export function harmonicSemis(h: number, natural: number): number {
  const et = HARMONIC_SEMIS[h];
  return et + (12 * Math.log2(h) - et) * natural;
}

export interface Lip { slot: number; harmonic: number; semis: number }

/**
 * Turns a continuous embouchure position (in slots: 0 = lowest lane, 1 = next) into pitch.
 *
 * lock 1: snaps to the harmonic, with hysteresis so a shaky finger does not flip lanes.
 * lock 0: glides freely between harmonics.
 * between: each harmonic is a groove. The middle is stable, the edges bend, and pushing
 *          past the edge slurs into the neighbour, the way a real slot feels.
 */
export function resolveLip(pos: number, slots: number[], lock: number, natural: number, previous: number): Lip {
  const top = slots.length - 1;
  const p = Math.max(0, Math.min(top, pos));
  let slot = Math.round(p);
  const hold = 0.5 + 0.22 * lock;
  if (previous >= 0 && previous <= top && lock > 0.35 && Math.abs(p - previous) < hold) slot = previous;
  const centre = harmonicSemis(slots[slot], natural);
  if (lock >= 0.98) return { slot, harmonic: slots[slot], semis: centre };
  const off = Math.max(-0.72, Math.min(0.72, pos - slot));
  const next = slot + (off > 0 ? 1 : -1);
  const neighbour = next >= 0 && next <= top ? harmonicSemis(slots[next], natural) : centre + (off > 0 ? 2 : -3);
  const power = 1 + 7 * lock;
  const x = Math.min(1, Math.abs(off) * 2);
  const groove = 0.5 * Math.pow(x, power) * (neighbour - centre);
  const flex = (1 - lock) * 0.9 * off; // lip bend inside the groove, up to about half a step
  return { slot, harmonic: slots[slot], semis: centre + groove + flex };
}
