import type { Groove, Style } from './styles';
import { chance, meterMap, pick, weighted, type BarContext, type Hit } from './types';

const LEVEL: Record<string, number> = { g: 0.2, x: 0.56, X: 0.86 };
const hit = (k: string, t: number, v: number, d = 0.25, raw = false): Hit => ({ part: 'drums', k, t, d, v, raw });

/** The drummer. Keeps one groove per section, answers the soloist, and sets up the next phrase. */
export class Drummer {
  private groove = 0; private filled = false;
  constructor(private style: Style) {}

  play(c: BarContext): Hit[] {
    const { style: s } = this; const { rng: r, beats, energy: e } = c;
    const out: Hit[] = []; const map = meterMap(beats, c.index);
    if (c.topOfForm || (c.index % 8 === 0 && chance(r, 0.35 * c.complexity))) this.groove = s.grooves ? Math.floor(r() * 97) : 0;
    const filling = (c.sectionEnd && chance(r, 0.35 + 0.6 * c.complexity)) || (c.phraseEnd && chance(r, 0.12 + 0.45 * c.complexity * e));
    const fillLen = filling ? (c.sectionEnd && e > 0.5 ? Math.min(2, beats - 1) : 1) : 0;
    const stopAt = beats - fillLen;

    if (s.time === 'groove') this.pattern(c, map, stopAt, out);
    else this.swing(c, map, stopAt, out);

    if (this.filled && (e > 0.45 || c.topOfForm)) out.push(hit('crash', 0, 0.35 + 0.5 * e, 4), hit('kick', 0, 0.5 + 0.35 * e));
    if (filling) this.fill(c, stopAt, fillLen, out);
    this.filled = filling;
    const dyn = 0.5 + 0.5 * e;
    for (const h of out) h.v = Math.min(1, Math.max(0.04, h.v * dyn * (0.9 + r() * 0.2)));
    return out;
  }

  private swing(c: BarContext, map: number[], stopAt: number, out: Hit[]) {
    const { style: s } = this; const { rng: r, energy: e, complexity: x, beats } = c; const fast = c.bpm > 210;
    const cym = s.time === 'brush' || s.time === 'sweep' ? 'snare' : 'ride';
    for (let b = 0; b < beats; b++) {
      const src = map[b]; const back = src === 1 || src === 3;
      if (s.time === 'sweep') {
        if (b % 2 === 0) out.push(hit('stir', b, 0.5 + 0.2 * e, Math.min(2, beats - b)));
        if (back) { out.push(hit('foot', b, 0.4)); if (chance(r, 0.5 + 0.4 * e)) out.push(hit('snare', b, 0.22)); }
        if (chance(r, 0.25 * x) && b < stopAt) out.push(hit('ride', b + (chance(r, 0.4) ? 0.5 : 0), 0.3));
        if (b === 0 || (src === 2 && chance(r, 0.5))) out.push(hit('kick', b, 0.22));
        continue;
      }
      if (s.time === 'shuffle') {
        const top = e > 0.72 ? 'ride' : 'hat';
        if (b < stopAt) { out.push(hit(top, b, 0.62), hit(top, b + 0.5, 0.42)); if (back) out.push(hit('snare', b, 0.85)); if (chance(r, 0.35 * x)) out.push(hit('snare', b + 0.5, 0.16)); }
        if (src === 0 || src === 2) out.push(hit('kick', b, 0.72)); else if (chance(r, 0.3)) out.push(hit('kick', b + 0.5, 0.5));
        if (back && top === 'ride') out.push(hit('foot', b, 0.45));
        continue;
      }
      // spang, spang-a-lang, with the skip note placed or left out like a player would
      out.push(hit(cym, b, back ? 0.62 : 0.52));
      if (back && !(fast && chance(r, 0.35)) && chance(r, 0.93)) out.push(hit(cym, b + 0.5, 0.42));
      else if (!back && chance(r, 0.1 + 0.18 * x)) out.push(hit(cym, b + 0.5, 0.32));
      if (cym === 'snare' && b % 2 === 0) out.push(hit('stir', b, 0.34, 2));
      if (back) out.push(hit('foot', b, 0.6));
      if (!fast && s.id !== 'cool') out.push(hit('kick', b, s.id === 'bigband' ? 0.34 : 0.17)); // feathered
      if (s.id === 'bigband' && back && e > 0.6 && b < stopAt) out.push(hit('rim', b, 0.35 * (src === 3 ? 1 : 0)));
      // conversation on snare and bass drum: more when the soloist leaves room
      if (b < stopAt && cym === 'ride') {
        const room = Math.min(1, c.resting / 3) * 0.5 + (1 - c.soloist) * 0.2;
        const p = x * (0.1 + 0.22 * e + 0.35 * room);
        if (chance(r, p)) out.push(hit('snare', b + 0.5, 0.2 + 0.35 * r() * (0.5 + e)));
        if (chance(r, p * 0.45)) out.push(hit('snare', b, 0.18 + 0.2 * r()));
        if (chance(r, p * 0.4)) out.push(hit('kick', b + 0.5, 0.35 + 0.35 * r() * e));
        if (chance(r, p * 0.18)) out.push(hit('snare', b + 1 / 3, 0.18, 0.2, true), hit('snare', b + 2 / 3, 0.26, 0.2, true));
      }
    }
  }

