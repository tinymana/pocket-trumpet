# Pocket Trumpet

A playable trumpet for your phone. Hold it like the horn: lip bar under your left thumb, three valves under your right hand, and a tuning slide at the far end. There are lessons, a backing band that improvises with you, practice tools and a recording studio.

It is a web app (React, TypeScript, Vite, AudioWorklet) that installs to the home screen and works offline.

```
npm install
npm run dev      # open the address it prints on your phone
npm test         # valve model, sound engine, band, lessons, file formats
npm run build    # writes dist/
```

Phones only allow audio worklets, the microphone and installing over HTTPS or localhost. To try a local build on a phone, use a tunnel or a deployed copy.

## Putting it online

Every push to `main` runs the tests and builds. To publish, open the repository's Settings, then Pages, and set Source to **GitHub Actions**. The next push goes live.

## Playing

| Control | What it does |
| --- | --- |
| Lip bar, hold | Air. Lift and touch again, or tap a second finger, to tongue |
| Lip bar, along | Register: each lane is a harmonic |
| Lip bar, toward the valves | Volume and brightness |
| Lip bar, wiggle | Vibrato, at the speed and width of your finger |
| Lip bar, flick off | Down for a fall, up for a doit (Mid and Pro) |
| Valves | Real B♭ trumpet fingering |
| Slide | Bends the note, clicks at each half step, springs back |

### On a computer keyboard, with both hands

| Hand | Keys | What they do |
| --- | --- | --- |
| Left | `A S D F G`, then `W` | Lips and air: hold to blow, low to high. Overlap two to slur. `E R T 5` carry on upward in the higher registers |
| Right | `J K L` | Valves 1, 2, 3 |
| Right little finger | `;` | Vibrato |
| | `/` and `P` | Slide: bend down, bend up. Springs back |
| | `'` and `[` | Fall, doit |
| Thumbs | `Space`, `C` | Tongue, softer |
| Either | `Shift` | Louder |
| | `V B N`, `X`, `M` | Shake, flutter, growl, half valve (Mid and Pro), wah (plunger trumpet) |
| | Up, Down, `Enter` | Usual loudness, start or stop the band |

The keys are printed on the instrument when a keyboard is present, and the keyboard button on the playing screen shows the whole map. Left-handed mode swaps the hands. The code is in `src/input/keys.ts`; keys are matched by position, so the hands stay put on any language layout.

## How it is put together

| Folder | Holds |
| --- | --- |
| `src/trumpet` | The valve and harmonic model, instruments, and the player that joins fingers to sound |
| `src/audio` | Sound engine. `voice.ts` and `dsp.ts` have no browser code, so they can be ported or tested anywhere |
| `src/band` | Pianist, bassist, drummer, the clock they share, and the 20 styles |
| `src/input` | Finger vibrato, haptics, microphone breath, MIDI, tilt |
| `src/learn`, `src/studio` | Lessons and drills; recorder, storage, WAV and MIDI writers |
| `src/screens`, `src/ui` | React screens and the painted instrument |
| `tools/soundbank` | Scripts that build every sound file from open recordings |

React never touches the audio path. A finger move goes straight to `player.ts`, then to the audio thread.

For a native version, keep `src/trumpet`, `src/audio/voice.ts`, `src/audio/dsp.ts` and `src/band`. Replace `src/audio/engine.ts`. `src/input/haptics.ts` already uses the phone's haptic engine when it finds the Capacitor Haptics plugin.

See [docs/SOUND.md](docs/SOUND.md) for what the sound is made of, what is recorded and what is modelled, and how to load other recordings.
