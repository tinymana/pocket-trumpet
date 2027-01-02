/**
 * The player: one place where fingers, breath and lips from any source become notes.
 *
 * Touch, keyboard, MIDI, microphone and tilt all feed this. It talks straight to the audio
 * thread and is read by the display once a frame, so React never sits between a finger and a sound.
 */
import { engine } from '../audio/engine';
import type { Ending } from '../audio/protocol';
import { conductor } from '../band/conductor';
import { feel } from '../input/haptics';
import { settings, type Settings } from '../store/settings';
import { instrumentById, type Instrument } from './instruments';
import { fingeringTendency, HARMONIC_SEMIS, lipSlots, resolveLip, standardWay, valveSemis, WRITTEN_PEDAL, writtenNote } from './physics';

export interface NoteEvent { type: 'on' | 'off'; written: number; velocity: number; fingering: number; harmonic: number; tongued: boolean; at: number }
export interface ControlEvent { at: number; breath: number; cents: number }

export class Player {
  valves: [number, number, number] = [0, 0, 0];
  blowing = false; breath = 0; lip = 0; slot = 0; harmonic = 2; semis = 12;
  slots: number[] = [2, 3, 4, 5, 6, 8]; lock = 1; assist = 1; instrument: Instrument;
  halfValve = false; flutter = false; growl = false; shaking = false; plunger = 0; bend = 0; tiltValue = 0;
  /** Cents from the tuning slide and from a wiggling finger. */
  slide = 0; wobble = 0;
  /** Vibrato the player is asking for right now, in cents. */
  private vib = 0; private heldSince = 0; private current = -1; private pendingTongue = false; private noteTimer = 0; private guard = 0;
  private listeners = new Set<(e: NoteEvent) => void>(); private controlListeners = new Set<(e: ControlEvent) => void>();

  constructor() {
    this.instrument = instrumentById(settings.get().instrument); this.configure(settings.get());
    settings.subscribe((s, old) => { if (s.mode !== old.mode || s.register !== old.register || s.pedals !== old.pedals || s.seventh !== old.seventh || s.lock !== old.lock || s.assist !== old.assist || s.instrument !== old.instrument || s.a4 !== old.a4 || s.tone !== old.tone) this.configure(s); });
  }

  configure(s: Settings) {
    const before = this.slots[this.slot]; this.instrument = instrumentById(s.instrument);
    this.lock = s.mode === 'beginner' ? 1 : s.lock[s.mode]; this.assist = s.mode === 'beginner' ? 1 : s.assist[s.mode];
    this.slots = lipSlots(s.register, s.pedals && s.mode !== 'beginner', s.seventh && s.mode === 'professional'); if (s.mode === 'beginner' && s.register !== 'standard') this.slots = lipSlots('standard');
    const i = this.slots.indexOf(before); this.slot = i >= 0 ? i : Math.min(this.slot, this.slots.length - 1); this.lip = this.slot;
    engine.setInstrument(this.instrument); engine.setTone({ ...s.tone, a4: s.a4, assist: this.assist }); this.aim(this.lip);
  }

