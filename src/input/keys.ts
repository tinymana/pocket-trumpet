/**
 * Playing on a computer keyboard with both hands.
 *
 * Left hand: lips and air. Each key is a harmonic; holding it blows. Right hand: the three valves
 * under the first three fingers, with the slide and vibrato under the little finger. Thumbs tongue.
 * Nearly everything sits on the home row, because cheap keyboards only confuse chords that span rows.
 *
 * Codes are physical positions, so the hands stay put on any language layout. The names shown on
 * screen come from the real layout where the browser will tell us.
 */
import { useSyncExternalStore } from 'react';
import { settings, useSettings } from '../store/settings';
import type { Player } from '../trumpet/player';
import type { Slide } from '../ui/surface/slide';

/** Harmonic to key. The octave above high C carries on along the row above. */
export const LIP_KEY: Record<number, string> = { 1: 'KeyZ', 2: 'KeyA', 3: 'KeyS', 4: 'KeyD', 5: 'KeyF', 6: 'KeyG', 7: 'KeyQ', 8: 'KeyW', 9: 'KeyE', 10: 'KeyR', 12: 'KeyT', 16: 'Digit5' };
export const VALVE_KEY = ['KeyJ', 'KeyK', 'KeyL'] as const;
export type Act = 'tongue' | 'louder' | 'softer' | 'vibrato' | 'slideUp' | 'slideDown' | 'fall' | 'doit' | 'half' | 'shake' | 'flutter' | 'growl' | 'wah' | 'levelUp' | 'levelDown';
export const ACT_KEY: Record<string, Act> = { Space: 'tongue', ShiftLeft: 'louder', ShiftRight: 'louder', KeyC: 'softer', Semicolon: 'vibrato', KeyP: 'slideUp', Slash: 'slideDown', Quote: 'fall', BracketLeft: 'doit', KeyX: 'half', KeyV: 'shake', KeyB: 'flutter', KeyN: 'growl', KeyM: 'wah', ArrowUp: 'levelUp', ArrowDown: 'levelDown' };
const HARMONIC: Record<string, number> = Object.fromEntries(Object.entries(LIP_KEY).map(([h, k]) => [k, +h]));

const PAIRS = ['QP', 'WO', 'EI', 'RU', 'TY', 'SL', 'DK', 'FJ', 'GH', 'VM', 'BN'];
export const MIRROR: Record<string, string> = { KeyA: 'Semicolon', Semicolon: 'KeyA', KeyZ: 'Slash', Slash: 'KeyZ', KeyX: 'Period', Period: 'KeyX', KeyC: 'Comma', Comma: 'KeyC', Digit5: 'Digit6', Digit6: 'Digit5' };
for (const [a, b] of PAIRS) { MIRROR['Key' + a] = 'Key' + b; MIRROR['Key' + b] = 'Key' + a; }
/** The same map with the hands swapped, for left-handed players. Works in both directions. */
export const physical = (code: string) => (settings.get().lefty ? MIRROR[code] ?? code : code);

// -------------------------------------------------------------- what to print on a key
const US: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Semicolon: ';', Slash: '/', Quote: '’', BracketLeft: '[', Comma: ',', Period: '.', ArrowUp: '↑', ArrowDown: '↓' };
let layout: Map<string, string> | null = null, seen = false, version = 0; const subs = new Set<() => void>(); const bump = () => { version++; subs.forEach((f) => f()); };
export const nameAt = (code: string) => (layout?.get(code) || US[code] || code.replace(/^(Key|Digit)/, '')).replace(/^.$/, (c) => (c === "'" ? '’' : c.toUpperCase()));
export const keyName = (code: string) => nameAt(physical(code));
/** Fills in {KeyA}-style places in a lesson's text. */
export const withKeys = (s: string) => s.replace(/\{(\w+)\}/g, (_, c: string) => keyName(c));

if (typeof window !== 'undefined') {
  seen = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // a tablet with a keyboard attached looks like a tablet until a key is pressed
  addEventListener('keydown', (e) => { if (!seen && (HARMONIC[e.code] || ACT_KEY[e.code] || (VALVE_KEY as readonly string[]).includes(e.code)) && !/INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName ?? '')) { seen = true; bump(); } }, true);
  try { (navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => { layout = m; bump(); }, () => { /* not allowed inside some frames */ }); } catch { /* same */ }
}
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** True when there is a real keyboard here. */
export function useHasKeys() { useSyncExternalStore(sub, () => version); return seen; }
/** True when the key names should be shown on the instrument. Changes identity with the layout. */
export function useKeyLabels(): number { const v = useSyncExternalStore(sub, () => version), on = useSettings((s) => s.showKeys); return seen && on ? v + 1 : 0; }

// -------------------------------------------------------------- playing
type Horn = Pick<Player, 'slots' | 'slot' | 'blowing' | 'aim' | 'blow' | 'stop' | 'tongue' | 'setBreath' | 'setFx'>;
interface Hooks {
  valve: (i: 0 | 1 | 2, down: boolean) => void;
  /** Keys supply the air, as opposed to a microphone or breath controller. */
  air: () => boolean;
  /** Called when the last lip key lifts. True if a finger or mouse on the lip bar takes the note over. */
  handOver: () => boolean;
}
/** Everyday loudness, moved by the up and down keys. Kept while the app is open. */
let rest = 0.62;
const FX = { half: 'halfValve', shake: 'shaking', flutter: 'flutter', growl: 'growl' } as const;

