"""Builds public/sound/trumpet.ptbank from the CC0 VSCO 2 Community Edition trumpet.

  git clone --depth 1 https://github.com/sgossner/VSCO-2-CE
  python3 tools/soundbank/build_trumpet_bank.py path/to/VSCO-2-CE public/sound/trumpet.ptbank

See docs/SOUND.md for the file layout and for how to feed it other recordings.
"""
import glob
import json
import os
import pickle
import re
import struct
import sys

import numpy as np

from harmonics import analyze, db, estimate_f0, load_mono

K = 64          # harmonics per spectrum
LAYERS = 9      # effort layers, pianissimo to fortissimo
NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
ATK_K, ATK_FRAMES, ATK_HOP = 24, 48, 0.003
SUS_K, SUS_FRAMES, SUS_HOP = 32, 256, 0.010


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


# ---------------------------------------------------------------- recordings

def read_all(root, cache):
    if cache and os.path.exists(cache):
        return pickle.load(open(cache, 'rb'))
    out = []
    jobs = [('Trumpet', a, 2) for a in ('sus', 'susvib', 'stac', 'harmonM-sus', 'straightM-sus')] + [('F Horn', 'sus', 2)]
    for inst, art, octave in jobs:
        for path in sorted(glob.glob(os.path.join(root, 'Brass', inst, art, '*.wav'))):
            m = re.search(r'_([A-G]#?)(\d)_v(\d)_(?:rr)?(\d)', path)
            midi = NOTE[m[1]] + 12 * (int(m[2]) + octave)
            x, sr = load_mono(path)
            f0, est = hz(midi), estimate_f0(x, sr)
            if abs(1200 * np.log2(est / f0)) < 80:
                f0 = est
            r = analyze(x, sr, f0, K, duration=5.0, noise=True)
            row = dict(inst=inst, art=art, midi=midi, v=int(m[3]), rr=int(m[4]), f0=f0, hop=r['hop'],
                       amp=r['amp'].astype('f4'), floor=r['floor'].astype('f4'), inst_hz=r['inst'].astype('f4'),
                       residual=r['residual'].astype('f4'), sr=sr)
            if art == 'stac' or art.startswith('sus'):
                a = analyze(x, sr, f0, ATK_K, duration=0.7, periods=2, min_window=0.004, hop=ATK_HOP)
                row.update(atk_amp=a['amp'].astype('f4'), atk_hz=a['inst'].astype('f4'))
            out.append(row)
        print(inst, art, len(out), flush=True)
    if cache:
        pickle.dump(out, open(cache, 'wb'))
    return out


# ---------------------------------------------------------------- effort tables

def usable(r):
    e = np.sqrt((r['amp'] ** 2).sum(1))
    pk = e.max()
    on = int(np.argmax(e > .5 * pk))
    last = np.where(e > pk * 10 ** (-(12 if r['art'] == 'stac' else 9) / 20))[0][-1]
    start = on + int((.02 if r['art'] == 'stac' else .12) / r['hop'])
    return e, on, np.arange(min(start, last - 1), last)


def brightness(a, f0):
    f = np.arange(1, K + 1) * f0 / 1000
    p = a ** 2
    return 10 * np.log10((p * f * f).sum(-1) / (p.sum(-1) + 1e-20) + 1e-9)


