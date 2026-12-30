import { expect, it } from 'vitest';
import { signature, spell } from '../src/ui/Staff';
const L = 'CDEFGAB'; const name = (m: number, s: number) => { const q = spell(m, s); return L[((q.step % 7) + 7) % 7] + ({ '': '', sharp: '#', flat: 'b', natural: 'n' } as any)[q.acc] + Math.floor(q.step / 7); };
it('spells notes the way the key signature implies', () => {
  expect(signature(2)).toBe(2); expect(signature(10)).toBe(-2); expect(signature(0)).toBe(0); expect(signature(5)).toBe(-1); expect(signature(9)).toBe(3);
  expect(name(60, 0)).toBe('C4'); expect(name(66, 0)).toBe('F#4'); expect(name(66, 1)).toBe('F4'); expect(name(70, 0)).toBe('Bb4'); expect(name(70, -1)).toBe('B4'); expect(name(71, -1)).toBe('Bn4'); expect(name(63, 0)).toBe('Eb4'); expect(name(59, -6)).toBe('C4'); expect(name(73, 2)).toBe('C5');
  for (const pc of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) for (const i of [0, 2, 4, 5, 7, 9, 11, 12]) expect(spell(60 + pc + i, signature(pc)).acc, `${pc}+${i}`).toBe('');
});
