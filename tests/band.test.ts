import { describe, expect, it } from 'vitest';
import { barHits, makeBand, swingTime } from '../src/band/conductor';
import { PROGRESSIONS, progressionBars } from '../src/band/progressions';
import { STYLES } from '../src/band/styles';
import { makeRng, type BarContext } from '../src/band/types';
import { chordScale, chordTones, parseChord, readChart, chordName } from '../src/music/chords';
import { pc } from '../src/music/notes';

function run(styleIdx: number, beats: number, energy = 0.6, complexity = 0.6, bars = 32) {
  const style = STYLES[styleIdx], rng = makeRng(99 + styleIdx), band = makeBand(style); const form = progressionBars(PROGRESSIONS.find((p) => p.id === style.form)!, 5);
  return Array.from({ length: bars }, (_, i) => {
    const f = i % form.length; const c: BarContext = { bar: form[f], next: form[(f + 1) % form.length], index: i, form: f, chorus: Math.floor(i / form.length), lastChorus: false, beats, bpm: style.tempo, phraseEnd: (f + 1) % 4 === 0, sectionEnd: f === form.length - 1, topOfForm: f === 0, energy, complexity, soloist: 0.4, resting: 0, rng };
    return { c, hits: barHits(band, c) };
  });
}

describe('band', () => {
  it('has every style asked for', () => { expect(STYLES.length).toBe(20); for (const s of STYLES) expect(PROGRESSIONS.some((p) => p.id === s.form), s.id).toBe(true); });
  for (const [i, s] of STYLES.entries()) it(`${s.name}: everyone plays, in time and in range, in any meter`, () => {
    for (const beats of [2, 3, 4, 5, 7]) {
      const all = run(i, beats); const flat = all.flatMap((b) => b.hits);
      for (const p of ['piano', 'bass', 'drums']) expect(flat.filter((h) => h.part === p).length, `${p} in ${beats}`).toBeGreaterThan(beats * 6);
      for (const h of flat) {
        expect(Number.isFinite(h.t) && h.t >= 0 && h.t < beats, `${h.part} ${h.k} at ${h.t} in ${beats}`).toBe(true); expect(h.v).toBeGreaterThan(0); expect(h.v).toBeLessThanOrEqual(1); expect(h.d).toBeGreaterThan(0);
        if (h.part === 'bass') { expect(h.m).toBeGreaterThanOrEqual(24); expect(h.m).toBeLessThanOrEqual(58); }
        if (h.part === 'piano') { expect(h.m).toBeGreaterThanOrEqual(36); expect(h.m).toBeLessThanOrEqual(92); }
      }
    }
  });
  it('walks through the changes: a chord tone on beat one, small steps, half-step approaches', () => {
    let ones = 0, total = 0, leaps = 0, notes = 0, last = 0;
    for (const { c, hits } of run(0, 4, 0.7, 0.6, 96)) { const bass = hits.filter((h) => h.part === 'bass' && h.t % 1 === 0); total++; if (chordTones(c.bar[0]).includes(pc(bass[0].m!))) ones++; for (const b of bass) { if (last && Math.abs(b.m! - last) > 7) leaps++; last = b.m!; notes++; } }
    expect(ones / total).toBeGreaterThan(0.97); expect(leaps / notes).toBeLessThan(0.06);
  });
  it('voices chords with chord tones and tensions only, moving the hands little', () => {
    let move = 0, n = 0; let prev: number[] | null = null;
    for (const { c, hits } of run(0, 4, 0.6, 0.6, 64)) for (const t of new Set(hits.filter((h) => h.part === 'piano').map((h) => h.t))) {
      const v = hits.filter((h) => h.part === 'piano' && h.t === t).map((h) => h.m!); const ch = t >= 3.49 ? c.next[0] : c.bar[Math.min(c.bar.length - 1, Math.floor(((t + 0.01) / 4) * c.bar.length))];
      for (const m of v) expect([...chordScale(ch), ...chordTones(ch)].concat([1, 3, 8].map((i) => pc(ch.root + i))), chordName(ch)).toContain(pc(m));
      if (prev && prev.length === v.length) { move += v.reduce((s, m, i) => s + Math.abs(m - prev![i]), 0) / v.length; n++; } prev = v;
    }
    expect(move / n).toBeLessThan(3.2);
  });
  it('gives a busy soloist space', () => {
    const count = (soloist: number, resting: number) => { const rng = makeRng(5), band = makeBand(STYLES[0]); const form = progressionBars(PROGRESSIONS[1], 5); let k = 0; for (let i = 0; i < 240; i++) { const f = i % 12; const h = barHits(band, { bar: form[f], next: form[(f + 1) % 12], index: i, form: f, chorus: 0, lastChorus: false, beats: 4, bpm: 140, phraseEnd: false, sectionEnd: false, topOfForm: false, energy: 0.6, complexity: 0.6, soloist, resting, rng }); k += new Set(h.filter((x) => x.part === 'piano').map((x) => x.t)).size; } return k; };
    expect(count(1, 0)).toBeLessThan(count(0, 4) * 0.75);
  });
  it('swings eighths, not quarters', () => { expect(swingTime(1.5, 66, 8)).toBeCloseTo(1.66); expect(swingTime(2, 66, 8)).toBe(2); expect(swingTime(0.25, 60, 16)).toBeCloseTo(0.3); expect(swingTime(0.5, 60, 16)).toBeCloseTo(0.5); });
});

describe('charts', () => {
  it('reads the chord symbols people type', () => {
    for (const [t, q] of [['Dm7', 'm7'], ['G7', '7'], ['Cmaj7', 'maj7'], ['Bm7b5', 'm7b5'], ['F#dim', 'dim7'], ['Bb', 'maj'], ['E-7', 'm7'], ['A7alt', '7alt'], ['C6/9', '6'], ['Fsus4', '7sus'], ['G13', '13'], ['AbM7', 'maj7'], ['CmMaj7', 'mMaj7'], ['Eb7#11', '7#11'], ['D7b9', '7b9'], ['Am', 'm'], ['D/F#', 'maj']] as const) expect(parseChord(t)?.quality, t).toBe(q);
    expect(readChart('Dm7 G7 | Cmaj7 | %').bars.length).toBe(3); expect(readChart('Dm7 | H7').error).toContain('H7'); expect(readChart('').error).toBeTruthy();
  });
  it('transposes every preset to every key', () => { for (const p of PROGRESSIONS) for (let k = 0; k < 12; k++) expect(progressionBars(p, k).every((b) => b.length > 0)).toBe(true); expect(progressionBars(PROGRESSIONS[3], 0).map((b) => chordName(b[0]))).toEqual(['Dm7', 'G7', 'Cmaj7', 'Cmaj7']); });
});
