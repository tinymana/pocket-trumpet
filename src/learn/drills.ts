import type { StaffNote } from '../ui/Staff';
import { signature } from '../ui/Staff';
import { standardWay } from '../trumpet/physics';
import type { Card } from './lessons';

export const SCALES = [
  { id: 'major', name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11], sig: 0 }, { id: 'minor', name: 'Natural minor', steps: [0, 2, 3, 5, 7, 8, 10], sig: 3 }, { id: 'harmonic', name: 'Harmonic minor', steps: [0, 2, 3, 5, 7, 8, 11], sig: 3 }, { id: 'dorian', name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10], sig: 10 }, { id: 'mixolydian', name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10], sig: 5 },
  { id: 'majpent', name: 'Major pentatonic', steps: [0, 2, 4, 7, 9], sig: 0 }, { id: 'minpent', name: 'Minor pentatonic', steps: [0, 3, 5, 7, 10], sig: 3 }, { id: 'blues', name: 'Blues', steps: [0, 3, 5, 6, 7, 10], sig: 3 }, { id: 'chromatic', name: 'Chromatic', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], sig: -1 }, { id: 'whole', name: 'Whole tone', steps: [0, 2, 4, 6, 8, 10], sig: -1 },
  { id: 'arpmaj', name: 'Major arpeggio', steps: [0, 4, 7], sig: 0 }, { id: 'arpmin', name: 'Minor arpeggio', steps: [0, 3, 7], sig: 3 }, { id: 'arp7', name: 'Dominant seventh arpeggio', steps: [0, 4, 7, 10], sig: 5 }, { id: 'arpdim', name: 'Diminished arpeggio', steps: [0, 3, 6, 9], sig: -1 },
] as const;

const fill = (n: StaffNote[], meter: number): StaffNote[] => { const total = n.reduce((s, x) => s + x.beats, 0); const over = total % meter; if (over < 1e-6) return n; const last = n[n.length - 1]; const need = meter - over; if (last.beats + need <= 4) return [...n.slice(0, -1), { ...last, beats: last.beats + need }]; const out = [...n]; let r = need; for (const v of [2, 1, 0.5, 0.25]) while (r >= v - 1e-6) { out.push({ written: null, beats: v }); r -= v; } return out; };

export function scaleCard(scaleId: string, key: number, octaves: number, timed: boolean, bpm: number, eighths: boolean): Card {
  const s = SCALES.find((q) => q.id === scaleId)!; let root = 60 + key; if (root > 66 || (octaves === 2 && root > 60)) root -= 12; if (root < 54) root += 12; const up: number[] = []; for (let o = 0; o < octaves; o++) for (const i of s.steps) up.push(root + 12 * o + i); up.push(root + 12 * octaves);
  const run = [...up, ...up.slice(0, -1).reverse()].filter((m) => m <= 84); const beats = eighths ? 0.5 : 1; const notes = fill(run.map((written) => ({ written, beats })), 4); const sig = s.sig < 0 ? 0 : signature(key + s.sig); const title = s.name;
  return timed ? { kind: 'time', title, text: 'Four clicks, then play. Aim for even notes before fast ones.', notes, sig, meter: 4, bpm, pass: 0.85 } : { kind: 'notes', title, text: 'Up and down, slurred or tongued. It waits for you.', notes, sig, meter: 4, bpm };
}

const FINGER_DROPS = [0, 1, 2, 3, 4, 5, 6];
export function slurCards(level: number): Card[] {
  const P: [string, number[]][] = [['Second to third harmonic', [60, 67, 60, 67, 60]], ['Third to fourth', [67, 72, 67, 72, 67]], ['Across three', [60, 67, 72, 67, 60]], ['Fourth to fifth', [72, 76, 72, 76, 72]], ['Up and over', [67, 72, 76, 72, 67]], ['Wide', [60, 67, 72, 76, 79, 76, 72, 67, 60]]];
  return P.slice(level * 2, level * 2 + 2).map(([title, pat]) => ({ kind: 'notes' as const, title, text: 'One breath for each fingering. Down a half step every time: open, 2, 1, 1-2, 2-3, 1-3, 1-2-3.', notes: FINGER_DROPS.flatMap((d) => pat.map((m, i) => ({ written: m - d, beats: i === pat.length - 1 ? 2 : 1 }))).filter((n) => n.written >= 54), bpm: 100 }));
}

