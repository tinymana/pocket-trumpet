/**
 * Draws one trumpet valve: titanium casing, polished stem, gold-rimmed finger button with a
 * mother-of-pearl inlay. Three still layers are painted once; pressing only slides the middle
 * one, so the animation costs nothing while you play.
 */
const E = 0.4; // how much we look down on it

function metal(g: CanvasRenderingContext2D, x0: number, x1: number, kind: 'titanium' | 'gold' | 'steel') {
  const s: Record<string, [number, string][]> = {
    titanium: [[0, '#141517'], [0.07, '#4a4e54'], [0.2, '#b9bdc3'], [0.29, '#e6e8eb'], [0.4, '#9ea3a9'], [0.56, '#62676e'], [0.74, '#42464b'], [0.88, '#878c93'], [0.95, '#54585e'], [1, '#101113']],
    gold: [[0, '#3a2a10'], [0.08, '#a5823f'], [0.22, '#f3dfae'], [0.31, '#fff4d8'], [0.43, '#d9b978'], [0.62, '#967338'], [0.8, '#6d5122'], [0.92, '#c7a563'], [1, '#33240c']],
    steel: [[0, '#26282b'], [0.2, '#d9dce0'], [0.36, '#ffffff'], [0.55, '#8d9299'], [0.85, '#4b4f55'], [1, '#1b1c1f']],
  };
  const l = g.createLinearGradient(x0, 0, x1, 0); for (const [p, c] of s[kind]) l.addColorStop(p, c); return l;
}
const ell = (g: CanvasRenderingContext2D, x: number, y: number, r: number, from = 0, to = Math.PI * 2) => { g.beginPath(); g.ellipse(x, y, r, r * E, 0, from, to); };

/** Nacre: thin curved layers that throw back pink, green and blue at different angles. */
function pearl(size: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = size; c.height = size; const g = c.getContext('2d')!; const im = g.createImageData(size, size); const d = im.data;
  const rnd = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h); return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * 3.2, v = (y / size) * 3.2; const w = noise(u + 4, v) * 2.4 + noise(u * 2.3, v * 2.3 + 7) * 0.9; const band = Math.sin((u * 0.8 + v * 1.5 + w) * 3.1), fine = noise(u * 9 + w * 3, v * 9);
    const pink = Math.max(0, band), green = Math.max(0, Math.sin((u * 1.6 - v + w * 1.2) * 2.6 + 1)), blue = Math.max(0, -band); const lum = 226 + fine * 12 + band * 6; const i = (y * size + x) * 4;
    d[i] = Math.min(255, lum + pink * 17 - green * 17 - blue * 12); d[i + 1] = Math.min(255, lum + green * 10 - pink * 8 - blue * 2); d[i + 2] = Math.min(255, lum - 7 + blue * 18 + green * 4 + pink * 3); d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

export interface ValveArt { w: number; h: number; travel: number; back: HTMLCanvasElement; plunger: HTMLCanvasElement; front: HTMLCanvasElement; glow: HTMLCanvasElement }

