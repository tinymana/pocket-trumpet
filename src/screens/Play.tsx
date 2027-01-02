import { useEffect, useState } from 'react';
import { stayAwake } from '../audio/boot';
import { instrumentById } from '../trumpet/instruments';
import { settings, SPOTS, useSettings, type Mode } from '../store/settings';
import { feel, feelKind } from '../input/haptics';
import { Fader, Seg, Sheet, Toggle } from '../ui/controls';
import { Icon } from '../ui/icons';
import { KeyMapSheet } from '../ui/KeyMap';
import { keyName, useHasKeys, useKeyLabels } from '../input/keys';
import { nav } from '../ui/nav';
import { Surface } from '../ui/surface/Surface';
import { InstrumentSheet, SoundSheet } from './SoundSheet';

export const MODES: { id: Mode; name: string; about: string }[] = [
  { id: 'beginner', name: 'Beginner', about: 'Every note lands in tune. Lanes hold still under your finger.' },
  { id: 'intermediate', name: 'Intermediate', about: 'You pick the harmonic. Slurs, falls and dynamics open up, with some help staying centered.' },
  { id: 'professional', name: 'Professional', about: 'Your lip does everything: bends, shakes, vibrato and the horn’s real intonation.' },
];

export function PlayBar({ children, onSetup }: { children?: React.ReactNode; onSetup: () => void }) {
  const inst = useSettings((s) => s.instrument); const [open, setOpen] = useState<'inst' | 'sound' | 'keys' | null>(null); const hasKeys = useHasKeys();
  return <><div className="bar stagebar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button>
    <button className="pickinst" onClick={() => setOpen('inst')}><span>{instrumentById(inst).name}</span><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></button>
    <div className="middle">{children}</div>
    {hasKeys && <button className="icon" aria-label="Computer keys" onClick={() => setOpen('keys')}><Icon name="keyboard" /></button>}<button className="icon" aria-label="Sound and effects" onClick={() => setOpen('sound')}><Icon name="sliders" /></button><button className="icon" aria-label="Playing setup" onClick={onSetup}><Icon name="hand" /></button></div>
    {open === 'inst' && <InstrumentSheet onClose={() => setOpen(null)} />}{open === 'sound' && <SoundSheet onClose={() => setOpen(null)} />}{open === 'keys' && <KeyMapSheet onClose={() => setOpen(null)} />}</>;
}

/** What a press sounds and feels like. Without a vibration motor the feel is itself a sound, so muting covers both. */
export function PressGroup() {
  const s = useSettings((x) => x), thump = feelKind() === 'thump', feels = s.buttonSounds || !thump;
  return <div className="group"><h2>Buttons</h2><Toggle label="Button sounds" value={s.buttonSounds} onChange={(buttonSounds) => settings.set({ buttonSounds })} note={thump ? 'The valve click and the low knock under your finger. Off leaves only the trumpet.' : 'The click of the valves. Off leaves only the trumpet, and you still feel the taps.'} />
    {feels && <Toggle label="Feel the valves" value={s.haptics} onChange={(haptics) => settings.set({ haptics })} note={thump ? 'iPhone browsers block the vibration motor, so the speaker gives a low knock you can feel through the phone.' : 'A tap for every valve, lane change and slide click.'} />}{feels && s.haptics && <Fader label="Strength" value={s.feel} onChange={(v) => { settings.set({ feel: v }); feel('press'); }} />}</div>;
}

