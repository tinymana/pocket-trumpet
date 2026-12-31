import type { CSSProperties } from 'react';
import { ACT_KEY, LIP_KEY, nameAt, physical, useHasKeys, VALVE_KEY, type Act } from '../input/keys';
import { displayMidi, octave, pcName } from '../music/notes';
import { useSettings } from '../store/settings';
import { player } from '../trumpet/player';
import { Sheet } from './controls';

/** Physical rows, with how far each starts in from the left, in key widths. */
const ROWS: { at: number; keys: string[] }[] = [
  { at: 0.5, keys: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft'] },
  { at: 0.75, keys: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'] },
  { at: 0, keys: ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight'] },
  { at: 3.25, keys: ['Space'] },
];
const WIDE: Record<string, number> = { ShiftLeft: 1.25, ShiftRight: 1, Space: 5.5 };
const WHAT: Partial<Record<Act, string>> = { tongue: 'tongue', louder: 'louder', softer: 'softer', vibrato: 'vibrato', slideUp: 'bend up', slideDown: 'bend down', fall: 'fall', doit: 'doit', half: 'half valve', shake: 'shake', flutter: 'flutter', growl: 'growl', wah: 'wah' };

/** A picture of the keyboard with every key that does something. */
export function KeyMap() {
  const s = useSettings((x) => x); useHasKeys(); const notes = player.laneNotes(0); const does = new Map<string, { kind: 'lip' | 'valve' | 'act'; text: string; sub?: string }>();
  player.slots.forEach((h, i) => { const m = displayMidi(notes[i], s.view, player.instrument.transposition); does.set(physical(LIP_KEY[h]), { kind: 'lip', text: pcName(m), sub: String(octave(m)) }); });
  VALVE_KEY.forEach((k, i) => does.set(physical(k), { kind: 'valve', text: `valve ${i + 1}` }));
  for (const [k, a] of Object.entries(ACT_KEY)) if (WHAT[a] && !(a === 'half' && s.mode === 'beginner') && !(a === 'wah' && s.instrument !== 'plunger')) does.set(physical(k), { kind: 'act', text: WHAT[a]! });
  return <div className="keymap">{ROWS.map((r, i) => { let x = r.at; return r.keys.map((k) => { const w = WIDE[k] ?? 1, d = does.get(k), left = x; x += w; return <div key={k} className={`key ${d?.kind ?? 'idle'}`} style={{ '--x': left, '--y': i, '--w': w } as CSSProperties}><b>{nameAt(k)}</b>{d && <small>{d.text}{d.sub && <sub>{d.sub}</sub>}</small>}</div>; }); })}</div>;
}

export function KeyMapSheet({ onClose }: { onClose: () => void }) {
  const s = useSettings((x) => x), lip = s.lefty ? 'right' : 'left', valve = s.lefty ? 'left' : 'right';
  return <Sheet title="Computer keys" onClose={onClose} wide><KeyMap /><div className="keynotes">
    <p><b>Lips, {lip} hand</b>Hold a key to blow, let go to stop. Press the next one before you lift the last to slur. The notes shown are with no valves down.</p>
    <p><b>Valves, {valve} hand</b>First three fingers, as on the horn. Your little finger has vibrato at home, with the slide above and below it. Hold longer to bend further.</p>
    <p><b>Air and tongue</b>Space starts the note again without stopping the air. Hold louder or softer for a swell or a fade. The up and down arrows set how loud you normally play. In a jam, Enter starts and stops the band.</p></div></Sheet>;
}
