/**
 * Paints the lip bar (or the wide pad in the table layout). The still parts live on one
 * canvas, the moving air on another. Lanes are the harmonics; the other direction is volume.
 */
import { octave, pcName, type PitchView } from '../../music/notes';

export interface PadLook {
  w: number; h: number; dpr: number; lanes: number[]; names: boolean; view: PitchView; transposition: number; target: number | null;
  /** Lanes run left to right instead of bottom to top. */
  across: boolean;
  /** Volume grows toward the left. */
  loudLeft: boolean;
  /** Put the names at the loud end, clear of a thumb that reaches in from the quiet end. */
  labelFar: boolean;
  /** For improvising: 2 = chord tone to aim for, 1 = fits, 0 = passing. */
  fit: number[] | null;
  /** Computer key for each lane, or nothing on a touch screen. */
  keys: string[] | null;
}
export interface PadLive { lane: number; breath: number; blowing: boolean; level: number; x: number; y: number; bent: number; wobble: number }

const edge = (len: number) => Math.min(16, len * 0.045);
/** Middle of a lane in pixels along the lane direction, measured from the low end. */
const along = (pos: number, n: number, len: number) => { const m = edge(len); return m + ((pos + 0.5) * (len - m * 2)) / n; };
export function lanePoint(pos: number, breath: number, p: Pick<PadLook, 'w' | 'h' | 'across' | 'loudLeft' | 'lanes'>, n = p.lanes.length) {
  return p.across ? { x: along(pos, n, p.w), y: p.h * (1 - breath) } : { x: (p.loudLeft ? 1 - breath : breath) * p.w, y: p.h - along(pos, n, p.h) };
}
export const posAt = (x: number, y: number, p: Pick<PadLook, 'w' | 'h' | 'across'>, n: number) => { const len = p.across ? p.w : p.h, m = edge(len), v = p.across ? x : p.h - y; return ((v - m) * n) / (len - m * 2) - 0.5; };
export const laneSize = (p: Pick<PadLook, 'w' | 'h' | 'across'>, n: number) => { const len = p.across ? p.w : p.h; return (len - edge(len) * 2) / n; };

