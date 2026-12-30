/** The twenty styles: which instruments, how the time feels, and what each player leans on. */
export type Kit = 'sticks' | 'brushes';
export type BassSound = 'upright' | 'electric';
export type KeysSound = 'grand' | 'rhodes' | 'wurli';
export type BassWay = 'walk' | 'two' | 'ballad' | 'bossa' | 'tumbao' | 'groove';
export type CompWay = 'jazz' | 'ballad' | 'bossa' | 'montuno' | 'stabs' | 'soul' | 'gospel' | 'skank' | 'ska' | 'drive' | 'pop' | 'pads' | 'punches' | 'shuffle';

/** Sixteen steps to the bar. Drums: g ghost, x normal, X accent. */
export interface Groove { kick: string; snare?: string; hat?: string; open?: string; ride?: string; bell?: string; rim?: string; foot?: string; perc?: [string, string][] }
/** Bass groove: step, degree, length in steps, strength. */
export type BassNote = [number, 'R' | '8' | '5' | 'l5' | '3' | '7' | '6' | '4' | 'a' | 'x', number, number];

export interface Style {
  id: string; name: string; about: string;
  tempo: number; range: [number, number]; swing: number; unit: 8 | 16;
  kit: Kit; bass: BassSound; keys: KeysSound; form: string; minor: boolean;
  time: 'ride' | 'brush' | 'sweep' | 'shuffle' | 'groove';
  grooves?: Groove[]; bassWay: BassWay; bassGrooves?: BassNote[][]; comp: CompWay;
  /** Milliseconds behind (+) or ahead (-) of the click. */
  lay: { piano: number; bass: number; drums: number; snare: number };
  ghosts: number; lofi?: boolean; energy: number;
}

const tight = { piano: 0, bass: 0, drums: 0, snare: 0 };
const base = { swing: 50, unit: 16 as const, kit: 'sticks' as const, bass: 'electric' as const, keys: 'grand' as const, minor: false, time: 'groove' as const, bassWay: 'groove' as const, lay: tight, ghosts: 0, energy: 0.55 };
const jazz = { ...base, unit: 8 as const, swing: 66, bass: 'upright' as const, time: 'ride' as const, bassWay: 'walk' as const, comp: 'jazz' as const, lay: { piano: 6, bass: -4, drums: -2, snare: 4 } };

