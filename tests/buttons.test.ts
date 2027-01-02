import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine } from '../src/audio/engine';
import { feel } from '../src/input/haptics';
import { settings } from '../src/store/settings';
import { Player } from '../src/trumpet/player';

describe('button sounds', () => {
  let sent: string[] = [];
  beforeEach(() => { sent = []; vi.stubGlobal('window', globalThis); vi.spyOn(engine, 'post').mockImplementation((m) => { sent.push(m.t); }); });
  afterEach(() => { settings.set({ buttonSounds: true }); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const press = () => { const p = new Player(); p.setValve(0, true); p.setValve(0, false); feel('lane'); feel('detent'); return p; };

  it('clicks and knocks by default', () => { press(); expect(sent).toContain('valve'); expect(sent).toContain('thump'); });
  it('makes neither sound when muted, and still moves the valves', () => { settings.set({ buttonSounds: false }); press(); expect(sent).not.toContain('valve'); expect(sent).not.toContain('thump'); expect(sent).toContain('c'); });
});
