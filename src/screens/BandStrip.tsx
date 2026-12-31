import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { conductor } from '../band/conductor';
import { guideTones, startBand } from '../band/session';
import { chordName, transposeChord, type Chord } from '../music/chords';
import { instrumentById } from '../trumpet/instruments';
import { settings, useSettings } from '../store/settings';
import { toast } from '../ui/controls';
import { Icon } from '../ui/icons';

export const usePlaying = () => useSyncExternalStore((f) => conductor.subscribe(f), () => conductor.playing);
/** Band chords are concert pitch. A trumpet player reading written pitch sees them a step higher. */
export const shown = (c: Chord) => { const s = settings.get(); return chordName(s.view === 'written' ? transposeChord(c, -instrumentById(s.instrument).transposition) : c); };
/** What the improvising guide lights up right now, in written pitch classes. */
export function fitNow(): { strong: number[]; scale: number[] } | null {
  if (!conductor.playing) return null; const w = conductor.where(); if (!w.chord) return null; const t = instrumentById(settings.get().instrument).transposition; const g = guideTones(w.chord); const mv = (xs: number[]) => xs.map((p) => (((p - t) % 12) + 12) % 12); return { strong: mv(g.strong), scale: mv(g.scale) };
}

/** One line of lead sheet that follows the band, four bars at a time. */
export function BandStrip({ start, locked }: { start?: () => Promise<void>; locked?: boolean }) {
  const playing = usePlaying(); const view = useSettings((s) => s.view); const inst = useSettings((s) => s.instrument); const [line, setLine] = useState(0); const [state, setState] = useState('stopped'); const [busy, setBusy] = useState(false); const ref = useRef<HTMLDivElement>(null);
  const chart = conductor.chart ?? []; const bars = useMemo(() => Array.from({ length: 4 }, (_, i) => chart[line * 4 + i]), [chart, line, view, inst, playing]);
  useEffect(() => {
    let raf = 0, last = -1, lastState = '', lastLine = -1; const el = ref.current!;
    const f = () => { raf = requestAnimationFrame(f); const w = conductor.where(); if (w.state !== lastState) { lastState = w.state; setState(w.state); } const l = Math.floor(w.bar / 4); if (l !== lastLine) { lastLine = l; setLine(l); }
      const b = w.state === 'playing' || w.state === 'ending' ? w.bar % 4 : -1; const cells = el.querySelectorAll<HTMLElement>('.cell'); if (b !== last) { cells.forEach((c, i) => c.toggleAttribute('data-on', i === b)); last = b; } if (b >= 0 && cells[b]) (cells[b].lastElementChild as HTMLElement).style.transform = `scaleX(${(w.beat / w.beats).toFixed(3)})`; const ct = el.querySelector('.count'); if (ct && w.state === 'count') ct.textContent = String(Math.floor(w.beat) + 1); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, []);
  const go = async () => { if (playing) { conductor.stop(); return; } setBusy(true); try { await (start ?? (() => startBand()))(); } catch (e) { toast(e instanceof Error ? e.message : 'The band could not start.'); } setBusy(false); };
  // Enter does the same as the button, so hands on a keyboard never have to leave it
  const goRef = useRef(go); goRef.current = go; const lockRef = useRef(false); lockRef.current = !!locked || busy;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code !== 'Enter' || e.repeat || lockRef.current || document.querySelector('.sheet') || /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return; e.preventDefault(); void goRef.current(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <div className="strip" ref={ref}>{!locked && <button className={`btn ${playing ? '' : 'go'}`} onClick={go} disabled={busy} aria-label={playing ? 'Stop the band' : 'Start the band'} aria-keyshortcuts="Enter"><Icon name={playing ? 'stop' : 'play'} /></button>}
    {state === 'count' ? <div className="cells"><b className="count wide">1</b></div> : <div className="cells">{bars.map((b, i) => <div className="cell" key={i}><span>{b ? b.map((c, j) => <b key={j}>{shown(c)}</b>) : null}</span><i /></div>)}</div>}</div>;
}
