import { useRef, useState } from 'react';
import { displayMidi, noteName } from '../music/notes';
import { fingeringName, standardWay, waysToPlay, type Way } from '../trumpet/physics';
import { player } from '../trumpet/player';
import { instrumentById } from '../trumpet/instruments';
import { settings, useSettings } from '../store/settings';
import { Seg } from '../ui/controls';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Staff } from '../ui/Staff';

const Valves = ({ f }: { f: number }) => <span className="v3" aria-hidden="true">{[1, 2, 4].map((b) => <i key={b} data-on={!!(f & b) || undefined} />)}</span>;
export function Chart() {
  const s = useSettings((x) => x); const [sel, setSel] = useState(60); const t = useRef(0); const trans = instrumentById(s.instrument).transposition; const name = (m: number) => noteName(displayMidi(m, s.view, trans)); const all = Array.from({ length: 43 }, (_, i) => 54 + i); const ways = waysToPlay(sel, 12); const std = standardWay(sel)!; if (!ways.length) ways.push(std);
  const hear = (m: number, w?: Way) => { clearTimeout(t.current); player.stop(); player.finger(m); if (w) { for (let i = 0; i < 3; i++) player.valves[i] = (w.fingering >> i) & 1; player.aim(Math.max(0, player.slots.indexOf(w.harmonic))); } player.blow(0.6); t.current = window.setTimeout(() => { player.stop(); player.valves = [0, 0, 0]; player.aim(player.lip); }, 1100); };
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => { player.stop(); nav.back(); }}><Icon name="back" /></button><h1>Fingering chart</h1></div><div className="scroll"><div className="wrap two chartwrap">
    <section className="detail"><Staff notes={[{ written: sel, beats: 4 }]} height={150} /><h2 className="wide" style={{ fontSize: 34 }}>{name(sel)}</h2><p className="dim">{s.view === 'written' ? `sounds ${noteName(sel + trans)}` : `written ${noteName(sel)}`}</p>
      <div className="list">{ways.slice(0, 6).map((w, i) => <button className="item" key={w.fingering + '-' + w.harmonic} onClick={() => hear(sel, w)}><Valves f={w.fingering} /><div><b>{fingeringName(w.fingering)}</b><small>{i === 0 ? 'Standard' : 'Alternate'}, harmonic {w.harmonic}</small></div><small className="num">{Math.abs(w.cents) < 3 ? 'in tune' : `${Math.abs(Math.round(w.cents))} cents ${w.cents > 0 ? 'sharp' : 'flat'}`}</small></button>)}</div>
      <p className="note">Cents show where the horn sits before you correct it with your lip or a valve slide.</p><Seg label="Note names" value={s.view} onChange={(view) => settings.set({ view })} options={[{ id: 'written', name: 'Written pitch' }, { id: 'concert', name: 'Concert pitch' }]} /></section>
    <section className="chartgrid">{all.map((m) => { const w = standardWay(m)!; return <button key={m} aria-pressed={m === sel} onClick={() => { setSel(m); hear(m); }}><b>{name(m)}</b><Valves f={w.fingering} /><small>{fingeringName(w.fingering)}</small></button>; })}</section></div></div></div>;
}
