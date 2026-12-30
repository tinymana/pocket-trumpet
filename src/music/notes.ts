export const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
/** The spelling a trumpet player expects when no key says otherwise. */
export const COMMON = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export type Spelling = 'common' | 'sharp' | 'flat';
const table = { common: COMMON, sharp: SHARP, flat: FLAT };

export const pc = (n: number) => ((Math.round(n) % 12) + 12) % 12;
export const octave = (midi: number) => Math.floor(Math.round(midi) / 12) - 1;
export const pcName = (n: number, s: Spelling = 'common') => table[s][pc(n)];
export const noteName = (midi: number, s: Spelling = 'common') => pcName(midi, s) + octave(midi);
export const midiToHz = (m: number, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
export const hzToMidi = (f: number, a4 = 440) => 69 + 12 * Math.log2(f / a4);

export type PitchView = 'written' | 'concert';

/** Shows a written trumpet note the way the player asked to see it. */
export function displayMidi(written: number, view: PitchView, transposition: number) {
  return view === 'written' ? written : written + transposition;
}
