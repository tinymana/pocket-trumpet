/** Messages between the app and the audio thread. Kept tiny: they are sent on every finger move. */
import type { EqBand } from './dsp';
import type { Instrument } from '../trumpet/instruments';
import type { Tone } from './voice';

export type Ending = 'release' | 'fall' | 'doit';

export type VoiceMessage =
  /** Continuous control: breath 0..1, lip semitones above the pedal, three valve depths, vibrato cents, bend cents. */
  | { t: 'c'; breath: number; lip: number; v1: number; v2: number; v3: number; vib: number; bend: number }
  | { t: 'on'; accent: number }
  | { t: 'off'; how: Ending; length: number }
  | { t: 'valve'; down: boolean }
  | { t: 'fx'; flutter: number; growl: number; shake: number; plunger: number; vibRate: number }
  | { t: 'instrument'; instrument: Instrument }
  | { t: 'tone'; tone: Tone }
  | { t: 'strip'; eq: EqBand[]; comp: number; drive: number; gain: number }
  | { t: 'bank'; buffer: ArrayBuffer }
  /** A low knock for the hand holding the phone. Kept off every recording and reverb. */
  | { t: 'thump'; level: number }
  | { t: 'panic' };

export interface VoiceReport { sounding: boolean; level: number; peak: number; effort: number; midi: number; reduction: number }
