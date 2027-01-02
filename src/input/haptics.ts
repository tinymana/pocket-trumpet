/**
 * Everything the hand feels goes through here.
 *
 * Android browsers can drive the vibration motor. iPhone browsers cannot, so there the audio
 * engine plays a short low thump that the speaker passes into the body of the phone. If the app
 * runs inside a native shell with the Capacitor Haptics plugin, the real haptic engine is used.
 */
import { engine } from '../audio/engine';
import { settings } from '../store/settings';

export type Feel = 'press' | 'lift' | 'lane' | 'detent' | 'home';
const MS: Record<Feel, number> = { press: 11, lift: 5, lane: 6, detent: 4, home: 7 };
const STYLE: Record<Feel, string> = { press: 'HEAVY', lift: 'LIGHT', lane: 'MEDIUM', detent: 'LIGHT', home: 'MEDIUM' };
const THUMP: Record<Feel, number> = { press: 1, lift: 0.32, lane: 0.42, detent: 0.26, home: 0.4 };

const native = () => (globalThis as any).Capacitor?.isNativePlatform?.() ? (globalThis as any).Capacitor?.Plugins?.Haptics : null;
export const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator && !/iPhone|iPad|iPod/.test(navigator.userAgent);
export const feelKind = (): 'native' | 'motor' | 'thump' => (native() ? 'native' : canVibrate ? 'motor' : 'thump');

/** Keys and mice have a feel of their own, so the knock is only for hands on the glass. */
let onGlass = true;
export const handsOnGlass = (yes: boolean) => { onGlass = yes; };

export function feel(f: Feel) {
  if (!onGlass) return;
  const s = settings.get(); if (!s.haptics || s.feel <= 0) return; const n = native();
  if (n) { void n.impact({ style: STYLE[f] }).catch(() => {}); return; }
  if (canVibrate) navigator.vibrate(Math.max(3, Math.round(MS[f] * (0.6 + 0.8 * s.feel))));
  // Phones with a motor still get a trace of the knock, so the press is heard as well as felt.
  if (s.buttonSounds) engine.post({ t: 'thump', level: THUMP[f] * s.feel * (canVibrate ? 0.35 : 1) });
}
