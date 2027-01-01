"""
Generate a music bed, from nothing, with no sample library and no paid model.

Why this exists: a film out of this pipeline measured 4 dB quieter on average
than the social reference it copies, while both peaked at full scale. That gap
was not compression - it was that the reference has music under the voice. A
compressor cannot invent one, so here is one.

  python3 -I music.py out.wav SECONDS [SEED]

The bed is deliberately built AROUND the voice rather than under it. Speech
lives at roughly 300-3400 Hz, so the pad is rolled off above ~900 Hz and the
air layer starts above ~5 kHz. The band the narration occupies is left mostly
empty, which is what keeps a bed from fighting a voice. Ducking on top of that
is done in ffmpeg with sidechaincompress.

Everything is seeded, so the same film always gets the same bed.
"""

import sys
import wave

import numpy as np

SR = 44100


def spectral_filter(x, lo=None, hi=None, slope=0.35):
    """
    Smooth band shaping in the frequency domain.

    A one-pole IIR would need a Python loop over two million samples. An FFT
    with a soft-edged gain curve is both faster and easier to reason about,
    and a music bed has no need of phase-accurate filtering.
    """
    n = len(x)
    spec = np.fft.rfft(x)
    freq = np.fft.rfftfreq(n, 1.0 / SR)
    gain = np.ones_like(freq)
    if hi is not None:                      # roll off above hi
        gain *= 1.0 / (1.0 + (freq / hi) ** 2) ** (1.0 / (2 * slope))
    if lo is not None:                      # roll off below lo
        with np.errstate(divide="ignore", invalid="ignore"):
            r = np.where(freq > 0, lo / freq, np.inf)
        gain *= 1.0 / (1.0 + r ** 2) ** (1.0 / (2 * slope))
    return np.fft.irfft(spec * gain, n)


def lfo(t, hz, depth, phase=0.0, base=1.0):
    """Slow amplitude movement, so a sustained tone breathes instead of buzzing."""
    return base - depth + depth * (0.5 + 0.5 * np.sin(2 * np.pi * hz * t + phase))


def build(seconds, seed=7):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)

    # ---- Sub drone: A1 and A2, each a detuned pair so they beat slowly.
    for f, amp in ((55.0, 0.34), (110.0, 0.17)):
        for cents in (-4.0, +4.0):
            fd = f * (2.0 ** (cents / 1200.0))
            out += amp * 0.5 * np.sin(2 * np.pi * fd * t + rng.uniform(0, 6.28))

    # ---- Pad: A minor, rolled off before the speech band so it never
    # competes with the narration for the same frequencies.
    pad = np.zeros(n)
    for f, amp, rate in ((220.00, 0.11, 0.041),   # A3
                         (261.63, 0.08, 0.033),   # C4
                         (329.63, 0.07, 0.027)):  # E4
        pad += amp * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) \
                   * lfo(t, rate, 0.45, rng.uniform(0, 6.28))
    out += spectral_filter(pad, hi=900.0)

    # ---- Pulse at 52 BPM, near a resting heart rate. Carries the tension
    # without implying a genre the story does not have.
    bpm = 52.0
    step = 60.0 / bpm
    pulse = np.zeros(n)
    k = 0
    while k * step < seconds:
        i = int(k * step * SR)
        dur = int(0.42 * SR)
        j = min(n, i + dur)
        if j > i:
            env = np.exp(-np.linspace(0, 9, j - i))
            body = np.sin(2 * np.pi * 55.0 * np.arange(j - i) / SR)
            # Every fourth beat is firmer: a bar line the ear can hold on to.
            pulse[i:j] += env * body * (0.30 if k % 4 == 0 else 0.17)
        k += 1
    out += spectral_filter(pulse, hi=160.0)

    # ---- Air: quiet filtered noise well above the voice, for space.
    air = rng.normal(0, 1, n)
    air = spectral_filter(air, lo=5200.0)
    air *= 0.020 * lfo(t, 0.019, 0.6, 1.1)
    out += air

    # ---- Riser over the last eight seconds, landing on the end card.
    tail = min(int(8.0 * SR), n)
    if tail > SR:
        s = np.linspace(0.0, 1.0, tail)
        sweep = rng.normal(0, 1, tail)
        # Opening the filter from 300 Hz to 4 kHz is the rise; doing it by
        # band rather than by volume keeps it from simply getting louder.
        chunks = 16
        size = tail // chunks
        shaped = np.zeros(tail)
        for c in range(chunks):
            a, b = c * size, (c + 1) * size if c < chunks - 1 else tail
            cut = 300.0 + (4000.0 - 300.0) * (c / (chunks - 1))
            shaped[a:b] = spectral_filter(sweep[a:b], lo=cut * 0.6, hi=cut)
        out[-tail:] += shaped * (s ** 2.4) * 0.16

    # ---- A low impact on the first frame, so the hook has a floor under it.
    hit = min(int(1.5 * SR), n)
    out[:hit] += np.exp(-np.linspace(0, 7, hit)) * \
        np.sin(2 * np.pi * 41.2 * np.arange(hit) / SR) * 0.42

    # ---- Topping and tailing.
    fi, fo = min(int(0.9 * SR), n // 2), min(int(2.2 * SR), n // 2)
    out[:fi] *= np.linspace(0, 1, fi) ** 1.5
    out[-fo:] *= np.linspace(1, 0, fo) ** 1.4

    peak = float(np.max(np.abs(out))) or 1.0
    return (out / peak) * 0.72          # headroom; ffmpeg sets the final level


def main() -> int:
    path = sys.argv[1]
    seconds = float(sys.argv[2])
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 7
    audio = build(seconds, seed)
    pcm = (np.clip(audio, -1.0, 1.0) * 32767.0).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"{path} {seconds:.2f}s seed={seed}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
