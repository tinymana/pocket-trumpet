import { pc, pcName, type Spelling } from './notes';

export interface Chord { root: number; quality: Quality; bass?: number }

/** intervals: chord tones. colour: tensions a jazz player adds. scale: notes that fit over it. */
interface Kind { tones: number[]; colour: number[]; scale: number[]; label: string }

const major = [0, 2, 4, 5, 7, 9, 11], lydian = [0, 2, 4, 6, 7, 9, 11], mixo = [0, 2, 4, 5, 7, 9, 10], dorian = [0, 2, 3, 5, 7, 9, 10];
const KINDS = {
  maj: { tones: [0, 4, 7], colour: [2], scale: major, label: '' },
  maj7: { tones: [0, 4, 7, 11], colour: [2, 9], scale: lydian, label: 'maj7' },
  '6': { tones: [0, 4, 7, 9], colour: [2], scale: major, label: '6' },
  '7': { tones: [0, 4, 7, 10], colour: [2, 9], scale: mixo, label: '7' },
  '9': { tones: [0, 4, 7, 10, 2], colour: [9], scale: mixo, label: '9' },
  '13': { tones: [0, 4, 7, 10, 9], colour: [2], scale: mixo, label: '13' },
  '7sus': { tones: [0, 5, 7, 10], colour: [2, 9], scale: mixo, label: '7sus' },
  '7b9': { tones: [0, 4, 7, 10], colour: [1, 8], scale: [0, 1, 4, 5, 7, 8, 10], label: '7♭9' },
  '7alt': { tones: [0, 4, 8, 10], colour: [3, 1], scale: [0, 1, 3, 4, 6, 8, 10], label: '7alt' },
  '7#11': { tones: [0, 4, 7, 10], colour: [6, 9], scale: [0, 2, 4, 6, 7, 9, 10], label: '7♯11' },
  m: { tones: [0, 3, 7], colour: [2], scale: dorian, label: 'm' },
  m7: { tones: [0, 3, 7, 10], colour: [2, 5], scale: dorian, label: 'm7' },
  m9: { tones: [0, 3, 7, 10, 2], colour: [5], scale: dorian, label: 'm9' },
  m6: { tones: [0, 3, 7, 9], colour: [2], scale: [0, 2, 3, 5, 7, 9, 11], label: 'm6' },
  mMaj7: { tones: [0, 3, 7, 11], colour: [2], scale: [0, 2, 3, 5, 7, 9, 11], label: 'm(maj7)' },
  m7b5: { tones: [0, 3, 6, 10], colour: [5], scale: [0, 1, 3, 5, 6, 8, 10], label: 'm7♭5' },
  dim7: { tones: [0, 3, 6, 9], colour: [2], scale: [0, 2, 3, 5, 6, 8, 9, 11], label: '°7' },
  sus: { tones: [0, 5, 7], colour: [2], scale: mixo, label: 'sus' },
} satisfies Record<string, Kind>;

export type Quality = keyof typeof KINDS;
export const kind = (q: Quality): Kind => KINDS[q];
export const chordTones = (c: Chord) => KINDS[c.quality].tones.map((i) => pc(c.root + i));
export const chordScale = (c: Chord) => KINDS[c.quality].scale.map((i) => pc(c.root + i));
export const isMinor = (q: Quality) => q.startsWith('m') && !q.startsWith('maj') || q === 'dim7';
export const isDominant = (q: Quality) => /^(7|9|13)/.test(q);
export const transposeChord = (c: Chord, n: number): Chord => ({ ...c, root: pc(c.root + n), bass: c.bass === undefined ? undefined : pc(c.bass + n) });
export const chordName = (c: Chord, s: Spelling = 'common') => pcName(c.root, s) + KINDS[c.quality].label + (c.bass !== undefined ? '/' + pcName(c.bass, s) : '');

const ALIASES: [RegExp, Quality][] = [
  [/^(m|min|-|mi)([Mm]aj7|M7|Δ7?)$/, 'mMaj7'], [/^(m|min|-|mi)7?(b5|♭5|-5)$|^ø7?$|^m7\(b5\)$/, 'm7b5'], [/^(dim|°|o)7?$/, 'dim7'],
  [/^(m|min|-|mi)(9|11)$/, 'm9'], [/^(m|min|-|mi)(6|69|6\/9)$/, 'm6'], [/^(m|min|-|mi)7$/, 'm7'], [/^(m|min|-|mi)$/, 'm'],
  [/^([Mm]aj|M|Δ)(7|9|13)?$|^Δ$|^maj7#11$/, 'maj7'], [/^(6|69|6\/9)$/, '6'], [/^(7|9|13)?sus(4|2)?$/, '7sus'], [/^7alt$|^alt$|^7#9$|^7#5$|^7\+$|^\+7$/, '7alt'],
  [/^(7|13)b9$|^7♭9$/, '7b9'], [/^(7|9|13)#11$|^7b5$/, '7#11'], [/^13$/, '13'], [/^9$/, '9'], [/^7$/, '7'], [/^$/, 'maj'],
];
const PCS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseChord(text: string): Chord | null {
  const m = text.trim().replace('♭', 'b').replace('♯', '#').match(/^([A-G])([b#]?)([^/]*)(?:\/([A-G])([b#]?))?$/) ?? text.trim().match(/^([A-G])([b#]?)(6\/9|m6\/9)$/);
  if (!m) return null;
  const acc = (s?: string) => (s === 'b' ? -1 : s === '#' ? 1 : 0);
  const q = ALIASES.find(([r]) => r.test(m[3])); if (!q) return null;
  return { root: pc(PCS[m[1]] + acc(m[2])), quality: q[1], ...(m[4] ? { bass: pc(PCS[m[4]] + acc(m[5])) } : {}) };
}

const ROMAN: Record<string, number> = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
function parseDegree(text: string): Chord {
  const m = text.match(/^([b#]?)(VII|VI|IV|V|III|II|I)(.*)$/)!;
  const q = ALIASES.find(([r]) => r.test(m[3]))![1];
  return { root: pc(ROMAN[m[2]] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0)), quality: q };
}

/** A bar holds one or more chords, spread evenly over its beats. */
export type Bar = Chord[];

/** "IIm7 V7 | Imaj7 | %" relative to a key centre given as a pitch class. */
export function degreesToBars(text: string, key: number): Bar[] {
  const bars: Bar[] = [];
  for (const b of text.split('|').map((x) => x.trim()).filter(Boolean)) bars.push(b === '%' ? bars[bars.length - 1] : b.split(/\s+/).map((d) => transposeChord(parseDegree(d), key)));
  return bars;
}

/** Reads a typed chart such as "Dm7 G7 | Cmaj7 | %". Returns the first thing it could not read. */
export function readChart(text: string): { bars: Bar[]; error: string | null } {
  const bars: Bar[] = [];
  for (const b of text.replace(/\n/g, '|').split('|').map((x) => x.trim()).filter(Boolean)) {
    if (b === '%') { if (!bars.length) return { bars, error: '% repeats the bar before it, so it can’t come first.' }; bars.push(bars[bars.length - 1]); continue; }
    const out: Bar = [];
    for (const w of b.split(/\s+/)) { const c = parseChord(w); if (!c) return { bars, error: `“${w}” isn’t a chord I can read. Try Dm7, G7, Cmaj7, Bm7b5 or F#dim.` }; out.push(c); }
    if (out.length > 4) return { bars, error: 'A bar can hold up to four chords.' };
    bars.push(out);
  }
  return { bars, error: bars.length ? null : 'Type some chords, with | between bars.' };
}
