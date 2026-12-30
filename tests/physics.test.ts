import { describe, expect, it } from 'vitest';
import { fingeringTendency, lipSlots, resolveLip, standardWay, valveSemis, waysToPlay, writtenNote } from '../src/trumpet/physics';

// Typed from a standard beginning-band fingering chart, independent of the code under test.
const CHART: [string, number, string][] = [
  ['F#3', 54, '123'], ['G3', 55, '13'], ['Ab3', 56, '23'], ['A3', 57, '12'], ['Bb3', 58, '1'], ['B3', 59, '2'], ['C4', 60, '0'],
  ['C#4', 61, '123'], ['D4', 62, '13'], ['Eb4', 63, '23'], ['E4', 64, '12'], ['F4', 65, '1'], ['F#4', 66, '2'], ['G4', 67, '0'],
  ['Ab4', 68, '23'], ['A4', 69, '12'], ['Bb4', 70, '1'], ['B4', 71, '2'], ['C5', 72, '0'], ['C#5', 73, '12'], ['D5', 74, '1'],
  ['Eb5', 75, '2'], ['E5', 76, '0'], ['F5', 77, '1'], ['F#5', 78, '2'], ['G5', 79, '0'], ['Ab5', 80, '23'], ['A5', 81, '12'],
  ['Bb5', 82, '1'], ['B5', 83, '2'], ['C6', 84, '0'],
];
const mask = (s: string) => (s.includes('1') ? 1 : 0) | (s.includes('2') ? 2 : 0) | (s.includes('3') ? 4 : 0);

describe('fingerings', () => {
  it('matches the standard chart from low F# to high C', () => {
    for (const [name, midi, f] of CHART) {
      const way = standardWay(midi)!;
      expect(way.fingering, name).toBe(mask(f));
      expect(writtenNote(way.fingering, way.harmonic), name).toBe(midi);
    }
  });
  it('keeps the upper register consistent with the harmonic series', () => {
    for (let m = 85; m <= 96; m++) { const w = standardWay(m)!; expect(writtenNote(w.fingering, w.harmonic)).toBe(m); }
  });
  it('knows the open harmonics', () => {
    expect([2, 3, 4, 5, 6, 8].map((h) => writtenNote(0, h))).toEqual([60, 67, 72, 76, 79, 84]);
  });
  it('drops 2, 1 and 3 semitones', () => { expect([1, 2, 4].map(valveSemis)).toEqual([2, 1, 3]); });
  it('offers the usual alternates', () => {
    const f = (m: number) => waysToPlay(m).map((w) => `${w.fingering}/${w.harmonic}`);
    expect(f(76)).toContain('3/6'); // E5 on 1-2
    expect(f(69)).toContain('4/4'); // A4 on 3
    expect(f(74)).toContain('5/6'); // D5 on 1-3
    expect(f(67)).toContain('5/4'); // G4 on 1-3
    expect(f(76)[0]).toBe('0/5'); // standard first
  });
});

describe('intonation', () => {
  it('makes the long combinations sharp and the fifth and seventh harmonics flat', () => {
    expect(fingeringTendency(7, 3)).toBeGreaterThan(30);
    expect(fingeringTendency(5, 3)).toBeGreaterThan(10);
    expect(Math.abs(fingeringTendency(6, 2))).toBeLessThan(3);
    expect(fingeringTendency(0, 5)).toBeCloseTo(-13.7, 0);
    expect(fingeringTendency(0, 7)).toBeCloseTo(-31.2, 0);
  });
});

describe('lip', () => {
  const s = lipSlots('standard');
  it('snaps when locked and holds the lane against small wobbles', () => {
    expect(resolveLip(2.3, s, 1, 0, -1)).toMatchObject({ slot: 2, semis: 24 });
    expect(resolveLip(2.6, s, 1, 0, 2).slot).toBe(2);
    expect(resolveLip(2.8, s, 1, 0, 2).slot).toBe(3);
  });
  it('is continuous when free', () => {
    let last = resolveLip(0, s, 0, 0, -1).semis; let worst = 0;
    for (let p = 0; p <= 5; p += 0.005) { const v = resolveLip(p, s, 0, 0, -1).semis; worst = Math.max(worst, Math.abs(v - last)); last = v; }
    expect(worst).toBeLessThan(1);
    expect(last).toBeCloseTo(36, 1);
  });
});
