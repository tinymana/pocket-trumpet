/** Small, allocation-free processors used inside the worklets. */

export interface EqBand { type: 'low' | 'peak' | 'high'; f: number; g: number; q: number }

export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private z1 = 0; private z2 = 0;
  set(sr: number, b: EqBand) {
    const A = 10 ** (b.g / 40), w = (2 * Math.PI * Math.min(b.f, sr * 0.45)) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * Math.max(0.1, b.q));
    let b0, b1, b2, a0, a1, a2;
    if (b.type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else {
      const r = 2 * Math.sqrt(A) * al, k = b.type === 'low' ? 1 : -1;
      b0 = A * (A + 1 - k * (A - 1) * c + r); b1 = k * 2 * A * (A - 1 - k * (A + 1) * c); b2 = A * (A + 1 - k * (A - 1) * c - r);
      a0 = A + 1 + k * (A - 1) * c + r; a1 = -k * 2 * (A - 1 + k * (A + 1) * c); a2 = A + 1 + k * (A - 1) * c - r;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x: Float32Array) {
    let { z1, z2 } = this; const { b0, b1, b2, a1, a2 } = this;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y; }
    this.z1 = Math.abs(z1) < 1e-20 ? 0 : z1; this.z2 = Math.abs(z2) < 1e-20 ? 0 : z2;
  }
}

/** Feed-forward compressor with soft knee. amount 0..1 sweeps from off to a firm studio squeeze. */
export class Compressor {
  private env = 0; amount = 0; reduction = 0;
  constructor(private sr: number) {}
  run(x: Float32Array) {
    if (this.amount <= 0.001) { this.reduction = 0; return; }
    const thr = -10 - 22 * this.amount, ratio = 1 + 4 * this.amount, makeup = 10 ** ((-thr * (1 - 1 / ratio) * 0.42) / 20);
    const at = Math.exp(-1 / (this.sr * 0.006)), re = Math.exp(-1 / (this.sr * 0.14)); let e = this.env;
    for (let i = 0; i < x.length; i++) {
      const a = Math.abs(x[i]); e = a > e ? a + (e - a) * at : a + (e - a) * re;
      const over = 20 * Math.log10(e + 1e-9) - thr; const k = over <= -4 ? 0 : over >= 4 ? over : ((over + 4) * (over + 4)) / 16;
      const gr = -k * (1 - 1 / ratio); this.reduction = gr; x[i] *= 10 ** (gr / 20) * makeup;
    }
    this.env = e;
  }
}

/** Gentle asymmetric tube-style drive. */
export function saturate(x: Float32Array, drive: number) {
  if (drive <= 0.001) return;
  const g = 1 + drive * 5, bias = 0.12 * drive, off = Math.tanh(bias), k = 1 / (Math.tanh(g * 0.5 + bias) - off) / 2;
  for (let i = 0; i < x.length; i++) x[i] = (Math.tanh(x[i] * g + bias) - off) * k;
}

/** Stereo look-ahead limiter. Nothing leaves above the ceiling, so a PA never sees a clipped peak. */
export class Limiter {
  private bufL: Float32Array; private bufR: Float32Array; private pos = 0; private gain = 1; private hold = 0; reduction = 0;
  private peaks: Float32Array; readonly delay: number;
  constructor(sr: number, private ceiling = 0.89, look = 0.0015) {
    this.delay = Math.max(8, Math.round(sr * look)); this.bufL = new Float32Array(this.delay); this.bufR = new Float32Array(this.delay);
    this.peaks = new Float32Array(this.delay); this.rel = 1 - Math.exp(-1 / (sr * 0.08)); this.att = 1 - Math.exp(-4.6 / this.delay);
  }
  private rel: number; private att: number;
  run(l: Float32Array, r: Float32Array, ol: Float32Array, or: Float32Array) {
    const N = this.delay; let min = 1;
    for (let i = 0; i < l.length; i++) {
      const p = Math.max(Math.abs(l[i]), Math.abs(r[i])); this.peaks[this.pos] = p;
      let m = 0; if (p > this.ceiling || this.hold > 0) { for (let j = 0; j < N; j++) if (this.peaks[j] > m) m = this.peaks[j]; this.hold = p > this.ceiling ? N : this.hold - 1; }
      const want = m > this.ceiling ? this.ceiling / m : 1;
      this.gain += (want - this.gain) * (want < this.gain ? this.att : this.rel);
      const a = this.bufL[this.pos], b = this.bufR[this.pos]; this.bufL[this.pos] = l[i]; this.bufR[this.pos] = r[i]; this.pos = (this.pos + 1) % N;
      const c = this.ceiling; let x = a * this.gain, y = b * this.gain; x = x > c ? c : x < -c ? -c : x; y = y > c ? c : y < -c ? -c : y;
      ol[i] = x; or[i] = y; if (this.gain < min) min = this.gain;
    }
    this.reduction = min;
  }
}
