import { useState } from 'react';
import { ensureAudio } from '../audio/boot';
import { restoreInputs } from '../input/breath';
import { instrumentById } from '../trumpet/instruments';
import { styleById } from '../band/styles';
import { LESSONS } from '../learn/lessons';
import { useSettings } from '../store/settings';
import { toast } from '../ui/controls';
import { Logo } from '../ui/Logo';
import { nav, type Screen } from '../ui/nav';

export function Home() {
  const s = useSettings((x) => x); const [busy, setBusy] = useState<Screen | null>(null); const done = LESSONS.filter((l) => s.done[l.id]).length; const next = LESSONS.find((l) => !s.done[l.id]);
  const open = async (to: Screen) => { if (busy) return; setBusy(to); try { await ensureAudio(); void restoreInputs(); nav.go(to); } catch (e) { toast(e instanceof Error ? e.message : 'Audio could not start. Tap again.'); } setBusy(null); };
  const items: { to: Screen; name: string; about: string }[] = [
    { to: 'play', name: 'Play', about: instrumentById(s.instrument).name }, { to: 'learn', name: 'Learn', about: done ? (next ? `Next: ${next.title}` : 'All lessons done') : 'Start from your first note' }, { to: 'jam', name: 'Jam session', about: `${styleById(s.jam.styleId).name} at ${s.jam.bpm}` },
    { to: 'practice', name: 'Practice', about: 'Long tones, scales, ear training' }, { to: 'studio', name: 'Recording studio', about: 'Layer takes and export' }, { to: 'settings', name: 'Settings', about: 'Breath, tuning, layout' },
  ];
  return <div className="screen home"><div className="plate"><Logo className="logo" /></div><nav aria-label="Main menu">{items.map((i) => <button key={i.to} className={i.to === 'play' ? 'first' : ''} onClick={() => open(i.to)} aria-busy={busy === i.to}><span className="wide">{i.name}</span><small>{busy === i.to ? 'Warming up…' : i.about}</small></button>)}</nav></div>;
}
