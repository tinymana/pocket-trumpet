import { expect, it } from 'vitest';
import { LESSONS } from '../src/learn/lessons';
import { lipSlots, standardWay } from '../src/trumpet/physics';
import { PROGRESSIONS } from '../src/band/progressions';
import { STYLES } from '../src/band/styles';
it('every lesson note is playable in beginner mode and bars add up', () => {
  const lanes = lipSlots('standard');
  for (const l of LESSONS) for (const c of l.cards) {
    const lists = c.kind === 'echo' ? c.phrases : 'notes' in c && c.notes ? [c.notes] : [];
    for (const n of lists.flat()) if (n.written !== null) { const w = standardWay(n.written); expect(w, `${l.id} ${c.title} ${n.written}`).toBeTruthy(); expect(lanes).toContain(w!.harmonic); }
    if ('meter' in c && c.meter) { let b = 0; for (const n of c.notes!) { b += n.beats; expect(b, `${c.title} crosses a bar line`).toBeLessThanOrEqual(c.meter); if (b === c.meter) b = 0; } expect(b, `${c.title} ends mid-bar`).toBe(0); }
    if (c.kind === 'jam') { expect(PROGRESSIONS.some((p) => p.id === c.form)).toBe(true); expect(STYLES.some((s) => s.id === c.style)).toBe(true); }
  }
});
