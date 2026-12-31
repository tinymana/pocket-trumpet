import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureAudio, stayAwake } from '../audio/boot';
import { engine } from '../audio/engine';
import { click, conductor } from '../band/conductor';
import { PROGRESSIONS, progressionBars } from '../band/progressions';
import { bandSettings } from '../band/session';
import { styleById } from '../band/styles';
import { BASE } from '../audio/boot';
import { keyName, LIP_KEY, useKeyLabels, VALVE_KEY, withKeys } from '../input/keys';
import { demo } from '../learn/demo';
import type { Card, Goal } from '../learn/lessons';
import { displayMidi, noteName, pcName } from '../music/notes';
import { fingeringName, standardWay } from '../trumpet/physics';
import { player, type NoteEvent } from '../trumpet/player';
import { settings, useSettings } from '../store/settings';
import { Seg } from '../ui/controls';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Staff } from '../ui/Staff';
import { Surface, type Fit, type Target } from '../ui/surface/Surface';
import { BandStrip, fitNow } from './BandStrip';

const seen = (w: number) => { const s = settings.get(); return noteName(displayMidi(w, s.view, player.instrument.transposition)); };
const targetOf = (w: number | null | undefined): Target | null => { if (w == null) return null; const q = standardWay(w); return q ? { fingering: q.fingering, harmonic: q.harmonic } : null; };

/** Walks through cards. Lessons and practice both run in it. */
export function Exercise({ title, cards, onDone, doneText = 'Nice work' }: { title: string; cards: Card[]; onDone?: () => void; doneText?: string }) {
  const [i, setI] = useState(0); const [ok, setOk] = useState(false); const [finished, setFinished] = useState(false); const labels = useKeyLabels();
  const card = useMemo(() => { const c = cards[i]; return labels && 'keys' in c && c.keys ? { ...c, text: withKeys(c.keys) } : c; }, [cards, i, labels]);
  useEffect(() => { stayAwake(true); void ensureAudio(); return () => { stayAwake(false); demo.stop(); if (conductor.playing) conductor.stop(); conductor.guest = false; }; }, []);
  const pass = useCallback(() => setOk(true), []);
  const next = () => { demo.stop(); player.stop(); setOk(false); if (i + 1 < cards.length) setI(i + 1); else { setFinished(true); onDone?.(); } };
  if (finished) return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>{title}</h1></div><div className="finish"><h2>{doneText}</h2><div className="row"><button className="btn go" onClick={() => nav.back()}>Done</button><button className="btn quiet" onClick={() => { setI(0); setFinished(false); }}>Play it again</button></div></div></div>;
  const C: any = card.kind === 'goal' ? GoalCard : card.kind === 'notes' ? NotesCard : card.kind === 'time' ? TimeCard : card.kind === 'echo' ? EchoCard : card.kind === 'jam' ? JamCard : TalkCard;
  return <div className="screen stage exercise"><div className="bar stagebar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>{title}</h1>{cards.length > 1 && <span className="faint num">{i + 1} of {cards.length}</span>}<button className={`btn ${ok || card.kind === 'talk' ? 'go' : 'quiet'}`} onClick={next}>{ok || card.kind === 'talk' ? (i + 1 < cards.length ? 'Next' : 'Finish') : 'Skip'}</button></div>
    <C key={i} card={card} pass={pass} ok={ok} /></div>;
}

/** Keys for a note, lips first: "S with J and K". */
const keysFor = (w: { fingering: number; harmonic: number }) => { const v = VALVE_KEY.filter((_, i) => (w.fingering >> i) & 1).map(keyName); return `${keyName(LIP_KEY[w.harmonic])}${v.length ? ' with ' + v.join(' and ').replace(' and ', v.length > 2 ? ', ' : ' and ') : ', no valves'}`; };

