import { describe, expect, it } from 'vitest';
import { Wiggle } from '../src/input/wiggle';
const run = (path: (t: number) => [number, number], ms: number, hz = 120) => { const [x0, y0] = path(0); const w = new Wiggle(x0, y0, 0); const out = []; for (let t = 1000 / hz; t < ms; t += 1000 / hz) { const [x, y] = path(t); out.push({ t, ...w.move(x, y, t, 0.5) }); } return out; };
const peak = (o: { cents: number }[]) => Math.max(...o.map((q) => Math.abs(q.cents)));
describe('finger vibrato', () => {
  it('follows the rate and width of the finger, on either axis and at 60 or 120 touches a second', () => {
    for (const hz of [60, 120]) for (const side of [0, 1]) for (const rate of [4, 5.5, 7]) {
      const o = run((t) => { const v = 7 * Math.sin((2 * Math.PI * rate * t) / 1000); return side ? [100 + v, 200] : [100, 200 + v]; }, 2000, hz).filter((q) => q.t > 700);
      expect(peak(o), `${rate} Hz`).toBeGreaterThan(18); expect(peak(o)).toBeLessThan(45); let z = 0; for (let i = 1; i < o.length; i++) if (o[i].cents > 0 !== o[i - 1].cents > 0) z++; expect(z / 2 / 1.3).toBeGreaterThan(rate - 0.9); expect(z / 2 / 1.3).toBeLessThan(rate + 0.9);
    }
  });
  it('wider wiggles go deeper', () => { const w = (a: number) => peak(run((t) => [100 + a * Math.sin(t / 29), 200], 1500).filter((q) => q.t > 700)); expect(w(12)).toBeGreaterThan(w(4) * 1.6); });
  it('starts within about a cycle and a half', () => { const o = run((t) => [100 + 8 * Math.sin((2 * Math.PI * 5.5 * t) / 1000), 200], 1000); expect(o.find((q) => Math.abs(q.cents) > 8)!.t).toBeLessThan(420); });
  it('keeps the lane still while wiggling', () => { const o = run((t) => [100, 200 + 9 * Math.sin((2 * Math.PI * 5.5 * t) / 1000)], 2000).filter((q) => q.t > 900); expect(Math.max(...o.map((q) => q.y)) - Math.min(...o.map((q) => q.y))).toBeLessThan(5); });
  it('ignores a still finger, jitter, slides and quick lane changes', () => {
    expect(peak(run(() => [100, 200], 1500))).toBe(0); expect(peak(run((t) => [100 + 0.8 * Math.sin(t / 25), 200 + 0.7 * Math.sin(t / 19)], 1500))).toBe(0);
    expect(peak(run((t) => [100 + t * 0.1, 200 - t * 0.12], 1500))).toBe(0); expect(peak(run((t) => [100, 200 - 50 * Math.floor(Math.min(1, t / 80) + Math.min(1, Math.max(0, t - 400) / 80))], 1200))).toBe(0);
    expect(peak(run((t) => [100, t < 100 ? 200 - t / 2 : t < 600 ? 150 : 150 + Math.min(50, (t - 600) / 2)], 1200))).toBe(0);
  });
});