export const STYLES: Style[] = [
  { ...jazz, id: 'swing', name: 'Jazz Swing', about: 'Walking bass, ride cymbal, conversational piano.', tempo: 140, range: [90, 240], form: 'jazzblues' },
  { ...jazz, id: 'ballad', name: 'Slow Jazz Ballad', about: 'Brushes and wide-open chords.', tempo: 62, range: [48, 84], swing: 63, kit: 'brushes', time: 'sweep', bassWay: 'ballad', comp: 'ballad', form: 'ballad', energy: 0.32, lay: { piano: 12, bass: 4, drums: 4, snare: 8 } },
  { ...jazz, id: 'bebop', name: 'Bebop', about: 'Fast, angular, sparse comping with bite.', tempo: 220, range: [170, 300], swing: 61, form: 'aaba', energy: 0.7, lay: { piano: 0, bass: -4, drums: -4, snare: 0 } },
  { ...jazz, id: 'cool', name: 'Cool Jazz', about: 'Relaxed and dry, brushes on the snare.', tempo: 120, range: [80, 170], kit: 'brushes', time: 'brush', form: 'modal', minor: true, energy: 0.4 },
  { ...jazz, id: 'blues', name: 'Blues', about: 'A heavy shuffle with a backbeat.', tempo: 96, range: [60, 150], time: 'shuffle', bass: 'electric', bassWay: 'groove', comp: 'shuffle', form: 'blues', energy: 0.6, lay: { piano: 8, bass: 4, drums: 0, snare: 8 },
    bassGrooves: [[[0, 'R', 3, 1], [4, '3', 3, .8], [8, '5', 3, .9], [12, '6', 3, .8]], [[0, 'R', 3, 1], [2, 'x', 1, .3], [4, '3', 3, .8], [8, '5', 3, .9], [10, 'x', 1, .3], [12, '7', 2, .8], [14, '6', 1, .7]], [[0, 'R', 3, 1], [4, '8', 3, .8], [8, '7', 3, .85], [12, '5', 3, .8]]] },
  { ...base, id: 'bossa', name: 'Bossa Nova', about: 'Cross-stick clave and a two-beat bass.', tempo: 132, range: [100, 170], unit: 8, bass: 'upright', bassWay: 'bossa', comp: 'bossa', form: 'bossa', energy: 0.4,
    grooves: [{ kick: 'x.....g.x.....g.', rim: 'x.....x.....x...', hat: 'x.g.x.g.x.g.x.g.', foot: '....x.......x...', perc: [['shaker', 'x.x.x.x.x.x.x.x.']] }, { kick: 'x.....g.x.....g.', rim: '....x.....x.....', hat: 'x.g.x.g.x.g.x.g.', foot: '....x.......x...', perc: [['shaker', 'x.x.x.x.x.x.x.x.']] }] },
  { ...base, id: 'latin', name: 'Latin Jazz', about: 'Tumbao, montuno, congas and bell.', tempo: 176, range: [130, 230], unit: 8, bass: 'upright', bassWay: 'tumbao', comp: 'montuno', form: 'minor251', minor: true, energy: 0.65, lay: { ...tight, bass: -4 },
    grooves: [{ kick: 'g.....x.......g.', rim: 'x.....x.....x...', foot: '....x.......x...', perc: [['cowbell', 'X...x.X.X...x.x.'], ['congamute', 'g.g.x.g.g.g.....'], ['congaopen', '............x.x.']] }, { kick: 'g.....x.......g.', rim: '....x...x.......', foot: '....x.......x...', perc: [['cowbell', 'X.x.X...x.x.X.x.'], ['congamute', 'g.g.x.g.g.g.....'], ['congaopen', '............x.x.'], ['tumba', '......g.........']] }] },
  { ...base, id: 'funk', name: 'Funk', about: 'Sixteenth-note pocket. Everything lands on the one.', tempo: 102, range: [80, 126], swing: 53, keys: 'wurli', comp: 'stabs', form: 'funk', ghosts: 0.45, energy: 0.65, lay: { piano: 0, bass: 2, drums: 0, snare: 5 },
    grooves: [{ kick: 'X..x..x...x..x..', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.x....x..x.....', snare: '....X..g.g..X...', hat: 'xxxxxxxxxxxxx.xx', open: '.............x..' }, { kick: 'X.....x..xx...x.', snare: '....X.......X..g', hat: 'x.xxx.x.x.xxx.x.' }],
    bassGrooves: [[[0, 'R', 3, 1], [3, 'x', 1, .3], [6, '8', 1, .9], [7, '7', 1, .7], [10, 'R', 2, .85], [13, '5', 1, .7], [14, '7', 1, .8]], [[0, 'R', 2, 1], [2, 'R', 1, .6], [5, 'x', 1, .3], [7, '7', 1, .75], [8, '8', 2, .9], [11, 'x', 1, .3], [12, '5', 1, .7], [14, 'a', 2, .8]], [[0, 'R', 4, 1], [6, 'R', 1, .7], [9, '7', 1, .8], [10, '8', 2, .9], [14, '4', 1, .7], [15, 'a', 1, .7]]] },
  { ...base, id: 'soul', name: 'Soul', about: 'Tambourine, warm keys, a singing bass line.', tempo: 104, range: [70, 130], swing: 54, keys: 'wurli', comp: 'soul', form: 'soul', ghosts: 0.2, energy: 0.55, lay: { piano: 4, bass: 4, drums: 0, snare: 8 },
    grooves: [{ kick: 'X.......x.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', perc: [['tamb', '....x.......x...']] }, { kick: 'X.....x.x.x.....', snare: '....X.......X.g.', hat: 'x.x.x.x.x.x.x.x.', perc: [['tamb', '....x.......x...']] }],
    bassGrooves: [[[0, 'R', 3, 1], [3, 'R', 1, .5], [6, '5', 2, .8], [8, '6', 2, .85], [10, '8', 2, .8], [14, 'a', 2, .75]], [[0, 'R', 5, 1], [6, '3', 2, .75], [8, '5', 3, .85], [12, '6', 2, .75], [14, '5', 2, .7]]] },
  { ...base, id: 'rnb', name: 'R&B', about: 'Behind the beat, electric piano up front.', tempo: 78, range: [60, 100], swing: 57, keys: 'rhodes', comp: 'pads', form: 'soul', ghosts: 0.35, energy: 0.5, lay: { piano: 10, bass: 10, drums: 0, snare: 16 },
    grooves: [{ kick: 'X..x......x.....', rim: '....X.......X...', hat: 'x.x.x.xxx.x.x.x.' }, { kick: 'X.....x..xx.....', rim: '....X.......X..g', hat: 'x.x.x.x.x.x.xxx.', open: '..............x.' }],
    bassGrooves: [[[0, 'R', 3, 1], [3, 'R', 3, .7], [10, '5', 2, .8], [12, '7', 2, .7], [14, 'a', 2, .8]], [[0, 'R', 6, 1], [7, '8', 1, .6], [9, '7', 1, .7], [10, '5', 4, .85]]] },
  { ...base, id: 'gospel', name: 'Gospel', about: 'Rolling triplets, walk-ups and big endings.', tempo: 76, range: [56, 120], unit: 8, swing: 66, comp: 'gospel', form: 'gospel', ghosts: 0.2, energy: 0.65, lay: { piano: 4, bass: 4, drums: 0, snare: 8 },
    grooves: [{ kick: 'X.......x.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', perc: [['tamb', 'x.x.X.x.x.x.X.x.']] }, { kick: 'X.....x.x.......', snare: '....X.......X.x.', ride: 'x.x.x.x.x.x.x.x.', perc: [['tamb', 'x.x.X.x.x.x.X.x.']] }],
    bassGrooves: [[[0, 'R', 4, 1], [6, '5', 2, .7], [8, 'R', 4, .9], [12, '3', 2, .8], [14, 'a', 2, .8]], [[0, 'R', 4, 1], [4, '3', 4, .8], [8, '4', 4, .85], [12, '5', 2, .8], [14, 'a', 2, .8]]] },
  { ...base, id: 'reggae', name: 'Reggae', about: 'One drop on the three, deep bass, choppy keys.', tempo: 74, range: [60, 96], unit: 16, swing: 58, keys: 'wurli', comp: 'skank', form: 'minorpop', minor: true, energy: 0.45, lay: { piano: 4, bass: 8, drums: 0, snare: 4 },
    grooves: [{ kick: '........X.......', rim: '........X.......', hat: 'x.g.x.g.x.g.x.g.' }, { kick: '........X.......', rim: '........X......g', hat: 'x.gxx.g.x.gxx.g.', open: '......x.........' }],
    bassGrooves: [[[2, 'R', 2, .9], [4, 'R', 2, .8], [6, '3', 2, .85], [8, '5', 4, 1], [14, 'l5', 2, .8]], [[0, 'R', 3, 1], [4, '5', 2, .85], [6, '3', 2, .8], [8, 'R', 4, .9]], [[0, 'R', 2, 1], [3, 'R', 1, .7], [6, '5', 2, .85], [10, '7', 2, .8], [12, '5', 3, .85]]] },
  { ...base, id: 'ska', name: 'Ska', about: 'Upbeats and a running bass.', tempo: 150, range: [110, 190], unit: 8, swing: 54, comp: 'ska', form: 'pop', energy: 0.7, bassWay: 'walk', lay: tight,
    grooves: [{ kick: 'x...x...x...x...', snare: '....X.......X...', hat: '..x...x...x...x.' }, { kick: 'x...x...x...x...', snare: '....X.......X.x.', open: '..x...x...x...x.' }] },
  { ...base, id: 'rock', name: 'Rock', about: 'Straight eighths and a big snare.', tempo: 122, range: [80, 180], unit: 8, comp: 'drive', form: 'minorpop', minor: true, energy: 0.78,
    grooves: [{ kick: 'X...x.x.X.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.....x.X.x.....', snare: '....X.......X...', open: 'x.x.x.x.x.x.x.x.' }, { kick: 'X.x.....X.x.....', snare: '....X.......X...', ride: 'x.x.x.x.x.x.x.x.' }],
    bassGrooves: [[[0, 'R', 2, 1], [2, 'R', 2, .8], [4, 'R', 2, .9], [6, 'R', 2, .8], [8, 'R', 2, .95], [10, 'R', 2, .8], [12, 'R', 2, .9], [14, 'a', 2, .85]], [[0, 'R', 4, 1], [6, 'R', 2, .8], [8, 'R', 4, .95], [12, '5', 2, .8], [14, '7', 2, .8]]] },
  { ...base, id: 'pop', name: 'Pop', about: 'Clean, open and steady.', tempo: 108, range: [70, 140], unit: 8, comp: 'pop', form: 'pop', energy: 0.55,
    grooves: [{ kick: 'X.....x.x.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X...x...X...x...', snare: '....X.......X...', hat: '..x...x...x...x.', perc: [['shaker', 'xxxxxxxxxxxxxxxx']] }],
    bassGrooves: [[[0, 'R', 5, 1], [6, 'R', 2, .8], [8, 'R', 6, .9], [14, 'a', 2, .75]], [[0, 'R', 7, 1], [8, '5', 4, .8], [12, '8', 4, .8]]] },
  { ...base, id: 'hiphop', name: 'Hip-Hop', about: 'Dusty boom-bap with a deep pocket.', tempo: 88, range: [68, 108], swing: 60, bass: 'upright', keys: 'rhodes', comp: 'pads', form: 'minor251', minor: true, ghosts: 0.25, energy: 0.6, lay: { piano: 8, bass: 10, drums: 0, snare: 10 },
    grooves: [{ kick: 'X.x....x..x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, { kick: 'X......x.xx.....', snare: '....X..g....X...', hat: 'x.x.x.x.x.x.x.x.', open: '......x.........' }],
    bassGrooves: [[[0, 'R', 2, 1], [2, 'R', 3, .8], [7, '5', 1, .7], [10, '8', 3, .85], [14, '7', 2, .7]], [[0, 'R', 5, 1], [9, 'R', 1, .7], [10, '3', 3, .8], [14, 'a', 2, .7]]] },
  { ...base, id: 'lofi', name: 'Lo-Fi', about: 'Soft, warm and a little worn.', tempo: 74, range: [60, 92], swing: 62, bass: 'upright', keys: 'rhodes', comp: 'pads', form: 'major251', ghosts: 0.1, energy: 0.35, lofi: true, lay: { piano: 14, bass: 12, drums: 0, snare: 14 },
    grooves: [{ kick: 'X......x..x.....', rim: '....x.......x...', hat: 'g.x.g.x.g.x.g.x.' }, { kick: 'X.........x..x..', rim: '....x.......x...', hat: 'g.x.g.x.g.xxg.x.' }],
    bassGrooves: [[[0, 'R', 6, 1], [10, '5', 4, .75]], [[0, 'R', 4, 1], [7, '8', 2, .6], [10, '7', 2, .7], [12, '5', 4, .7]]] },
  { ...base, id: 'smooth', name: 'Smooth Jazz', about: 'Polished sixteenths under electric piano.', tempo: 96, range: [76, 116], swing: 54, keys: 'rhodes', comp: 'pads', form: 'soul', ghosts: 0.2, energy: 0.5, lay: { piano: 4, bass: 2, drums: 0, snare: 4 },
    grooves: [{ kick: 'X.....x...x.....', rim: '....X.......X...', hat: 'xgxgxgxgxgxgxgxg', perc: [['shaker', 'x.x.x.x.x.x.x.x.']] }, { kick: 'X..x..x...x.....', snare: '....X.......X...', hat: 'xgxgxgxgxgxgxgxg', open: '..............x.' }],
    bassGrooves: [[[0, 'R', 3, 1], [3, '8', 1, .6], [6, '5', 2, .8], [10, 'R', 3, .85], [14, 'a', 2, .75]], [[0, 'R', 5, 1], [6, '8', 1, .7], [7, '7', 1, .65], [8, '5', 4, .85], [13, '3', 1, .65], [14, 'a', 2, .75]]] },
  { ...jazz, id: 'bigband', name: 'Big Band Style', about: 'Four on the floor, punches and set-ups.', tempo: 152, range: [100, 220], comp: 'punches', form: 'aaba', energy: 0.78, lay: { piano: 0, bass: -2, drums: -2, snare: 0 } },
  { ...base, id: 'fusion', name: 'Jazz Fusion', about: 'Busy drums, wide electric chords.', tempo: 116, range: [90, 160], swing: 51, keys: 'rhodes', comp: 'stabs', form: 'modal', minor: true, ghosts: 0.6, energy: 0.72, lay: tight,
    grooves: [{ kick: 'X..x..x..x..x...', snare: '....X..g.g..X.g.', ride: 'x.xxx.x.x.xxx.x.' }, { kick: 'X.x...x..x....x.', snare: '...gX..g.g.gX..g', hat: 'x.xxx.xxx.xxx.xx', bell: '....x.......x...' }],
    bassGrooves: [[[0, 'R', 2, 1], [3, '8', 1, .7], [4, 'x', 1, .3], [6, '7', 1, .8], [7, '5', 2, .8], [10, 'R', 1, .8], [11, '3', 1, .7], [12, '4', 2, .8], [14, 'a', 2, .8]], [[0, 'R', 3, 1], [5, 'R', 1, .7], [6, '8', 2, .85], [9, '7', 1, .75], [10, '5', 1, .75], [12, 'R', 2, .85], [15, 'a', 1, .75]]] },
];
export const styleById = (id: string) => STYLES.find((s) => s.id === id) ?? STYLES[0];