function Brief({ title, text, children, good }: { title: string; text: string; children?: React.ReactNode; good?: boolean }) { return <div className={`brief${good ? ' good' : ''}`}><div className="say"><h2>{good && <Icon name="check" />}{title}</h2><p>{text}</p></div>{children}</div>; }

function TalkCard({ card }: { card: Extract<Card, { kind: 'talk' }> }) {
  const notes = card.notes?.map((n) => (card.labels && n.written !== null ? { ...n, label: noteName(n.written).slice(0, -1) } : n)); const [at, setAt] = useState(-1);
  return <><Brief title={card.title} text={card.text}>{notes && <Staff notes={notes} sig={card.sig} showLabels={card.labels} current={at} done={0} height={card.labels ? 128 : 112} />}{notes && <div className="row"><button className="btn" onClick={() => demo.play(card.notes!, 92, setAt).then(() => setAt(-1))}><Icon name="play" />Hear it</button></div>}</Brief><Surface /></>;
}

const GOALS: Record<Goal['do'], (g: any, st: any, e: NoteEvent | null) => number> = {
  sound: (_g, st) => (st.held > 0.25 ? 1 : st.held * 2), hold: (g, st) => st.held / g.seconds, loud: (_g, st) => (st.loud > 0.4 ? 1 : Math.min(0.9, st.b)), soft: (_g, st) => (st.soft > 1 ? 1 : st.soft),
  swell: (_g, st) => (st.phase === 2 && st.b < 0.35 ? 1 : st.phase === 2 ? 0.75 : st.phase === 1 ? 0.35 : 0.1), lane: (g, st) => (player.harmonic === g.harmonic && player.fingering === 0 ? st.onTarget / 0.35 : 0), valve: (g, st) => (player.fingering === g.fingering ? st.onTarget / 0.35 : 0), tongue: (g, st) => st.count / g.times, wiggle: (_g, st) => st.wig / 1.2,
};
function GoalCard({ card, pass, ok }: { card: Extract<Card, { kind: 'goal' }>; pass: () => void; ok: boolean }) {
  const bar = useRef<HTMLElement>(null); const g = card.goal; const target: Target | null = g.do === 'lane' ? { fingering: 0, harmonic: g.harmonic } : g.do === 'valve' ? { fingering: g.fingering, harmonic: card.note ? standardWay(card.note)!.harmonic : player.harmonic } : null;
  useEffect(() => {
    let raf = 0, last = performance.now(), done = false; const st = { held: 0, loud: 0, soft: 0, b: 0, phase: 0, onTarget: 0, count: 0, wig: 0, wobble: 0 }; const un = player.onNote((e) => { if (e.type === 'on' && e.tongued) st.count++; });
    const f = () => { raf = requestAnimationFrame(f); const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; const on = player.blowing; st.b = on ? player.breath : 0; st.held = on ? st.held + dt : 0; st.loud = on && st.b > 0.85 ? st.loud + dt : 0; st.soft = on && st.b < 0.28 ? st.soft + dt : 0; st.wobble = Math.max(Math.abs(player.wobble), st.wobble * Math.exp(-dt * 6)); st.wig = on && st.wobble > 7 ? st.wig + dt : Math.max(0, st.wig - dt * 0.5); if (!on) st.phase = 0; else if (st.phase === 0 && st.b < 0.4) st.phase = 0.5; else if (st.phase === 0.5 && st.b > 0.6) st.phase = 1; else if (st.phase === 1 && st.b > 0.8) st.phase = 2; const hit = on && target && player.fingering === target.fingering && (g.do === 'valve' || player.harmonic === target.harmonic); st.onTarget = hit ? st.onTarget + dt : 0;
      const p = done ? 1 : Math.max(0, Math.min(1, GOALS[g.do](g, st, null))); if (bar.current) bar.current.style.transform = `scaleX(${p})`; if (p >= 1 && !done) { done = true; pass(); } };
    raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf); un(); };
  }, []);
  return <><Brief title={card.title} text={card.text} good={ok}><div className="progress"><i ref={bar as any} /></div></Brief><Surface target={target} /></>;
}

