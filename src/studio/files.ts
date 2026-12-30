/** Writes WAV and MIDI files, byte by byte. Pure functions, tested in tests/files.test.ts. */
export function wavBytes(channels: Float32Array[], sampleRate: number, bits: 16 | 24 = 24): ArrayBuffer {
  const n = channels[0].length, ch = channels.length, bytes = bits / 8, size = n * ch * bytes;
  const b = new ArrayBuffer(44 + size), v = new DataView(b);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + size, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * ch * bytes, true); v.setUint16(32, ch * bytes, true); v.setUint16(34, bits, true); str(36, 'data'); v.setUint32(40, size, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const x = Math.max(-1, Math.min(1, channels[c][i]));
    if (bits === 16) { v.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(x * 32767 + Math.random() - 0.5))), true); o += 2; }
    else { const q = Math.round(x * 8388607); v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255); o += 3; }
  }
  return b;
}
export const wav = (channels: Float32Array[], sampleRate: number, bits: 16 | 24 = 24) => new Blob([wavBytes(channels, sampleRate, bits)], { type: 'audio/wav' });

export interface TakeNote { t: number; d: number; m: number; v: number }
export interface TakeBreath { t: number; b: number }

/** One track of notes with the breath curve on CC 2, which wind and brass sample libraries read. */
export function midiFile(notes: TakeNote[], breath: TakeBreath[], bpm: number, name: string): Uint8Array {
  const PPQ = 480, tick = (s: number) => Math.max(0, Math.round((s * bpm * PPQ) / 60));
  const ev: { t: number; o: number; d: number[] }[] = [];
  const enc = new TextEncoder().encode(name.slice(0, 60)); const tempo = Math.round(60e6 / bpm);
  ev.push({ t: 0, o: 0, d: [0xff, 3, enc.length, ...enc] }, { t: 0, o: 0, d: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] }, { t: 0, o: 0, d: [0xff, 0x58, 4, 4, 2, 24, 8] }, { t: 0, o: 1, d: [0xc0, 56] });
  for (const n of notes) {
    const a = tick(n.t);
    ev.push({ t: a, o: 3, d: [0x90, n.m, Math.max(1, Math.min(127, Math.round(n.v * 127)))] }, { t: Math.max(a + 1, tick(n.t + n.d)), o: 2, d: [0x80, n.m, 0] });
  }
  let last = -1;
  for (const b of breath) { const q = Math.max(0, Math.min(127, Math.round(b.b * 127))); if (q !== last) { last = q; ev.push({ t: tick(b.t), o: 1, d: [0xb0, 2, q] }); } }
  ev.sort((a, b) => a.t - b.t || a.o - b.o);
  const out: number[] = []; let prev = 0;
  const vlq = (n: number) => { const s = [n & 127]; while ((n >>= 7)) s.unshift((n & 127) | 128); out.push(...s); };
  for (const e of ev) { vlq(e.t - prev); prev = e.t; out.push(...e.d); }
  vlq(PPQ); out.push(0xff, 0x2f, 0);
  const L = out.length, head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, PPQ >> 8, PPQ & 255, 0x4d, 0x54, 0x72, 0x6b, (L >> 24) & 255, (L >> 16) & 255, (L >> 8) & 255, L & 255];
  const u = new Uint8Array(head.length + L); u.set(head); u.set(out, head.length); return u;
}

/** Hands a file to the share sheet on phones, or downloads it. */
export async function deliver(blob: Blob, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type }); const nv = navigator as any;
  if (matchMedia('(pointer: coarse)').matches && nv.canShare?.({ files: [file] })) {
    try { await nv.share({ files: [file], title: name }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return 'saved';
}
export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().replace(/\s+/g, ' ') || 'Pocket Trumpet';
