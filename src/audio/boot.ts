/** Connects saved settings to the audio engine and starts it on the first touch. */
import { instrumentById } from '../trumpet/instruments';
import { player } from '../trumpet/player';
import { settings } from '../store/settings';
import { engine } from './engine';

export const BASE = import.meta.env.BASE_URL;
let up = false;

function applyAll() {
  const s = settings.get(); engine.setFx(s.fx, s.jam.bpm); engine.setMaster(s.master); engine.setBandLevel(s.jam.bandLevel); engine.setClickLevel(s.clickLevel); player.configure(s);
}
export async function ensureAudio(): Promise<void> {
  await engine.start(BASE, instrumentById(settings.get().instrument)); if (up) return; up = true; applyAll();
  settings.subscribe((s, o) => {
    if (s.fx !== o.fx || s.jam.bpm !== o.jam.bpm) engine.setFx(s.fx, s.jam.bpm); if (s.master !== o.master) engine.setMaster(s.master); if (s.jam.bandLevel !== o.jam.bandLevel) engine.setBandLevel(s.jam.bandLevel); if (s.clickLevel !== o.clickLevel) engine.setClickLevel(s.clickLevel);
  });
  // iOS suspends audio on calls, Siri and app switches. Wake it on the next touch.
  const wake = () => { if (engine.ctx.state !== 'running') void engine.ctx.resume(); }; addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
}

let lock: any = null;
/** Keeps the screen on while an instrument screen is open. */
export function stayAwake(on: boolean) {
  const ask = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { lock = null; } };
  if (on) { void ask(); document.addEventListener('visibilitychange', again); } else { document.removeEventListener('visibilitychange', again); void lock?.release?.(); lock = null; }
  function again() { if (!document.hidden) void ask(); }
}
