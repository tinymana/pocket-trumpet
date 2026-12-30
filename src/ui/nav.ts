import { useSyncExternalStore } from 'react';
export type Screen = 'home' | 'play' | 'learn' | 'jam' | 'practice' | 'studio' | 'settings' | 'exercise' | 'chart' | 'stage';
export interface Place { screen: Screen; param?: string }
let stack: Place[] = [{ screen: 'home' }]; const subs = new Set<() => void>(); const tell = () => subs.forEach((f) => f());
let guarded = false;
/** Screen history. The browser's back button and gesture walk it too. */
export const nav = {
  go(screen: Screen, param?: string) { stack = [...stack, { screen, param }]; try { history.pushState({ n: stack.length }, ''); guarded = true; } catch { guarded = false; } tell(); },
  back() { if (stack.length > 1) { if (guarded) { try { history.back(); return; } catch { /* sandboxed */ } } stack = stack.slice(0, -1); tell(); } },
  popped() { if (stack.length > 1) { stack = stack.slice(0, -1); tell(); } },
  home() { stack = [{ screen: 'home' }]; tell(); },
};
if (typeof addEventListener === 'function') addEventListener('popstate', () => nav.popped());
export const usePlace = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => stack[stack.length - 1]);
