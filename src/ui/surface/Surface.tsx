import { useEffect, useRef, useState, type ReactNode } from 'react';
import { engine } from '../../audio/engine';
import { feel } from '../../input/haptics';
import { Wiggle } from '../../input/wiggle';
import { noteName, octave, pcName } from '../../music/notes';
import { settings, useSettings } from '../../store/settings';
import { fingeringName, HARMONIC_SEMIS, valveSemis, WRITTEN_PEDAL } from '../../trumpet/physics';
import { player } from '../../trumpet/player';
import { lanePoint, paintLive, paintStill, posAt, size, type PadLook } from './pad';
import { Slide, slideCents } from './slide';
import { paintValve } from './valve';
import './surface.css';

export interface Target { fingering: number; harmonic: number }
export interface Fit { strong: number[]; scale: number[] }

const VALVE_KEYS: Record<string, 0 | 1 | 2> = { KeyJ: 0, KeyK: 1, KeyL: 2 };
const LANE_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyT', 'KeyY', 'KeyU', 'KeyI'];
const r1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Upright phone: the horn points away from you, mouthpiece end nearest. */
function useUpright() {
  const q = '(orientation: portrait)'; const [v, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return v;
}

/**
 * The instrument. React lays it out once; after that every finger move goes straight to the
 * player object and one animation loop paints what it finds there.
 */
export function Surface({ target = null, readout = true, editing = false, fit, children }: { target?: Target | null; readout?: boolean; editing?: boolean; fit?: () => Fit | null; children?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null); const targetRef = useRef(target); targetRef.current = target; const editRef = useRef(editing); editRef.current = editing; const fitRef = useRef(fit); fitRef.current = fit;
  const s = useSettings((x) => x), upright = useUpright(), horn = s.grip === 'horn', full = s.mode !== 'beginner', plunger = s.instrument === 'plunger';
  /** Upright horn grip: valves run up the phone, one above the other. */
  const column = horn && upright, across = column || s.swapAxes;

  useEffect(() => {
    const el = root.current!; const $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q);
    const pad = $('.pad')!, still = $<HTMLCanvasElement>('.pad .still')!, live = $<HTMLCanvasElement>('.pad .live')!, area = $('.valves')!, units = [...el.querySelectorAll<HTMLElement>('.valve')], tube = $('.slide'), knob = $('.slide .knob'), slideText = $('.slide output');
    const big = $('.r-note'), oct = $('.r-oct'), alt = $('.r-alt'), needle = $('.r-needle'), cents = $('.r-cents'), harm = $('.r-harm'), air = $('.r-air');
    const look: PadLook = { w: 1, h: 1, dpr: 1, lanes: player.laneNotes(), names: true, view: 'written', transposition: -2, target: null, across, loudLeft: s.lefty, labelFar: horn, fit: null };
    const slide = new Slide(); let sig = '', travel = 40, raf = 0, areaW = 1, areaH = 1, ready = false, last = performance.now(); const shown = [0, 0, 0]; let puck = { x: 0, y: 0 };

    // ------------------------------------------------------------ layout
    const spot = (i: number) => { const p = settings.get().valves[i]; return column ? { x: p.y, y: 1 - p.x } : p; };
    const place = () => units.forEach((u, i) => { const p = spot(i); u.style.transform = `translate(${r1(p.x * areaW - u.offsetWidth / 2)}px, ${r1(p.y * areaH - u.offsetHeight * (column ? 0.5 : 0.42))}px)`; });
    const layout = () => {
      const st = settings.get(), dpr = Math.min(3, devicePixelRatio || 1), pr = pad.getBoundingClientRect(), ar = area.getBoundingClientRect(); if (pr.width < 4 || ar.width < 4) return; areaW = ar.width; areaH = ar.height;
      const base = column ? Math.min(areaH / 3 / 2.45, areaW / 3) : Math.min(areaW / 6.5, areaH / 3.5); const r = clamp(base, 20, 94) * st.valveSize, depth = column ? r * 0.74 : Math.max(r * 0.9, areaH * 0.42);
      units.forEach((u, i) => { const art = paintValve(r, depth, i + 1, dpr, column); travel = art.travel; art.plunger.className = 'plunger'; art.glow.className = 'glow'; art.front.className = 'front'; art.back.className = 'back'; const num = u.querySelector('span')!; u.replaceChildren(art.back, art.plunger, art.front, art.glow, num); u.style.width = art.w + 'px'; u.style.height = art.h + 'px'; });
      look.w = pr.width; look.h = pr.height; look.dpr = dpr; size(live, pr.width, pr.height, dpr); sig = ''; ready = true; place();
    };
    const ro = new ResizeObserver(layout); ro.observe(pad); ro.observe(area); document.fonts?.load('600 20px "Saira Variable"').then(() => { sig = ''; }, () => { /* system font until it arrives */ });

    // ------------------------------------------------------------ touch
    interface Hold { kind: 'air' | 'valve' | 'drag' | 'slide'; i: number; x: number; y: number; t: number; vy: number; py: number; pt: number; wig?: Wiggle }
    const holds = new Map<number, Hold>(); let main = -1; const keysDown = [false, false, false]; const fromPad = () => settings.get().source === 'pad';
    const local = (e: PointerEvent, box: Element) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const breathAt = (x: number, y: number) => { let q = look.across ? 1 - y / look.h : look.loudLeft ? 1 - x / look.w : x / look.w; q = clamp((q - 0.05) / 0.87, 0, 1); return 0.06 + 0.94 * Math.pow(q, 1.9 - 1.3 * settings.get().sensitivity); };
    const lipAt = (x: number, y: number) => posAt(x, y, look, player.slots.length);
    const slideAt = (e: PointerEvent) => { const r = tube!.getBoundingClientRect(); return column ? ((e.clientX - r.left) / r.width) * 2 - 1 : 1 - ((e.clientY - r.top) / r.height) * 2; };
    const pressed = () => { for (const i of [0, 1, 2] as const) player.setValve(i, keysDown[i] || [...holds.values()].some((h) => h.kind === 'valve' && h.i === i)); };
    const hold = (kind: Hold['kind'], i: number, x: number, y: number): Hold => { const t = performance.now(); return { kind, i, x, y, t, vy: 0, py: y, pt: t }; };

    const onDown = (e: PointerEvent) => {
      const t = e.target as Element; if (t.closest('button, a, .sheet, input')) return; e.preventDefault(); if (!engine.ready) return;
      try { (e.pointerType === 'mouse' ? el : (t as HTMLElement)).setPointerCapture?.(e.pointerId); } catch { /* synthetic */ }
      if (tube?.contains(t)) { slide.grab(slideAt(e)); holds.set(e.pointerId, hold('slide', 0, 0, 0)); return; }
      if (pad.contains(t)) {
        if (e.width > 70 && main >= 0) return; // the edge of a palm, not a finger
        const p = local(e, pad), h = hold('air', 0, p.x, p.y), first = main < 0; h.wig = new Wiggle(p.x, p.y, h.t); holds.set(e.pointerId, h); main = e.pointerId; puck = p; player.aim(lipAt(p.x, p.y)); if (!fromPad()) return;
        const b = breathAt(p.x, p.y), accent = b > 0.85 ? 0.5 : 0; if (first) { player.blow(b, accent); feel('lane'); } else { player.setBreath(b); player.tongue(accent); } return;
      }
      const a = area.getBoundingClientRect(); if (e.clientX < a.left - 24 || e.clientX > a.right + 24 || e.clientY < a.top - 40 || e.clientY > a.bottom + 24) return;
      const p = local(e, area); let best = 0, d = 1e9; for (let i = 0; i < 3; i++) { const v = spot(i), dx = v.x * areaW - p.x, dy = v.y * areaH - p.y, q = column ? Math.hypot(dx * 0.25, dy) : Math.hypot(dx, dy * 0.3); if (q < d) { d = q; best = i; } }
      holds.set(e.pointerId, hold(editRef.current ? 'drag' : 'valve', best, p.x, p.y)); if (!editRef.current) pressed();
    };
    const onMove = (e: PointerEvent) => {
      const h = holds.get(e.pointerId); if (!h) return; const now = performance.now();
      if (h.kind === 'slide') { slide.drag(slideAt(e)); return; }
      if (h.kind === 'drag') { const p = local(e, area), dx = (p.x - h.x) / areaW, dy = (p.y - h.y) / areaH; h.x = p.x; h.y = p.y; settings.set((q) => ({ valves: q.valves.map((v, i) => (i !== h.i ? v : column ? { x: clamp(v.x - dy, 0.08, 0.92), y: clamp(v.y + dx, 0.15, 0.85) } : { x: clamp(v.x + dx, 0.08, 0.92), y: clamp(v.y + dy, 0.2, 0.85) })) as typeof q.valves })); place(); return; }
      if (h.kind !== 'air') return; const p = local(e, pad), dt = now - h.pt; if (dt > 6) { h.vy = h.vy * 0.4 + ((p.y - h.py) / dt) * 0.6; h.py = p.y; h.pt = now; } h.x = p.x; h.y = p.y;
      const w = h.wig!.move(p.x, p.y, now, settings.get().wiggle); if (e.pointerId !== main) return; puck = p; player.aim(lipAt(w.x, w.y)); if (fromPad()) player.setBreath(breathAt(w.x, w.y)); player.bendBy(slideCents(slide.value), w.cents);
    };
    const onUp = (e: PointerEvent) => {
      const h = holds.get(e.pointerId); if (!h) return; holds.delete(e.pointerId); if (h.kind === 'valve') { pressed(); return; } if (h.kind === 'slide') { slide.drop(); return; } if (h.kind !== 'air' || e.pointerId !== main) return;
      const other = [...holds].find(([, q]) => q.kind === 'air'); if (other) { main = other[0]; puck = { x: other[1].x, y: other[1].y }; player.aim(lipAt(puck.x, puck.y)); if (fromPad()) player.setBreath(breathAt(puck.x, puck.y)); return; }
      main = -1; player.bendBy(slideCents(slide.value), 0); if (!fromPad()) return;
      // flick off the lip bar: down for a fall, up for a doit
      const now = performance.now(), flick = settings.get().mode !== 'beginner' && !look.across && e.type === 'pointerup' && now - h.pt < 60 && now - h.t > 110 && h.wig!.amount < 0.2 ? h.vy : 0; if (flick > 0.95) player.stop('fall', 0.35 + 0.35 * player.breath); else if (flick < -0.95) player.stop('doit', 0.4); else player.stop();
    };
    // Safari starts scrolls, zooms and back-swipes from raw touches unless they are refused here.
    const block = (e: TouchEvent) => { if (!(e.target as Element).closest('button, input, .sheet, a')) e.preventDefault(); }, menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp); el.addEventListener('touchstart', block, { passive: false }); el.addEventListener('touchmove', block, { passive: false }); el.addEventListener('contextmenu', menu);

    // ------------------------------------------------------------ computer keyboard
    const held: number[] = []; let keyBreath = 0.62, up = 0; const keyBlow = (lane: number) => { player.aim(lane); if (player.blowing) player.setBreath(keyBreath); else player.blow(keyBreath); };
    const kd = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName ?? '') || document.querySelector('.sheet') || !engine.ready) return;
      const v = VALVE_KEYS[e.code], l = LANE_KEYS.indexOf(e.code), pro = settings.get().mode !== 'beginner';
      if (v !== undefined) { e.preventDefault(); if (!e.repeat) { keysDown[v] = true; pressed(); } } else if (l >= 0 && l < player.slots.length) { e.preventDefault(); if (!e.repeat) { held.push(l); keyBlow(l); } }
      else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) player.tongue(0.2); } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { up = e.code === 'ArrowUp' ? 1 : -1; e.preventDefault(); }
      else if (e.key === 'Shift' && pro) player.setFx({ halfValve: true }); else if (e.code === 'KeyV') player.setFx({ shaking: true }); else if (e.code === 'KeyB') player.setFx({ flutter: true }); else if (e.code === 'KeyN') player.setFx({ growl: true }); else if (e.code === 'KeyM') player.setFx({ plunger: 1 }); else if (e.code === 'ArrowLeft' && player.blowing) { player.stop('fall'); held.length = 0; }
    };
    const ku = (e: KeyboardEvent) => {
      const v = VALVE_KEYS[e.code], at = held.indexOf(LANE_KEYS.indexOf(e.code)); if (v !== undefined) { keysDown[v] = false; pressed(); } else if (at >= 0) { held.splice(at, 1); if (held.length) keyBlow(held[held.length - 1]); else player.stop(); }
      else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') up = 0; else if (e.key === 'Shift') player.setFx({ halfValve: false }); else if (e.code === 'KeyV') player.setFx({ shaking: false }); else if (e.code === 'KeyB') player.setFx({ flutter: false }); else if (e.code === 'KeyN') player.setFx({ growl: false }); else if (e.code === 'KeyM') player.setFx({ plunger: 0 });
    };
    const quiet = () => { holds.clear(); main = -1; held.length = 0; keysDown.fill(false); slide.drop(); slide.value = 0; player.panic(); }, hidden = () => { if (document.hidden) quiet(); };
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', quiet); document.addEventListener('visibilitychange', hidden);

    // ------------------------------------------------------------ picture
    let lastText = '', idle = 0, lastSlide = NaN;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!ready) return; const v = engine.meters.voice, tg = targetRef.current, st = settings.get();
      if (up && held.length) { keyBreath = clamp(keyBreath + up * 0.02, 0.08, 1); player.setBreath(keyBreath); } player.heldTick();
      // a finger that has stopped sends no events, so let the vibrato settle here
      const air0 = holds.get(main), wob = air0?.wig && now - air0.pt > 30 ? air0.wig.read(air0.x, air0.y, now, dt * 1000, st.wiggle).cents : player.wobble; slide.step(dt); player.bendBy(slideCents(slide.value), wob);
      const lanes = player.laneNotes(tg ? tg.fingering : player.fingering), tl = tg ? player.slots.indexOf(tg.harmonic) : -1, ft = fitRef.current?.() ?? null, tones = ft ? lanes.map((n) => (ft.strong.includes(n % 12) ? 2 : ft.scale.includes(n % 12) ? 1 : 0)) : null;
      const key = `${tones?.join('') ?? ''}|${lanes.join()}|${tl}|${st.view}|${st.showLaneNotes}|${player.instrument.id}`; if (key !== sig) { sig = key; Object.assign(look, { lanes, fit: tones, target: tl >= 0 ? tl : null, view: st.view, names: st.showLaneNotes, transposition: player.instrument.transposition }); paintStill(still, look); idle = 0; }
      const moving = player.blowing || v.sounding; idle = moving ? 0 : idle + 1; if (main < 0 && player.blowing) puck = lanePoint(player.lip, player.breath, look, player.slots.length);
      if (idle < 3) paintLive(live, look, { lane: player.slot, breath: player.breath, blowing: player.blowing, level: Math.min(1, v.level * 2.4), x: puck.x, y: puck.y, bent: player.lock < 0.95 ? player.cents - player.slide : 0, wobble: player.wobble });
      for (let i = 0; i < 3; i++) { const d = player.valves[i]; shown[i] += (d - shown[i]) * (d > shown[i] ? 0.6 : 0.34); if (Math.abs(d - shown[i]) < 0.004) shown[i] = d; const u = units[i], y = r1(shown[i] * travel) + 'px'; if (u.dataset.y !== y) { u.dataset.y = y; (u.children[1] as HTMLElement).style.transform = `translateY(${y})`; (u.children[3] as HTMLElement).style.opacity = String(Math.min(1, shown[i] * 1.2)); } const need = tg ? String((tg.fingering >> i) & 1) : '0'; if (u.dataset.want !== need) u.dataset.want = need; }
      if (knob && slide.value !== lastSlide) { lastSlide = slide.value; const q = r1(slide.value * 50); tube!.style.setProperty('--at', q + '%'); const c = Math.round(slideCents(slide.value)); slideText!.textContent = Math.abs(c) < 8 ? '' : `${c > 0 ? '+' : '−'}${(Math.abs(c) / 100).toFixed(1)}`; }
      if (!big) return;
      const w = WRITTEN_PEDAL + HARMONIC_SEMIS[player.harmonic] - valveSemis(player.fingering), conc = w + player.instrument.transposition, m = st.view === 'written' ? w : conc, dev = v.sounding ? (v.midi - conc) * 100 : player.cents, text = `${m}|${player.harmonic}|${player.fingering}|${st.view}|${conc}`;
      if (text !== lastText) { lastText = text; big.textContent = pcName(m); oct!.textContent = String(octave(m)); alt!.textContent = st.view === 'written' ? `sounds ${noteName(conc)}` : `written ${noteName(w)}`; harm!.textContent = `${fingeringName(player.fingering)}, harmonic ${player.harmonic}`; }
      needle!.style.transform = `translateX(${r1(clamp(dev / 50, -1, 1) * 50)}%)`; needle!.style.background = !moving ? '#5b6067' : Math.abs(dev) < 8 ? '#9fd8a4' : '#ffb105'; cents!.textContent = moving ? `${dev >= 0.5 ? '+' : ''}${Math.round(dev)}` : ''; el.classList.toggle('sounding', moving); air!.style.transform = `scaleX(${r1(player.blowing ? player.breath : 0)})`;
    };
    raf = requestAnimationFrame(frame); const un = settings.subscribe((a, b) => { if (a.valveSize !== b.valveSize || a.padShare !== b.padShare || a.valves !== b.valves) requestAnimationFrame(layout); });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); un(); quiet(); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('touchstart', block); el.removeEventListener('touchmove', block); el.removeEventListener('contextmenu', menu); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', quiet); document.removeEventListener('visibilitychange', hidden); };
  }, [column, across, horn, s.lefty, s.slide]);

  const key = (name: string, on: () => void, off?: () => void) => <button type="button" key={name} onPointerDown={(e) => { e.preventDefault(); on(); e.currentTarget.classList.add('on'); }} onPointerUp={(e) => { off?.(); e.currentTarget.classList.remove('on'); }} onPointerCancel={(e) => { off?.(); e.currentTarget.classList.remove('on'); }} onContextMenu={(e) => e.preventDefault()}>{name}</button>;
  const fx = (k: 'halfValve' | 'shaking' | 'flutter' | 'growl', name: string) => key(name, () => player.setFx({ [k]: true }), () => player.setFx({ [k]: false }));
  const keys = [plunger && key('Wah', () => player.setFx({ plunger: 1 }), () => player.setFx({ plunger: 0 })), full && s.tongueButton && !horn && key('Tongue', () => player.tongue(0.15)), ...(full && s.expression ? [fx('halfValve', 'Half valve'), fx('shaking', 'Shake'), fx('flutter', 'Flutter'), fx('growl', 'Growl')] : [])].filter(Boolean);
  const pull = horn && s.slide;
  return <div className={`surface ${horn ? 'horn' : 'table'}${column ? ' column' : ''}${s.lefty ? ' lefty' : ''}${editing ? ' editing' : ''}`} ref={root} style={{ '--share': s.padShare } as React.CSSProperties}>
    <div className={`pad${across ? ' across' : ''}`} role="application" aria-label="Lip bar. Touch and hold to blow, slide to change register, move toward the valves for more volume, wiggle for vibrato."><canvas className="still" /><canvas className="live" />{!horn && <b aria-hidden="true">blow</b>}</div>
    <div className="hand">
      {readout && <div className="readout"><div className="r-name"><span className="r-note wide">C</span><span className="r-oct wide">4</span></div><div className="r-side"><span className="r-alt" /><span className="r-harm" /></div><div className="r-tune"><i className="r-needle" /><em className="r-cents num" /></div><i className="r-air" /></div>}
      {children}
      <div className="valves">{[1, 2, 3].map((n) => <div className="valve" key={n} data-n={n}><span className="wide">{n}</span></div>)}</div>
      {keys.length > 0 && <div className="keys">{keys}</div>}
    </div>
    {pull && <div className="slide" role="application" aria-label="Tuning slide. Pull down to bend the note lower, push up to bend it higher. It springs back."><i className="rail" /><div className="knob"><i /><output className="num" /></div></div>}
  </div>;
}
