/** Turns the saved jam settings into what the conductor plays. */
import { BASE } from '../audio/boot';
import { pc } from '../music/notes';
import { kind, readChart, transposeChord, type Bar, type Chord, type Quality } from '../music/chords';
import { instrumentById } from '../trumpet/instruments';
import { settings, type JamSettings } from '../store/settings';
import { conductor, type BandSettings } from './conductor';
import { PROGRESSIONS, progressionBars } from './progressions';
import { styleById } from './styles';

/** Moves a chord to the parallel mode: the same scale degrees, in minor or in major. */
function flip(c: Chord, key: number, toMinor: boolean): Chord {
  const d = pc(c.root - key); const M: Record<number, [number, Partial<Record<Quality, Quality>> & { any?: Quality }]> = toMinor
    ? { 0: [0, { maj: 'm', maj7: 'm7', '6': 'm6', '7': 'm7', '9': 'm9' }], 2: [2, { m7: 'm7b5', m9: 'm7b5', m: 'm7b5' }], 4: [3, { m7: 'maj7', m: 'maj' }], 5: [5, { maj: 'm', maj7: 'm7', '7': 'm7', '9': 'm9' }], 7: [7, { '7': '7alt', '7sus': '7alt', maj: '7' }], 9: [8, { m7: 'maj7', m: 'maj', '7b9': '7', '7': '7' }] }
    : { 0: [0, { m7: 'maj7', m: 'maj', m6: '6', m9: 'maj7' }], 2: [2, { m7b5: 'm7' }], 3: [4, { maj: 'm', maj7: 'm7' }], 5: [5, { m7: 'maj7', m: 'maj', m6: '6' }], 7: [7, { '7alt': '7', '7b9': '7' }], 8: [9, { maj7: 'm7', maj: 'm', '7': '7' }], 10: [7, { maj: 'maj', '7': '7' }] };
  const m = M[d]; return m ? { ...c, root: pc(key + m[0]), quality: m[1][c.quality] ?? c.quality } : c;
}
/** Easy sessions show and play plain triads and sevenths. */
const simple = (c: Chord): Chord => { const q = c.quality; const to: Partial<Record<Quality, Quality>> = { '9': '7', '13': '7', '7#11': '7', '7alt': '7', '7b9': '7', m9: 'm7', mMaj7: 'm', '6': 'maj', m6: 'm' }; return { ...c, quality: to[q] ?? q }; };

export function jamBars(j: JamSettings): { bars: Bar[]; error: string | null } {
  if (j.progressionId === 'custom') {
    // Typed charts are read as concert pitch or written pitch, whichever the player has chosen to see.
    const r = readChart(j.chart); const shift = settings.get().view === 'written' ? pc(instrumentById(settings.get().instrument).transposition) : 0; return { bars: r.bars.map((b) => b.map((c) => transposeChord(c, shift))), error: r.error };
  }
  const p = PROGRESSIONS.find((q) => q.id === j.progressionId) ?? PROGRESSIONS[0]; let bars = progressionBars(p, j.key); if (p.minor !== j.minor) bars = bars.map((b) => b.map((c) => flip(c, j.key, j.minor))); if (j.difficulty === 0) bars = bars.map((b) => b.map(simple)); return { bars, error: null };
}

let cacheKey = '', cached: Bar[] = [];
export function bandSettings(j = settings.get().jam): BandSettings {
  const k = [j.progressionId, j.key, j.minor, j.difficulty === 0, j.chart, settings.get().view, settings.get().instrument].join('|'); if (k !== cacheKey) { cacheKey = k; cached = jamBars(j).bars; }
  return { styleId: j.styleId, bars: cached, bpm: j.bpm, meter: j.meter, swing: j.swing, energy: j.energy, complexity: j.complexity, difficulty: j.difficulty, choruses: j.choruses, countIn: j.countIn, keys: j.keys, bass: j.bass, kit: j.kit, listen: j.listen, level: j.level, mute: j.mute, solo: j.solo, click: j.click };
}
export async function startBand(j?: JamSettings) { await conductor.prepare(bandSettings(j), BASE); conductor.start(); }

/** Picking a style brings its natural tempo, feel, sounds and a fitting progression. */
export function chooseStyle(id: string, keepForm = false) {
  const s = styleById(id); const p = PROGRESSIONS.find((q) => q.id === s.form)!;
  settings.jam({ styleId: id, bpm: s.tempo, swing: s.swing, energy: s.energy, keys: s.keys, bass: s.bass, kit: s.kit, ...(keepForm ? {} : { progressionId: s.form, minor: p.minor }) });
}

/** The written notes that spell a chord, for the improvising guide: thirds and sevenths first. */
export const guideTones = (c: Chord) => { const t = kind(c.quality).tones; return { strong: [t[1], t[3] ?? t[0]].map((i) => pc(c.root + i)), all: t.map((i) => pc(c.root + i)), scale: kind(c.quality).scale.map((i) => pc(c.root + i)) }; };

settings.subscribe((s, o) => { if (conductor.playing && s.jam !== o.jam && !conductor.guest) conductor.apply(bandSettings(s.jam)); });
