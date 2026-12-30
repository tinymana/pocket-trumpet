import { useEffect, useState } from 'react';
import { conductor, METERS } from '../band/conductor';
import { chooseStyle, jamBars, startBand } from '../band/session';
import { PROGRESSIONS } from '../band/progressions';
import { STYLES, styleById } from '../band/styles';
import type { Part } from '../band/types';
import { pc, pcName } from '../music/notes';
import { instrumentById } from '../trumpet/instruments';
import { settings, useSettings } from '../store/settings';
import { stayAwake } from '../audio/boot';
import { Fader, Seg, Sheet, Toggle, toast } from '../ui/controls';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Surface } from '../ui/surface/Surface';
import { BandStrip, fitNow, shown, usePlaying } from './BandStrip';
import { PlayBar, SetupSheet } from './Play';

const PARTS: { id: Part; name: string }[] = [{ id: 'piano', name: 'Piano' }, { id: 'bass', name: 'Bass' }, { id: 'drums', name: 'Drums' }];

export function Mixer() {
  const j = useSettings((s) => s.jam);
  return <div className="mixer">{PARTS.map((p) => <div key={p.id} className="strip-ch"><Fader label={p.name} value={j.level[p.id]} onChange={(v) => settings.jam({ level: { ...j.level, [p.id]: v } })} /><div className="row"><button className="chip" aria-pressed={j.mute[p.id]} onClick={() => settings.jam({ mute: { ...j.mute, [p.id]: !j.mute[p.id] } })}>Mute</button><button className="chip" aria-pressed={j.solo[p.id]} onClick={() => settings.jam({ solo: { ...j.solo, [p.id]: !j.solo[p.id] } })}>Solo</button></div></div>)}<Fader label="Whole band" value={j.bandLevel} onChange={(bandLevel) => settings.jam({ bandLevel })} /></div>;
}

function Feel() {
  const j = useSettings((s) => s.jam); const st = styleById(j.styleId);
  return <><Fader label="Tempo" value={j.bpm} min={40} max={300} step={1} show={(v) => `${v} bpm`} onChange={(bpm) => settings.jam({ bpm })} /><Fader label={st.unit === 16 ? 'Swing on sixteenths' : 'Swing on eighths'} value={j.swing} min={50} max={75} step={1} show={(v) => (v === 50 ? 'Straight' : `${v}%`)} onChange={(swing) => settings.jam({ swing })} /><Fader label="Intensity" value={j.energy} onChange={(energy) => settings.jam({ energy })} show={(v) => (v < 0.3 ? 'Hushed' : v < 0.5 ? 'Easy' : v < 0.7 ? 'Driving' : 'Burning')} /><Fader label="Band complexity" value={j.complexity} onChange={(complexity) => settings.jam({ complexity })} note="Fills, substitutions in the voicings, ghost notes, conversation." /></>;
}

