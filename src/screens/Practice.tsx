import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { drone, metronome } from '../band/metronome';
import { earCard, scaleCard, SCALES, setPending, sightCards, slurCards, tongueCard } from '../learn/drills';
import type { Card } from '../learn/lessons';
import { displayMidi, noteName, pcName } from '../music/notes';
import { standardWay } from '../trumpet/physics';
import { player } from '../trumpet/player';
import { settings, useSettings } from '../store/settings';
import { Fader, Seg, Toggle } from '../ui/controls';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Staff } from '../ui/Staff';
import { Surface } from '../ui/surface/Surface';

const go = (title: string, cards: Card[]) => { setPending({ title, cards }); nav.go('exercise', 'drill'); };
const LEVELS = ['1', '2', '3', '4', '5'].map((name, id) => ({ id, name }));

function Tool({ title, about, children, onStart, start = 'Start' }: { title: string; about: string; children?: ReactNode; onStart: () => void; start?: string }) {
  const [open, setOpen] = useState(false); return <div className="tool"><button className="item" aria-expanded={open} onClick={() => (children ? setOpen(!open) : onStart())}><div><b>{title}</b><small>{about}</small></div><span className={`turn${open ? ' open' : ''}`}><Icon name="next" /></span></button>{open && <div className="inner">{children}<button className="btn go" onClick={onStart}><Icon name="play" />{start}</button></div>}</div>;
}
function Keys({ value, onChange }: { value: number; onChange: (k: number) => void }) { return <div className="keysgrid" role="group" aria-label="Key">{Array.from({ length: 12 }, (_, k) => <button key={k} className="chip" aria-pressed={k === value} onClick={() => onChange(k)}>{pcName(k, 'flat')}</button>)}</div>; }

export function MetronomePanel() {
  useSyncExternalStore(metronome.subscribe, () => `${metronome.on}${metronome.bpm}${metronome.beats}${metronome.sub}`); const taps = useRef<number[]>([]);
  const tap = () => { const n = performance.now(); taps.current = [...taps.current.filter((t) => n - t < 3000), n]; const t = taps.current; if (t.length > 2) metronome.set({ bpm: Math.max(30, Math.min(300, Math.round(60000 / ((n - t[0]) / (t.length - 1))))) }); };
  return <section className="metro"><button className={`btn ${metronome.on ? '' : 'go'}`} onClick={() => (metronome.on ? metronome.stop() : metronome.start())}><Icon name={metronome.on ? 'stop' : 'play'} />{metronome.on ? 'Stop' : 'Metronome'}</button><Fader label="Tempo" value={metronome.bpm} min={30} max={300} step={1} show={(v) => `${v} bpm`} onChange={(bpm) => metronome.set({ bpm })} /><Seg label="Beats in a bar" value={metronome.beats} onChange={(beats) => metronome.set({ beats })} options={[2, 3, 4, 5, 6].map((n) => ({ id: n, name: String(n) }))} /><button className="btn quiet" onPointerDown={tap}>Tap tempo</button></section>;
}

