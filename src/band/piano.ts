import { kind, type Chord } from '../music/chords';
import { pc } from '../music/notes';
import type { Style } from './styles';
import { chance, chordAt, meterMap, pick, weighted, type BarContext, type Hit } from './types';

type Stab = [t: number, d: number, v: number];
/** Comping rhythms in beats over four. The player picks by how much space there is to fill. */
const JAZZ: { w: number; busy: number; x: Stab[] }[] = [
  { w: 3, busy: 0.35, x: [[0, 0.9, 0.7], [1.5, 0.4, 0.62]] }, // Charleston
  { w: 2.4, busy: 0.35, x: [[1.5, 0.4, 0.66], [3.5, 0.6, 0.6]] },
  { w: 1.8, busy: 0.2, x: [[1.5, 1.4, 0.62]] },
  { w: 1.6, busy: 0.2, x: [[2.5, 1.2, 0.62]] },
  { w: 1.6, busy: 0.5, x: [[0.5, 0.35, 0.6], [2, 0.8, 0.64]] },
  { w: 1.5, busy: 0.6, x: [[0, 0.4, 0.62], [1.5, 0.35, 0.66], [3, 0.7, 0.6]] },
  { w: 1.2, busy: 0.7, x: [[0.5, 0.3, 0.6], [1.5, 0.3, 0.66], [2.5, 0.3, 0.6], [3.5, 0.6, 0.68]] },
  { w: 1.2, busy: 0.65, x: [[1, 0.3, 0.6], [2.5, 0.3, 0.7], [3.5, 0.5, 0.6]] },
  { w: 1, busy: 0.05, x: [] },
  { w: 1, busy: 0.1, x: [[0, 3.4, 0.5]] },
];
const POOLS: Record<string, Stab[][]> = {
  bossa: [[[0, 0.8, 0.6], [1.5, 0.4, 0.6], [2.5, 1.2, 0.62]], [[0, 0.4, 0.58], [1, 0.4, 0.52], [2.5, 0.4, 0.62], [3.5, 0.9, 0.6]], [[0.5, 0.9, 0.58], [2, 0.4, 0.55], [3, 0.8, 0.6]]],
  stabs: [[[0.75, 0.15, 0.7], [2.5, 0.2, 0.75]], [[0, 0.3, 0.6], [1.75, 0.15, 0.7], [2.25, 0.15, 0.6], [3.5, 0.2, 0.72]], [[0.5, 0.15, 0.62], [0.75, 0.15, 0.66], [2.75, 0.4, 0.74]], [[1.5, 0.2, 0.7], [3.25, 0.15, 0.6], [3.75, 0.2, 0.74]]],
  soul: [[[0, 1.4, 0.66], [1.5, 0.4, 0.5], [2, 1.6, 0.62]], [[0, 0.9, 0.66], [1, 0.9, 0.56], [2, 0.9, 0.62], [3, 0.9, 0.56]], [[0, 2.2, 0.64], [2.5, 0.4, 0.54], [3, 0.9, 0.6]]],
  gospel: [[[0, 1.8, 0.72], [2, 0.6, 0.6], [2.5, 0.4, 0.58], [3, 0.9, 0.68]], [[0, 0.9, 0.7], [1, 0.4, 0.56], [1.5, 0.4, 0.6], [2, 1.8, 0.7]], [[0, 1.4, 0.7], [1.5, 0.4, 0.58], [2, 0.4, 0.64], [2.5, 0.4, 0.6], [3, 0.4, 0.68], [3.5, 0.4, 0.64]]],
  skank: [[[1, 0.18, 0.72], [3, 0.18, 0.72]], [[1, 0.18, 0.72], [1.5, 0.12, 0.45], [3, 0.18, 0.72], [3.5, 0.12, 0.45]]],
  ska: [[[0.5, 0.2, 0.7], [1.5, 0.2, 0.72], [2.5, 0.2, 0.7], [3.5, 0.2, 0.72]]],
  drive: [[[0, 3.8, 0.7]], [[0, 1.4, 0.72], [1.5, 1.4, 0.64], [3, 0.9, 0.66]], [[0, 0.45, 0.7], [0.5, 0.45, 0.55], [1, 0.45, 0.62], [1.5, 0.45, 0.55], [2, 0.45, 0.68], [2.5, 0.45, 0.55], [3, 0.45, 0.62], [3.5, 0.45, 0.58]]],
  pop: [[[0, 0.95, 0.64], [1, 0.95, 0.52], [2, 0.95, 0.6], [3, 0.95, 0.52]], [[0, 1.45, 0.64], [1.5, 1.45, 0.56], [3, 0.95, 0.58]]],
  pads: [[[0, 3.6, 0.56]], [[0, 1.4, 0.58], [1.75, 2, 0.5]], [[0.5, 2.8, 0.54], [3.5, 0.4, 0.42]], [[0, 2.3, 0.56], [2.5, 1.3, 0.5]]],
  shuffle: [[[0, 0.4, 0.62], [0.5, 0.2, 0.42], [1, 0.4, 0.66], [1.5, 0.2, 0.42], [2, 0.4, 0.62], [2.5, 0.2, 0.42], [3, 0.4, 0.66], [3.5, 0.2, 0.42]], [[1.5, 0.4, 0.66], [3.5, 0.5, 0.62]], [[0, 0.9, 0.62], [1.5, 0.3, 0.6], [2.5, 0.3, 0.64]]],
  punches: [[[0, 0.3, 0.42], [1, 0.3, 0.42], [2, 0.3, 0.42], [3, 0.3, 0.42]], [[1.5, 0.25, 0.8], [3.5, 0.5, 0.8]], [[0, 0.3, 0.72], [1.5, 0.25, 0.8]], [[0.5, 0.25, 0.72], [1, 0.25, 0.7], [2.5, 0.5, 0.82]]],
};

