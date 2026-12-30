/** Recording sessions, kept on the device in IndexedDB. */
import type { TakeBreath, TakeNote } from './files';

export interface Track {
  id: string; name: string; kind: 'trumpet' | 'band'; channels: 1 | 2; rate: number; frames: number;
  /** Seconds after the session's zero. */
  offset: number;
  gain: number; pan: number; mute: boolean; solo: boolean; verb: number; peaks: number[]; notes: TakeNote[]; breath: TakeBreath[];
}
export interface Session { id: string; name: string; made: number; bpm: number; tracks: Track[] }

const open = () => new Promise<IDBDatabase>((res, rej) => {
  const fail = () => rej(new Error('This browser isn’t letting the app store recordings. Private browsing often blocks it.'));
  try { const r = indexedDB.open('pocket-trumpet', 1); r.onupgradeneeded = () => { r.result.createObjectStore('sessions', { keyPath: 'id' }); r.result.createObjectStore('audio'); }; r.onsuccess = () => res(r.result); r.onerror = fail; } catch { fail(); }
});
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= open().catch((e) => { dbp = null; throw e; }));
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode); const r = f(tx.objectStore(store)); tx.oncomplete = () => res(r.result);
    tx.onerror = tx.onabort = () => rej(new Error(tx.error?.name === 'QuotaExceededError' ? 'This device is out of space for recordings. Delete some takes and try again.' : 'The recording could not be saved.'));
  });
}

export const sessions = {
  list: async () => (await run<Session[]>('sessions', 'readonly', (s) => s.getAll())).sort((a, b) => b.made - a.made),
  get: (id: string) => run<Session | undefined>('sessions', 'readonly', (s) => s.get(id)),
  save: (x: Session) => run('sessions', 'readwrite', (s) => s.put(x)),
  async remove(x: Session) { for (const t of x.tracks) await sessions.removeAudio(t.id); await run('sessions', 'readwrite', (s) => s.delete(x.id)); },
  /** Sixteen-bit storage: half the space of raw float, with a noise floor far below a trumpet's breath. */
  saveAudio: (id: string, ch: Float32Array[]) => run('audio', 'readwrite', (s) => s.put(ch.map((c) => { const o = new Int16Array(c.length); for (let i = 0; i < c.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(c[i] * 32767 + Math.random() - 0.5))); return o; }), id)),
  async loadAudio(id: string): Promise<Float32Array[]> {
    const x = await run<Int16Array[] | undefined>('audio', 'readonly', (s) => s.get(id)); if (!x) throw new Error('The audio for this take is missing.');
    return x.map((c) => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] / 32767; return o; });
  },
  removeAudio: (id: string) => run('audio', 'readwrite', (s) => s.delete(id)),
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function peaksOf(ch: Float32Array[], n = 600): number[] {
  const len = ch[0].length, out: number[] = [];
  for (let i = 0; i < n; i++) { let p = 0; const a = Math.floor((i * len) / n), b = Math.max(a + 1, Math.floor(((i + 1) * len) / n)); for (let j = a; j < b; j += 4) { const v = Math.abs(ch[0][j] ?? 0); if (v > p) p = v; } out.push(Math.round(p * 1000) / 1000); }
  return out;
}
