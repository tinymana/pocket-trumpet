/**
 * Finger vibrato. A finger rocking on the lip bar bends the note exactly as fast and as wide
 * as it moves. Ordinary slides must not: they go one way, a vibrato keeps turning around, so
 * the bend only opens once the finger has reversed direction at a vibrato-like pace.
 */
interface Axis { c: number; last: number; dir: number; turn: number; turnAt: number; swing: number }
const axis = (v: number, t: number): Axis => ({ c: v, last: v, dir: 0, turn: v, turnAt: t, swing: 0 });

export interface WiggleOut { x: number; y: number; cents: number; amount: number }

export class Wiggle {
  private ax: Axis; private ay: Axis; private t: number; private turns: { at: number; x: boolean }[] = [];
  /** 0 = not vibrating, 1 = fully engaged. */
  amount = 0;
  constructor(x: number, y: number, t: number) { this.ax = axis(x, t); this.ay = axis(y, t); this.t = t; }

  private step(a: Axis, v: number, t: number, k: number, isX: boolean) {
    a.c += (v - a.c) * k; const d = v - a.last;
    if (Math.abs(d) > 0.25) {
      const dir = Math.sign(d);
      if (a.dir && dir !== a.dir) {
        const width = Math.abs(a.last - a.turn), took = t - a.turnAt;
        // half a cycle of a 3 to 10 Hz vibrato, at least 2.5 px wide, narrower than a lane change
        if (width > 2.5 && width < 60 && took > 38 && took < 210) { this.turns.push({ at: t, x: isX }); a.swing = a.swing ? a.swing * 0.5 + width * 0.5 : width; }
        a.turn = a.last; a.turnAt = t;
      }
      a.dir = dir; a.last = v;
    }
  }

  /** depth 0..1 scales how far a wiggle bends. */
  move(x: number, y: number, t: number, depth: number): WiggleOut {
    const dt = Math.min(60, Math.max(1, t - this.t)); this.t = t; const k = 1 - Math.exp(-dt / 150);
    this.step(this.ax, x, t, k, true); this.step(this.ay, y, t, k, false); return this.read(x, y, t, dt, depth);
  }

  read(x: number, y: number, t: number, dt: number, depth: number): WiggleOut {
    this.turns = this.turns.filter((q) => t - q.at < 520); const recent = this.turns.length && t - this.turns[this.turns.length - 1].at < 240;
    const on = this.turns.length >= 2 && recent; this.amount += ((on ? 1 : 0) - this.amount) * (1 - Math.exp(-dt / (on ? 55 : 90))); if (this.amount < 0.004) this.amount = 0;
    const nx = this.turns.filter((q) => q.x).length, sideways = nx * this.ax.swing >= (this.turns.length - nx) * this.ay.swing;
    const dev = sideways ? x - this.ax.c : this.ay.c - y; const a = this.amount;
    return { x: x + (this.ax.c - x) * a, y: y + (this.ay.c - y) * a, cents: a * (18 + 74 * depth) * Math.tanh(dev / 13), amount: a };
  }
}