function useHelp(help: 'all' | 'read' | 'ear' | undefined) { const [h, set] = useState(help ?? 'all'); return [h, set] as const; }

function NotesCard({ card, pass, ok }: { card: Extract<Card, { kind: 'notes' }>; pass: () => void; ok: boolean }) {
  const [at, setAt] = useState(0); const [msg, setMsg] = useState(''); const [playing, setPlaying] = useState(-1); const [help, setHelp] = useHelp(card.help); const labels = useKeyLabels(); const pos = useRef(0); const misses = useRef(0); const { notes } = card; useSettings((s) => s.view);
  const skip = (k: number) => { while (k < notes.length && notes[k].written === null) k++; return k; };
  const restart = () => { pos.current = skip(0); setAt(pos.current); setMsg(''); misses.current = 0; };
  useEffect(() => { restart(); return player.onNote((e) => {
    if (e.type !== 'on' || demo.running || pos.current >= notes.length) return; const want = notes[pos.current].written!;
    if (e.written === want) { pos.current = skip(pos.current + 1); misses.current = 0; setAt(pos.current); setMsg(''); if (pos.current >= notes.length) pass(); }
    else if (pos.current === 0 || e.written !== notes[pos.current - 1]?.written || e.tongued) { misses.current++; const w = standardWay(want)!; if (misses.current > (help === 'all' ? 1 : 0)) setMsg(help === 'all' || misses.current > 2 ? `That was ${seen(e.written)}. This one is ${seen(want)}: ${labels ? keysFor(w) : `${fingeringName(w.fingering).toLowerCase()}, lane ${player.slots.indexOf(w.harmonic) + 1}`}.` : `That was ${seen(e.written)}. Try again.`); }
  }); }, [card, help, labels]);
  const cur = playing >= 0 ? playing : at; const show = help === 'all' || misses.current > 2;
  return <><Brief title={card.title} text={msg || (ok ? 'You played it. Go on, or do it again.' : card.text)} good={ok}><Staff notes={notes} sig={card.sig} meter={card.meter} current={cur} done={playing >= 0 ? 0 : at} height={112} />
    <div className="row"><button className="btn" onClick={() => (demo.running ? demo.stop() : demo.play(notes, card.bpm ?? 92, setPlaying).then(() => setPlaying(-1)))}><Icon name={playing >= 0 ? 'stop' : 'play'} />{playing >= 0 ? 'Stop' : 'Hear it'}</button><button className="btn quiet" aria-pressed={help === 'all'} onClick={() => setHelp(help === 'all' ? 'read' : 'all')}>Fingerings</button><button className="btn quiet" onClick={restart} aria-label="Start over"><Icon name="undo" /></button></div></Brief>
    <Surface target={playing < 0 && show ? targetOf(notes[at]?.written) : null} readout={false} /></>;
}

