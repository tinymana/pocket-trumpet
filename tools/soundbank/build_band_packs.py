"""Builds the backing band sound packs in public/sound/band/ from openly licensed libraries.

  python3 tools/soundbank/build_band_packs.py <folder with the cloned libraries> public/sound/band

Expected folders, each a clone of the repository named in docs/SOUND.md:
  virt (Virtuosity Drums)  swirly (Swirly Drums)  meat (Meatbass)  growly (Growlybass)
  vcsl (Versilian Community Sample Library)  rhodes (jRhodes3d)  eps (Greg Sullivan E-Pianos)

A .ptpack is: "PTPK", uint32 header length, JSON header, MP3 files back to back.
"""
import glob
import json
import os
import re
import struct
import subprocess
import sys

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

NOTE = {'c': 0, 'db': 1, 'c#': 1, 'd': 2, 'eb': 3, 'd#': 3, 'e': 4, 'f': 5, 'gb': 6, 'f#': 6, 'g': 7, 'ab': 8, 'g#': 8, 'a': 9, 'bb': 10, 'a#': 10, 'b': 11}
SRC, OUT = sys.argv[1], sys.argv[2]


def read(path, stereo):
    x, sr = sf.read(path, always_2d=True)
    if not stereo:
        x = x.mean(1, keepdims=True)
    elif x.shape[1] == 1:
        x = np.repeat(x, 2, 1)
    if sr != 44100:
        x = resample_poly(x, 147, 160, axis=0) if sr == 48000 else x
    return x


def encode(x, rate, stereo):
    raw = np.clip(x, -1, 1).astype('<f4').tobytes()
    ch = '2' if stereo else '1'
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', '44100', '-ac', ch, '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate,
                           '-joint_stereo', '1', '-f', 'mp3', '-'], input=raw, stdout=subprocess.PIPE, check=True).stdout


