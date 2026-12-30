import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { stayAwake } from '../audio/boot';
import { styleById } from '../band/styles';
import { audible, deck, forget, lengthOf, mixdown, Recording, type RecordOptions } from '../studio/deck';
import { deliver, midiFile, safeName, wav } from '../studio/files';
import { sessions, uid, type Session, type Track } from '../studio/session';
import { settings, useSettings } from '../store/settings';
import { Fader, Sheet, Toggle, toast } from '../ui/controls';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Surface } from '../ui/surface/Surface';
import { BandStrip, fitNow } from './BandStrip';
import { InstrumentSheet, SoundSheet } from './SoundSheet';

const clock = (s: number) => `${s < 0 ? '−' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s)) % 60).padStart(2, '0')}`;
const oops = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong. Try again.');

export function Studio() {
  const [list, setList] = useState<Session[] | null>(null); const [open, setOpen] = useState<Session | null>(null);
  const load = () => sessions.list().then(setList).catch((e) => { oops(e); setList([]); }); useEffect(() => { void load(); return () => deck.stop(); }, []);
  const make = async () => { const s: Session = { id: uid(), name: `Session ${(list?.length ?? 0) + 1}`, made: Date.now(), bpm: settings.get().jam.bpm, tracks: [] }; try { await sessions.save(s); setOpen(s); } catch (e) { oops(e); } };
  if (open) return <Desk first={open} onClose={() => { deck.stop(); setOpen(null); void load(); }} />;
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Recording studio</h1><button className="btn go" onClick={make}><Icon name="record" />New session</button></div>
    <div className="scroll"><div className="wrap">{list && !list.length && <div className="empty"><h2>Nothing recorded yet</h2><p className="dim">Start a session to record your horn alone or with the band. You can stack more trumpets on top, mix them, and export WAV or MIDI.</p></div>}
      <div className="list">{list?.map((s) => <button className="item" key={s.id} onClick={() => setOpen(s)}><div><b>{s.name}</b><small>{new Date(s.made).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}, {s.tracks.length} {s.tracks.length === 1 ? 'track' : 'tracks'}</small></div><span className="num dim">{clock(lengthOf(s))}</span></button>)}</div>
      <p className="note">Recordings stay on this device. Export anything you want to keep: clearing your browser’s data removes them.</p></div></div></div>;
}

function Wave({ t, length, on }: { t: Track; length: number; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current!; const draw = () => { const r = c.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio); c.width = r.width * dpr; c.height = r.height * dpr; const g = c.getContext('2d')!; g.scale(dpr, dpr); const x0 = (t.offset / length) * r.width, w = (t.frames / t.rate / length) * r.width, n = Math.max(1, Math.floor(w / 3)); g.fillStyle = on ? (t.kind === 'band' ? '#a9aeb5' : '#ffb105') : '#4b4f55'; for (let i = 0; i < n; i++) { const a = Math.floor((i / n) * t.peaks.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * t.peaks.length)); let p = 0; for (let j = a; j < b; j++) p = Math.max(p, t.peaks[j] ?? 0); const h = Math.max(1, Math.min(1, Math.sqrt(p) * 1.05) * (r.height - 6)); g.fillRect(x0 + i * 3, (r.height - h) / 2, 2, h); } }; draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect(); }, [t.id, length, on]);
  return <canvas ref={ref} />;
}

