/** Everything the player can set, saved on the device. A tiny store: no framework, so the audio side can read it too. */
import { useSyncExternalStore } from 'react';
import type { FxSettings } from '../audio/engine';
import { DEFAULT_TONE, type Tone } from '../audio/voice';
import type { Meter } from '../band/conductor';
import type { BassSound, KeysSound, Kit } from '../band/styles';
import type { Part } from '../band/types';
import type { PitchView } from '../music/notes';
import type { Register } from '../trumpet/physics';

export type Mode = 'beginner' | 'intermediate' | 'professional';
export type BreathSource = 'pad' | 'mic' | 'midi';
export type TiltUse = 'off' | 'volume' | 'vibrato' | 'plunger' | 'bend';

/** 'horn': held like a trumpet, lip bar then valves then slide. 'table': a wide pad for a phone or tablet lying flat. */
export type Grip = 'horn' | 'table';
export interface ValveSpot { x: number; y: number } // fraction of the valve area
export interface Preset { id: string; name: string; instrument: string; fx: FxSettings; tone: Tone }

export interface JamSettings {
  styleId: string; progressionId: string; chart: string; key: number; minor: boolean; bpm: number; meter: Meter; swing: number; energy: number; complexity: number; difficulty: number;
  choruses: number; countIn: number; keys: KeysSound; bass: BassSound; kit: Kit; listen: boolean; click: boolean; guide: boolean;
  level: Record<Part, number>; mute: Record<Part, boolean>; solo: Record<Part, boolean>; bandLevel: number;
}

export interface Settings {
  mode: Mode; instrument: string; view: PitchView; a4: number;
  register: Register; pedals: boolean; seventh: boolean;
  /** Harmonic locking and intonation help for the two manual modes, 0..1. */
  lock: { intermediate: number; professional: number }; assist: { intermediate: number; professional: number };
  autoVibrato: boolean; vibratoDepth: number; showLaneNotes: boolean;
  grip: Grip; slide: boolean; feel: number; wiggle: number;
  lefty: boolean; showKeys: boolean; valveSize: number; valves: [ValveSpot, ValveSpot, ValveSpot]; padShare: number; haptics: boolean;
  /** The click of the valves and the knock under the finger. Never touches the trumpet's own sound. */
  buttonSounds: boolean; tongueButton: boolean; expression: boolean;
  source: BreathSource; sensitivity: number; swapAxes: boolean; micFloor: number; micPeak: number; tilt: TiltUse; tiltAmount: number;
  tone: Tone; fx: FxSettings; presets: Preset[]; preset: string | null; master: number;
  jam: JamSettings; done: Record<string, number>; best: Record<string, number>; seenPlay: boolean; clickLevel: number;
}

export const SPOTS: [ValveSpot, ValveSpot, ValveSpot] = [{ x: 0.17, y: 0.54 }, { x: 0.5, y: 0.46 }, { x: 0.83, y: 0.54 }];
export const DEFAULT_FX: FxSettings = { space: 'club', reverb: 0.34, delay: 0, delayTime: 0.32, feedback: 0.3, delaySync: false, eq: [{ type: 'low', f: 220, g: 0, q: 0.7 }, { type: 'peak', f: 1200, g: 0, q: 0.9 }, { type: 'peak', f: 3200, g: 0, q: 1 }, { type: 'high', f: 7000, g: 0, q: 0.7 }], comp: 0.2, drive: 0, pan: 0, volume: 0.86 };

export const DEFAULTS: Settings = {
  mode: 'beginner', instrument: 'classic', view: 'written', a4: 440, register: 'standard', pedals: false, seventh: false,
  lock: { intermediate: 0.86, professional: 0.55 }, assist: { intermediate: 0.9, professional: 0.45 }, autoVibrato: false, vibratoDepth: 0.4, showLaneNotes: true,
  grip: 'horn', slide: true, feel: 0.6, wiggle: 0.45,
  lefty: false, showKeys: true, valveSize: 1, valves: SPOTS, padShare: 0.46, haptics: true, buttonSounds: true, tongueButton: true, expression: true,
  source: 'pad', sensitivity: 0.5, swapAxes: false, micFloor: 0.02, micPeak: 0.3, tilt: 'off', tiltAmount: 0.5,
  tone: { ...DEFAULT_TONE }, fx: DEFAULT_FX, presets: [], preset: 'studio', master: 0.9,
  jam: { styleId: 'swing', progressionId: 'jazzblues', chart: '', key: 10, minor: false, bpm: 140, meter: '4/4', swing: 66, energy: 0.55, complexity: 0.5, difficulty: 1, choruses: 0, countIn: 1, keys: 'grand', bass: 'upright', kit: 'sticks', listen: true, click: false, guide: true, level: { piano: 0.8, bass: 0.85, drums: 0.8 }, mute: { piano: false, bass: false, drums: false }, solo: { piano: false, bass: false, drums: false }, bandLevel: 0.86 },
  done: {}, best: {}, seenPlay: false, clickLevel: 0.7,
};

