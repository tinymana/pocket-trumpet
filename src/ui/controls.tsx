import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './icons';

export function Fader({ label, value, min = 0, max = 1, step = 0.01, show, onChange, note }: { label: string; value: number; min?: number; max?: number; step?: number; show?: (v: number) => string; onChange: (v: number) => void; note?: string }) {
  const p = ((value - min) / (max - min)) * 100;
  return <label className="fader"><span>{label}<output>{show ? show(value) : `${Math.round(p)}%`}</output></span>
    <input type="range" min={min} max={max} step={step} value={value} style={{ '--p': `calc(${p}% + ${(0.5 - p / 100) * 17}px)` } as CSSProperties} onChange={(e) => onChange(+e.target.value)} />{note && <small>{note}</small>}</label>;
}
export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly { id: T; name: string }[]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.name}</button>)}</div>;
}
export function Toggle({ label, value, onChange, note }: { label: string; value: boolean; onChange: (v: boolean) => void; note?: string }) {
  return <button type="button" className="toggle" role="switch" aria-checked={value} onClick={() => onChange(!value)}><span>{label}{note && <small>{note}</small>}</span><i /></button>;
}
export function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; addEventListener('keydown', k, true); ref.current?.focus(); return () => removeEventListener('keydown', k, true); }, []);
  return <><div className="veil" onPointerDown={onClose} /><div className={`sheet${wide ? ' broad' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} style={{ outline: 'none' }}><div className="bar"><h1>{title}</h1><button className="icon" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div><div className="scroll"><div className="wrap">{children}</div></div></div></>;
}

let push: ((s: string) => void) | null = null;
export const toast = (s: string) => push?.(s);
export function Toasts() { const [msg, set] = useState<{ s: string; n: number } | null>(null); useEffect(() => { let n = 0, t = 0; push = (s) => { set({ s, n: ++n }); clearTimeout(t); t = window.setTimeout(() => set(null), 3600); }; return () => { push = null; }; }, []); return msg && <div className="toast" role="status" key={msg.n}>{msg.s}</div>; }
