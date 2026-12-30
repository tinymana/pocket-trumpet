import { expect, it } from 'vitest';
import { midiFile, wavBytes } from '../src/studio/files';
it('writes a WAV that reads back', () => {
  const x = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 9) * 0.8); const b = new DataView(wavBytes([x, x], 48000, 24)); const s = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => b.getUint8(o + i)));
  expect([s(0), s(8), s(36)]).toEqual(['RIFF', 'WAVE', 'data']); expect(b.getUint32(24, true)).toBe(48000); expect(b.getUint32(40, true)).toBe(6000); const v = ((b.getUint8(44 + 6 * 7) | (b.getUint8(45 + 6 * 7) << 8) | (b.getInt8(46 + 6 * 7) << 16)) / 8388607); expect(v).toBeCloseTo(x[7], 5);
});
it('writes a MIDI file whose events land where they were played', () => {
  const u = midiFile([{ t: 0, d: 0.5, m: 58, v: 0.5 }, { t: 0.5, d: 1, m: 65, v: 1 }], [{ t: 0.1, b: 0.4 }], 120, 'Take'); expect(String.fromCharCode(...u.slice(0, 4))).toBe('MThd'); const len = (u[18] << 24) | (u[19] << 16) | (u[20] << 8) | u[21]; expect(u.length).toBe(22 + len);
  let i = 22, t = 0; const ev: [number, number, number, number][] = []; const vlq = () => { let n = 0; for (;;) { const b = u[i++]; n = (n << 7) | (b & 127); if (!(b & 128)) return n; } };
  while (i < u.length) { t += vlq(); const s = u[i++]; if (s === 0xff) { i++; const l = vlq(); i += l; } else if ((s & 0xf0) === 0xc0) i++; else { ev.push([t, s, u[i], u[i + 1]]); i += 2; } }
  expect(ev).toEqual([[0, 0x90, 58, 64], [96, 0xb0, 2, 51], [480, 0x80, 58, 0], [480, 0x90, 65, 127], [1440, 0x80, 65, 0]]);
});
