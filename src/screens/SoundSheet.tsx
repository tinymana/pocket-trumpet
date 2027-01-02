import { useState } from 'react';
import { INSTRUMENTS, instrumentById } from '../trumpet/instruments';
import { DEFAULT_FX, FACTORY, settings, usePreset, useSettings } from '../store/settings';
import { Fader, Seg, Sheet, Toggle, toast } from '../ui/controls';
import { Icon } from '../ui/icons';

const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;

export function InstrumentSheet({ onClose }: { onClose: () => void }) {
  const id = useSettings((s) => s.instrument);
  return <Sheet title="Instrument" onClose={onClose}>
    <div className="list">{INSTRUMENTS.map((i) => <button key={i.id} className="item" aria-current={i.id === id} onClick={() => { settings.set({ instrument: i.id, preset: null }); onClose(); }}><div><b>{i.name}</b><small>{i.blurb}</small></div>{i.id === id && <Icon name="check" />}</button>)}</div>
    <p className="note">Classic Bb, Straight Mute and Harmon Mute play from recordings of a real trumpet. The others are shaped from those recordings, with some French horn blended in for the flugelhorn and cornet.</p>
  </Sheet>;
}

export function SoundSheet({ onClose }: { onClose: () => void }) {
  const s = useSettings((x) => x); const [tab, setTab] = useState<'presets' | 'space' | 'channel' | 'tone'>('presets'); const [name, setName] = useState(''); const { fx, tone } = s;
  const band = (i: number, g: number) => settings.fx({ eq: fx.eq.map((b, j) => (j === i ? { ...b, g } : b)) });
  return <Sheet title="Sound" onClose={onClose}>
    <Seg label="Section" value={tab} onChange={setTab} options={[{ id: 'presets', name: 'Presets' }, { id: 'space', name: 'Space' }, { id: 'channel', name: 'Channel' }, { id: 'tone', name: 'Tone' }]} />
    {tab === 'presets' && <>
      <div className="list">{[...s.presets, ...FACTORY].map((p) => <div className="item" key={p.id} aria-current={s.preset === p.id}><div><button style={{ textAlign: 'left', width: '100%' }} onClick={() => usePreset(p)}><b>{p.name}</b><small>{instrumentById(p.instrument).name}</small></button></div>{s.preset === p.id && <Icon name="check" />}{s.presets.includes(p) && <button className="icon" aria-label={`Delete ${p.name}`} onClick={() => settings.set({ presets: s.presets.filter((q) => q !== p) })}><Icon name="trash" /></button>}</div>)}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return; const p = { id: 'u' + Date.now(), name: n, instrument: s.instrument, fx, tone }; settings.set({ presets: [p, ...s.presets], preset: p.id }); setName(''); toast(`Saved “${n}”`); }}><input className="field" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this sound" aria-label="Preset name" maxLength={40} /><button className="btn" disabled={!name.trim()}>Save sound</button></form></>}
    {tab === 'space' && <>
      <Seg label="Room" value={fx.space} onChange={(space) => settings.fx({ space })} options={[{ id: 'dry', name: 'Dry' }, { id: 'room', name: 'Room' }, { id: 'club', name: 'Jazz club' }, { id: 'hall', name: 'Hall' }]} />
      {fx.space !== 'dry' ? <Fader label="Reverb" value={fx.reverb} onChange={(reverb) => settings.fx({ reverb })} /> : <p className="note">Dry sends the horn out with no reverb. Use it into a PA, where the room and the engineer add their own.</p>}
      <Fader label="Delay" value={fx.delay} onChange={(delay) => settings.fx({ delay })} />
      {fx.delay > 0 && <><Toggle label="Match the band’s tempo" value={fx.delaySync} onChange={(delaySync) => settings.fx({ delaySync })} />{!fx.delaySync && <Fader label="Delay time" value={fx.delayTime} min={0.04} max={1.2} show={(v) => `${Math.round(v * 1000)} ms`} onChange={(delayTime) => settings.fx({ delayTime })} />}<Fader label="Repeats" value={fx.feedback} max={0.75} onChange={(feedback) => settings.fx({ feedback })} /></>}
      <Fader label="Pan" value={fx.pan} min={-1} max={1} show={(v) => (Math.abs(v) < 0.03 ? 'Center' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'left' : 'right'}`)} onChange={(pan) => settings.fx({ pan })} /></>}
    {tab === 'channel' && <>
      <Fader label="Trumpet volume" value={fx.volume} onChange={(volume) => settings.fx({ volume })} />
      {['Body', 'Core', 'Presence', 'Air'].map((n, i) => <Fader key={n} label={`${n}, ${fx.eq[i].f >= 1000 ? fx.eq[i].f / 1000 + ' kHz' : fx.eq[i].f + ' Hz'}`} value={fx.eq[i].g} min={-12} max={12} step={0.5} show={db} onChange={(g) => band(i, g)} />)}
      <Fader label="Compression" value={fx.comp} onChange={(comp) => settings.fx({ comp })} /><Fader label="Drive" value={fx.drive} onChange={(drive) => settings.fx({ drive })} />
      <p className="note">A limiter always sits last, so nothing you play can clip the output.</p><button className="btn quiet" onClick={() => settings.fx({ ...DEFAULT_FX })}>Reset channel</button></>}
    {tab === 'tone' && <>
      <Fader label="Attack" value={tone.attack} min={0.5} max={2} show={(v) => (v < 0.85 ? 'Soft' : v > 1.3 ? 'Sharp' : 'Natural')} onChange={(attack) => settings.tone({ attack })} />
      <Fader label="Release" value={tone.release} min={0.5} max={3} show={(v) => `${Math.round(v * 75)} ms`} onChange={(release) => settings.tone({ release })} />
      <Fader label="Brightness" value={tone.brightness} min={-1} max={1} show={(v) => (Math.abs(v) < 0.04 ? 'As recorded' : v > 0 ? `+${Math.round(v * 100)}` : `${Math.round(v * 100)}`)} onChange={(brightness) => settings.tone({ brightness })} />
      <Fader label="Breath noise" value={tone.air} max={2.5} onChange={(air) => settings.tone({ air })} />{s.buttonSounds && <Fader label="Valve noise" value={tone.valveNoise} max={2.5} onChange={(valveNoise) => settings.tone({ valveNoise })} />}<Toggle label="Button sounds" value={s.buttonSounds} onChange={(buttonSounds) => settings.set({ buttonSounds })} note="The valve click and the knock under your finger." /><Fader label="Natural movement" value={tone.life} max={1.5} onChange={(life) => settings.tone({ life })} note="How much of the recorded player’s unsteadiness a held note keeps." />
      <Fader label="Slur time" value={tone.slur} min={0.004} max={0.06} step={0.001} show={(v) => `${Math.round(v * 1000)} ms`} onChange={(slur) => settings.tone({ slur })} /></>}
  </Sheet>;
}