export class KeyPlayer {
  breath = rest; private held = new Set<string>(); private lips: number[] = []; private bySpace = false; private phase = 0; private depth = 0;
  constructor(private horn: Horn, private slide: Pick<Slide, 'push'>, private on: Hooks) {}

  private doing(a: Act) { for (const c of this.held) if (ACT_KEY[c] === a) return true; return false; }
  private get target() { const up = this.doing('louder'), down = this.doing('softer'); return up === down ? rest : up ? 1 : 0.16; }
  get sounding() { return this.lips.length > 0 || this.bySpace; }

  /** Lane for a key. Q stands in for high C while the seventh harmonic is off. */
  private lane(code: string) { const h = HARMONIC[code]; if (!h) return -1; const i = this.horn.slots.indexOf(h); return i < 0 && h === 7 ? this.horn.slots.indexOf(8) : i; }
  private sound(lane: number) {
    this.horn.aim(lane); if (!this.on.air()) return; if (this.horn.blowing) return;
    this.breath = this.target; this.horn.blow(this.breath, this.doing('louder') ? 0.45 : 0);
  }

  /** Takes a key going down. Returns false if the key means nothing here. */
  down(code: string, pro: boolean): boolean {
    const v = (VALVE_KEY as readonly string[]).indexOf(code), lane = this.lane(code), act = ACT_KEY[code]; if (v < 0 && lane < 0 && !act) return false; if (act === 'half' && !pro) return true; if (this.held.has(code)) return true; this.held.add(code);
    if (v >= 0) this.on.valve(v as 0 | 1 | 2, true); else if (lane >= 0) { this.lips.push(lane); this.bySpace = false; this.sound(lane); }
    else if (act === 'tongue') { if (this.horn.blowing) this.horn.tongue(this.doing('louder') ? 0.5 : 0.2); else if (this.on.air()) { this.bySpace = true; this.sound(this.horn.slot); } }
    else if (act === 'fall' || act === 'doit') { if (this.horn.blowing && this.on.air()) { this.horn.stop(act, act === 'fall' ? 0.35 + 0.35 * this.breath : 0.4); this.lips = []; this.bySpace = false; } }
    else if (act === 'slideUp' || act === 'slideDown') this.push(); else if (act === 'wah') this.horn.setFx({ plunger: 1 }); else if (act in FX) this.horn.setFx({ [FX[act as keyof typeof FX]]: true });
    return true;
  }

  up(code: string) {
    if (!this.held.delete(code)) return; const v = (VALVE_KEY as readonly string[]).indexOf(code), lane = this.lane(code), act = ACT_KEY[code];
    if (v >= 0) this.on.valve(v as 0 | 1 | 2, false);
    else if (lane >= 0) { const i = this.lips.lastIndexOf(lane); if (i < 0) return; this.lips.splice(i, 1); if (this.lips.length) this.sound(this.lips[this.lips.length - 1]); else this.end(); }
    else if (act === 'tongue') { if (this.bySpace) { this.bySpace = false; this.end(); } }
    else if (act === 'slideUp' || act === 'slideDown') this.push(); else if (act === 'wah') this.horn.setFx({ plunger: 0 }); else if (act && act in FX) this.horn.setFx({ [FX[act as keyof typeof FX]]: false });
  }
  private end() { if (!this.on.handOver() && this.on.air()) this.horn.stop(); }
  private push() { this.slide.push((this.doing('slideUp') ? 1 : 0) - (this.doing('slideDown') ? 1 : 0)); }

  /** Once a frame. Shapes the air and returns the vibrato, in cents. */
  tick(dt: number, width: number): number {
    const step = (this.doing('levelUp') ? 1 : 0) - (this.doing('levelDown') ? 1 : 0); if (step) rest = Math.max(0.12, Math.min(1, rest + step * dt * 0.6));
    if (this.sounding && this.horn.blowing && this.on.air()) { const t = this.target, q = this.breath + (t - this.breath) * (1 - Math.exp(-dt / (t > this.breath ? 0.2 : 0.26))); if (Math.abs(q - this.breath) > 0.0005) { this.breath = q; this.horn.setBreath(q); } }
    const want = this.doing('vibrato') ? 1 : 0; this.depth += (want - this.depth) * (1 - Math.exp(-dt / (want ? 0.12 : 0.05))); if (this.depth < 0.01) { this.depth = 0; this.phase = 0; return 0; }
    this.phase += dt * 5.4 * Math.PI * 2; return Math.sin(this.phase) * this.depth * (10 + 40 * width);
  }

  /** Lets go of everything, for when the window loses the keyboard. */
  release() { for (const c of [...this.held]) this.up(c); this.held.clear(); this.lips = []; this.bySpace = false; this.depth = 0; this.slide.push(0); }
}
