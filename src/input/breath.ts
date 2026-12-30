/** Optional breath sources: the microphone, a MIDI breath controller or wind synth, and device tilt. */
import { engine } from '../audio/engine';
import { settings } from '../store/settings';
import { player } from '../trumpet/player';

export interface Live { mic: 'off' | 'on' | 'denied'; level: number; midi: string[]; midiState: 'off' | 'on' | 'none' | 'denied'; tilt: 'off' | 'on' | 'denied'; tiltValue: number }
export const live: Live = { mic: 'off', level: 0, midi: [], midiState: 'off', tilt: 'off', tiltValue: 0 };

/** Shared by mic and MIDI: turns a level into starting, shaping and stopping notes. */
let quietSince = 0;
export function drive(level: number, on = 0.09, off = 0.05) {
  const now = performance.now(); if (level > on || (player.blowing && level > off)) { quietSince = 0; const b = Math.max(0.04, (level - off) / (1 - off)); if (player.blowing) player.setBreath(b); else player.blow(b, level > 0.7 ? 0.3 : 0); }
  else if (player.blowing) { if (!quietSince) quietSince = now; if (now - quietSince > 25) { player.stop(); quietSince = 0; } }
}
/** 0..1 from a raw microphone level, using the player's own calibration. */
export function scaleMic(raw: number) { const { micFloor, micPeak, sensitivity } = settings.get(); const x = Math.log(Math.max(raw, 1e-6) / (micFloor * 1.7)) / Math.log(Math.max(1.5, micPeak / (micFloor * 1.7))); return Math.max(0, Math.min(1, x * (0.7 + 0.6 * sensitivity))); }

let stream: MediaStream | null = null, node: AudioWorkletNode | null = null, src: MediaStreamAudioSourceNode | null = null; let calibrating: ((v: number) => void) | null = null;
export async function startMic(): Promise<boolean> {
  if (stream) return true; if (!navigator.mediaDevices?.getUserMedia) { live.mic = 'denied'; return false; }
  try {
    const session = (navigator as any).audioSession; if (session) try { session.type = 'play-and-record'; } catch { /* older Safari */ }
    // Voice processing would treat breath as noise and remove it.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); const c = engine.ctx; src = c.createMediaStreamSource(stream); node = new AudioWorkletNode(c, 'pt-breath', { numberOfInputs: 1, numberOfOutputs: 0 }); src.connect(node); let sm = 0;
    node.port.onmessage = (e) => { const raw = e.data as number; if (calibrating) { calibrating(raw); return; } const v = scaleMic(raw); sm += (v - sm) * (v > sm ? 0.6 : 0.35); live.level = sm; if (settings.get().source === 'mic' && document.querySelector('.surface')) drive(sm); }; live.mic = 'on'; return true;
  } catch { live.mic = 'denied'; stopMic(); live.mic = 'denied'; return false; }
}
export function stopMic() { stream?.getTracks().forEach((t) => t.stop()); src?.disconnect(); node?.disconnect(); stream = null; node = null; src = null; live.mic = 'off'; live.level = 0; const session = (navigator as any).audioSession; if (session) try { session.type = 'playback'; } catch { /* older Safari */ } }
/** Listens for a while and returns a high percentile (blowing) or a typical level (silence). */
export function measure(ms: number, blowing: boolean, progress?: (v: number) => void): Promise<number> { return new Promise((res) => { const xs: number[] = []; calibrating = (v) => { xs.push(v); progress?.(v); }; setTimeout(() => { calibrating = null; xs.sort((a, b) => a - b); res(xs.length ? xs[Math.floor(xs.length * (blowing ? 0.8 : 0.9))] : 0); }, ms); }); }

let access: any = null; const heldNotes: number[] = []; let ccBreath = 0;
export async function startMidi(): Promise<boolean> {
  if (!(navigator as any).requestMIDIAccess) { live.midiState = 'none'; return false; }
  try {
    access = await (navigator as any).requestMIDIAccess(); const wire = () => { live.midi = []; for (const i of access.inputs.values()) { live.midi.push(i.name || 'MIDI input'); i.onmidimessage = onMidi; } }; wire(); access.onstatechange = wire; live.midiState = 'on'; return true;
  } catch { live.midiState = 'denied'; return false; }
}
function onMidi(e: { data: Uint8Array }) {
  const [s, a, b] = e.data, t = s & 0xf0; const wind = settings.get().source === 'midi'; if (!engine.ready || !document.querySelector('.surface')) return;
  if (t === 0xb0 && (a === 2 || a === 7 || a === 11)) { ccBreath = b / 127; live.level = ccBreath; if (wind) drive(ccBreath, 0.04, 0.02); }
  else if (t === 0xd0) { live.level = a / 127; if (wind) drive(a / 127, 0.04, 0.02); }
  else if (t === 0xe0) { player.bend = (((b << 7) | a) - 8192) / 40.96; player.setBreath(player.breath); }
  else if (t === 0x90 && b > 0) { const w = a - player.instrument.transposition; if (!player.finger(w)) return; heldNotes.push(a); if (!wind) { if (player.blowing) player.setBreath(b / 127); else player.blow(0.15 + 0.85 * (b / 127), b > 110 ? 0.4 : 0); } }
  else if (t === 0x80 || t === 0x90) { const i = heldNotes.indexOf(a); if (i >= 0) heldNotes.splice(i, 1); if (heldNotes.length) player.finger(heldNotes[heldNotes.length - 1] - player.instrument.transposition); else if (!wind) player.stop(); }
}

let base: number | null = null;
function onTilt(e: DeviceOrientationEvent) {
  const land = Math.abs((screen.orientation?.angle ?? (window as any).orientation ?? 0) % 180) === 90; const v = (land ? e.gamma : e.beta) ?? 0; if (base === null) base = v; let d = (v - base) / 28; d = Math.max(-1, Math.min(1, d)); live.tiltValue = d; player.tiltValue = d; const use = settings.get().tilt; if (use === 'plunger') player.setFx({ plunger: Math.max(0, Math.min(1, d * 1.4 * settings.get().tiltAmount + 0.1)) }); else if (player.blowing && (use === 'volume' || use === 'bend')) player.setBreath(player.breath);
}
export async function startTilt(): Promise<boolean> {
  const D = (window as any).DeviceOrientationEvent; if (!D) { live.tilt = 'denied'; return false; } try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') { live.tilt = 'denied'; return false; } } catch { live.tilt = 'denied'; return false; }
  base = null; addEventListener('deviceorientation', onTilt); live.tilt = 'on'; return true;
}
export function stopTilt() { removeEventListener('deviceorientation', onTilt); live.tilt = 'off'; live.tiltValue = 0; player.tiltValue = 0; }
export const levelTilt = () => { base = null; };

/** Brings back whatever was switched on last time. Called right after the first tap starts audio. */
let restored = false;
export async function restoreInputs() { if (restored) return; restored = true; const s = settings.get(); if (s.source === 'mic') { if (!(await startMic())) settings.set({ source: 'pad' }); } if (s.source === 'midi') { if (!(await startMidi())) settings.set({ source: 'pad' }); } if (s.tilt !== 'off') { if (!(await startTilt())) settings.set({ tilt: 'off' }); } }