const KEY = 'pocket-trumpet.v1';
function merge<T>(base: T, over: any): T {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined || typeof over !== typeof base || (Array.isArray(base) && !Array.isArray(over)) ? base : over;
  const out: any = { ...base }; for (const k of Object.keys(over ?? {})) out[k] = k in (base as any) && (base as any)[k] !== null ? merge((base as any)[k], over[k]) : over[k]; return out;
}
function load(): Settings { try { const s = localStorage.getItem(KEY); return s ? merge(DEFAULTS, JSON.parse(s)) : DEFAULTS; } catch { return DEFAULTS; } }

let state = load(); const subs = new Set<(s: Settings, old: Settings) => void>(); let saving = 0;
export const settings = {
  get: () => state,
  set(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
    const old = state; state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; subs.forEach((f) => f(state, old));
    clearTimeout(saving); saving = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private browsing */ } }, 250);
  },
  jam(patch: Partial<JamSettings>) { settings.set((s) => ({ jam: { ...s.jam, ...patch } })); },
  fx(patch: Partial<FxSettings>) { settings.set((s) => ({ fx: { ...s.fx, ...patch }, preset: null })); },
  tone(patch: Partial<Tone>) { settings.set((s) => ({ tone: { ...s.tone, ...patch } })); },
  subscribe(f: (s: Settings, old: Settings) => void) { subs.add(f); return () => { subs.delete(f); }; },
  reset() { settings.set({ ...DEFAULTS, done: state.done, best: state.best, presets: state.presets, seenPlay: true }); },
};
export function useSettings<T>(pick: (s: Settings) => T): T { return useSyncExternalStore(settings.subscribe, () => pick(state)); }

const fx = (p: Partial<FxSettings>): FxSettings => ({ ...DEFAULT_FX, ...p });
const eq = (low: number, mid: number, pres: number, air: number) => DEFAULT_FX.eq.map((b, i) => ({ ...b, g: [low, mid, pres, air][i] }));
/** Built-in sounds. Each pairs an instrument with a finished signal chain. */
export const FACTORY: Preset[] = [
  { id: 'studio', name: 'Studio', instrument: 'classic', fx: DEFAULT_FX, tone: DEFAULT_TONE },
  { id: 'stage', name: 'Stage, into a PA', instrument: 'classic', fx: fx({ space: 'dry', reverb: 0, comp: 0.35, eq: eq(-2, 0, 1.5, 0), volume: 0.95 }), tone: DEFAULT_TONE },
  { id: 'club', name: 'Late set', instrument: 'jazz', fx: fx({ space: 'club', reverb: 0.42, comp: 0.3, eq: eq(1, 0, -1, -1) }), tone: { ...DEFAULT_TONE, air: 1.2 } },
  { id: 'closeharmon', name: 'Close Harmon', instrument: 'harmon', fx: fx({ space: 'hall', reverb: 0.46, comp: 0.5, eq: eq(3, -1, 1, 0) }), tone: { ...DEFAULT_TONE, air: 1.4 } },
  { id: 'lead', name: 'Lead chair', instrument: 'lead', fx: fx({ space: 'room', reverb: 0.3, comp: 0.42, drive: 0.12, eq: eq(-2, 0, 2, 1.5) }), tone: DEFAULT_TONE },
  { id: 'hall', name: 'Concert soloist', instrument: 'orchestral', fx: fx({ space: 'hall', reverb: 0.5, comp: 0.05 }), tone: DEFAULT_TONE },
  { id: 'flugel', name: 'Flugel ballad', instrument: 'flugel', fx: fx({ space: 'hall', reverb: 0.4, comp: 0.3, eq: eq(1.5, 0, 0, 1) }), tone: DEFAULT_TONE },
  { id: 'dub', name: 'Dub echo', instrument: 'classic', fx: fx({ space: 'room', reverb: 0.3, delay: 0.55, delaySync: true, delayTime: 0.45, feedback: 0.55, comp: 0.35 }), tone: DEFAULT_TONE },
  { id: 'grit', name: 'Overdriven', instrument: 'lead', fx: fx({ space: 'room', reverb: 0.25, drive: 0.6, comp: 0.55, eq: eq(-1, 2, 0, -3), volume: 0.75 }), tone: DEFAULT_TONE },
];
export function usePreset(p: Preset) { settings.set({ instrument: p.instrument, fx: p.fx, tone: p.tone, preset: p.id }); }
