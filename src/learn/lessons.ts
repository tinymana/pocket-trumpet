import type { StaffNote } from '../ui/Staff';

export type Goal = { do: 'sound' } | { do: 'hold'; seconds: number } | { do: 'loud' } | { do: 'soft' } | { do: 'swell' } | { do: 'wiggle' } | { do: 'lane'; harmonic: number } | { do: 'valve'; fingering: number } | { do: 'tongue'; times: number };
/** How much help a card shows: everything, only the note on the staff, or nothing (by ear). */
export type Help = 'all' | 'read' | 'ear';

/** keys: what to say instead when there is a computer keyboard. {KeyA} becomes the name printed on that key. */
export type Card =
  | { kind: 'talk'; title: string; text: string; notes?: StaffNote[]; sig?: number; labels?: boolean }
  | { kind: 'goal'; title: string; text: string; keys?: string; goal: Goal; note?: number }
  | { kind: 'notes'; title: string; text: string; keys?: string; notes: StaffNote[]; sig?: number; meter?: number; help?: Help; bpm?: number }
  | { kind: 'time'; title: string; text: string; notes: StaffNote[]; sig?: number; meter: number; bpm: number; help?: Help; pass?: number }
  | { kind: 'echo'; title: string; text: string; phrases: StaffNote[][]; bpm: number }
  | { kind: 'jam'; title: string; text: string; style: string; form: string; key: number; bpm: number; scale: number[]; names?: string; bars: number };

export interface Lesson { id: string; title: string; about: string; part: 'First notes' | 'Reading' | 'Technique' | 'Improvising'; cards: Card[] }