export function SetupSheet({ onClose, onEdit }: { onClose: () => void; onEdit?: () => void }) {
  const s = useSettings((x) => x), hasKeys = useHasKeys(); const m = MODES.find((q) => q.id === s.mode)!;
  return <Sheet title="Playing setup" onClose={onClose}>
    <div className="group"><Seg label="Mode" value={s.mode} onChange={(mode) => settings.set({ mode })} options={MODES} /><p className="note">{m.about}</p>
      {s.mode !== 'beginner' && <><Fader label="Harmonic locking" value={s.lock[s.mode]} onChange={(v) => settings.set({ lock: { ...s.lock, [s.mode]: v } })} show={(v) => (v < 0.06 ? 'Free' : v > 0.97 ? 'Locked' : `${Math.round(v * 100)}%`)} note="Lower lets you bend and slide between harmonics." /><Fader label="Intonation help" value={s.assist[s.mode]} onChange={(v) => settings.set({ assist: { ...s.assist, [s.mode]: v } })} show={(v) => (v < 0.04 ? 'None' : v > 0.97 ? 'Always in tune' : `${Math.round(v * 100)}%`)} note="At none, 1-3 and 1-2-3 run sharp and the fifth harmonic runs flat, like the real horn." />
        <div><p style={{ marginBottom: 6 }}>Upper register</p><Seg label="Upper register" value={s.register} onChange={(register) => settings.set({ register })} options={[{ id: 'standard', name: 'To high C' }, { id: 'extended', name: 'To high G' }, { id: 'full', name: 'To double C' }]} /></div>
        <Toggle label="Pedal tones" value={s.pedals} onChange={(pedals) => settings.set({ pedals })} note="Adds a lane below low C." />{s.mode === 'professional' && <Toggle label="Seventh harmonic" value={s.seventh} onChange={(seventh) => settings.set({ seventh })} note="The flat B♭ players usually avoid. Useful for shakes and rips." />}</>}
      {s.mode !== 'professional' && <><Toggle label="Automatic vibrato" value={s.autoVibrato} onChange={(autoVibrato) => settings.set({ autoVibrato })} note="Adds vibrato to held notes without a wiggle." />{s.autoVibrato && <Fader label="Vibrato depth" value={s.vibratoDepth} onChange={(vibratoDepth) => settings.set({ vibratoDepth })} />}</>}
    </div>
    <PressGroup />
    <div className="group"><h2>Grip</h2><Seg label="Grip" value={s.grip} onChange={(grip) => settings.set({ grip })} options={[{ id: 'horn', name: 'In your hands' }, { id: 'table', name: 'On a table' }]} /><p className="note">{s.grip === 'horn' ? 'Lip bar, valves and slide in a line, like the horn. Turn the phone upright and the mouthpiece end sits nearest you.' : 'A wide blow pad beside the valves, for a phone or tablet lying flat.'}</p>
      <Fader label="Wiggle vibrato" value={s.wiggle} onChange={(wiggle) => settings.set({ wiggle })} show={(v) => (v < 0.2 ? 'Subtle' : v < 0.6 ? 'Natural' : 'Wide')} note="Rock your finger on the lip bar. The note follows its speed and width." />{s.grip === 'horn' && <Toggle label="Slide" value={s.slide} onChange={(slide) => settings.set({ slide })} />}
</div>
    <div className="group"><h2>Fit it to your hands</h2>{onEdit && <button className="btn" onClick={onEdit}>Move the valves</button>}<Fader label="Valve size" value={s.valveSize} min={0.7} max={1.35} show={(v) => `${Math.round(v * 100)}%`} onChange={(valveSize) => settings.set({ valveSize })} />{s.grip === 'table' && <Fader label="Blow pad size" value={s.padShare} min={0.3} max={0.62} show={(v) => `${Math.round(v * 100)}%`} onChange={(padShare) => settings.set({ padShare })} />}<Toggle label="Left-handed" value={s.lefty} onChange={(lefty) => settings.set({ lefty })} note={hasKeys ? 'Valves on the left, lip bar on the right. The computer keys swap hands too.' : 'Valves on the left, lip bar on the right.'} /><button className="btn quiet" onClick={() => settings.set({ valves: SPOTS, valveSize: 1, padShare: 0.46 })}>Reset layout</button></div>
    <div className="group"><h2>On screen</h2><Seg label="Note names" value={s.view} onChange={(view) => settings.set({ view })} options={[{ id: 'written', name: 'Written pitch' }, { id: 'concert', name: 'Concert pitch' }]} /><Toggle label="Note names in the lanes" value={s.showLaneNotes} onChange={(showLaneNotes) => settings.set({ showLaneNotes })} />{hasKeys && <Toggle label="Computer keys on the instrument" value={s.showKeys} onChange={(showKeys) => settings.set({ showKeys })} />}{s.mode !== 'beginner' && <>{s.grip === 'table' && <Toggle label="Tongue button" value={s.tongueButton} onChange={(tongueButton) => settings.set({ tongueButton })} note="You can also tap the pad with a second finger while you blow." />}<Toggle label="Effect keys" value={s.expression} onChange={(expression) => settings.set({ expression })} note="Half valve, shake, flutter and growl." /></>}</div>
    <button className="btn quiet" onClick={() => { onClose(); nav.go('settings'); }}>Breath control, tuning and more</button>
  </Sheet>;
}

export function Play() {
  const [setup, setSetup] = useState(false); const [edit, setEdit] = useState(false); const s = useSettings((x) => x), keys = useKeyLabels() > 0, n = keyName;
  useEffect(() => { stayAwake(true); return () => stayAwake(false); }, []);
  return <div className="screen stage"><PlayBar onSetup={() => setSetup(true)}>{edit ? <button className="btn go" onClick={() => setEdit(false)}>Done</button> : <Seg label="Mode" value={s.mode} onChange={(mode) => settings.set({ mode })} options={MODES.map((m) => ({ id: m.id, name: m.id === 'professional' ? 'Pro' : m.id === 'intermediate' ? 'Mid' : 'Easy' }))} />}</PlayBar>
    <Surface editing={edit} />
    {!s.seenPlay && !edit && <div className="coach" onPointerDown={() => settings.set({ seenPlay: true })}><div>{keys ? <><h2>Play it with both hands</h2><ul className="byhand"><li><b>Left hand</b><span>Lips and air. Hold <kbd>{n('KeyA')}</kbd> <kbd>{n('KeyS')}</kbd> <kbd>{n('KeyD')}</kbd> <kbd>{n('KeyF')}</kbd> <kbd>{n('KeyG')}</kbd> to blow, low to high. Overlap two to slur.</span></li><li><b>Right hand</b><span>Valves on <kbd>{n('KeyJ')}</kbd> <kbd>{n('KeyK')}</kbd> <kbd>{n('KeyL')}</kbd>. Little finger: <kbd>{n('Semicolon')}</kbd> for vibrato, <kbd>{n('Slash')}</kbd> and <kbd>{n('KeyP')}</kbd> for the slide.</span></li><li><b>Thumb</b><span><kbd>Space</kbd> to tongue a note again.</span></li><li><b>Air</b><span><kbd>Shift</kbd> louder, <kbd>{n('KeyC')}</kbd> softer.</span></li></ul></> : <><h2>Hold it like a trumpet</h2><ul><li><b>Lip bar</b> Left thumb. Hold to blow, slide for higher notes, push toward the valves for more volume, wiggle for vibrato.</li><li><b>Valves</b> Three fingers of your right hand.</li><li><b>Slide</b> Pull to bend the note down, push to bend it up. It springs back.</li></ul></>}<button autoFocus className="btn go" onClick={() => settings.set({ seenPlay: true })}>Start playing</button></div></div>}
    {setup && <SetupSheet onClose={() => setSetup(false)} onEdit={() => { setSetup(false); setEdit(true); }} />}
  </div>;
}