function TimeCard({ card, pass, ok }: { card: Extract<Card, { kind: 'time' }>; pass: () => void; ok: boolean }) {
  const [state, setState] = useState<'ready' | 'go'>('ready'); const [bpm, setBpm] = useState(card.bpm); const [cur, setCur] = useState(-1); const [marks, setMarks] = useState<(boolean | undefined)[]>([]); const [result, setResult] = useState<string>(''); const [help, setHelp] = useHelp(card.help); const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const go = () => {
    demo.stop(); setResult(''); setMarks([]); setState('go'); const spb = 60 / bpm, c = engine.ctx, t0 = c.currentTime + 0.25, start = t0 + card.meter * spb; const starts: number[] = []; let b = 0; for (const n of card.notes) { starts.push(b); b += n.beats; } const total = b;
    let nextClick = 0, raf = 0, alive = true, lastCur = -2; const got: (boolean | undefined)[] = []; const played: { at: number; w: number }[] = []; const lag = (c as any).outputLatency || 0; const un = player.onNote((e) => { if (e.type === 'on') played.push({ at: (e.at - lag - 0.012 - start) / spb, w: e.written }); });
    const end = () => { if (!alive) return; alive = false; cancelAnimationFrame(raf); un(); };
    stop.current = end; const window_ = Math.max(0.3, Math.min(0.45, 0.17 / spb));
    const f = () => { if (!alive) return; raf = requestAnimationFrame(f); const now = c.currentTime; while (nextClick < card.meter + total && t0 + nextClick * spb < now + 0.15) { click(t0 + nextClick * spb, nextClick % card.meter === 0); nextClick++; }
      const beat = (now - lag - start) / spb; let k = -1; for (let i = 0; i < starts.length; i++) if (starts[i] <= beat + 0.02) k = i; if (k !== lastCur) { lastCur = k; setCur(Math.max(0, k)); }
      let ch = false; card.notes.forEach((n, i) => { if (n.written === null || got[i] !== undefined || beat < starts[i] + window_) return; const hit = played.some((p) => p.w === n.written && Math.abs(p.at - starts[i]) <= window_) || (i > 0 && card.notes[i - 1].written !== n.written && player.blowing && player.written === n.written && beat < starts[i] + window_ + 0.1); got[i] = hit; ch = true; }); if (ch) setMarks([...got]);
      if (beat > total + 0.4) { end(); player.stop(); const all = card.notes.filter((n) => n.written !== null).length, good = got.filter(Boolean).length; setResult(`${good} of ${all} right, in time`); setCur(-1); setState('ready'); if (good / all >= (card.pass ?? 0.7)) pass(); } };
    raf = requestAnimationFrame(f);
  };
  const showing = cur >= 0 ? card.notes[cur] : card.notes.find((n) => n.written !== null);
  return <><Brief title={card.title} text={result ? result + (ok ? '. That’s solid.' : '. Try it a little slower.') : card.text} good={ok}><Staff notes={card.notes} sig={card.sig} meter={card.meter} current={cur} done={0} marks={marks} height={112} />
    <div className="row"><button className="btn go" onClick={() => { if (state === 'go') { stop.current(); setState('ready'); setCur(-1); } else go(); }}><Icon name={state === 'go' ? 'stop' : 'play'} />{state === 'go' ? 'Stop' : result ? 'Again' : 'Start'}</button><button className="btn quiet" disabled={state === 'go'} onClick={() => demo.play(card.notes, bpm, setCur).then(() => setCur(-1))}>Hear it</button><button className="btn quiet" aria-label="Slower" onClick={() => setBpm(Math.max(40, bpm - 6))}>−</button><span className="num">{bpm} bpm</span><button className="btn quiet" aria-label="Faster" onClick={() => setBpm(Math.min(220, bpm + 6))}>+</button><button className="btn quiet wideonly" aria-pressed={help === 'all'} onClick={() => setHelp(help === 'all' ? 'read' : 'all')}>Fingerings</button></div></Brief>
    <Surface target={help === 'all' && !demo.running ? targetOf(showing?.written) : null} readout={false} /></>;
}

