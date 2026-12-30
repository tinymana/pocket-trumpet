import { degreesToBars, type Bar } from '../music/chords';

export interface Progression { id: string; name: string; about: string; minor: boolean; text: string }

/** Common practice forms, written as scale degrees so they work in every key. */
export const PROGRESSIONS: Progression[] = [
  { id: 'blues', name: '12-bar blues', about: 'Three chords, twelve bars. Where most improvising starts.', minor: false, text: 'I7|IV7|I7|I7|IV7|IV7|I7|I7|V7|IV7|I7|V7' },
  { id: 'jazzblues', name: 'Jazz blues', about: 'The blues with two-five movement and a turnaround.', minor: false, text: 'I7|IV7|I7|Vm7 I7|IV7|#IVdim7|I7|IIIm7 VI7b9|IIm7|V7|I7 VI7b9|IIm7 V7' },
  { id: 'minorblues', name: 'Minor blues', about: 'Darker twelve bars, with the flat-six turnaround.', minor: true, text: 'Im7|IVm7|Im7|Im7|IVm7|IVm7|Im7|Im7|bVI7|V7alt|Im7|IIm7b5 V7alt' },
  { id: 'major251', name: 'Major ii–V–I', about: 'The most used cadence in jazz, two bars home.', minor: false, text: 'IIm7|V7|Imaj7|%' },
  { id: 'minor251', name: 'Minor ii–V–i', about: 'The same cadence resolving to minor.', minor: true, text: 'IIm7b5|V7alt|Im6|%' },
  { id: 'turnaround', name: 'Turnaround', about: 'I–vi–ii–V, round and round.', minor: false, text: 'Imaj7 VI7b9|IIm7 V7' },
  { id: 'aaba', name: '32-bar AABA', about: 'Fast-moving A sections and a bridge that walks the dominants.', minor: false,
    text: 'I6 VI7b9|IIm7 V7|IIIm7 VI7b9|IIm7 V7|I7|IV7 #IVdim7|I6 VI7b9|IIm7 V7|I6 VI7b9|IIm7 V7|IIIm7 VI7b9|IIm7 V7|I7|IV7 #IVdim7|IIm7 V7|I6|III7|%|VI7|%|II7|%|V7|%|I6 VI7b9|IIm7 V7|IIIm7 VI7b9|IIm7 V7|I7|IV7 #IVdim7|IIm7 V7|I6' },
  { id: 'fifths', name: 'Circle of fifths', about: 'ii–V–I falling through six keys.', minor: false, text: 'IIm7 V7|Imaj7|Im7 IV7|bVIImaj7|bVIIm7 bIII7|bVImaj7|bVIm7 bII7|bVmaj7|IIIm7 VI7|IImaj7|IIm7 V7|Imaj7' },
  { id: 'modal', name: 'Modal vamp', about: 'One minor mode, then up a half step. Space to breathe.', minor: true, text: 'Im7|%|%|%|%|%|%|%|bIIm7|%|%|%|Im7|%|%|%' },
  { id: 'bossa', name: 'Bossa sixteen', about: 'Gentle chromatic movement in major.', minor: false, text: 'Imaj7|%|II7#11|%|IIm7|V7|Imaj7|bII7#11|Imaj7|%|II7#11|%|IIm7|V7|Imaj7|IIm7 V7' },
  { id: 'ballad', name: 'Ballad sixteen', about: 'Slow harmony with room for long tones.', minor: false, text: 'Imaj7|VI7b9|IIm7|V7|IIIm7b5 VI7b9|IIm7|IVm6|Imaj7 V7sus|Imaj7|VI7b9|IIm7|V7|IVmaj7|IVm6|IIIm7 VI7b9|IIm7 V7' },
  { id: 'pop', name: 'Four-chord pop', about: 'I–V–vi–IV.', minor: false, text: 'I|V|VIm|IV' },
  { id: 'minorpop', name: 'Minor loop', about: 'i–VI–III–VII.', minor: true, text: 'Im|bVI|bIII|bVII' },
  { id: 'soul', name: 'Soul changes', about: 'Warm major sevenths climbing home.', minor: false, text: 'Imaj7|IIIm7|IVmaj7|IIm7 V7sus' },
  { id: 'gospel', name: 'Gospel walk-up', about: 'The IV, the sharp-four and the big five.', minor: false, text: 'I|I7|IV7|#IVdim7|I|VI7|II7|V7sus' },
  { id: 'funk', name: 'One-chord funk', about: 'Stay on one dominant chord and make it move.', minor: false, text: 'I9|%|%|%|I9|%|IV9|%' },
];

export function progressionBars(p: Progression, key: number): Bar[] { return degreesToBars(p.text, key); }