function Desk({ first, onClose }: { first: Session; onClose: () => void }) {
  const [s, setS] = useState(first); const [sel, setSel] = useState<string | null>(null); const [rec, setRec] = useState<Recording | null>(null); const [busy, setBusy] = useState(''); const [opt, setOpt] = useState<RecordOptions>({ band: true, click: false, countIn: true }); const head = useRef<HTMLElement>(null), lanes = useRef<HTMLDivElement>(null), time = useRef<HTMLSpanElement>(null); const pos = useRef(0); const playing = useSyncExternalStore(deck.subscribe, () => deck.playing); const jam = useSettings((x) => x.jam); const len = Math.max(1, lengthOf(s));
  const put = (n: Session) => { setS(n); deck.mix(n); void sessions.save(n).catch(oops); }; const patch = (id: string, p: Partial<Track>) => put({ ...s, tracks: s.tracks.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  useEffect(() => { let raf = 0; const f = () => { raf = requestAnimationFrame(f); if (deck.playing) pos.current = Math.min(len, deck.position); if (head.current) head.current.style.left = (pos.current / len) * 100 + '%'; if (time.current) time.current.textContent = `${clock(pos.current)} / ${clock(len)}`; }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [len]);
  const play = () => { if (playing) { deck.stop(); return; } if (pos.current > len - 0.3) pos.current = 0; deck.play(s, pos.current).catch(oops); };
  const record = async () => { deck.stop(); const bpm = s.tracks.length ? s.bpm : settings.get().jam.bpm; const r = new Recording({ ...s, bpm }, opt); setBusy('Getting the band ready…'); try { await r.begin(); setRec(r); } catch (e) { oops(e); } setBusy(''); };
  const finish = async () => { if (!rec) return; setBusy('Saving the take…'); try { setS(await rec.end()); pos.current = 0; } catch (e) { oops(e); } setRec(null); setBusy(''); };
  const out = async (label: string, f: () => Promise<[Blob, string]>) => { setBusy(label); try { const [b, n] = await f(); if ((await deliver(b, n)) === 'saved') toast(`Saved ${n}`); } catch (e) { oops(e); } setBusy(''); };
  const exportWav = (id?: string) => out('Mixing…', async () => { const m = await mixdown(s, id); const t = s.tracks.find((q) => q.id === id); return [wav(t?.channels === 1 ? [m.ch[0]] : m.ch, m.rate, 24), safeName(t ? `${s.name} ${t.name}` : s.name) + '.wav']; });
  const exportMidi = (t: Track) => out('Writing MIDI…', async () => [new Blob([midiFile(t.notes.map((n) => ({ ...n, t: n.t })), t.breath, s.bpm, t.name) as Uint8Array<ArrayBuffer>], { type: 'audio/midi' }), safeName(`${s.name} ${t.name}`) + '.mid']);
  if (rec) return <Booth rec={rec} onStop={finish} busy={busy} />; const track = s.tracks.find((t) => t.id === sel); const layered = s.tracks.length > 0;
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back to sessions" onClick={onClose}><Icon name="back" /></button><input className="title wide" value={s.name} maxLength={50} aria-label="Session name" onChange={(e) => put({ ...s, name: e.target.value })} />{layered && <button className="btn" onClick={() => exportWav()} disabled={!!busy}><Icon name="share" />Export mix</button>}</div>
    <div className="scroll desk">{!layered ? <div className="empty"><h2>First take</h2><p className="dim">Press Record, play, then stop. {opt.band ? `The band plays ${styleById(jam.styleId).name} at ${jam.bpm} bpm, from your jam session settings, and gets its own track.` : 'You’ll be on your own, dry and clean.'}</p></div>
      : <div className="lanes" ref={lanes}>{s.tracks.map((t) => <div className="lane" key={t.id} data-off={!audible(s, t) || undefined}><button className="name" onClick={() => setSel(t.id)}><b>{t.name}</b><small>{Math.round(t.gain * 100)}%</small></button><div className="wave" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); pos.current = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * len; if (playing) deck.play(s, pos.current).catch(oops); }}><Wave t={t} length={len} on={audible(s, t)} /></div><button className="chip" aria-pressed={t.mute} aria-label={`Mute ${t.name}`} onClick={() => patch(t.id, { mute: !t.mute })}>M</button><button className="chip" aria-pressed={t.solo} aria-label={`Solo ${t.name}`} onClick={() => patch(t.id, { solo: !t.solo })}>S</button></div>)}<div className="headrail"><i ref={head as any} /></div></div>}</div>
    <div className="transport">{layered && <button className="btn" onClick={play}><Icon name={playing ? 'stop' : 'play'} />{playing ? 'Stop' : 'Play'}</button>}<button className="btn rec" onClick={record} disabled={!!busy}><Icon name="record" />{busy || (layered ? 'Record over it' : 'Record')}</button>{layered && <span className="num dim" ref={time} />}<div className="opts">{!layered && <Toggle label="With the band" value={opt.band} onChange={(band) => setOpt({ ...opt, band })} />}{(!opt.band || layered) && <Toggle label={`Click, ${layered ? s.bpm : jam.bpm} bpm`} value={opt.click} onChange={(click) => setOpt({ ...opt, click })} />}</div></div>
    {track && <Sheet title="Track" onClose={() => setSel(null)}><input className="field" value={track.name} maxLength={40} aria-label="Track name" onChange={(e) => patch(track.id, { name: e.target.value })} /><Fader label="Volume" value={track.gain} max={1.5} show={(v) => `${Math.round(v * 100)}%`} onChange={(gain) => patch(track.id, { gain })} /><Fader label="Pan" value={track.pan} min={-1} max={1} show={(v) => (Math.abs(v) < 0.03 ? 'Center' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'left' : 'right'}`)} onChange={(pan) => patch(track.id, { pan })} />{track.kind === 'trumpet' && <Fader label="Reverb" value={track.verb} onChange={(verb) => patch(track.id, { verb })} />}
      <div className="row"><button className="btn" onClick={() => exportWav(track.id)} disabled={!!busy}>Export WAV</button>{track.kind === 'trumpet' && <button className="btn" onClick={() => exportMidi(track)} disabled={!!busy || !track.notes.length}>Export MIDI</button>}</div>{track.kind === 'trumpet' && <p className="note">MIDI carries your notes in concert pitch, plus your breath on controller 2, ready for notation or a sampler.</p>}
      <button className="btn quiet" onClick={() => { deck.stop(); setSel(null); void sessions.removeAudio(track.id).catch(() => {}); forget(track.id); put({ ...s, tracks: s.tracks.filter((t) => t.id !== track.id) }); }}><Icon name="trash" />Delete this track</button></Sheet>}</div>;
}

function Booth({ rec, onStop, busy }: { rec: Recording; onStop: () => void; busy: string }) {
  const t = useRef<HTMLSpanElement>(null); const [sheet, setSheet] = useState<'inst' | 'sound' | null>(null); const band = rec.options.band && !rec.session.tracks.length;
  useEffect(() => { stayAwake(true); let raf = 0; const f = () => { raf = requestAnimationFrame(f); if (t.current) t.current.textContent = clock(rec.time); }; raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf); stayAwake(false); }; }, []);
  return <div className="screen stage"><div className="bar stagebar" style={{ paddingLeft: 12 }}><span className="onair"><i /><span className="num" ref={t}>0:00</span></span><div className="middle"><button className="btn rec" onClick={onStop} disabled={!!busy}><Icon name="stop" />{busy || 'Stop recording'}</button></div><button className="icon" aria-label="Instrument" onClick={() => setSheet('inst')}><Icon name="more" /></button><button className="icon" aria-label="Sound and effects" onClick={() => setSheet('sound')}><Icon name="sliders" /></button></div>{band && <BandStrip locked />}<Surface fit={band && settings.get().jam.guide ? fitNow : undefined} />{sheet === 'inst' && <InstrumentSheet onClose={() => setSheet(null)} />}{sheet === 'sound' && <SoundSheet onClose={() => setSheet(null)} />}</div>;
}
