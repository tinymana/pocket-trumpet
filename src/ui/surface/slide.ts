/** The tuning slide: a polished tube on a spring. Pull it for a longer horn and a lower note, push it for a higher one. */
import { feel } from '../../input/haptics';

/** Cents for a slide position of -1 (all the way out) to 1 (all the way in). Fine near the middle, wide at the ends. */
export const slideCents = (s: number) => (s < 0 ? -500 : 200) * Math.abs(s) ** 1.5;

export class Slide {
  value = 0; private notch = 0; private held = false; private key = 0; private origin = 0; private start = 0;
  grab(v: number) { this.held = true; this.origin = v; this.start = this.value; }
  /** v and origin are fractions of the travel, up or right positive. */
  drag(v: number) { this.value = Math.max(-1, Math.min(1, this.start + (v - this.origin))); this.tick(); }
  drop() { this.held = false; }
  /** A held key moves it steadily: 1 up, -1 down, 0 lets go. About a half step in a third of a second. */
  push(dir: number) { this.key = dir; }
  /** Springs back when let go. Returns true while moving. */
  step(dt: number): boolean {
    if (this.key) { this.value = Math.max(-1, Math.min(1, this.value + this.key * dt * 1.15)); this.tick(); return true; }
    if (this.held || this.value === 0) return this.held; this.value *= Math.exp(-dt / 0.045); if (Math.abs(this.value) < 0.012) { this.value = 0; this.notch = 0; feel('home'); } return true;
  }
  /** A click at every half step, so the thumb can count them. */
  private tick() { const n = Math.round(slideCents(this.value) / 100); if (n !== this.notch) { this.notch = n; feel('detent'); } }
}