/** The pianist: chooses a voicing that moves as little as possible, and leaves room for the horn. */
export class Pianist {
  private hand: number[] = [55, 60, 64]; private figure = 0; private lastRest = false;
  constructor(private style: Style) {}

  play(c: BarContext): Hit[] {
    const s = this.style; const { rng: r } = c; const out: Hit[] = [];
    const map = meterMap(c.beats, c.index);
    const place = (stabs: Stab[]): Stab[] => map.flatMap((src, b) => stabs.filter(([t]) => Math.floor(t) === src).map(([t, d, v]) => [t - src + b, d, v] as Stab));
    if (s.comp === 'montuno') { this.montuno(c, out); return this.finish(c, out); }
    let stabs: Stab[];
    if (s.comp === 'jazz') {
      // Listen: a busy soloist gets space, a resting one gets an answer.
      const want = Math.max(0.05, Math.min(0.8, 0.12 + 0.35 * c.energy + 0.25 * c.complexity - 0.38 * c.soloist + 0.3 * Math.min(1, c.resting / 3)));
      const pool = JAZZ.filter((p) => !(this.lastRest && !p.x.length)).map((p) => ({ w: p.w * Math.exp(-(((p.busy - want) / 0.2) ** 2)), x: p }));
      const p = weighted(r, pool); this.lastRest = !p.x.length; stabs = place(p.x);
      if (c.bpm > 200) stabs = stabs.filter((_, i) => i < 2);
    } else if (s.comp === 'ballad') {
      const parts = c.bar.length > 1 || chance(r, 0.4) ? [0, c.beats / 2] : [0];
      stabs = parts.map((t) => [t, c.beats / parts.length - 0.1, 0.54] as Stab);
      if (c.resting > 1.5 || chance(r, 0.25 * c.complexity)) this.answer(c, out);
    } else {
      const pool = POOLS[s.comp]; if (c.index % 4 === 0 && chance(r, 0.6)) this.figure = Math.floor(r() * 97);
      let x = pool[(this.figure + (c.phraseEnd && chance(r, 0.5) ? 1 : 0)) % pool.length];
      if (s.comp === 'punches') x = c.phraseEnd || (c.resting > 2 && chance(r, 0.7)) ? pool[1 + Math.floor(r() * 3)] : pool[0];
      if (s.comp === 'pads' && c.soloist > 0.6) x = pool[0];
      stabs = place(x);
      if (s.comp === 'pads' && c.resting > 2.5 && chance(r, 0.6 * c.complexity)) this.answer(c, out);
    }
    // make sure a change of chord inside the bar is heard
    if (c.bar.length > 1 && s.comp !== 'skank' && s.comp !== 'ska') for (let i = 0; i < c.bar.length; i++) { const t = (c.beats / c.bar.length) * i; if (!stabs.some(([q]) => q >= t - 0.51 && q < t + c.beats / c.bar.length - 0.26) && chance(r, 0.75)) stabs.push([t, 0.8, 0.56]); }
    for (const [t, d, v] of stabs) {
      // a stab on the last "and" belongs to the next bar's chord
      const ch = chordAt(c, t >= c.beats - 0.51 && d >= 0.4 ? c.beats : t + 0.01); const notes = this.voice(ch, c);
      const roll = s.comp === 'ballad' ? 0.02 : s.comp === 'pads' ? 0.012 : s.comp === 'gospel' ? 0.008 : 0.003;
      notes.forEach((m, i) => out.push({ part: 'piano', k: 'note', m, t, d, v: v * (i === notes.length - 1 ? 1.05 : 0.92), push: roll * i }));
      if ((s.comp === 'gospel' || s.comp === 'drive' || s.comp === 'pop') && (t === 0 || t === 2)) out.push({ part: 'piano', k: 'note', m: 36 + ((pc(ch.root) + 12 - 0) % 12), t, d: Math.max(d, 1), v: v * 0.7 });
    }
    return this.finish(c, out);
  }