class Pack:
    def __init__(self, name, credit, stereo, rate):
        self.name, self.credit, self.stereo, self.rate, self.items, self.blob = name, credit, stereo, rate, [], bytearray()

    def add(self, x, length, **meta):
        if x is None:
            raise SystemExit(f'missing recording for {self.name} {meta}')
        env = np.abs(x).max(1)
        pk = env.max()
        on = max(0, int(np.argmax(env > pk * .05)) - 88)  # 2 ms of lead-in
        x = x[on:on + int(length * 44100)].copy()
        fade = min(len(x) // 3, int(.35 * 44100))
        x[-fade:] *= (np.linspace(1, 0, fade) ** 1.5)[:, None]
        x[:44] *= np.linspace(0, 1, 44)[:, None]
        # equal energy over the first quarter second; the app applies velocity itself
        rms = np.sqrt((x[:11025] ** 2).mean())
        g = min(.14 / rms, .92 / np.abs(x).max())
        data = encode(x * g, self.rate, self.stereo)
        hit = np.argmax(np.abs(x).max(1) > np.abs(x).max() * .05) / 44100
        self.items.append(dict(meta, at=len(self.blob), n=len(data), on=round(float(hit), 5), rms=round(float(rms * g), 4)))
        self.blob += data

    def write(self):
        h = json.dumps(dict(format='ptpack', version=1, name=self.name, credit=self.credit, items=self.items), separators=(',', ':')).encode()
        h += b' ' * (-len(h) % 4)
        path = os.path.join(OUT, self.name + '.ptpack')
        with open(path, 'wb') as f:
            f.write(b'PTPK' + struct.pack('<I', len(h)) + h + bytes(self.blob))
        print(f'{path}: {len(self.items)} samples, {os.path.getsize(path) / 1e6:.2f} MB', flush=True)


def kit_mix(rel):
    """One balanced stereo picture from the six microphone positions, like a front-of-house mix."""
    mix = None
    for mic, g in (('oh', .75), ('mid', .55), ('kickmic', .5), ('snaremic', .42), ('room', .22)):
        p = glob.glob(f'{SRC}/virt/Samples/{mic}/{rel[0]}/{mic}_{rel[1]}.flac')
        if not p:
            continue
        x = read(p[0], True) * g
        mix = x if mix is None else mix[:min(len(mix), len(x))] + x[:min(len(mix), len(x))]
    return mix


VIRT = dict(text='Virtuosity Drums, Versilian Studios and Karoryfer Samples', license='CC0', url='https://github.com/sfzinstruments/virtuosity_drums')


def takes(p, name, folder, stem, layers, length):
    """Articulations recorded as one long crescendo of single hits; neighbours serve as alternates."""
    for li, vls in enumerate(layers):
        for vl in vls:
            p.add(kit_mix((folder, f'{stem}_vl{vl}')), length, k=name, v=round((li + 1) / len(layers), 2))


def sticks():
    p = Pack('sticks', [VIRT], True, '112k')

    def group(name, folder, stem, layers, rrs, length):
        for li, vl in enumerate(layers):
            for rr in rrs:
                rel = f'{stem}_vl{vl}_rr{rr}' if rr else f'{stem}_vl{vl}'
                x = kit_mix((folder, rel))
                if x is not None:
                    p.add(x, length, k=name, v=round((li + 1) / len(layers), 2))
    group('kick', 'kick', 'kick_snoff', [1, 2, 3, 4], [1, 2], .7)
    takes(p, 'snare', 'snare', 'snare_center', [(2, 3, 4), (9, 10, 11), (17, 18, 19), (25, 26, 27), (34, 35)], .7)
    takes(p, 'rim', 'snare', 'snare_crossstick', [(4, 5, 6), (12, 13, 14)], .35)
    takes(p, 'rimshot', 'snare', 'snare_rimshot', [(5, 6), (10, 11)], .7)
    takes(p, 'buzz', 'snare', 'snare_buzz', [(3, 4), (9, 10)], .8)
    group('hat', 'hh', 'hh_closed', [1, 2, 3, 4], [1, 2, 3], .3)
    group('halfhat', 'hh', 'hh_half', [2, 4], [1, 2], .8)
    group('openhat', 'hh', 'hh_open', [2, 3, 4], [1, 2], 1.1)
    group('foot', 'hh', 'hh_pedal', [1, 2, 3], [1, 2], .35)
    group('ride', 'ride', 'ride_ride', [1, 2, 3], [1, 2, 3, 4], 2.4)
    group('bell', 'ride', 'ride_bell', [1, 2, 3], [1, 2], 1.8)
    group('crash', 'crash', 'crash_crash', [2, 4], [1, 2], 3.2)
    takes(p, 'htom', 'htom', 'htom_center', [(4, 5), (9, 10), (14, 15)], 1.0)
    takes(p, 'ltom', 'ltom', 'ltom_center', [(4, 5), (9, 10), (14, 15)], 1.3)
    p.write()


def brushes():
    p = Pack('brushes', [dict(text='Swirly Drums, Karoryfer Samples', license='CC0', url='https://github.com/sfzinstruments/karoryfer.swirly-drums'), VIRT], True, '96k')
    S = SRC + '/swirly/Samples/'

    def group(name, pat, layers, rrs, length):
        for li, vl in enumerate(layers):
            for rr in rrs:
                f = glob.glob(S + pat.format(vl=vl, rr=rr))
                if f:
                    p.add(read(f[0], True), length, k=name, v=round((li + 1) / len(layers), 2))
    group('snare', 'snare_main/snare_hit_vl{vl}_rr{rr}_top.wav', [2, 5, 8, 12], [1, 2, 3], .5)
    group('stir', 'snare_stir/stir_dl{vl}_rr{rr}.wav', [1, 2, 3], [1, 2, 3], 1.6)
    group('ride', 'ride/ride_vl{vl}_rr{rr}.wav', [3, 7, 11], [1, 2, 3], 2.2)
    group('hat', 'hat_closed/*_vl{vl}_rr{rr}.wav', [2, 5, 9], [1, 2], .3)
    group('foot', 'hat_foot/*_vl{vl}_rr{rr}.wav', [2, 5, 8], [1, 2], .35)
    group('openhat', 'hat_open/*_vl{vl}_rr{rr}.wav', [3, 8], [1, 2], 1.1)
    group('crash', 'crash/*_vl{vl}_rr{rr}.wav', [3, 8], [1, 2], 3)
    group('htom', 'tom_mhi/*_vl{vl}_rr{rr}.wav', [3, 7], [1, 2], 1.0)
    group('ltom', 'tom_floor/*_vl{vl}_rr{rr}.wav', [3, 8], [1, 2], 1.2)
    for li, vl in enumerate([1, 2, 3]):
        for rr in (1, 2):
            p.add(kit_mix(('kick', f'kick_snoff_vl{vl}_rr{rr}')), .7, k='kick', v=round((li + 1) / 3, 2))
    takes(p, 'rim', 'snare', 'snare_crossstick', [(3, 4, 5), (10, 11)], .35)
    p.write()


def percussion():
    p = Pack('percussion', [VIRT], False, '80k')
    P = SRC + '/virt/Samples/perc/mid/'
    for name, stem, layers, length in [
        ('congaopen', '*Conga_22_HitN_', ['1_50', '51_100', '101_127'], .9), ('congamute', '*Conga_17_HitHM1_', ['1_70', '71_127'], .4),
        ('tumba', '*Tumba_24_HitN_', ['41_70', '101_127'], .9), ('bongohi', '*BongoH_Hit1_', ['v1', 'v2', 'v3'], .5), ('bongolo', '*BongoL_Hit1_', ['v1', 'v2', 'v3'], .6),
        ('cowbell', '*Cowbell1_Normal_', ['v1', 'v2'], .5), ('claves', '*Claves1_Hit_', ['v1', 'v2'], .4), ('cabasa', '*Cabasa1_Rub_', ['v1', 'v2'], .35),
        ('shaker', '*LShaker_Shake1', ['D', 'U'], .3), ('tamb', '*Tamb1_Shake', [''], .4), ('guiro', '*Guiro_Fast', [''], .4), ('agogo', '*Agogo_High_', ['v2'], .7), ('agogolo', '*Agogo_Low_', ['v2'], .7),
    ]:
        for li, l in enumerate(layers):
            for f in sorted(glob.glob(P + '**/' + stem + l + '*', recursive=True))[:3]:
                p.add(read(f, False), length, k=name, v=round((li + 1) / len(layers), 2))
    p.write()


def pitched(name, credit, files, length, stereo, rate):
    p = Pack(name, credit, stereo, rate)
    for path, midi, v in files:
        p.add(read(path, stereo), length(midi), k='note', m=midi, v=v)
    p.write()


def upright():
    out = []
    for f in sorted(glob.glob(f'{SRC}/meat/Samples/pizz/*_vl[23]_rr[12].wav')):
        m = re.match(r'([a-g]b?)(\d)_vl(\d)_rr(\d)', os.path.basename(f))
        midi = NOTE[m[1]] + 12 * (int(m[2]) + 1)
        if 24 <= midi <= 60:
            # the lowest string was recorded 43 cents flat
            out.append((f, 23.57 if midi == 24 else midi, .55 if m[3] == '2' else 1))
    pitched('upright', [dict(text='Meatbass, Karoryfer Samples', license='CC0', url='https://github.com/sfzinstruments/karoryfer.meatbass')], out, lambda m: 2.2, False, '64k')


def electric():
    out = []
    for f in sorted(glob.glob(f'{SRC}/growly/sustain/*_*_rr[12].wav')):
        m = re.match(r'([a-g]b?)(\d)_(p|f|ff)_rr(\d)', os.path.basename(f))
        midi = NOTE[m[1]] + 12 * (int(m[2]))
        if m[3] != 'ff' and 24 <= midi <= 60:
            out.append((f, midi, .55 if m[3] == 'p' else 1))
    pitched('electric', [dict(text='Growlybass, Karoryfer Samples', license='CC0', url='https://github.com/sfzinstruments/karoryfer.growlybass')], out, lambda m: 2.2, False, '64k')


def grand():
    out = []
    for f in sorted(glob.glob(f'{SRC}/vcsl/Chordophones/Zithers/Grand Piano, Steinway B/Sus/*_Close_*_rr1.wav')):
        m = re.search(r'_Close_([A-G]#?)(\d)_vl(\d)', f)
        midi = NOTE[m[1].lower()] + 12 * (int(m[2]) + 1)
        if m[1] in ('C', 'E', 'G#') and 36 <= midi <= 92 and m[3] in '24':
            out.append((f, midi, .5 if m[3] == '2' else 1))
    pitched('grand', [dict(text='Steinway B from the Versilian Community Sample Library', license='CC0', url='https://github.com/sgossner/VCSL')], out, lambda m: 3.4 if m < 72 else 2.4, True, '96k')


def rhodes():
    out = []
    for f in sorted(glob.glob(f'{SRC}/rhodes/jRhodes3d-mono/*.flac')):
        m = re.match(r'A_0?(\d+)__\w+_(\d)', os.path.basename(f))
        if 35 <= int(m[1]) <= 91:
            out.append((f, int(m[1]), {'1': .35, '3': .7, '5': 1}[m[2]]))
    pitched('rhodes', [dict(text='jRhodes3d by Jeffrey Learman', license='CC BY 4.0', url='https://github.com/sfzinstruments/jlearman.jRhodes3d')], out, lambda m: 3, False, '80k')


def wurli():
    out = []
    for f in sorted(glob.glob(f'{SRC}/eps/Wurlitzer EP200/Samples/*.flac')):
        m = re.match(r'([a-g]b?)(\d)(pp|mp|f|ff)\.', os.path.basename(f))
        midi = NOTE[m[1]] + 12 * (int(m[2]) + 1)
        if m[3] in ('mp', 'ff') and 33 <= midi <= 92:
            out.append((f, midi, .55 if m[3] == 'mp' else 1))
    pitched('wurli', [dict(text="Wurlitzer EP200 from Greg Sullivan's E-Pianos", license='CC BY 3.0', url='https://github.com/sfzinstruments/GregSullivan.E-Pianos')], out, lambda m: 2.8, False, '80k')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for fn in [globals()[n] for n in (sys.argv[3:] or ['sticks', 'brushes', 'percussion', 'upright', 'electric', 'grand', 'rhodes', 'wurli'])]:
        fn()