def extend(row, floor):
    """Above the recording's noise floor the spectrum is real; below it, continue the slope."""
    out = row.copy()
    bad = np.where((out < floor + 5) & (np.arange(K) > 5))[0]
    k0 = int(bad[0]) if len(bad) else K
    if k0 < K:
        ks = np.arange(max(2, k0 // 2), k0)
        slope = np.polyfit(np.log2(ks + 1), out[ks], 1)[0] if len(ks) >= 3 else -24
        slope = min(slope, -24) - 6
        base = out[max(0, k0 - 2):k0].mean()
        for k in range(k0, K):
            out[k] = base + slope * np.log2((k + 1) / k0)
    return out


def effort_tables(rows):
    """Sorts every analysed frame of every take by brightness, so the spectrum becomes a
    continuous function of effort instead of a handful of velocity layers."""
    zones = sorted({r['midi'] for r in rows})
    table = np.zeros((len(zones), LAYERS, K))
    spans = {}
    for zi, z in enumerate(zones):
        fr, nf, b, w, per = [], [], [], [], []
        for r in rows:
            if r['midi'] != z:
                continue
            e, _, idx = usable(r)
            a = r['amp'][idx]
            s = e[idx][:, None]
            bb = brightness(a, r['f0'])
            fr.append(db(a / s)); nf.append(db(r['floor'][idx] / s)); b.append(bb); per.append(bb)
            w.append(np.full(len(idx), 1 / np.sqrt(len(idx))))
        lo, hi = min(np.percentile(x, 25) for x in per), max(np.percentile(x, 75) for x in per)
        spans[z] = (lo, hi)
        fr, nf, b, w = np.vstack(fr), np.vstack(nf), np.concatenate(b), np.concatenate(w)
        d = (b - lo) / (hi - lo)
        for l in range(LAYERS):
            g = np.exp(-.5 * ((d - l / (LAYERS - 1)) / .09) ** 2) * w
            g /= g.sum() + 1e-30
            table[zi, l] = extend((g[:, None] * np.maximum(fr, -95)).sum(0), (g[:, None] * np.maximum(nf, -95)).sum(0))
    return np.array(zones), table, spans


def smooth(zones, table):
    """Averages neighbouring pitches and efforts. The hall adds dips at fixed frequencies; a
    harmonic lands on different ones at each pitch, so averaging by harmonic removes them."""
    out = np.zeros_like(table)
    for i, z in enumerate(zones):
        g = np.exp(-.5 * ((zones - z) / 3.2) ** 2)
        g /= g.sum()
        out[i] = np.tensordot(g, table, 1)
    pad = np.concatenate([out[:, :1], out, out[:, -1:]], 1)
    out = .25 * pad[:, :-2] + .5 * pad[:, 1:-1] + .25 * pad[:, 2:]
    # gentle smoothing along harmonics, none on the first three
    p = np.concatenate([out[:, :, :1], out, out[:, :, -1:]], 2)
    s = .2 * p[:, :, :-2] + .6 * p[:, :, 1:-1] + .2 * p[:, :, 2:]
    out[:, :, 3:] = s[:, :, 3:]
    return out


def normalise(table):
    return table - 10 * np.log10((10 ** (table / 10)).sum(-1, keepdims=True))


def at_pitch(zones, table, midi):
    """Reads the table at any pitch; beyond the recorded range it keeps the spectrum fixed in frequency."""
    if midi <= zones[0]:
        return table[0].copy()
    if midi <= zones[-1]:
        i = min(np.searchsorted(zones, midi, 'right') - 1, len(zones) - 2)
        f = (midi - zones[i]) / (zones[i + 1] - zones[i])
        return table[i] * (1 - f) + table[i + 1] * f
    ratio = 2 ** ((midi - zones[-1]) / 12)
    k = np.arange(1, K + 1)
    return np.array([np.interp(np.log2(np.minimum(k * ratio, K)), np.log2(k), row)
                     - 12 * np.log2(np.maximum(k * ratio / K, 1)) for row in table[-1]])


# ---------------------------------------------------------------- mutes, attacks, life, breath

def transfer(zo, open_t, zm, mute_t, spans_m, spans_o):
    """Difference between the muted and the open trumpet as a function of absolute frequency."""
    grid = np.geomspace(150, 16000, 80)
    curves = []
    for side in (0, 1):
        f, g, w = [], [], []
        for zi, z in enumerate(zm):
            ref = at_pitch(zo, open_t, z)
            for l in (range(0, 4) if side == 0 else range(5, 9)):
                k = np.arange(1, K + 1)
                fr = k * hz(z)
                ok = (fr < 15500) & (mute_t[zi, l] > -72)
                f.append(fr[ok]); g.append((mute_t[zi, l] - ref[l])[ok]); w.append(np.ones(ok.sum()))
        f, g, w = np.concatenate(f), np.concatenate(g), np.concatenate(w)
        c = []
        for x in grid:
            q = np.exp(-.5 * (np.log2(f / x) / .11) ** 2) * w + 1e-9 * np.exp(-np.abs(np.log2(f / x)))
            c.append((q * g).sum() / q.sum())
        curves.append(np.clip(c, -45, 30))
    return grid, np.array(curves)


def attacks(rows, zo, table):
    out = []
    for r in rows:
        if r['inst'] != 'Trumpet' or r['art'] not in ('stac', 'sus', 'susvib'):
            continue
        a = r['atk_amp']
        e = np.sqrt((a ** 2).sum(1))
        win = int(.4 / ATK_HOP)
        pk = np.percentile(e[:win], 90)
        on = max(0, int(np.argmax(e > pk * .02)) - 1)
        t70 = (int(np.argmax(e > pk * .7)) - on) * ATK_HOP
        cents = 1200 * np.log2(np.maximum(r['atk_hz'], 1) / r['f0'])
        settle = slice(on + int(.09 / ATK_HOP), on + int(.15 / ATK_HOP))
        if t70 > .06 or len(a) < on + ATK_FRAMES or np.abs(cents[on + 5:on + 45]).max() > 70:
            continue
        ref = np.sqrt((a[settle] ** 2).mean(0))
        gain = db(a[on:on + ATK_FRAMES]) - db(ref)
        # same peak level for every take, so fast tonguing stays even
        level = 10 * np.log10((ref ** 2 * 10 ** (gain / 10)).sum(1) / (ref ** 2).sum())
        gain = np.clip(gain - max(0, level.max() - 1.5) + max(0, -level.max()), -60, 10)
        # settle to unity by the last frame so the attack hands over to the sustain without a step
        fade = np.clip((np.arange(ATK_FRAMES) - ATK_FRAMES * .55) / (ATK_FRAMES * .45), 0, 1)[:, None]
        gain = gain * (1 - fade ** 2)
        c = cents[on:on + ATK_FRAMES] - np.median(cents[settle])
        c = np.clip(c * np.clip((e[on:on + ATK_FRAMES] / pk) * 3, 0, 1) * (1 - fade[:, 0]), -60, 60)
        b = brightness(np.pad(ref, (0, K - ATK_K)), r['f0'])
        out.append(dict(midi=r['midi'], b=float(b), art=r['art'], v=r['v'], rr=r['rr'], gain=gain, cents=c, t70=t70))
    return out


def steady(rows):
    out = []
    for r in rows:
        if r['inst'] != 'Trumpet' or r['art'] != 'sus':
            continue
        step = int(round(SUS_HOP / r['hop']))
        a = db(r['amp'][::step, :SUS_K])
        c = 1200 * np.log2(np.maximum(r['inst_hz'][::step], 1) / r['f0'])
        s0, need = 45, SUS_FRAMES + 32
        if len(a) < s0 + need:
            s0 = len(a) - need
        a, c = a[s0:s0 + need], c[s0:s0 + need]
        t = np.arange(need)
        # remove the slow trend (the player running out of air), keep the flutter
        a = np.array([y - np.polyval(np.polyfit(t, y, 5), t) for y in a.T]).T
        c = c - np.polyval(np.polyfit(t, c, 5), t)
        x = np.linspace(0, 1, 32)[:, None]
        loop_a, loop_c = a[:SUS_FRAMES].copy(), c[:SUS_FRAMES].copy()
        loop_a[:32] = a[:32] * x + a[SUS_FRAMES:] * (1 - x)
        loop_c[:32] = c[:32] * x[:, 0] + c[SUS_FRAMES:] * (1 - x[:, 0])
        out.append(dict(midi=r['midi'], loud=int(r['v'] == 3), amp=np.clip(loop_a, -12, 9), cents=np.clip(loop_c, -15, 15)))
    return out


def breath(rows):
    """Average spectrum of what is not harmonic, in third-octave bands, relative to the tone."""
    centres = 1000 * 2.0 ** (np.arange(-8, 13) / 3)
    curves = []
    for v in (1, 3):
        acc = []
        for r in rows:
            if r['inst'] != 'Trumpet' or r['art'] != 'sus' or r['v'] != v:
                continue
            n = r['residual'][int(.5 * r['sr']):int(2.5 * r['sr'])]
            i = slice(int(.5 / r['hop']), int(2.5 / r['hop']))
            tone = np.sqrt((r['amp'][i] ** 2).sum(1).mean() / 2)
            S = np.abs(np.fft.rfft(n * np.hanning(len(n)))) ** 2 / len(n) ** 2 * 2 / .375
            f = np.fft.rfftfreq(len(n), 1 / r['sr'])
            acc.append([10 * np.log10(S[(f > c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))].sum() + 1e-20) - db(tone) for c in centres])
        curves.append(np.median(acc, 0))
    return centres, np.array(curves)


def minimum_phase(table_row, f0=233.0):
    """Phases for the harmonics: the ones a real resonator with this spectrum would have.
    That gives the pressure pulse per cycle that a brass instrument shows. A little extra
    dispersion then brings the peak-to-average ratio down to what the recordings measure
    (7 to 13 dB), which also buys loudness on a phone speaker."""
    n = 8192
    f = np.arange(n // 2 + 1) / n * 48000
    mag = np.interp(np.log2(np.maximum(f, f0 / 2)), np.log2(np.arange(1, K + 1) * f0), table_row)
    log = np.log(10) / 20 * mag
    cep = np.fft.irfft(log)
    cep[1:n // 2] *= 2
    cep[n // 2 + 1:] = 0
    ph = np.fft.rfft(cep).imag
    k = np.arange(1, K + 1)
    return np.interp(k * f0, f, ph) - .16 * (k - 1) ** 2 / (1 + .03 * k)


# ---------------------------------------------------------------- write

def main():
    root, dest = sys.argv[1], sys.argv[2]
    rows = read_all(root, sys.argv[3] if len(sys.argv) > 3 else None)
    blob = bytearray()

    def put(a, scale):
        off = len(blob)
        blob.extend(np.clip(np.round(np.asarray(a) / scale), -127, 127).astype('i1').tobytes())
        return off

    openings = [r for r in rows if r['inst'] == 'Trumpet' and r['art'] in ('sus', 'susvib', 'stac')]
    zo, to, spans = effort_tables(openings)
    to = normalise(smooth(zo, to))
    zh, th, _ = effort_tables([r for r in rows if r['inst'] == 'F Horn'])
    th = normalise(smooth(zh, th))

    zones = [int(z) for z in zo] + [89, 94]
    full = normalise(np.array([at_pitch(zo, to, z) for z in zones]))
    horn = normalise(np.array([at_pitch(zh, th, z) for z in zones]))

    curves = {}
    for name, art in (('harmon', 'harmonM-sus'), ('straight', 'straightM-sus')):
        zm, tm, _ = effort_tables([r for r in rows if r['art'] == art])
        grid, c = transfer(zo, to, zm, normalise(tm), None, None)
        curves[name] = [[round(float(v), 1) for v in row] for row in c]

    lo = {z: spans[z][0] for z in spans}
    hi = {z: spans[z][1] for z in spans}
    atk = attacks(rows, zo, to)
    atk_meta = []
    for a in atk:
        d = float(np.clip((a['b'] - lo[a['midi']]) / (hi[a['midi']] - lo[a['midi']]), 0, 1)) if a['midi'] in lo else .5
        atk_meta.append(dict(midi=a['midi'], effort=round(d, 2), t70=round(a['t70'], 3), gain=put(a['gain'], .5), cents=put(a['cents'], .5)))
    sus_meta = [dict(midi=s['midi'], loud=s['loud'], amp=put(s['amp'], .125), cents=put(s['cents'], .125)) for s in steady(rows)]
    centres, noise = breath(rows)

    head = dict(
        format='ptbank', version=1, name='VSCO 2 CE Trumpet',
        source='https://github.com/sgossner/VSCO-2-CE', license='CC0-1.0',
        recordings=len(openings) + sum(r['art'] in ('harmonM-sus', 'straightM-sus') for r in rows),
        harmonics=K, layers=LAYERS, zones=zones, tableScale=.75,
        tables=dict(trumpet=put(full, .75), horn=put(horn, .75)),
        phase=[round(float(v), 3) for v in minimum_phase(full[4][5])],
        muteGrid=[round(float(v), 1) for v in grid], mutes=curves,
        attack=dict(harmonics=ATK_K, frames=ATK_FRAMES, hop=ATK_HOP, scale=.5, takes=atk_meta),
        steady=dict(harmonics=SUS_K, frames=SUS_FRAMES, hop=SUS_HOP, scale=.125, takes=sus_meta),
        breath=dict(centres=[round(float(c), 1) for c in centres], soft=[round(float(v), 1) for v in noise[0]],
                    loud=[round(float(v), 1) for v in noise[1]]),
    )
    j = json.dumps(head, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, 'wb') as f:
        f.write(b'PTBK' + struct.pack('<I', len(j)) + j + bytes(blob))
    print('wrote', dest, os.path.getsize(dest), 'bytes;', len(atk_meta), 'attacks,', len(sus_meta), 'sustains')
    print('attack zones', sorted({(a['midi']) for a in atk_meta}), 't70 median', np.median([a['t70'] for a in atk_meta]))
    print('breath soft', head['breath']['soft']); print('breath loud', head['breath']['loud'])
    print('harmon', curves['harmon'][1][::4]); print('straight', curves['straight'][1][::4])


if __name__ == '__main__':
    main()