  private finish(c: BarContext, out: Hit[]) { for (const h of out) h.v = Math.min(1, h.v * (0.6 + 0.45 * c.energy) * (0.94 + c.rng() * 0.12)); return out; }

  /** A short single-line reply in the gap the soloist left. */
  private answer(c: BarContext, out: Hit[]) {
    const { rng: r } = c; const from = Math.max(1, c.beats - 2.5); const ch = chordAt(c, from); const t = kind(ch.quality); const pool = [...t.tones, ...t.colour];
    let m = 72 + (pc(ch.root + pick(r, pool)) % 12); const n = 2 + Math.floor(r() * (2 + 2 * c.complexity));
    for (let i = 0; i < n && from + i * 0.5 < c.beats; i++) { out.push({ part: 'piano', k: 'note', m, t: from + i * 0.5, d: 0.55, v: 0.4 }); const opts = pool.map((q) => ch.root + q).map((q) => m + ((pc(q) - pc(m) + 18) % 12) - 6).filter((q) => q !== m && Math.abs(q - m) < 6 && q > 64 && q < 86); if (opts.length) m = pick(r, opts); }
  }

  private montuno(c: BarContext, out: Hit[]) {
    const a = [[0, 1], [1, 0], [1.5, 1], [2.5, 0], [3.5, 1]], b = [[0.5, 0], [1.5, 1], [2.5, 0], [3.5, 1]];
    for (const [t, full] of c.index % 2 ? b : a) {
      if (t >= c.beats) continue; const ch = chordAt(c, t >= c.beats - 0.51 ? c.beats : t); const v = this.voice(ch, c);
      if (full) for (const m of v) out.push({ part: 'piano', k: 'note', m: m + 12, t, d: 0.34, v: 0.62 });
      else { const m = v[0]; out.push({ part: 'piano', k: 'note', m, t, d: 0.3, v: 0.56 }, { part: 'piano', k: 'note', m: m + 12, t, d: 0.3, v: 0.56 }); }
    }
  }

  /** Builds every inversion that suits the style and keeps the one nearest to where the hands already are. */
  voice(ch: Chord, c: Pick<BarContext, 'complexity'>): number[] {
    const { tones, colour } = kind(ch.quality); const s = this.style.comp; const x = c.complexity; let set: number[];
    const triads = s === 'pop' || s === 'drive' || s === 'skank' || s === 'ska' || (s === 'gospel' && tones.length < 4) || (s === 'soul' && tones.length < 4);
    if (triads) set = tones.length > 3 && s !== 'pop' ? [tones[0], tones[1], tones[2], tones[3]] : tones.slice(0, 3);
    else if (tones.length === 3) set = x > 0.5 ? [...tones, colour[0]] : [...tones];
    else {
      const third = tones[1], seventh = tones[3], fifth = tones[2]; // rootless: the bass has the root
      if (x < 0.25) set = [third, seventh];
      else if (x < 0.5) set = [third, fifth, seventh];
      else set = [third, seventh, tones[4] ?? colour[0], x > 0.7 && colour[1] !== undefined ? colour[1] : fifth];
      if (s === 'montuno') set = [tones[0], third, fifth];
    }
    set = [...new Set(set.map((i) => pc(ch.root + i)))];
    let best: number[] = [], cost = 1e9; const lowest = triads ? 50 : 52;
    for (let start = lowest; start < lowest + 13; start++) {
      if (!set.includes(pc(start))) continue;
      const v = [start]; for (let m = start + 1; v.length < set.length; m++) if (set.includes(pc(m)) && !v.some((q) => pc(q) === pc(m))) v.push(m);
      let k = 0; for (const m of v) k += Math.min(...this.hand.map((h) => Math.abs(h - m)));
      k += Math.abs((v[0] + v[v.length - 1]) / 2 - 62) * 0.55; for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] === 1) k += i === v.length - 1 ? 3 : 1.2;
      if (k < cost) { cost = k; best = v; }
    }
    this.hand = best; return best;
  }
}
