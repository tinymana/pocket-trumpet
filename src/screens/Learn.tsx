import { LESSONS, type Lesson } from '../learn/lessons';
import { settings, useSettings } from '../store/settings';
import { Icon } from '../ui/icons';
import { nav } from '../ui/nav';
import { Exercise } from './Exercise';

const PARTS: Lesson['part'][] = ['First notes', 'Reading', 'Technique', 'Improvising'];
export function Learn() {
  const done = useSettings((s) => s.done); const next = LESSONS.find((l) => !done[l.id]);
  return <div className="screen"><div className="bar"><button className="icon" aria-label="Back" onClick={() => nav.back()}><Icon name="back" /></button><h1>Learn</h1><button className="btn" onClick={() => nav.go('chart')}><Icon name="chart" />Fingering chart</button></div>
    <div className="scroll"><div className="wrap">
      {next && <button className="nextup" onClick={() => nav.go('exercise', next.id)}><span><small>{Object.keys(done).length ? 'Up next' : 'Start here'}</small><b className="wide">{next.title}</b><small>{next.about}</small></span><span className="btn go"><Icon name="play" />{Object.keys(done).length ? 'Continue' : 'Begin'}</span></button>}
      <div className="two">{PARTS.map((p) => <section className="group" key={p}><h2>{p}</h2><div className="list">{LESSONS.filter((l) => l.part === p).map((l) => <button key={l.id} className="item" onClick={() => nav.go('exercise', l.id)}><div><b>{l.title}</b><small>{l.about}</small></div>{done[l.id] ? <span style={{ color: 'var(--good)', width: 22 }} aria-label="Done"><Icon name="check" /></span> : null}</button>)}</div></section>)}</div>
      <p className="note">On a real trumpet your lips buzz into the mouthpiece and the air does the rest. Here the lanes stand in for your lips. Fingerings, note names, reading and phrasing carry straight over. Making the buzz itself needs a horn, and ideally a teacher.</p></div></div></div>;
}
export function LessonScreen({ id }: { id: string }) { const l = LESSONS.find((q) => q.id === id)!; return <Exercise title={l.title} cards={l.cards} doneText={`${l.title}: done`} onDone={() => settings.set((s) => ({ done: { ...s.done, [id]: Date.now() } }))} />; }
