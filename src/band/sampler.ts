/** Loads a .ptpack and plays it. Decoding quirks between browsers are evened out by finding the real start of each sound. */
interface Item { k: string; m?: number; v: number; at: number; n: number; on: number; rms: number }
interface Loaded extends Item { buf: AudioBuffer; start: number }
export interface Credit { text: string; license: string; url: string }

const files = new Map<string, Promise<{ items: Loaded[]; credit: Credit[] }>>();

export function loadPack(ctx: BaseAudioContext, base: string, name: string) {
  let p = files.get(name);
  if (!p) {
    p = (async () => {
      const r = await fetch(`${base}sound/band/${name}.ptpack`); if (!r.ok) throw new Error(`The ${name} sounds could not be loaded. Check your connection and try again.`);
      const buf = await r.arrayBuffer(); const len = new DataView(buf).getUint32(4, true); const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
      const items = await Promise.all((h.items as Item[]).map(async (it) => {
        const b = await ctx.decodeAudioData(buf.slice(8 + len + it.at, 8 + len + it.at + it.n)); const d = b.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
        let i = 0; while (i < d.length && Math.abs(d[i]) < pk * 0.05) i++;
        return { ...it, buf: b, start: Math.max(0, i / b.sampleRate - it.on) };
      }));
      return { items, credit: h.credit };
    })();
    files.set(name, p); p.catch(() => files.delete(name));
  }
  return p;
}

export interface Playing { g: GainNode; src: AudioBufferSourceNode; end: number }

export class Sampler {
  private groups = new Map<string, Loaded[]>(); private turn = new Map<string, number>(); private live: Playing[] = [];
  constructor(private ctx: BaseAudioContext, private out: AudioNode, items: Loaded[]) { for (const i of items) { const g = this.groups.get(i.k); if (g) g.push(i); else this.groups.set(i.k, [i]); } }
  has(k: string) { return this.groups.has(k); }

  /** Schedules one sound. d 0 = let it ring. Returns a handle so a player can damp it. */
  play(k: string, m: number | undefined, v: number, at: number, d = 0, release = 0.08, detune = 0): Playing | null {
    const g = this.groups.get(k); if (!g) return null;
    let pool = g;
    if (m !== undefined) { let best = 1e9; for (const i of g) best = Math.min(best, Math.abs(i.m! - m)); pool = g.filter((i) => Math.abs(i.m! - m) === best); }
    let lv = 1e9; for (const i of pool) lv = Math.min(lv, Math.abs(i.v - v)); pool = pool.filter((i) => Math.abs(i.v - v) - lv < 0.02);
    const key = k + (m ?? ''); const n = (this.turn.get(key) ?? 0) + 1; this.turn.set(key, n); const it = pool[n % pool.length];
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = it.buf; src.playbackRate.value = 2 ** (((m === undefined ? 0 : m - it.m!) + detune) / 12);
    const level = 0.02 + 0.98 * v ** 1.7; gain.gain.setValueAtTime(level, at);
    const len = (it.buf.duration - it.start) / src.playbackRate.value; let end = at + len;
    if (d > 0 && d < len) { gain.gain.setValueAtTime(level, at + d); gain.gain.setTargetAtTime(0, at + d, release / 3); end = at + d + release * 2; }
    src.connect(gain).connect(this.out); src.start(at, it.start); src.stop(end + 0.02);
    const p: Playing = { g: gain, src, end }; this.live.push(p); src.onended = () => { gain.disconnect(); this.live = this.live.filter((q) => q !== p); };
    return p;
  }
  damp(p: Playing, at: number, release = 0.04) { try { p.g.gain.cancelScheduledValues(at); p.g.gain.setTargetAtTime(0, at, release / 3); p.src.stop(at + release * 2); } catch { /* finished */ } }
  /** Silences everything, including notes scheduled but not yet heard. */
  hush(at: number, release = 0.15) { for (const p of this.live) this.damp(p, at, release); }
}
