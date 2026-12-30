/** Loads a sound file. Some preview hosts only serve common file types, so a preview build wraps each one as text. */
export async function soundFile(url: string, problem: string): Promise<ArrayBuffer> {
  const packed = import.meta.env.VITE_PACKED === '1'; let r: Response;
  try { r = await fetch(packed ? url + '.json' : url); } catch { throw new Error(problem); }
  if (!r.ok) throw new Error(problem); if (!packed) return r.arrayBuffer();
  const text = atob((await r.json()).data as string), out = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i); return out.buffer;
}