export function Jam() {
  const s = useSettings((x) => x), j = s.jam; const [busy, setBusy] = useState(false); const shift = s.view === 'written' ? -instrumentById(s.instrument).transposition : 0; const chart = jamBars(j); const st = styleById(j.styleId);
  const start = async () => { if (chart.error) { toast(chart.error); return; } setBusy(true); try { conductor.guest = false; await startBand(); nav.go('stage'); } catch (e) { toast(e instanceof Error ? e.message : 'The band could not start.'); } setBusy(false); };
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Jam session</h1><button className="btn go" onClick={start} disabled={busy}><Icon name="play" />{busy ? 'Setting up…' : 'Start the band'}</button></div>
    <div className="scroll"><div className="wrap">
      <section className="group"><h2>Style</h2><div className="styles">{STYLES.map((q) => <button key={q.id} aria-pressed={q.id === j.styleId} onClick={() => chooseStyle(q.id, j.progressionId === 'custom')}><b>{q.name}</b><small>{q.about}</small></button>)}</div></section>
      <div className="two">
        <section className="group"><h2>Tune</h2>
          <div><p style={{ marginBottom: 6 }}>Key, {s.view === 'written' ? 'as you read it' : 'concert pitch'}</p><div className="keysgrid">{Array.from({ length: 12 }, (_, i) => pc(i)).map((k) => <button key={k} className="chip" aria-pressed={pc(j.key + shift) === k} onClick={() => settings.jam({ key: pc(k - shift) })}>{pcName(k, 'flat')}</button>)}</div></div>
          <Seg label="Tonality" value={j.minor ? 1 : 0} onChange={(v) => settings.jam({ minor: v === 1 })} options={[{ id: 0, name: 'Major' }, { id: 1, name: 'Minor' }]} />
          <label>Progression<select className="field" style={{ marginTop: 6 }} value={j.progressionId} onChange={(e) => { const p = PROGRESSIONS.find((q) => q.id === e.target.value); settings.jam({ progressionId: e.target.value, ...(p ? { minor: p.minor } : {}) }); }}>{PROGRESSIONS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="custom">Type my own chords</option></select></label>
          {j.progressionId === 'custom' ? <label><textarea className="field" rows={3} value={j.chart} placeholder="Dm7 | G7 | Cmaj7 | %" onChange={(e) => settings.jam({ chart: e.target.value })} aria-label="Your chords" autoCapitalize="off" autoCorrect="off" spellCheck={false} /><small style={{ color: chart.error && j.chart ? 'var(--bad)' : undefined }}>{chart.error && j.chart ? chart.error : `Use | between bars and % to repeat a bar. Write them in ${s.view} pitch.`}</small></label> : <p className="note">{PROGRESSIONS.find((p) => p.id === j.progressionId)?.about}</p>}
          <div className="leadsheet" aria-label="Chord chart">{chart.bars.map((b, i) => <span key={i}>{b.map((c, k) => <b key={k}>{shown(c)}</b>)}</span>)}</div></section>
        <section className="group"><h2>Feel</h2><Feel /><div><p style={{ marginBottom: 6 }}>Time signature</p><div className="chips">{METERS.map((m) => <button key={m.id} className="chip num" aria-pressed={m.id === j.meter} onClick={() => settings.jam({ meter: m.id })}>{m.id}</button>)}</div></div></section>
        <section className="group"><h2>Session</h2>
          <div><p style={{ marginBottom: 6 }}>Difficulty</p><Seg label="Difficulty" value={j.difficulty} onChange={(difficulty) => settings.jam({ difficulty })} options={[{ id: 0, name: 'Easy' }, { id: 1, name: 'Normal' }, { id: 2, name: 'Hard' }]} /><small>{['Plain chords and a band that stays out of the way.', 'Full jazz harmony.', 'Later choruses add tritone substitutions, and the band pushes back.'][j.difficulty]}</small></div>
          <div><p style={{ marginBottom: 6 }}>Choruses</p><Seg label="Choruses" value={j.choruses} onChange={(choruses) => settings.jam({ choruses })} options={[{ id: 0, name: 'Loop' }, { id: 1, name: '1' }, { id: 2, name: '2' }, { id: 4, name: '4' }, { id: 8, name: '8' }]} /></div>
          <div><p style={{ marginBottom: 6 }}>Count-in</p><Seg label="Count-in" value={j.countIn} onChange={(countIn) => settings.jam({ countIn })} options={[{ id: 0, name: 'None' }, { id: 1, name: '1 bar' }, { id: 2, name: '2 bars' }]} /></div>
          <Toggle label="The band listens to me" value={j.listen} onChange={(listen) => settings.jam({ listen })} note="Piano leaves space when you’re busy and answers when you rest. Everyone follows your volume." /><Toggle label="Improvising guide" value={j.guide} onChange={(guide) => settings.jam({ guide })} note="Lights the lanes that hold the chord’s third and seventh." /><Toggle label="Metronome click" value={j.click} onChange={(click) => settings.jam({ click })} /></section>
        <section className="group"><h2>Musicians</h2>
          <Seg label="Keys" value={j.keys} onChange={(keys) => settings.jam({ keys })} options={[{ id: 'grand', name: 'Grand piano' }, { id: 'wurli', name: 'Electric piano' }, { id: 'rhodes', name: 'Rhodes' }]} /><Seg label="Bass" value={j.bass} onChange={(bass) => settings.jam({ bass })} options={[{ id: 'upright', name: 'Upright bass' }, { id: 'electric', name: 'Electric bass' }]} /><Seg label="Drums" value={j.kit} onChange={(kit) => settings.jam({ kit })} options={[{ id: 'sticks', name: 'Sticks' }, { id: 'brushes', name: 'Brushes' }]} /><Mixer /></section>
      </div><button className="btn quiet" onClick={() => chooseStyle(j.styleId)}>Reset to {st.name}</button></div></div></div>;
}

export function Stage() {
  const [sheet, setSheet] = useState<'setup' | 'mix' | null>(null); const [edit, setEdit] = useState(false); const j = useSettings((s) => s.jam); const playing = usePlaying();
  useEffect(() => { stayAwake(true); return () => { stayAwake(false); conductor.stop(); }; }, []);
  return <div className="screen stage"><PlayBar onSetup={() => setSheet('setup')}>{edit ? <button className="btn go" onClick={() => setEdit(false)}>Done</button> : <button className="btn quiet" onClick={() => setSheet('mix')}><span className="wideonly">{styleById(j.styleId).name},</span> <span className="num">{j.bpm} bpm</span></button>}</PlayBar>
    <BandStrip /><Surface editing={edit} fit={j.guide && playing ? fitNow : undefined} />
    {sheet === 'setup' && <SetupSheet onClose={() => setSheet(null)} onEdit={() => { setSheet(null); setEdit(true); }} />}
    {sheet === 'mix' && <Sheet title="Band" onClose={() => setSheet(null)}><Mixer /><div className="group"><h2>Feel</h2><Feel /><Toggle label="Improvising guide" value={j.guide} onChange={(guide) => settings.jam({ guide })} /><Toggle label="Metronome click" value={j.click} onChange={(click) => settings.jam({ click })} /></div></Sheet>}</div>;
}