const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C4 D4:2 r:1 F#4:.5" to notes. Default length is one beat. */
export function tune(s: string): StaffNote[] {
  return s.trim().split(/\s+/).map((w) => { const [n, l] = w.split(':'); const beats = l ? +l : 1; if (n === 'r') return { written: null, beats }; const m = n.match(/^([A-G])([#b]?)(\d)$/)!; return { written: N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1), beats }; });
}

// Tunes below are traditional or long out of copyright.
const BUNS = 'E4 D4 C4:2 E4 D4 C4:2 C4 C4 D4 D4 E4 D4 C4:2';
const LAMB = 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4';
const ODE = 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2';
const SAINTS = 'r C4 E4 F4 G4:4 r C4 E4 F4 G4:4 r C4 E4 F4 G4:2 E4:2 C4:2 E4:2 D4:4 r E4 E4 D4 C4:3 C4 E4:2 G4:2 G4 F4:3 r:2 E4 F4 G4:2 E4:2 C4:2 D4:2 C4:4';

export const LESSONS: Lesson[] = [
  { id: 'sound', title: 'First sounds', about: 'Air on, air off, loud and soft.', part: 'First notes', cards: [
    { kind: 'goal', title: 'Blow', text: 'Touch and hold the lip bar. That is your air. Let go to stop.', keys: 'Hold {KeyA}. That is your air. Let go to stop.', goal: { do: 'sound' } },
    { kind: 'goal', title: 'Hold it steady', text: 'Keep one note going for three seconds. Long, even air is the first thing every trumpet player works on.', goal: { do: 'hold', seconds: 3 } },
    { kind: 'goal', title: 'Give it more', text: 'Push toward the valves for more air. Listen: the sound gets brighter, not only louder.', keys: 'Hold a note, then hold Shift as well for more air. Listen: the sound gets brighter, not only louder.', goal: { do: 'loud' } },
    { kind: 'goal', title: 'Now barely', text: 'Ease away from the valves and keep the softest note you can.', keys: 'Hold {KeyC} with your thumb and keep the softest note you can.', goal: { do: 'soft' } },
    { kind: 'goal', title: 'Swell', text: 'Start soft, grow loud, then come back down, all in one breath.', keys: 'Start with {KeyC} held for a soft note. Let it go, press Shift to grow loud, then come back down with {KeyC}, all in one breath.', goal: { do: 'swell' } },
    { kind: 'goal', title: 'Vibrato', text: 'Hold a note and rock your finger gently, five or six times a second. The pitch follows your finger, like a player’s lips.', keys: 'Hold a note, then hold {Semicolon} with your right little finger. On a phone you rock your finger on the lip bar instead.', goal: { do: 'wiggle' } } ] },
  { id: 'open', title: 'One fingering, many notes', about: 'Your lips choose the harmonic.', part: 'First notes', cards: [
    { kind: 'goal', title: 'Low C', text: 'No valves down. Hold the lowest lane of the lip bar. This is C, just below the staff.', keys: 'No valves down. Hold {KeyA}, the lowest lane. This is C, just below the staff.', goal: { do: 'lane', harmonic: 2 }, note: 60 },
    { kind: 'goal', title: 'Up to G', text: 'Without touching a valve, slide up one lane. On a real trumpet you would tighten your lips and speed up the air.', keys: 'Without touching a valve, move up one lane to {KeyS}. On a real trumpet you would tighten your lips and speed up the air.', goal: { do: 'lane', harmonic: 3 }, note: 67 },
    { kind: 'goal', title: 'And to high C', text: 'One more lane. Three notes, no fingers. Bugle calls are made of only these.', keys: 'One more lane: {KeyD}. Three notes, no valves. Bugle calls are made of only these.', goal: { do: 'lane', harmonic: 4 }, note: 72 },
    { kind: 'notes', title: 'A bugle call', text: 'Play each note as it lights up. Take your time: it waits for you.', notes: tune('C4 G4 C5 G4 C4 G4 G4 C5:2') } ] },
  { id: 'valves', title: 'Meet the valves', about: 'What each one does.', part: 'First notes', cards: [
    { kind: 'goal', title: 'First valve', text: 'Index finger. It adds tubing, so the note drops two half steps.', keys: 'Hold {KeyA} and press {KeyJ} with your right index finger. It adds tubing, so the note drops two half steps.', goal: { do: 'valve', fingering: 1 } },
    { kind: 'goal', title: 'Second valve', text: 'Middle finger. The shortest tube: down one half step.', keys: 'Hold {KeyA} and press {KeyK} with your middle finger. The shortest tube: down one half step.', goal: { do: 'valve', fingering: 2 } },
    { kind: 'goal', title: 'One and three together', text: 'Index and ring finger, straight down at the same moment. That is D.', keys: '{KeyJ} and {KeyL}, index and ring finger, down at the same moment, with {KeyS} for the lips. That is D.', goal: { do: 'valve', fingering: 5 }, note: 62 },
    { kind: 'goal', title: 'One and two together', text: 'Index and middle. That is E.', keys: '{KeyJ} and {KeyK} with {KeyS}. That is E.', goal: { do: 'valve', fingering: 3 }, note: 64 },
    { kind: 'notes', title: 'C, D, E', text: 'The dots above the valves show which to press. C sits in the bottom lane, D and E in the one above.', notes: tune('C4 D4 E4 D4 C4 E4 D4 C4:2') } ] },
  { id: 'five', title: 'Five notes', about: 'C to G, up and down.', part: 'First notes', cards: [
    { kind: 'notes', title: 'Add F and G', text: 'F is first valve. G is open, one lane above C.', notes: tune('E4 F4 G4 F4 E4 F4 G4:2') },
    { kind: 'notes', title: 'All five', text: 'Move the valves and the lane together, like one motion.', notes: tune('C4 D4 E4 F4 G4 F4 E4 D4 C4:2') },
    { kind: 'notes', title: 'In thirds', text: 'Skip a note each time.', notes: tune('C4 E4 D4 F4 E4 G4 F4 D4 E4 C4:2') } ] },
  { id: 'tunes', title: 'Your first tunes', about: 'Three songs on five notes.', part: 'First notes', cards: [
    { kind: 'notes', title: 'Hot Cross Buns', text: 'Three notes, one song. Press Hear it first if you like.', notes: tune(BUNS), meter: 4, bpm: 96 },
    { kind: 'notes', title: 'Mary Had a Little Lamb', text: 'Repeated notes need a fresh tongue: lift and touch again.', keys: 'Repeated notes need a fresh tongue: tap Space, or lift the lip key and press it again.', notes: tune(LAMB), meter: 4, bpm: 104 },
    { kind: 'notes', title: 'Ode to Joy', text: 'Beethoven wrote it for a choir. It fits your five notes perfectly.', notes: tune(ODE), meter: 4, bpm: 104 } ] },
  { id: 'staff', title: 'Reading the staff', about: 'Where the notes live.', part: 'Reading', cards: [
    { kind: 'talk', title: 'Lines and spaces', text: 'Five lines, four spaces. Every step up is the next letter: E on the bottom line, F in the space, G on the next line. C sits below the staff on a short line of its own.', notes: tune('C4 D4 E4 F4 G4 A4 B4 C5'), labels: true },
    { kind: 'notes', title: 'Read and play', text: 'No fingering help now, only the staff.', notes: tune('C4 E4 G4 E4 F4 D4 G4 C4:2'), help: 'read' },
    { kind: 'notes', title: 'Mixed up', text: 'Look one note ahead of the one you are playing.', notes: tune('G4 F4 D4 E4 C4 G4 E4 F4 D4 C4:2'), help: 'read' } ] },
  { id: 'length', title: 'Long and short', about: 'Whole, half and quarter notes in time.', part: 'Reading', cards: [
    { kind: 'talk', title: 'Counting', text: 'A quarter note lasts one beat, a half note two, a whole note four. The 4/4 at the start means four beats to every bar.', notes: tune('G4 G4 G4 G4 G4:2 G4:2 G4:4') },
    { kind: 'time', title: 'With the click', text: 'You get four clicks, then play along. Hold each note for its full length.', notes: tune('G4:2 G4:2 G4 G4 G4:2 G4 G4 G4 G4 G4:4'), meter: 4, bpm: 72 },
    { kind: 'time', title: 'Two notes', text: 'Same idea, with a change of lane.', notes: tune('C4:2 G4:2 C4 C4 G4:2 G4 G4 C4 C4 C4:4'), meter: 4, bpm: 76 } ] },
  { id: 'tongue', title: 'Tongue and slur', about: 'Two ways to connect notes.', part: 'Technique', cards: [
    { kind: 'goal', title: 'Tonguing', text: 'Say “too” to start a note. Here, lift and touch again, or tap a second finger while you blow. Start eight notes.', keys: 'Say “too” to start a note. Here, hold a note and tap Space, or lift the lip key and press it again. Start eight notes.', goal: { do: 'tongue', times: 8 } },
    { kind: 'notes', title: 'Slurring', text: 'Keep one breath going and change only the valves. The notes melt together.', notes: tune('G4 F4 E4 D4 C4:2 G4 F4 E4 D4 C4:2') },
    { kind: 'time', title: 'Tongue every one', text: 'Short and even.', notes: tune('C4 C4 D4 D4 E4 E4 F4 F4 G4 G4 F4 F4 E4 D4 C4:2'), meter: 4, bpm: 88 } ] },
  { id: 'cscale', title: 'The C scale', about: 'A full octave.', part: 'Technique', cards: [
    { kind: 'notes', title: 'A, B and high C', text: 'A is 1-2, B is second valve, C is open, all in the third lane.', notes: tune('G4 A4 B4 C5 B4 A4 G4:2') },
    { kind: 'notes', title: 'Up and down', text: 'Eight notes, three lanes. Watch the change between G and A.', notes: tune('C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4 F4 E4 D4 C4:2') },
    { kind: 'time', title: 'In time', text: 'Smooth beats fast.', notes: tune('C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4 F4 E4 D4 C4:2'), meter: 4, bpm: 72 } ] },
  { id: 'saints', title: 'When the Saints', about: 'A New Orleans standard, in time.', part: 'Technique', cards: [
    { kind: 'notes', title: 'Learn the notes', text: 'It starts after a rest, so breathe first.', notes: tune(SAINTS), meter: 4, bpm: 126 },
    { kind: 'time', title: 'With the click', text: 'Let the long notes ring for all four beats.', notes: tune(SAINTS), meter: 4, bpm: 112, pass: 0.6 } ] },
  { id: 'keys', title: 'Sharps and flats', about: 'The F and G scales.', part: 'Reading', cards: [
    { kind: 'talk', title: 'Key signatures', text: 'A flat lowers a note by a half step, a sharp raises it. Written at the start of the staff, it counts for the whole piece. One flat means every B is B♭.', notes: tune('F4 G4 A4 Bb4 C5 D5 E5 F5'), sig: -1, labels: true },
    { kind: 'notes', title: 'F scale', text: 'B♭ is first valve. High D is first valve too, one lane up.', notes: tune('F4 G4 A4 Bb4 C5 D5 E5 F5 E5 D5 C5 Bb4 A4 G4 F4:2'), sig: -1 },
    { kind: 'notes', title: 'G scale', text: 'One sharp: every F is F♯, second valve.', notes: tune('G4 A4 B4 C5 D5 E5 F#5 G5 F#5 E5 D5 C5 B4 A4 G4:2'), sig: 1 } ] },
  { id: 'slurs', title: 'Lip slurs', about: 'Flexibility without fingers.', part: 'Technique', cards: [
    { kind: 'notes', title: 'C to G', text: 'One breath, no valves. Slide the lane and let the note click over.', keys: 'One breath, no valves. Press {KeyS} before you lift {KeyA}, and {KeyA} before you lift {KeyS}, so the air never stops.', notes: tune('C4:2 G4:2 C4:2 G4:2 C4:4') },
    { kind: 'notes', title: 'Down through the fingerings', text: 'The same slur on 2, 1, 1-2 and 2-3.', notes: tune('G4 C5 G4 F#4 B4 F#4 F4 Bb4 F4 E4 A4 E4 Eb4 Ab4 Eb4:2') },
    { kind: 'notes', title: 'Three harmonics', text: 'Relax. It should feel like a slide, not a climb.', notes: tune('C4 G4 C5 G4 C4 G4 C5 E5 C5 G4 C4:2') } ] },
  { id: 'low', title: 'Low notes', about: 'Down to low F sharp.', part: 'Technique', cards: [
    { kind: 'notes', title: 'Below the staff', text: 'All in the bottom lane. Each step adds more tubing.', notes: tune('C4 B3 Bb3 A3 Ab3 G3 F#3 G3 Ab3 A3 Bb3 B3 C4:2') } ] },
  { id: 'eighths', title: 'Eighth notes', about: 'Two to a beat.', part: 'Reading', cards: [
    { kind: 'talk', title: 'One-and-two-and', text: 'An eighth note is half a beat. Count one-and-two-and and play on every word.', notes: tune('G4:.5 G4:.5 G4:.5 G4:.5 G4 G4') },
    { kind: 'time', title: 'Steady eighths', text: 'Keep them even.', notes: tune('G4 G4 G4:.5 G4:.5 G4 G4:.5 G4:.5 G4:.5 G4:.5 G4 G4 E4:.5 F4:.5 G4 E4:.5 D4:.5 C4 C4:2 r:2'), meter: 4, bpm: 72 },
    { kind: 'time', title: 'Ode to Joy, for real', text: 'The dotted rhythm in the last bar of each line is long, then short.', notes: tune(ODE), meter: 4, bpm: 96, pass: 0.65 } ] },
  { id: 'improv1', title: 'Improvise with two notes', about: 'Rhythm first, with a band.', part: 'Improvising', cards: [
    { kind: 'echo', title: 'Copy me', text: 'Listen to a short phrase, then play it back. The staff stays hidden.', bpm: 96, phrases: [tune('G4 G4 r G4'), tune('G4 E4 G4:2'), tune('E4 G4 G4 E4'), tune('G4:.5 G4:.5 E4 G4:2')] },
    { kind: 'jam', title: 'Your turn', text: 'The band plays. Use only G and E. Change when you play, not what you play, and leave some silence.', style: 'swing', form: 'turnaround', key: 10, bpm: 104, scale: [64, 67], names: 'E and G', bars: 16 } ] },
  { id: 'improv2', title: 'The blues scale', about: 'Six notes that always work.', part: 'Improvising', cards: [
    { kind: 'notes', title: 'C blues scale', text: 'C, E♭, F, F♯, G, B♭. Lean on the E♭ and F♯: those are the blue notes.', notes: tune('C4 Eb4 F4 F#4 G4 Bb4 C5 Bb4 G4 F#4 F4 Eb4 C4:2') },
    { kind: 'echo', title: 'Copy the licks', text: 'Three short blues ideas.', bpm: 100, phrases: [tune('G4 F4 Eb4 C4'), tune('C4 Eb4:.5 F4:.5 G4:2'), tune('F#4:.5 G4:.5 Bb4 G4:2')] },
    { kind: 'jam', title: 'Twelve bars', text: 'Your scale fits all three chords. Say something short, wait, then answer yourself.', style: 'blues', form: 'blues', key: 10, bpm: 92, scale: [60, 63, 65, 66, 67, 70, 72, 75], names: 'C blues', bars: 24 } ] },
  { id: 'improv3', title: 'Follow the chords', about: 'Guide tones through a ii–V–I.', part: 'Improvising', cards: [
    { kind: 'talk', title: 'Thirds and sevenths', text: 'Two notes tell you what a chord is: its third and its seventh. In a ii–V–I the seventh of each chord falls a half step into the third of the next.', notes: tune('C5:4 B4:4 B4:4'), labels: false },
    { kind: 'notes', title: 'The guide-tone line', text: 'Dm7, G7, Cmaj7. C falls to B, F falls to E.', notes: tune('F4:2 C5:2 B4:2 F4:2 E4:2 B4:2 C5:4'), meter: 4 },
    { kind: 'jam', title: 'Aim for them', text: 'Land on a lit note when the chord changes. In between, play anything nearby.', style: 'swing', form: 'major251', key: 10, bpm: 112, scale: [], names: 'the chord tones', bars: 24 } ] },
];