function EchoCard({ card, pass, ok }: { card: Extract<Card, { kind: 'echo' }>; pass: () => void; ok: boolean }) {
  const [k, setK] = useState(0); const [state, setState] = useState<'listen' | 'play' | 'right'>('listen'); const [at, setAt] = useState(0); const [hint, setHint] = useState(false); const pos = useRef(0); const phrase = card.phrases[k]; const wants = useMemo(() => phrase.filter((n) => n.written !== null), [phrase]);
  const listen = async () => { setState('listen'); pos.current = 0; setAt(0); await demo.play(phrase, card.bpm); setState('play'); };
  useEffect(() => { const t = setTimeout(listen, 500); return () => { clearTimeout(t); demo.stop(); }; }, [k]);
  useEffect(() => player.onNote((e) => { if (e.type !== 'on' || demo.running || state !== 'play') return; if (e.written === wants[pos.current].written) { pos.current++; setAt(pos.current); if (pos.current >= wants.length) { setState('right'); setHint(false); if (k + 1 >= card.phrases.length) pass(); } } else { pos.current = e.written === wants[0].written ? 1 : 0; setAt(pos.current); } }), [state, wants, k]);
  return <><Brief title={card.title} text={state === 'listen' ? 'Listen…' : state === 'right' ? (ok ? 'You got every phrase by ear.' : 'That’s it.') : `Now you. It starts on ${seen(wants[0].written!)}.`} good={state === 'right'}>
    {hint || state === 'right' ? <Staff notes={wants} current={at < wants.length ? at : -1} done={at} height={104} /> : <div className="dots" aria-label={`${at} of ${wants.length} notes`}>{wants.map((_, i) => <i key={i} data-on={i < at || undefined} />)}</div>}
    <div className="row"><button className="btn" onClick={listen}><Icon name="ear" />Hear it again</button>{state === 'right' && k + 1 < card.phrases.length ? <button className="btn go" onClick={() => { setK(k + 1); }}>Next phrase</button> : <button className="btn quiet" onClick={() => setHint(!hint)}>{hint ? 'Hide the notes' : 'Show the notes'}</button>}<span className="faint num">{k + 1} of {card.phrases.length}</span></div></Brief>
    <Surface target={hint && state === 'play' ? targetOf(wants[at]?.written) : null} readout={false} /></>;
}

function JamCard({ card, pass, ok }: { card: Extract<Card, { kind: 'jam' }>; pass: () => void; ok: boolean }) {
  const start = async () => {
    const st = styleById(card.style); const p = PROGRESSIONS.find((q) => q.id === card.form)!; conductor.guest = true;
    await conductor.prepare({ ...bandSettings(), styleId: card.style, bars: progressionBars(p, card.key), bpm: card.bpm, meter: '4/4', swing: st.swing, energy: Math.min(0.5, st.energy), complexity: 0.35, difficulty: 1, choruses: 0, countIn: 1, keys: st.keys, bass: st.bass, kit: st.kit, listen: true, mute: { piano: false, bass: false, drums: false }, solo: { piano: false, bass: false, drums: false }, click: false }, BASE); conductor.start();
  };
  useEffect(() => { let n = 0; const un = player.onNote((e) => { if (e.type === 'on' && conductor.playing) n++; }); const t = setInterval(() => { const w = conductor.where(); if (w.state === 'playing' && w.chorus * (conductor.chart?.length || 1) + w.bar >= card.bars && n > 6) pass(); }, 500); return () => { un(); clearInterval(t); }; }, []);
  const pcs = card.scale.map((n) => n % 12); const fit = (): Fit | null => { if (pcs.length) return { strong: pcs, scale: [] }; const w = conductor.where(); if (!w.chord) return null; const { strong, scale } = fitWritten(); return { strong, scale }; };
  return <><Brief title={card.title} text={ok ? 'Keep going as long as you like.' : card.text} good={ok}><p className="faint">{pcs.length ? `Your notes: ${card.scale.map((n) => pcName(displayMidi(n, settings.get().view, player.instrument.transposition))).filter((x, i, a) => a.indexOf(x) === i).join('  ')}` : 'Lit lanes hold a third or a seventh.'}</p></Brief><BandStrip start={start} /><Surface fit={fit} /></>;
}
const fitWritten = () => fitNow() ?? { strong: [], scale: [] };

export function InstrumentNote() { const v = useSettings((s) => s.view); return <Seg label="Note names" value={v} onChange={(view) => settings.set({ view })} options={[{ id: 'written', name: 'Written pitch' }, { id: 'concert', name: 'Concert pitch' }]} />; }
