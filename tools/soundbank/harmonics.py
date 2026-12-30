"""Pitch-synchronous harmonic analysis of single-note brass recordings.

Every recording is reduced to what the synthesis engine needs: how loud each
harmonic is over time, how the pitch moves, and what is left over (breath and
room noise). No audio is looped or time-stretched, which is why the app can bend,
fall and slur freely while still sounding like the recorded player.
"""
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, sosfiltfilt


def db(a):
    return 20 * np.log10(np.maximum(a, 1e-9))


def load_mono(path):
    """Loads one channel (the louder one). Summing a spaced pair would comb-filter it."""
    x, sr = sf.read(path)
    if x.ndim > 1:
        x = x[:, int(np.argmax((x ** 2).mean(0)))]
    sos = butter(2, 70 / (sr / 2), "high", output="sos")
    return sosfiltfilt(sos, x), sr


def estimate_f0(x, sr, lo=60, hi=1500):
    n = int(sr * 0.2)
    m = min(len(x) // 3, max(0, len(x) - n))
    s = x[m:m + n]
    s = s * np.hanning(len(s))
    ac = np.fft.irfft(np.abs(np.fft.rfft(s, 1 << 18)) ** 2)
    a, b = int(sr / hi), int(sr / lo)
    w = ac[a:b] / ac[0]
    peaks = [i for i in range(1, len(w) - 1) if w[i] > w[i - 1] and w[i] >= w[i + 1] and w[i] > 0.85 * w.max()]
    i = peaks[0] + a
    d = 0.5 * (ac[i - 1] - ac[i + 1]) / (ac[i - 1] - 2 * ac[i] + ac[i + 1])
    return sr / (i + d)


def analyze(x, sr, f0, harmonics=64, hop=0.005, periods=4, min_window=0.010, duration=None, noise=False):
    """Demodulates each harmonic against a tracked phase. Returns amplitudes, f0 track and residual."""
    if duration:
        x = x[:int(duration * sr)]
    n = len(x)
    t = np.arange(n) / sr
    width = max(int(min_window * sr), int(round(periods * sr / f0)))
    w = np.hanning(width + 2)[1:-1]
    w /= w.sum()

    def demod(phase, k):
        return 2 * fftconvolve(x * np.exp(-1j * k * phase), w, mode="same")

    phase = 2 * np.pi * f0 * t
    for _ in range(2):  # refine the pitch track from the first four harmonics
        num, den = np.zeros(n), np.full(n, 1e-12)
        for k in range(1, 5):
            if k * f0 > sr / 2.2:
                break
            y = demod(phase, k)
            d = np.angle(y[1:] * np.conj(y[:-1])) * sr / (2 * np.pi) / k
            d = np.append(d, d[-1])
            a = np.abs(y) ** 2 * k
            num += a * d
            den += a
        dev = np.clip(num / den, -f0 * .06, f0 * .06)
        sm = np.hanning(int(0.03 * sr))
        sm /= sm.sum()
        dev = fftconvolve(dev * den, sm, "same") / (fftconvolve(den, sm, "same") + 1e-12)
        inst = np.gradient(phase) * sr / (2 * np.pi) + dev
        phase = 2 * np.pi * np.cumsum(inst) / sr

    step = int(hop * sr)
    idx = np.arange(0, n, step)
    kmax = min(harmonics, int((sr / 2 - 300) / f0))
    amp = np.zeros((len(idx), harmonics))
    floor = np.zeros((len(idx), harmonics))
    tonal = np.zeros(n)
    for k in range(1, kmax + 1):
        y = demod(phase, k)
        amp[:, k - 1] = np.abs(y[idx])
        tonal += np.real(y * np.exp(1j * k * phase))
        if noise and (k + .5) * f0 < sr / 2 - 300:
            floor[:, k - 1] = np.abs(demod(phase, k + .5)[idx])
    return dict(f0=f0, inst=inst[idx], amp=amp, floor=floor, residual=x - tonal, hop=step / sr, sr=sr)
