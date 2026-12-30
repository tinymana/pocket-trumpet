/**
 * The instrument collection.
 *
 * "recorded" means the tone comes straight from recordings of that instrument or mute.
 * "modelled" means it is derived from the Bb trumpet recordings (or a blend with the
 * French horn recordings) and shaped by known acoustics. The app says so on screen.
 */
export type MuteKind = 'none' | 'harmon' | 'straight' | 'cup' | 'plunger';

export interface Peak { f: number; g: number; q: number }

export interface Instrument {
  id: string; name: string; blurb: string;
  provenance: 'recorded' | 'modelled';
  /** Semitones from written to concert pitch. */
  transposition: number;
  range: [number, number];
  mute: MuteKind;
  /** 0..1 share of the horn recordings: rounder, conical-bore colour. */
  horn: number;
  /** Which part of the recorded effort range the breath covers. */
  effort: [number, number];
  /** dB per octave above and below the pivot. */
  tilt: number; pivot: number;
  peaks: Peak[];
  gain: number;
  air: number;
  attack: number; // attack speed, 1 = as recorded
  vibratoRate: number;
  scoop: number; // cents under the note at the start
}

const base: Omit<Instrument, 'id' | 'name' | 'blurb'> = {
  provenance: 'modelled', transposition: -2, range: [54, 96], mute: 'none', horn: 0, effort: [0.02, 0.94], tilt: 0, pivot: 1200,
  peaks: [], gain: 0, air: 1, attack: 1.25, vibratoRate: 5.8, scoop: 0,
};

export const INSTRUMENTS: Instrument[] = [
  { ...base, id: 'classic', name: 'Classic Bb Trumpet', blurb: 'The recorded horn, untouched. Full, centred, answers every dynamic.', provenance: 'recorded' },
  { ...base, id: 'lead', name: 'Bright Lead Trumpet', blurb: 'Shallow mouthpiece, big-band edge. Sizzles when you push.', effort: [0.14, 1.12], tilt: 1.6, peaks: [{ f: 2900, g: 2.5, q: 0.9 }], attack: 1.55, vibratoRate: 6.2, gain: -0.5 },
  { ...base, id: 'jazz', name: 'Warm Jazz Trumpet', blurb: 'Deep cup, close to the mic. Breath in the sound, late-night vibrato.', effort: [0.03, 0.74], tilt: -1.2, air: 1.9, attack: 1.1, vibratoRate: 5.3, scoop: 18, peaks: [{ f: 520, g: 1.5, q: 0.8 }], gain: 0.5 },
  { ...base, id: 'orchestral', name: 'Dark Orchestral Trumpet', blurb: 'Broad and noble, with core at every volume.', effort: [0.03, 0.82], horn: 0.14, tilt: -0.3, air: 0.7, attack: 1.3, vibratoRate: 5.6, peaks: [{ f: 1150, g: 1.5, q: 0.8 }] },
  { ...base, id: 'flugel', name: 'Flugelhorn', blurb: 'Conical, dark and round. Made for ballads.', horn: 0.5, effort: [0.04, 0.76], tilt: -1.5, pivot: 900, air: 1.6, attack: 1.0, vibratoRate: 5.2, scoop: 14, range: [54, 86], gain: 1 },
  { ...base, id: 'cornet', name: 'Cornet', blurb: 'Compact and sweet, quick on its feet.', horn: 0.2, effort: [0.05, 0.84], tilt: -0.4, attack: 1.4, vibratoRate: 6, range: [54, 91], peaks: [{ f: 900, g: 1.5, q: 1 }] },
  { ...base, id: 'piccolo', name: 'Piccolo Trumpet', blurb: 'An octave up. Baroque sparkle.', transposition: 10, range: [54, 81], effort: [0.05, 0.86], tilt: 0.6, attack: 1.7, vibratoRate: 6.2, peaks: [{ f: 2400, g: 2, q: 0.9 }], gain: -1.5 },
  { ...base, id: 'straight', name: 'Straight Mute', blurb: 'Recorded with the mute in. Thin, pointed, cuts through.', provenance: 'recorded', mute: 'straight', range: [54, 91], gain: -2 },
  { ...base, id: 'cup', name: 'Cup Mute', blurb: 'Soft-focus and woolly. Blends into a section.', mute: 'cup', effort: [0.05, 0.88], air: 1.1, range: [54, 91], gain: -2 },
  { ...base, id: 'harmon', name: 'Harmon Mute', blurb: 'Recorded with the mute in, stem out. Glassy up close.', provenance: 'recorded', mute: 'harmon', effort: [0.02, 0.86], air: 1.2, range: [54, 91], vibratoRate: 5.2, gain: -2 },
  { ...base, id: 'plunger', name: 'Plunger Mute', blurb: 'Hold Wah to open the plunger, let go to close it.', mute: 'plunger', effort: [0.12, 1.02], range: [54, 86], scoop: 20, gain: -0.5 },
];

export const instrumentById = (id: string) => INSTRUMENTS.find((i) => i.id === id) ?? INSTRUMENTS[0];
