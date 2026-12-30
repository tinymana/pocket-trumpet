import { chordScale, chordTones, isMinor, kind, type Chord } from '../music/chords';
import { pc } from '../music/notes';
import type { BassNote, Style } from './styles';
import { chance, chordAt, meterMap, weighted, type BarContext, type Hit } from './types';

const LOW = 28, HIGH = 55;

/** The bass player. Always knows where the next root is and how it wants to get there. */
export class Bassist {
  private last = 38; private dir = 1; private groove = 0;
  constructor(private style: Style) {}

  play(c: BarContext): Hit[] {
    const s = this.style; let out: Hit[];
    // A swing rhythm section often opens in two and digs in from the second chorus.
    const inTwo = s.bassWay === 'walk' && s.unit === 8 && s.swing > 58 && c.energy < 0.42 && c.bpm < 190;
    switch (inTwo ? 'two' : s.bassWay) {
      case 'walk': out = this.walk(c); break;
      case 'two': out = this.two(c, 0.35); break;
      case 'ballad': out = this.two(c, 0.6); break;
      case 'bossa': out = this.bossa(c); break;
      case 'tumbao': out = this.tumbao(c); break;
      default: out = this.pocket(c);
    }
    for (const h of out) h.v = Math.min(1, h.v * (0.62 + 0.38 * c.energy) * (0.93 + c.rng() * 0.14));
    return out;
  }

  private note(m: number, t: number, d: number, v: number, raw = false): Hit { this.last = m; return { part: 'bass', k: 'note', m, t, d, v, raw }; }
  private near(target: number, around: number, lo = LOW, hi = HIGH) { let m = around + ((pc(target) - pc(around) + 18) % 12) - 6; while (m < lo) m += 12; while (m > hi) m -= 12; return m; }
  private root(ch: Chord) { return ch.bass ?? ch.root; }

  /** The last note before a change: a half step, a scale step or the fifth, resolving into the next root. */
  private approach(c: BarContext, ch: Chord, next: Chord): number {
    const goal = this.near(this.root(next), this.last); const x = c.complexity; const scale = chordScale(ch);
    const step = [goal + 1, goal + 2, goal - 1, goal - 2].filter((m) => scale.includes(pc(m)));
    const v = weighted(c.rng, [{ w: 1.3 + x, x: goal + (this.last > goal ? 1 : -1) }, { w: 0.5 + x * 0.6, x: goal + (this.last > goal ? -1 : 1) }, { w: 1.1, x: step.length ? step[0] : goal - 1 }, { w: 0.7, x: goal + 7 > HIGH ? goal - 5 : goal + 7 }]);
    return v < LOW ? v + 12 : v > HIGH ? v - 12 : v;
  }

  private walk(c: BarContext): Hit[] {
    const out: Hit[] = []; const { rng: r, beats } = c;
    for (let b = 0; b < beats; b++) {
      const ch = chordAt(c, b), prev = b ? chordAt(c, b - 1) : null, next = chordAt(c, b + 1);
      const changing = next !== ch || b === beats - 1; let m: number;
      if (!prev || prev !== ch) {
        m = this.near(this.root(ch), this.last);
        if (b === 0 && chance(r, 0.12 * c.complexity)) { const third = this.near(ch.root + (isMinor(ch.quality) ? 3 : 4), this.last); m = third; }
      } else if (changing) m = this.approach(c, ch, next);
      else {
        const tones = chordTones(ch), scale = chordScale(ch);
        if (this.last > 48) this.dir = -1; if (this.last < 33) this.dir = 1; if (chance(r, 0.16)) this.dir = -this.dir;
        const pool: { w: number; x: number }[] = [];
        for (let i = 1; i <= 5; i++) { const q = this.last + this.dir * i; if (q < LOW || q > HIGH) continue; const isT = tones.includes(pc(q)); if (isT || scale.includes(pc(q))) pool.push({ w: (isT ? 2.2 : 1) * (i <= 2 ? 1.7 : 1) * (b % 2 === 0 && isT ? 1.6 : 1), x: q }); }
        m = pool.length ? weighted(r, pool) : this.near(tones[2], this.last);
      }
      if (m === this.last && b > 0) m += this.dir;
      out.push(this.note(m, b, 0.92, b % 2 ? 0.86 : 0.8));
      if (this.style.swing > 58 && c.bpm < 200 && chance(r, 0.1 * c.complexity + 0.05 * c.energy)) out.push({ part: 'bass', k: 'note', m: chance(r, 0.6) ? m : this.near(chordTones(ch)[2], m), t: b + 0.5, d: 0.2, v: 0.42 });
    }
    return out;
  }