export function Practice() {
  const best = useSettings((s) => s.best); const [scale, setScale] = useState('major'); const [key, setKey] = useState(0); const [oct, setOct] = useState(1); const [timed, setTimed] = useState(false); const [bpm, setBpm] = useState(80); const [eighths, setE] = useState(false); const [lv, setLv] = useState(0); const [slur, setSlur] = useState(0); const [tk, setTk] = useState(1); const [tb, setTb] = useState(80);
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Practice</h1></div><div className="scroll"><div className="wrap"><MetronomePanel /><div className="two">
    <section className="group"><h2>Sound and flexibility</h2><div className="list">
      <Tool title="Long tones" about="Follow a dynamic shape with your breath" onStart={() => nav.go('exercise', 'long')} />
      <Tool title="Lip slurs" about="Through all seven fingerings" onStart={() => go('Lip slurs', slurCards(slur))}><Seg label="Range" value={slur} onChange={setSlur} options={[{ id: 0, name: 'Low' }, { id: 1, name: 'Middle' }, { id: 2, name: 'High' }]} /></Tool>
      <Tool title="Tonguing" about="Clean starts, in time" onStart={() => go('Tonguing', [tongueCard(tk, tb)])}><Seg label="Note length" value={tk} onChange={setTk} options={[{ id: 0, name: 'Quarters' }, { id: 1, name: 'Eighths' }, { id: 2, name: 'Double' }]} /><Fader label="Tempo" value={tb} min={50} max={180} step={2} show={(v) => `${v} bpm`} onChange={setTb} /></Tool></div></section>
    <section className="group"><h2>Fingers and reading</h2><div className="list">
      <Tool title="Scales and arpeggios" about="Fourteen shapes in every key" onStart={() => go(`${pcName(key, 'flat')} ${SCALES.find((s) => s.id === scale)!.name.toLowerCase()}`, [scaleCard(scale, key, oct, timed, bpm, eighths)])}>
        <select className="field" value={scale} onChange={(e) => setScale(e.target.value)} aria-label="Scale">{SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><Keys value={key} onChange={setKey} /><Seg label="Range" value={oct} onChange={setOct} options={[{ id: 1, name: 'One octave' }, { id: 2, name: 'Two octaves' }]} /><Seg label="Timing" value={timed ? 1 : 0} onChange={(v) => setTimed(v === 1)} options={[{ id: 0, name: 'Wait for me' }, { id: 1, name: 'With the click' }]} />{timed && <><Fader label="Tempo" value={bpm} min={40} max={200} step={2} show={(v) => `${v} bpm`} onChange={setBpm} /><Toggle label="Eighth notes" value={eighths} onChange={setE} /></>}</Tool>
      <Tool title="Sight-reading" about="Three new lines every time" onStart={() => go('Sight-reading', sightCards(lv, key))}><Seg label="Level" value={lv} onChange={setLv} options={LEVELS} /><Keys value={key} onChange={setKey} /></Tool>
      <Tool title="Fingering sprint" about={best.sprint ? `Sixty seconds. Your best: ${best.sprint} notes` : 'As many notes as you can in sixty seconds'} onStart={() => nav.go('exercise', 'sprint')} /></div></section>
    <section className="group"><h2>Ears</h2><div className="list"><Tool title="Call and response" about="Hear a phrase, play it back" onStart={() => go('Call and response', [earCard(lv)])}><Seg label="Level" value={lv} onChange={setLv} options={LEVELS} /></Tool></div></section>
  </div></div></div></div>;
}

const SHAPES = [{ id: 'steady', name: 'Steady', f: () => 0.55 }, { id: 'grow', name: 'Grow', f: (x: number) => 0.2 + 0.7 * x }, { id: 'fade', name: 'Fade', f: (x: number) => 0.9 - 0.7 * x }, { id: 'swell', name: 'Swell', f: (x: number) => 0.2 + 0.7 * Math.sin(Math.PI * x) }];
export function LongTones() {
  const cv = useRef<HTMLCanvasElement>(null); const [shape, setShape] = useState('swell'); const [note, setNote] = useState(67); const [on, setOn] = useState(false); const [score, setScore] = useState<string>('Match the line with your breath for eight seconds.'); const sh = SHAPES.find((s) => s.id === shape)!; const s = useSettings((x) => x); const w = standardWay(note)!;
  useEffect(() => {
    const c = cv.current!; let raf = 0; const trace: { x: number; b: number }[] = []; let start = 0, done = false; const LEN = 8;
    const f = () => {
      raf = requestAnimationFrame(f); const r = c.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio); if (c.width !== Math.round(r.width * dpr)) { c.width = r.width * dpr; c.height = r.height * dpr; } const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height); const t = performance.now() / 1000; const right = player.fingering === w.fingering && player.harmonic === w.harmonic;
      if (player.blowing && right && !start && !done) { start = t; trace.length = 0; } if (start && (!player.blowing || !right || t - start > LEN)) { const n = trace.length; const err = trace.reduce((a, q) => a + Math.abs(q.b - sh.f(q.x)), 0) / Math.max(1, n); const len = Math.min(LEN, t - start); start = 0; done = true; if (len > 1.5) { const q = Math.max(0, Math.round(100 * (1 - err * 3.2) * Math.min(1, len / LEN))); setScore(`${len.toFixed(1)} seconds, ${q} out of 100. ${len < LEN - 0.3 ? 'Next time make it to the end.' : q > 85 ? 'Beautiful control.' : 'Watch the line a moment ahead.'}`); } else setScore('Hold it a little longer.'); } if (!player.blowing) done = false;
      if (start) trace.push({ x: (t - start) / LEN, b: player.breath }); const X = (x: number) => 6 + x * (r.width - 12), Y = (b: number) => r.height - 8 - b * (r.height - 16);
      g.lineCap = 'round'; g.lineWidth = 15; g.strokeStyle = '#dcc08c2b'; g.beginPath(); for (let i = 0; i <= 40; i++) g.lineTo(X(i / 40), Y(sh.f(i / 40))); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#ffb105'; g.beginPath(); trace.forEach((q) => g.lineTo(X(q.x), Y(q.b))); g.stroke(); if (trace.length) { const q = trace[trace.length - 1]; g.fillStyle = '#ffe2a0'; g.beginPath(); g.arc(X(q.x), Y(q.b), 5, 0, 7); g.fill(); }
    }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [shape, note]);
  useEffect(() => { if (on) drone.play(note + player.instrument.transposition, s.a4); else drone.stop(); return () => drone.stop(); }, [on, note, s.instrument]);
  const move = (d: number) => setNote((n) => Math.max(54, Math.min(84, n + d)));
  return <div className="screen stage exercise"><div className="bar stagebar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Long tones</h1><button className="btn quiet" aria-label="Lower note" onClick={() => move(-1)}>−</button><b className="wide" style={{ minWidth: 48, textAlign: 'center' }}>{noteName(displayMidi(note, s.view, player.instrument.transposition))}</b><button className="btn quiet" aria-label="Higher note" onClick={() => move(1)}>+</button><button className="btn quiet" aria-pressed={on} onClick={() => setOn(!on)}>{on ? 'Drone on' : 'Drone'}</button></div>
    <div className="brief"><canvas ref={cv} className="trace" aria-hidden="true" /><div className="row spread"><p className="dim">{score}</p><div style={{ width: 300, maxWidth: '100%' }}><Seg label="Shape" value={shape} onChange={setShape} options={SHAPES} /></div></div></div><Surface target={{ fingering: w.fingering, harmonic: w.harmonic }} readout={false} /></div>;
}

