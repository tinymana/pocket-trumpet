# Where the sound comes from

## The trumpet

The voice is built from 140 recordings of one trumpet player in the VSCO 2 Community Edition (public domain, CC0): long notes, notes with vibrato, short notes at three dynamics, straight mute and Harmon mute.

The app does not play those files back. A script measures each one and keeps:

- how loud each of the first 64 harmonics is, at every effort from very soft to very loud
- the first tenth of a second of 67 real note starts, harmonic by harmonic, with the pitch scoop
- ten notes, each soft and loud, with 2.5 seconds of their natural unsteadiness
- the spectrum of the player's breath
- what each mute does to the tone, as a filter

`voice.ts` rebuilds the tone from that, with all harmonics locked to one phase. This is why a note can swell from soft to loud, bend, fall or slur without crossfades, loops or stretched samples, and why the whole trumpet is 273 KB.

On top of that, the engine models the valves (18 ms of travel, the leak in between, half-valve), lip slurs, falls, doits, shakes, flutter and growl.

### What is recorded and what is modelled

| Instrument | Source |
| --- | --- |
| Classic Bb, Straight Mute, Harmon Mute | Measured from recordings of that instrument |
| Bright Lead, Warm Jazz, Dark Orchestral, Piccolo | The same recordings, reshaped |
| Flugelhorn, Cornet | Trumpet recordings blended with French horn recordings |
| Cup Mute, Plunger Mute | Trumpet recordings through filters based on how those mutes behave |

### Limits worth knowing

- One player, one trumpet, one hall. A dedicated studio library would have more character and cleaner attacks.
- Above concert C6 there were no recordings. The tone there is extended from the highest ones.
- Note endings are modelled. The recordings' own endings are mostly hall echo.
- Valve and tongue noise are synthesised.

## Loading other recordings

`tools/soundbank/build_trumpet_bank.py` turns a folder of single-note WAV files into a `.ptbank` file. Load that file in the app under Settings, Sound library, or replace `public/sound/trumpet.ptbank`.

```
pip install numpy scipy soundfile
git clone --depth 1 https://github.com/sgossner/VSCO-2-CE
python3 tools/soundbank/build_trumpet_bank.py VSCO-2-CE public/sound/trumpet.ptbank
```

It expects the VSCO folder and file names, for example `Brass/Trumpet/sus/..._A#3_v3_rr1.wav`. For another library, rename the files to match, or edit `read_all()`. You need dry, single notes with no vibrato for `sus`, at two or more dynamics, about every minor third. Check that the library's licence lets you redistribute sounds derived from it.

### The .ptbank file

`PTBK`, a 32-bit little-endian header length, a JSON header, then signed bytes. The header gives the offset of each table and the decibels per step. `src/audio/bank.ts` is the reference reader.

## The band

| Sound | Source | Licence |
| --- | --- | --- |
| Drums, percussion | Virtuosity Drums, Versilian Studios and Karoryfer Samples | CC0 |
| Brushes | Swirly Drums, Karoryfer Samples | CC0 |
| Upright bass | Meatbass, Karoryfer Samples | CC0 |
| Electric bass | Growlybass, Karoryfer Samples | CC0 |
| Grand piano | Steinway B, Versilian Community Sample Library | CC0 |
| Rhodes | jRhodes3d, Jeffrey Learman | CC BY 4.0 |
| Electric piano | Wurlitzer EP200, Greg Sullivan | CC BY 3.0 |

The last two require credit. The app shows it in Settings, under Credits. Keep it there.

`tools/soundbank/build_band_packs.py` rebuilds the packs in `public/sound/band`.

Music symbols come from Bravura and the typeface is Saira. Both use the SIL Open Font License 1.1.