export function tongueCard(kind: number, bpm: number): Card {
  const rows: StaffNote[][] = [[1, 1, 1, 1].map((beats) => ({ written: 67, beats })), Array.from({ length: 8 }, () => ({ written: 67, beats: 0.5 })), Array.from({ length: 16 }, () => ({ written: 67, beats: 0.25 }))]; const row = rows[kind]; const move = [67, 65, 64, 62]; const notes = [...move.flatMap((m) => row.map((n) => ({ ...n, written: m }))), { written: 60, beats: 4 }];
  return { kind: 'time', title: ['Quarter notes', 'Eighth notes', 'Double tonguing'][kind], text: kind === 2 ? 'Too fast for one finger. Alternate two fingers on the pad: ta-ka-ta-ka.' : 'Start every note cleanly. Same length, same weight.', notes, meter: 4, bpm, pass: 0.8 };
}

const rnd = (n: number) => Math.floor(Math.random() * n);
export function sightCards(level: number, key: number): Card[] {
  const scale = [0, 2, 4, 5, 7, 9, 11]; const pool: number[] = []; for (let m = 54; m <= 84; m++) if (scale.includes((((m - key) % 12) + 12) % 12) && m >= [60, 60, 57, 55, 54][level] && m <= [67, 72, 76, 79, 84][level]) pool.push(m);
  const cells = [[[4], [2, 2]], [[2, 2], [1, 1, 2], [2, 1, 1]], [[1, 1, 1, 1], [2, 1, 1], [1, 1, 0.5, 0.5, 1]], [[1, 0.5, 0.5, 1, 1], [1.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 2], [1, 1, 1.5, 0.5]], [[1.5, 0.5, 0.5, 0.5, 1], [0.5, 1, 0.5, 1, 1], [0.5, 0.25, 0.25, 1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1.5, 0.5]]][level];
  return Array.from({ length: 3 }, (_, k) => { let i = Math.floor(pool.length / 2) - 1 + rnd(3); const notes: StaffNote[] = []; for (let b = 0; b < 4; b++) for (const beats of cells[rnd(cells.length)]) { if (level > 1 && Math.random() < 0.08 && beats <= 1) { notes.push({ written: null, beats }); continue; } i = Math.max(0, Math.min(pool.length - 1, i + (Math.random() < 0.72 ? (Math.random() < 0.5 ? 1 : -1) : rnd(5) - 2))); notes.push({ written: pool[i], beats }); } const home = pool.filter((m) => (((m - key) % 12) + 12) % 12 === 0); const last = notes.length - 1; if (notes[last].written !== null) notes[last].written = home.reduce((a, b) => (Math.abs(b - pool[i]) < Math.abs(a - pool[i]) ? b : a), home[0] ?? pool[0]); return { kind: 'time' as const, title: `Line ${k + 1}`, text: 'Look it over, hear the first bar in your head, then go. You only get one first time.', notes, sig: signature(key), meter: 4, bpm: [66, 72, 76, 80, 88][level], help: 'read' as const, pass: 0.75 }; });
}

export function earCard(level: number): Card {
  const pool = [[60, 64, 67], [60, 62, 64, 65, 67], [60, 62, 64, 65, 67, 69, 71, 72], [60, 63, 65, 66, 67, 70, 72], [57, 58, 60, 62, 63, 65, 67, 69, 70, 72, 74, 76]][level], len = [3, 4, 5, 5, 6][level];
  const phrases = Array.from({ length: 5 }, () => { let i = rnd(pool.length); return Array.from({ length: len }, (_, k) => { if (k) { const j = Math.max(0, Math.min(pool.length - 1, i + (rnd(2) ? 1 : -1) * (1 + (Math.random() < 0.35 ? 1 : 0)))); i = j === i ? (i ? i - 1 : 1) : j; } return { written: pool[i], beats: k === len - 1 ? 2 : level > 2 && Math.random() < 0.4 ? 0.5 : 1 }; }); });
  return { kind: 'echo', title: 'Copy the phrase', text: '', phrases, bpm: [80, 84, 92, 100, 104][level] };
}
export const playable = (m: number) => !!standardWay(m);
export let pending: { title: string; cards: Card[] } | null = null;
export const setPending = (p: typeof pending) => { pending = p; };