  onNote(f: (e: NoteEvent) => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  onControl(f: (e: ControlEvent) => void) { this.controlListeners.add(f); return () => { this.controlListeners.delete(f); }; }

  get fingering() { return (this.valves[0] >= 0.5 ? 1 : 0) | (this.valves[1] >= 0.5 ? 2 : 0) | (this.valves[2] >= 0.5 ? 4 : 0); }
  /** The written note the current lips and valves aim at. */
  get written() { return writtenNote(this.fingering, this.harmonic); }
  /** Cents away from equal temperament that the player will hear, before the audio thread adds life. */
  get cents() { return (this.semis - HARMONIC_SEMIS[this.harmonic]) * 100 + (1 - this.assist) * (fingeringTendency(this.fingering, this.harmonic) - fingeringTendency(0, this.harmonic)) + this.bend + this.slide + this.wobble; }

  // ------------------------------------------------------------------ controls

  setValve(i: 0 | 1 | 2, down: boolean, depth = 1) {
    const v = down ? (this.halfValve ? 0.5 : depth) : 0; if (this.valves[i] === v) return;
    const was = this.valves[i]; this.valves[i] = v; if (settings.get().buttonSounds && ((was >= 0.5) !== (v >= 0.5) || v === 0.5)) engine.post({ t: 'valve', down });
    feel(down ? 'press' : 'lift'); this.send(); this.settleNote(false);
  }

  /** Moves the embouchure. pos is in lanes: 0 is the lowest harmonic. */
  aim(pos: number) {
    this.lip = Math.max(-0.4, Math.min(this.slots.length - 0.6, pos)); const r = resolveLip(this.lip, this.slots, this.halfValve ? Math.min(this.lock, 0.2) : this.lock, 1 - this.assist, this.slot);
    const changed = r.slot !== this.slot; this.slot = r.slot; this.harmonic = r.harmonic; this.semis = r.semis; this.send(); if (changed) { this.settleNote(false); if (this.blowing) feel('lane'); }
  }

  /** Live pitch from the hands: the slide and finger vibrato, in cents. */
  bendBy(slide: number, wobble: number) { if (Math.abs(slide - this.slide) + Math.abs(wobble - this.wobble) < 0.3) return; this.slide = slide; this.wobble = wobble; this.send(); }

  setBreath(b: number) { this.breath = Math.max(0, Math.min(1, b)); if (this.blowing) this.heldTick(); this.send(); }

  /** Air on. accent 0..1 hardens the start. */
  blow(b: number, accent = 0) { this.breath = Math.max(0.03, Math.min(1, b)); this.blowing = true; this.heldSince = performance.now(); this.vib = 0; this.send(); engine.strike(accent); this.settleNote(true); }

  /** Restarts the note without stopping the air. */
  tongue(accent = 0.15) { if (!this.blowing) return; this.heldSince = performance.now(); this.vib = 0; this.send(); engine.strike(accent); this.settleNote(true); }

  stop(how: Ending = 'release', length = 0.45) { if (!this.blowing) return; this.blowing = false; this.vib = 0; this.wobble = 0; engine.end(how, length); this.breath = 0; clearTimeout(this.noteTimer); if (this.current >= 0) { this.emit('off', this.current, false); this.current = -1; } }

  /** Plays a written note by itself, used by lessons and MIDI keyboards. */
  finger(written: number) { const w = standardWay(written); if (!w) return false; for (let i = 0; i < 3; i++) this.valves[i] = (w.fingering >> i) & 1; let s = this.slots.indexOf(w.harmonic); if (s < 0) { this.harmonic = w.harmonic; this.semis = HARMONIC_SEMIS[w.harmonic]; } else { this.slot = s; this.lip = s; this.harmonic = w.harmonic; this.semis = HARMONIC_SEMIS[w.harmonic]; } this.send(); return true; }

  setFx(p: Partial<Pick<Player, 'flutter' | 'growl' | 'shaking' | 'plunger' | 'halfValve'>>) {
    Object.assign(this, p); if ('halfValve' in p) { for (let i = 0; i < 3; i++) if (this.valves[i] > 0) this.valves[i] = this.halfValve ? 0.5 : 1; this.aim(this.lip); }
    const up = this.slots[Math.min(this.slots.length - 1, this.slot + 1)]; const shake = this.shaking ? Math.max(1.5, HARMONIC_SEMIS[up] - HARMONIC_SEMIS[this.harmonic]) : 0;
    engine.post({ t: 'fx', flutter: this.flutter ? 0.9 : 0, growl: this.growl ? 0.8 : 0, shake, plunger: this.plunger, vibRate: 0 }); this.send();
  }

  panic() { this.stop(); this.valves = [0, 0, 0]; this.slide = 0; this.bend = 0; this.setFx({ flutter: false, growl: false, shaking: false, halfValve: false }); this.send(); }

  // ------------------------------------------------------------------ inside

  /** Called once a frame by the display: brings vibrato in on held notes. */
  heldTick() {
    if (!this.blowing) return; const s = settings.get(); const t = (performance.now() - this.heldSince) / 1000; const auto = s.autoVibrato && s.mode !== 'professional';
    const want = auto ? Math.max(0, Math.min(1, (t - 0.45) / 0.7)) * s.vibratoDepth * 42 * (0.6 + 0.4 * this.breath) : s.tilt === 'vibrato' ? Math.abs(this.tiltValue) * s.tiltAmount * 90 : 0;
    if (Math.abs(want - this.vib) > 0.4) { this.vib = want; this.send(); }
  }

  private send() {
    const s = settings.get(); let b = this.blowing ? this.breath : 0; let bend = this.bend + this.slide + this.wobble;
    if (s.tilt === 'volume') b = Math.max(0, Math.min(1, b * (1 + this.tiltValue * s.tiltAmount))); if (s.tilt === 'bend') bend += this.tiltValue * s.tiltAmount * 100;
    engine.control(b, this.semis, this.valves, this.vib, bend);
    if (this.blowing) this.controlListeners.forEach((f) => f({ at: engine.ready ? engine.ctx.currentTime : 0, breath: b, cents: this.cents }));
  }

  /** Reports note changes to lessons, the band and the recorder. Waits a moment so two valves landing 10 ms apart count as one note. */
  private settleNote(tongued: boolean) {
    if (!this.blowing) return; if (tongued) this.pendingTongue = true; const id = ++this.guard; clearTimeout(this.noteTimer);
    const fire = () => {
      if (id !== this.guard || !this.blowing) return; const w = this.written; const t = this.pendingTongue; this.pendingTongue = false; if (w === this.current && !t) return;
      if (this.current >= 0) this.emit('off', this.current, false); this.current = w; this.heldSince = Math.max(this.heldSince, performance.now() - 250); this.emit('on', w, t); conductor.hear(this.breath);
    };
    if (tongued && this.current < 0) fire(); else this.noteTimer = window.setTimeout(fire, 28);
  }
  private emit(type: 'on' | 'off', written: number, tongued: boolean) { const e: NoteEvent = { type, written, velocity: this.breath, fingering: this.fingering, harmonic: this.harmonic, tongued, at: engine.ready ? engine.ctx.currentTime : 0 }; this.listeners.forEach((f) => f(e)); }

  /** Notes each lane gives with the valves as they are now. */
  laneNotes(f = this.fingering): number[] { return this.slots.map((h) => WRITTEN_PEDAL + HARMONIC_SEMIS[h] - valveSemis(f)); }
}

export const player = new Player();
