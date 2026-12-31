import { describe, expect, it } from 'vitest';
import { ACT_KEY, KeyPlayer, LIP_KEY, MIRROR, VALVE_KEY, withKeys } from '../src/input/keys';
import { LESSONS } from '../src/learn/lessons';
import { lipSlots } from '../src/trumpet/physics';
import { Slide, slideCents } from '../src/ui/surface/slide';

function rig(slots = [2, 3, 4, 5, 6, 8], air = true) {
  const log: string[] = []; const horn: any = { slots, slot: 0, blowing: false, breath: 0,
    aim(p: number) { this.slot = p; log.push('aim ' + p); }, blow(b: number) { this.blowing = true; this.breath = b; log.push('blow'); }, stop(how = 'release') { this.blowing = false; log.push('stop ' + how); }, tongue() { log.push('tongue'); }, setBreath(b: number) { this.breath = b; }, setFx(p: object) { log.push(JSON.stringify(p)); } };
  const valves = [false, false, false], slide = new Slide(); let takes = false;
  const keys = new KeyPlayer(horn, slide, { valve: (i, d) => { valves[i] = d; }, air: () => air, handOver: () => takes });
  return { horn, log, valves, slide, keys, run: (s: number) => { for (let t = 0; t < s; t += 1 / 60) { keys.tick(1 / 60, 0.45); slide.step(1 / 60); } }, finger: () => { takes = true; } };
}

describe('the key map', () => {
  it('never gives one key two jobs', () => { const all = [...Object.values(LIP_KEY), ...VALVE_KEY, ...Object.keys(ACT_KEY)]; expect(new Set(all).size).toBe(all.length); });
  it('has a key for every lane in every register', () => { for (const r of ['standard', 'extended', 'full'] as const) for (const p of [true, false]) for (const q of [true, false]) for (const h of lipSlots(r, p, q)) expect(LIP_KEY[h], `harmonic ${h}`).toBeTruthy(); });
  it('mirrors cleanly for left-handers', () => { for (const [a, b] of Object.entries(MIRROR)) expect(MIRROR[b]).toBe(a); const all = [...Object.values(LIP_KEY), ...VALVE_KEY, ...Object.keys(ACT_KEY)].map((k) => MIRROR[k] ?? k); expect(new Set(all).size).toBe(all.length); });
  it('keeps lips and valves on separate hands', () => { const left = 'QWERTASDFGZXCVB'; for (const k of Object.values(LIP_KEY)) if (k.startsWith('Key')) expect(left).toContain(k[3]); for (const k of VALVE_KEY) expect(left).not.toContain(k[3]); });
  it('fills in key names in every lesson', () => { for (const l of LESSONS) for (const c of l.cards) if ('keys' in c && c.keys) expect(withKeys(c.keys)).not.toMatch(/[{}]|Key[A-Z]/); });
});

describe('playing with two hands', () => {
  it('blows while a lip key is held', () => { const r = rig(); r.keys.down('KeyS', false); expect(r.horn.blowing).toBe(true); expect(r.horn.slot).toBe(1); r.keys.up('KeyS'); expect(r.horn.blowing).toBe(false); });
  it('slurs when keys overlap and falls back to the one still held', () => { const r = rig(); r.keys.down('KeyA', false); r.keys.down('KeyS', false); r.keys.up('KeyS'); r.keys.down('KeyD', false); r.keys.up('KeyA'); expect(r.log.filter((x) => x === 'blow').length).toBe(1); expect(r.log.some((x) => x.startsWith('stop'))).toBe(false); expect(r.horn.slot).toBe(2); r.keys.up('KeyD'); expect(r.horn.blowing).toBe(false); });
  it('works three valves at once with the lips', () => { const r = rig(); r.keys.down('KeyS', false); for (const k of VALVE_KEY) r.keys.down(k, false); expect(r.valves).toEqual([true, true, true]); r.keys.up('KeyK'); expect(r.valves).toEqual([true, false, true]); });
  it('tongues with the thumb, and starts a note with it when nothing is held', () => { const r = rig(); r.keys.down('KeyS', false); r.keys.down('Space', false); expect(r.log).toContain('tongue'); r.keys.up('Space'); expect(r.horn.blowing).toBe(true); r.keys.up('KeyS'); r.keys.down('Space', false); expect(r.horn.blowing).toBe(true); r.keys.up('Space'); expect(r.horn.blowing).toBe(false); });
  it('swells and fades', () => { const r = rig(); r.keys.down('KeyA', false); const mid = r.horn.breath; r.keys.down('ShiftLeft', false); r.run(1); expect(r.horn.breath).toBeGreaterThan(0.95); r.keys.up('ShiftLeft'); r.run(1.5); expect(r.horn.breath).toBeCloseTo(mid, 1); r.keys.down('KeyC', false); r.run(1.5); expect(r.horn.breath).toBeLessThan(0.2); });
  it('rocks the pitch at a player’s speed while vibrato is held', () => { const r = rig(); r.keys.down('KeyA', false); r.keys.down('Semicolon', false); const c: number[] = []; for (let i = 0; i < 180; i++) c.push(r.keys.tick(1 / 60, 0.45)); const late = c.slice(60); expect(Math.max(...late)).toBeGreaterThan(20); expect(Math.max(...late)).toBeLessThan(35); const ups = late.filter((v, i) => i && v >= 0 && late[i - 1] < 0).length; expect(ups / 2).toBeGreaterThan(4.5); expect(ups / 2).toBeLessThan(6.5); r.keys.up('Semicolon'); r.run(0.5); expect(r.keys.tick(1 / 60, 0.45)).toBe(0); });
  it('bends with the slide and springs back', () => { const r = rig(); r.keys.down('KeyA', false); r.keys.down('Slash', false); r.run(0.33); expect(slideCents(r.slide.value)).toBeLessThan(-80); expect(slideCents(r.slide.value)).toBeGreaterThan(-170); r.keys.up('Slash'); r.run(0.5); expect(r.slide.value).toBe(0); });
  it('falls off a note and stays off while the key is still down', () => { const r = rig(); r.keys.down('KeyG', false); r.keys.down('Quote', false); expect(r.log.at(-1)).toBe('stop fall'); r.run(0.2); r.keys.up('KeyG'); expect(r.log.filter((x) => x.startsWith('stop')).length).toBe(1); });
  it('only sets the lips when a microphone supplies the air', () => { const r = rig(undefined, false); r.keys.down('KeyD', false); expect(r.horn.slot).toBe(2); expect(r.horn.blowing).toBe(false); r.keys.up('KeyD'); expect(r.log.some((x) => x.startsWith('stop'))).toBe(false); });
  it('hands the note back to a finger on the lip bar', () => { const r = rig(); r.finger(); r.keys.down('KeyA', false); r.keys.up('KeyA'); expect(r.horn.blowing).toBe(true); });
  it('lets go of everything when the window loses the keyboard', () => { const r = rig(); for (const k of ['KeyS', 'KeyJ', 'KeyL', 'Slash', 'Semicolon']) r.keys.down(k, false); r.keys.release(); r.run(0.5); expect(r.horn.blowing).toBe(false); expect(r.valves).toEqual([false, false, false]); expect(r.slide.value).toBe(0); });
});