export function Sprint() {
  const s = useSettings((x) => x); const [state, setState] = useState<'ready' | 'go' | 'over'>('ready'); const [n, setN] = useState(0); const [left, setLeft] = useState(60); const [note, setNote] = useState(67); const cur = useRef(67); const count = useRef(0); const range = s.mode === 'beginner' ? [60, 72] : [55, 79];
  const pick = () => { let m = cur.current; while (m === cur.current || Math.abs(m - cur.current) > 9) m = range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1)); cur.current = m; setNote(m); };
  useEffect(() => { if (state !== 'go') return; const end = performance.now() + 60000; const un = player.onNote((e) => { if (e.type === 'on' && e.written === cur.current) { count.current++; setN(count.current); pick(); } }); const t = setInterval(() => { const l = Math.max(0, Math.ceil((end - performance.now()) / 1000)); setLeft(l); if (!l) { setState('over'); if (count.current > (settings.get().best.sprint ?? 0)) settings.set((q) => ({ best: { ...q.best, sprint: count.current } })); } }, 200); return () => { un(); clearInterval(t); }; }, [state]);
  return <div className="screen stage exercise"><div className="bar stagebar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Fingering sprint</h1><b className="wide num" style={{ fontSize: 22 }}>{n}</b><span className="faint num" style={{ minWidth: 36 }}>{left} s</span></div>
    <div className="brief">{state === 'go' ? <Staff notes={[{ written: note, beats: 1 }]} height={126} /> : <div className="say"><h2>{state === 'over' ? `${n} notes` : 'Ready?'}</h2><p>{state === 'over' ? (n >= (s.best.sprint ?? 0) && n > 0 ? 'That’s your best yet.' : `Your best is ${s.best.sprint ?? 0}.`) : 'A note appears, you play it, the next one comes. Nothing shows you the fingering.'}</p><div className="row"><button className="btn go" onClick={() => { count.current = 0; setN(0); setLeft(60); pick(); setState('go'); }}><Icon name="play" />{state === 'over' ? 'Again' : 'Start'}</button></div></div>}</div><Surface readout={false} /></div>;
}
