import { useMemo } from 'react';
import { GLYPHS } from './glyphs';

/** One written note or rest. beats: 1 = quarter. */
export interface StaffNote { written: number | null; beats: number; label?: string }
type Acc = '' | 'sharp' | 'flat' | 'natural';

const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // letters C=0
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
/** Sharps (+) or flats (-) for a major key given as a pitch class. */
export const signature = (pc: number) => [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5][((pc % 12) + 12) % 12];

/** Chooses the letter name a reader expects in this key. */
export function spell(midi: number, sig: number): { step: number; acc: Acc } {
  const pc = ((midi % 12) + 12) % 12, oct = Math.floor(midi / 12) - 1; const alter = LETTER_PC.map(() => 0); if (sig > 0) for (let i = 0; i < sig; i++) alter[SHARP_ORDER[i]] = 1; else for (let i = 0; i < -sig; i++) alter[FLAT_ORDER[i]] = -1;
  for (let l = 0; l < 7; l++) if ((LETTER_PC[l] + alter[l] + 12) % 12 === pc) return { step: l + 7 * (oct + (l === 0 && alter[l] < 0 ? 1 : 0) - (l === 6 && alter[l] > 0 ? 1 : 0)), acc: '' };
  const prefer = sig > 0 || (sig === 0 && (pc === 1 || pc === 6)) ? 1 : -1;
  for (const a of [0, prefer, -prefer]) for (let l = 0; l < 7; l++) if ((LETTER_PC[l] + a + 12) % 12 === pc) return { step: l + 7 * oct, acc: a === 0 ? 'natural' : a > 0 ? 'sharp' : 'flat' };
  return { step: 0, acc: '' };
}
const E4 = 2 + 7 * 4; // bottom line
const y = (step: number) => 4 - (step - E4) / 2; // in staff spaces from the top line

const G = ({ g, x, yy, fill }: { g: keyof typeof GLYPHS; x: number; yy: number; fill?: string }) => <path d={GLYPHS[g].d} transform={`translate(${x} ${yy})`} fill={fill} />;

/** A treble staff that scrolls to keep the current note in view. */
export function Staff({ notes, sig = 0, meter, current = -1, done, marks, height = 120, showLabels = false }: { notes: StaffNote[]; sig?: number; meter?: number; current?: number; done?: number; marks?: (boolean | undefined)[]; height?: number; showLabels?: boolean }) {
  const lay = useMemo(() => {
    let x = 3.4; const keys: { g: 'sharp' | 'flat'; x: number; y: number }[] = []; const n = Math.abs(sig); const pos = sig > 0 ? [0, 1.5, -0.5, 1, 2.5, 0.5, 2] : [2, 0.5, 2.5, 1, 3, 1.5, 3.5];
    for (let i = 0; i < n; i++) { keys.push({ g: sig > 0 ? 'sharp' : 'flat', x, y: pos[i] }); x += 0.95; } let mx = 0; if (meter) { mx = x + 0.4; x += 2.6; } x += 1.2; const out: any[] = []; let beat = 0; const bars: number[] = []; let held: Record<number, Acc> = {};
    notes.forEach((q, i) => { const s = q.written === null ? null : spell(q.written, sig); let acc: Acc = s?.acc ?? ''; if (s) { const was = held[s.step]; if (was !== undefined) acc = was === s.acc ? '' : s.acc || 'natural'; if (s.acc || was !== undefined) held[s.step] = s.acc; } if (acc) x += 1.1; out.push({ i, x, s, acc, beats: q.beats }); x += 2.1 + 1.5 * Math.sqrt(q.beats) + (showLabels ? 0.5 : 0); beat += q.beats; if (meter && beat >= meter - 1e-6 && i < notes.length - 1) { bars.push(x - 0.5); x += 0.9; beat = 0; held = {}; } });
    return { keys, mx, out, bars, end: x + 0.4 };
  }, [notes, sig, meter, showLabels]);
  const top = -4.6, h = showLabels ? 15.2 : 13.4; const scale = height / h; const W = Math.max(lay.end, 10); const cur = current >= 0 && lay.out[current] ? lay.out[current].x : 0;
  return <div className="staff" style={{ height }} ref={(el) => { if (el && current >= 0) el.scrollTo({ left: Math.max(0, cur * scale - el.clientWidth * 0.38), behavior: current > 0 ? 'smooth' : 'auto' }); }}>
    <svg width={W * scale} height={height} viewBox={`0 ${top} ${W} ${h}`} role="img" aria-label="Music staff"><g stroke="#ffffff66" strokeWidth=".11">{[0, 1, 2, 3, 4].map((l) => <path key={l} d={`M0 ${l}H${W}`} />)}{lay.bars.map((b, i) => <path key={i} d={`M${b} 0V4`} strokeWidth=".16" />)}<path d={`M${W - 0.1} 0V4`} strokeWidth=".2" /></g>
      <g fill="#f4f1ec"><G g="gClef" x={0.5} yy={3} />{lay.keys.map((k, i) => <G key={i} g={k.g} x={k.x} yy={k.y} />)}{meter ? <><G g={`t${meter}` as any} x={lay.mx} yy={1} /><G g="t4" x={lay.mx} yy={3} /></> : null}</g>
      {lay.out.map((q) => {
        const on = q.i === current, past = done !== undefined ? q.i < done : q.i < current; const mark = marks?.[q.i]; const c = on ? '#ffb105' : mark === false ? '#ff7a5c' : mark === true || past ? '#9fd8a4' : '#f4f1ec'; const b = q.beats; const whole = b >= 4, open = b >= 2, dotted = b === 3 || b === 1.5 || b === 0.75 || b === 6;
        if (!q.s) return <G key={q.i} g={whole ? 'restWhole' : open ? 'restHalf' : b >= 1 ? 'restQuarter' : b >= 0.5 ? 'rest8' : 'rest16'} x={q.x} yy={whole ? 1 : 2} fill={c} />;
        const yy = y(q.s.step), up = yy >= 2, sx = up ? q.x + 1.12 : q.x + 0.06; const lines: number[] = []; for (let l = 5; l <= yy + 0.01; l++) lines.push(l); for (let l = -1; l >= yy - 0.01; l--) lines.push(l); const tip = up ? Math.min(yy - 3.4, 2) : Math.max(yy + 3.4, 2);
        return <g key={q.i} fill={c} stroke="none">{on && <rect x={q.x - 0.75} y={-4.2} width={2.7} height={showLabels ? 14 : 12.4} rx=".5" fill="#ffb10522" />}{lines.map((l) => <path key={l} d={`M${q.x - 0.45} ${l}H${q.x + 1.65}`} stroke={c} strokeWidth=".15" />)}{q.acc && <G g={q.acc} x={q.x - 1.15} yy={yy} />}<G g={whole ? 'whole' : open ? 'half' : 'black'} x={q.x} yy={yy} />{!whole && <path d={`M${sx} ${yy + (up ? -0.17 : 0.17)}V${tip}`} stroke={c} strokeWidth=".13" />}{b < 1 && <G g={b <= 0.375 ? (up ? 'flag16up' : 'flag16down') : up ? 'flag8up' : 'flag8down'} x={sx - 0.06} yy={tip} />}{dotted && <G g="dot" x={q.x + 1.55} yy={yy % 1 === 0 ? yy - 0.5 : yy} />}
          {showLabels && notes[q.i].label && <text x={q.x + 0.6} y={9.9} fontSize="1.65" textAnchor="middle" fontWeight="550" fill={on ? '#ffb105' : '#b4b8be'}>{notes[q.i].label}</text>}</g>;
      })}</svg></div>;
}