/** r = casing radius in CSS pixels, depth = how much casing shows below the rim. solid = a short finished cylinder instead of one that runs down into the dark. mark = a key name engraved in the pearl. */
export function paintValve(r: number, depth: number, seed: number, dpr: number, solid = false, mark = ''): ValveArt {
  const rb = r * 0.86, lift = r * 0.78, capH = r * 0.2, pad = 8; const w = Math.ceil((r + pad) * 2); const rimY = pad + rb * E + capH + lift; const h = Math.ceil(rimY + r * E + depth); const cx = w / 2; const travel = lift - r * 0.1;
  const make = (draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; const g = c.getContext('2d')!; g.scale(dpr, dpr); draw(g); return c; };
  const hole = r * 0.8;
  const casing = (g: CanvasRenderingContext2D) => {
    g.beginPath(); g.ellipse(cx, rimY, r, r * E, 0, Math.PI, 0, true); if (solid) g.ellipse(cx, h - r * E - 1, r, r * E, 0, 0, Math.PI); else { g.lineTo(cx + r, h); g.lineTo(cx - r, h); } g.closePath(); g.fillStyle = metal(g, cx - r, cx + r, 'titanium'); g.fill();
    g.save(); g.clip();
    // brushing, a gold band and the shadow the tube falls into
    for (let i = 0; i < 110; i++) { const y = rimY - r * E + Math.random() * (h - rimY + r * E * 2); g.strokeStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${0.018 + Math.random() * 0.03})`; g.lineWidth = 0.6; g.beginPath(); g.ellipse(cx, y, r, r * E, 0, 0, Math.PI); g.stroke(); }
    const by = rimY + r * 0.34, bh = r * 0.17; g.beginPath(); g.ellipse(cx, by, r + 1, r * E, 0, Math.PI, 0, true); g.lineTo(cx + r + 1, by + bh); g.ellipse(cx, by + bh, r + 1, r * E, 0, 0, Math.PI); g.closePath(); g.fillStyle = metal(g, cx - r, cx + r, 'gold'); g.fill();
    g.strokeStyle = '#0009'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, by + bh, r + 1, r * E, 0, 0, Math.PI); g.stroke(); g.strokeStyle = '#fff5'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(cx, by, r + 1, r * E, 0, 0, Math.PI); g.stroke();
    const f = g.createLinearGradient(0, rimY + r * 0.2, 0, h); f.addColorStop(0, '#0000'); f.addColorStop(0.55, solid ? '#00000045' : '#0000009c'); f.addColorStop(1, solid ? '#000000b8' : '#050506'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.restore();
    // rim
    ell(g, cx, rimY, r); g.fillStyle = metal(g, cx - r, cx + r, 'titanium'); g.fill(); g.strokeStyle = '#ffffff73'; g.lineWidth = 1; ell(g, cx, rimY + 0.6, r - 0.6, 0, Math.PI); g.stroke();
    ell(g, cx, rimY, hole + 1.5); g.fillStyle = '#ffffff2e'; g.fill();
  };
  const inside = (g: CanvasRenderingContext2D) => { ell(g, cx, rimY, hole); const l = g.createRadialGradient(cx, rimY + hole * 0.3, 1, cx, rimY, hole); l.addColorStop(0, '#000'); l.addColorStop(0.75, '#08090a'); l.addColorStop(1, '#25282c'); g.fillStyle = l; g.fill(); };
  const back = make((g) => { casing(g); inside(g); });
  const front = make((g) => { casing(g); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx, rimY, hole, hole * E, 0, 0, Math.PI); g.lineTo(cx - hole, 0); g.lineTo(cx + hole, 0); g.closePath(); g.fill(); g.fillRect(0, 0, w, rimY); });
  const plunger = make((g) => {
    const y = pad + rb * E, sr = r * 0.17;
    g.fillStyle = metal(g, cx - sr, cx + sr, 'steel'); g.fillRect(cx - sr, y + capH, sr * 2, Math.min(lift + r * E, h - 3 - travel - y - capH)); const sh = g.createLinearGradient(0, y + capH, 0, y + capH + r * 0.5); sh.addColorStop(0, '#000000c0'); sh.addColorStop(1, '#0000'); g.fillStyle = sh; g.fillRect(cx - sr, y + capH, sr * 2, r * 0.5);
    // cup
    g.beginPath(); g.ellipse(cx, y, rb, rb * E, 0, Math.PI, 0, true); g.lineTo(cx + rb * 0.97, y + capH); g.ellipse(cx, y + capH, rb * 0.97, rb * 0.97 * E, 0, 0, Math.PI); g.closePath(); g.fillStyle = metal(g, cx - rb, cx + rb, 'gold'); g.fill();
    const under = g.createLinearGradient(0, y + rb * E * 0.4, 0, y + capH + rb * E); under.addColorStop(0, '#0000'); under.addColorStop(1, '#000000a0'); g.fillStyle = under; g.fill();
    ell(g, cx, y, rb); g.fillStyle = metal(g, cx - rb, cx + rb, 'gold'); g.fill(); g.strokeStyle = '#fff6d9'; g.lineWidth = 0.9; ell(g, cx, y + 0.4, rb - 0.5, 0.1, Math.PI - 0.1); g.stroke();
    const rp = rb * 0.84; ell(g, cx, y, rp + 1.4); g.fillStyle = '#2b1f09'; g.fill();
    g.save(); ell(g, cx, y, rp); g.clip(); const n = pearl(Math.max(64, Math.round(rp * 2 * Math.min(2, dpr))), seed); g.drawImage(n, cx - rp, y - rp * E, rp * 2, rp * 2 * E);
    // the inlay is slightly dished: dark near edge, bright far side, one soft window of light
    const dish = g.createLinearGradient(0, y - rp * E, 0, y + rp * E); dish.addColorStop(0, '#0000004d'); dish.addColorStop(0.35, '#0000'); dish.addColorStop(1, '#ffffff66'); g.fillStyle = dish; g.fillRect(0, 0, w, h);
    if (mark) { g.save(); g.translate(cx, y); g.scale(1, E * 1.3); g.font = `650 ${rp * (mark.length > 1 ? 0.7 : 1.02)}px "Saira Variable"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffffd9'; g.fillText(mark, 0, rp * 0.09 + 2.2); g.fillStyle = '#23262c'; g.fillText(mark, 0, rp * 0.09); g.restore(); }
    g.translate(cx - rp * 0.22, y - rp * E * 0.28); g.scale(1, E * 0.8); const hl = g.createRadialGradient(0, 0, 0, 0, 0, rp * 0.58); hl.addColorStop(0, mark ? '#ffffff66' : '#fffffff2'); hl.addColorStop(0.3, mark ? '#ffffff40' : '#ffffff8c'); hl.addColorStop(1, '#fff0'); g.fillStyle = hl; g.beginPath(); g.arc(0, 0, rp * 0.58, 0, 7); g.fill(); g.restore();
  });
  const glow = make((g) => { g.lineWidth = r * 0.09; g.strokeStyle = '#ffb105'; g.shadowColor = '#ffb105'; g.shadowBlur = r * 0.3 * dpr; ell(g, cx, rimY, r * 0.89, 0, Math.PI); g.stroke(); });
  return { w, h, travel, back, plunger, front, glow };
}