export function size(c: HTMLCanvasElement, w: number, h: number, dpr: number) {
  const W = Math.round(w * dpr), H = Math.round(h * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return g;
}
/** Fills a box given in lane units and breath 0..1. */
function box(g: CanvasRenderingContext2D, p: PadLook, l0: number, l1: number, b0: number, b1: number) {
  const n = p.lanes.length, a = lanePoint(l0 - 0.5, b0, p, n), b = lanePoint(l1 - 0.5, b1, p, n); g.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
function ramp(g: CanvasRenderingContext2D, p: PadLook, b0: number, b1: number, c0: string, c1: string) { const a = lanePoint(0, b0, p), b = lanePoint(0, b1, p); const l = p.across ? g.createLinearGradient(0, a.y, 0, b.y) : g.createLinearGradient(a.x, 0, b.x, 0); l.addColorStop(0, c0); l.addColorStop(1, c1); return l; }

function keycap(g: CanvasRenderingContext2D, p: PadLook, lane: number, name: string, step: number) {
  const s = Math.max(17, Math.min(30, step * 0.62)), at = lanePoint(lane, 0, p), left = p.loudLeft !== p.labelFar, x = p.across ? at.x - s / 2 : left ? 11 : p.w - 11 - s, y = p.across ? (p.labelFar ? p.h - 12 - s : 12) : at.y - s / 2;
  const f = g.createLinearGradient(0, y, 0, y + s); f.addColorStop(0, '#3b3f45'); f.addColorStop(1, '#202327'); g.fillStyle = '#000'; g.beginPath(); g.roundRect(x, y + 1.5, s, s, s * 0.22); g.fill(); g.fillStyle = f; g.beginPath(); g.roundRect(x, y, s, s, s * 0.22); g.fill(); g.strokeStyle = '#ffffff2b'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + s * 0.22, y + 0.5); g.lineTo(x + s * 0.78, y + 0.5); g.stroke();
  g.font = `600 ${s * 0.56}px "Saira Variable"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = p.target === lane ? '#ffb105' : '#f0f1f3'; g.fillText(name, x + s / 2, y + s * 0.54);
}

export function paintStill(c: HTMLCanvasElement, p: PadLook) {
  const g = size(c, p.w, p.h, p.dpr), n = p.lanes.length, step = laneSize(p, n);
  // fine turning marks, like the face of a machined dial
  for (let i = 0, len = p.across ? p.w : p.h; i < len; i += 3) { g.fillStyle = i % 6 ? '#ffffff05' : '#00000026'; if (p.across) g.fillRect(i, 0, 1, p.h); else g.fillRect(0, i, p.w, 1); }
  for (let i = 0; i < n; i++) {
    if (i) { const a = lanePoint(i - 0.5, 0, p); g.fillStyle = '#00000090'; if (p.across) g.fillRect(a.x, 0, 1, p.h); else g.fillRect(0, a.y, p.w, 1); g.fillStyle = '#ffffff14'; if (p.across) g.fillRect(a.x + 1, 0, 1, p.h); else g.fillRect(0, a.y + 1, p.w, 1); }
    if (p.target === i) { g.fillStyle = ramp(g, p, 0, 1, '#dcc08c66', '#dcc08c1f'); box(g, p, i + 0.03, i + 0.97, 0, 1); }
    const fit = p.fit?.[i]; if (fit === 2) { g.fillStyle = '#ffb105'; const k = 4 / (p.across ? p.h : p.w); box(g, p, i + 0.12, i + 0.88, 0, k); }
    if (p.keys?.[i]) keycap(g, p, i, p.keys[i], step);
    if (!p.names) continue;
    const m = p.view === 'written' ? p.lanes[i] : p.lanes[i] + p.transposition, f = Math.min(p.w > 260 && !p.across ? 24 : 20, step * (p.across ? 0.4 : 0.52)), name = pcName(m);
    g.font = `600 ${f}px "Saira Variable"`; const nw = g.measureText(name).width, sub = Math.max(10, f * 0.56), oct = sub * 0.72, at = lanePoint(i, 0, p); g.textBaseline = 'middle'; g.textAlign = 'left';
    const onRight = p.loudLeft !== p.labelFar; const x = p.across ? at.x - (nw + oct) / 2 : onRight ? p.w - 12 - nw - oct : 12, y = p.across ? (p.labelFar ? 20 : p.h - 19) : at.y + 1;
    g.fillStyle = p.target === i ? '#f7e3b8' : fit === 0 ? '#5d6269' : fit === 2 ? '#ffc94d' : '#c9ccd1'; g.fillText(name, x, y); g.font = `500 ${sub}px "Saira Variable"`; g.fillStyle = '#83888f'; g.fillText(String(octave(m)), x + nw + 2, y + f * 0.22);
  }
}

export function paintLive(c: HTMLCanvasElement, p: PadLook, s: PadLive) {
  const g = size(c, p.w, p.h, p.dpr);
  if (!s.blowing) { g.fillStyle = '#ffffff0d'; box(g, p, s.lane + 0.02, s.lane + 0.98, 0, 1); g.fillStyle = '#dcc08c'; box(g, p, s.lane + 0.1, s.lane + 0.9, 0, 3 / (p.across ? p.h : p.w)); return; }
  // air fills the lane from the quiet side up to where the breath is, and glows into its neighbours with the sound
  const a = 0.2 + 0.5 * s.breath, glow = 0.05 + s.level * 0.5;
  for (let k = 3; k > 0; k--) { g.fillStyle = ramp(g, p, 0, s.breath, 'rgba(255,177,5,0)', `rgba(255,177,5,${glow / k / 2})`); box(g, p, s.lane - k * 0.45, s.lane + 1 + k * 0.45, 0, s.breath); }
  g.fillStyle = ramp(g, p, 0, s.breath, `rgba(255,177,5,${a * 0.12})`, `rgba(255,177,5,${a})`); box(g, p, s.lane + 0.02, s.lane + 0.98, 0, s.breath);
  // vibrato shows as the leading edge rippling with the finger
  const n = 24, lead = s.breath; g.strokeStyle = '#ffd97a'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= n; i++) { const u = i / n; const q = lanePoint(s.lane - 0.48 + u * 0.96, Math.min(1, lead + Math.sin(u * Math.PI) * s.wobble * 0.0016), p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); } g.stroke();
  const r = 24 + s.breath * 12; g.strokeStyle = '#ffe2a0'; g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, r + Math.abs(s.wobble) * 0.12, 0, 7); g.stroke(); const h = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 1.9); h.addColorStop(0, '#ffdf9a66'); h.addColorStop(1, '#ffb10500'); g.fillStyle = h; g.beginPath(); g.arc(s.x, s.y, r * 1.9, 0, 7); g.fill();
  if (Math.abs(s.bent) > 6) { g.fillStyle = '#ffe2a0'; const b = Math.max(-1.4, Math.min(1.4, s.bent / 100)); box(g, p, s.lane + 0.5 + Math.min(0, b), s.lane + 0.5 + Math.max(0, b), 0, 5 / (p.across ? p.h : p.w)); }
}