  private pattern(c: BarContext, map: number[], stopAt: number, out: Hit[]) {
    const { style: s } = this; const { rng: r, energy: e, complexity: x } = c; const G = s.grooves!;
    // two-bar patterns (clave styles) alternate, others hold and vary at phrase ends
    const twoBar = s.id === 'bossa' || s.id === 'latin';
    const g: Groove = twoBar ? G[c.index % 2] : G[(this.groove + (c.phraseEnd && chance(r, 0.6 * x) ? 1 : 0)) % G.length];
    const lane = (k: string, row: string | undefined, gain = 1) => {
      if (!row) return;
      map.forEach((src, b) => { for (let i = 0; i < 4; i++) { const ch = row[src * 4 + i]; if (ch !== '.' && LEVEL[ch] && b + i / 4 < stopAt + (k === 'kick' && stopAt < c.beats ? 0.01 : 0)) out.push(hit(k, b + i / 4, LEVEL[ch] * gain, k === 'open' ? 0.5 : 0.25)); } });
    };
    lane('kick', g.kick); lane('snare', g.snare); lane('rim', g.rim, 0.9); lane('foot', g.foot, 0.8); lane('ride', g.ride, 0.85); lane('bell', g.bell, 0.8); lane('openhat', g.open, e > 0.6 ? 0.8 : 0.6);
    // hats breathe: strong on the beat, light between
    if (g.hat) map.forEach((src, b) => { for (let i = 0; i < 4; i++) { const ch = g.hat![src * 4 + i]; if (LEVEL[ch] && b + i / 4 < stopAt) out.push(hit('hat', b + i / 4, LEVEL[ch] * (i === 0 ? 0.85 : i === 2 ? 0.66 : 0.46))); } });
    for (const [k, row] of g.perc ?? []) if (c.complexity > 0.15) map.forEach((src, b) => { for (let i = 0; i < 4; i++) { const ch = row[src * 4 + i]; if (LEVEL[ch]) out.push({ ...hit(k, b + i / 4, LEVEL[ch] * (i === 0 ? 0.6 : 0.45)), k: 'perc:' + k }); } });
    if (s.ghosts) for (let i = 0; i < stopAt * 4; i++) {
      const t = i / 4; if (i % 4 === 0 || out.some((h) => (h.k === 'snare' || h.k === 'kick') && Math.abs(h.t - t) < 0.2)) continue;
      if (chance(r, s.ghosts * x * 0.5)) out.push(hit('snare', t, 0.12 + r() * 0.1));
    }
    if (chance(r, 0.25 * x) && s.id !== 'reggae' && !twoBar) out.push(hit('kick', Math.max(0, stopAt - 0.5) + (s.unit === 16 && chance(r, 0.5) ? 0.25 : 0), 0.5));
  }

  private fill(c: BarContext, from: number, len: number, out: Hit[]) {
    const { rng: r, energy: e } = c; const triplet = this.style.unit === 8 && this.style.swing > 58;
    const quiet = this.style.time === 'sweep' || e < 0.3;
    const cells = triplet ? [[0, 1 / 3, 2 / 3], [0, 2 / 3], [1 / 3, 2 / 3], [0, 1 / 3]] : [[0, 0.25, 0.5, 0.75], [0, 0.5, 0.75], [0, 0.25, 0.5], [0.5, 0.75], [0, 0.75]];
    const drums = quiet ? ['snare', 'snare', 'htom'] : weighted(r, [{ w: 3, x: ['snare', 'htom', 'ltom'] }, { w: 2, x: ['snare', 'snare', 'snare'] }, { w: 1.5, x: ['htom', 'ltom', 'kick'] }]);
    let n = 0; const total = len * 3.2;
    for (let b = 0; b < len; b++) for (const q of pick(r, cells)) { const p = n++ / total; const d = drums[Math.min(drums.length - 1, Math.floor(p * drums.length + r() * 0.6))]; out.push(hit(d, from + b + q, (quiet ? 0.25 : 0.42) + 0.4 * p * (quiet ? 0.5 : 1) + (q === 0 ? 0.08 : 0), 0.25, triplet)); }
    if (!quiet) out.push(hit('kick', from, 0.55)); out.push(hit('foot', c.beats - 1, 0.4));
  }
}