  private two(c: BarContext, fancy: number): Hit[] {
    const out: Hit[] = []; const half = c.beats >= 4 ? c.beats / 2 : c.beats; const { rng: r } = c;
    for (let t = 0; t < c.beats - 0.01; t += Math.ceil(half)) {
      const ch = chordAt(c, t), len = Math.min(Math.ceil(half), c.beats - t); const second = t > 0 && ch === chordAt(c, 0);
      const m = second ? this.near(chordTones(ch)[chance(r, 0.75) ? 2 : 1], this.last) : this.near(this.root(ch), this.last, LOW, 45);
      const lead = len >= 2 && chance(r, fancy * c.complexity + 0.1); out.push(this.note(m, t, len - (lead ? 1 : 0.12), 0.82));
      if (lead) { const nx = chordAt(c, t + len); out.push(this.note(this.approach(c, ch, nx), t + len - (chance(r, 0.5) ? 1 : 0.5), 0.5, 0.6)); }
    }
    return out;
  }

  private bossa(c: BarContext): Hit[] {
    const out: Hit[] = [];
    for (let t = 0; t < c.beats; t += 2) {
      const ch = chordAt(c, t); const root = this.near(this.root(ch), 38, LOW, 45); const five = root + 7 > 48 ? root - 5 : root + 7; const last = c.beats - t < 2;
      out.push(this.note(t % 4 && chordAt(c, 0) === ch ? five : root, t, last ? 0.9 : 1.4, 0.84));
      if (!last) { const nx = chordAt(c, t + 2); const change = nx !== ch; out.push(this.note(change && chance(c.rng, 0.3 * c.complexity) ? this.approach(c, ch, nx) : change ? this.near(this.root(nx), root, LOW, 48) : five, t + 1.5, 0.45, 0.62)); }
    }
    return out;
  }

  private tumbao(c: BarContext): Hit[] {
    const ch = chordAt(c, 0), mid = chordAt(c, c.beats / 2), nx = c.next[0]; const root = this.near(this.root(ch), 38, LOW, 45);
    const a = this.near(chordTones(mid)[2], root, LOW, 50), b = this.near(this.root(nx), root, LOW, 48); const out: Hit[] = [];
    if (c.topOfForm || chance(c.rng, 0.15)) out.push(this.note(root, 0, 1.2, 0.8));
    out.push(this.note(a, c.beats >= 4 ? 1.5 : 1, 1.3, 0.86)); out.push(this.note(b, c.beats - 1, 1, 0.9));
    return out;
  }

  private pocket(c: BarContext): Hit[] {
    const G = this.style.bassGrooves; if (!G) return this.walk(c); const { rng: r } = c;
    if (c.topOfForm || c.index % 8 === 0) this.groove = Math.floor(r() * 97);
    const g: BassNote[] = G[(this.groove + (c.phraseEnd && chance(r, 0.7 * c.complexity) ? 1 : 0)) % G.length];
    const map = meterMap(c.beats, c.index), out: Hit[] = [];
    map.forEach((src, b) => {
      for (const [step, deg, len, v] of g) {
        if (Math.floor(step / 4) !== src) continue; const t = b + (step % 4) / 4; const ch = chordAt(c, t); const root = this.near(this.root(ch), 36, LOW, 41);
        const newChord = b > 0 && chordAt(c, b) !== chordAt(c, b - 1) && step % 4 === 0;
        const m = newChord ? root : this.degree(deg, root, ch, c, t + len / 4);
        if (deg === 'x') { if (chance(r, 0.35 + 0.6 * c.complexity)) out.push({ part: 'bass', k: 'note', m: root, t, d: 0.08, v: 0.32 }); continue; }
        if (v < 0.75 && !chance(r, 0.55 + 0.45 * c.complexity)) continue;
        out.push(this.note(m, t, Math.min(len / 4, c.beats - t) * 0.94, v));
      }
    });
    return out;
  }

  private degree(d: BassNote[1], root: number, ch: Chord, c: BarContext, at: number): number {
    const t = kind(ch.quality).tones; const third = t.includes(3) ? 3 : t.includes(5) ? 5 : 4; const fifth = t.includes(6) && !t.includes(7) ? 6 : t.includes(8) && !t.includes(7) ? 8 : 7;
    const sev = t.includes(11) ? (isMinor(ch.quality) ? 11 : 9) : t.includes(9) && !t.includes(10) ? 9 : 10;
    switch (d) {
      case '8': return root + 12; case '5': return root + fifth; case 'l5': return root + fifth - 12 < LOW ? root + fifth : root + fifth - 12;
      case '3': return root + third; case '7': return root + sev; case '6': return root + (isMinor(ch.quality) ? 10 : 9); case '4': return root + 5;
      case 'a': { const nx = chordAt(c, at); if (nx.root === ch.root) return root + (chance(c.rng, 0.5) ? fifth : sev); const goal = this.near(this.root(nx), 36, LOW, 41); return goal + (root > goal ? 1 : -1) * (chance(c.rng, 0.7) ? 1 : 2); }
      default: return root;
    }
  }
}
