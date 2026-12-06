"""Synthesized soundtrack for 平安割烹 (koto / tsuzumi / taiko / rin / pads). Output: audio.wav"""
import numpy as np, wave

SR = 44100
DUR = 181.0
N = int(SR * DUR)
L = np.zeros(N); Rr = np.zeros(N)
rng = np.random.default_rng(7)

def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N: return
    sig = sig[: N - i]
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gain * l
    Rr[i:i + len(sig)] += sig * gain * r

def tt(d): return np.arange(int(d * SR)) / SR

def koto(f, d=2.2):
    t = tt(d)
    fb = f * (1 + 0.012 * np.exp(-t * 25))
    ph = 2 * np.pi * np.cumsum(fb) / SR
    s = np.zeros_like(t)
    for k in range(1, 9):
        s += np.sin(ph * k + k) * (1 / k ** 1.1) * np.exp(-t * (1.6 + k * 0.9))
    click = rng.standard_normal(len(t)) * np.exp(-t * 300) * 0.3
    env = np.minimum(1, t / 0.003)
    return (s * 0.5 + click) * env

def tsuzumi(f=210, d=0.6):
    t = tt(d)
    fb = f * (1 + 0.6 * np.exp(-t * 18))
    s = np.sin(2 * np.pi * np.cumsum(fb) / SR) * np.exp(-t * 9)
    s += rng.standard_normal(len(t)) * np.exp(-t * 80) * 0.25
    return s

def taiko(f=62, d=1.4, big=False):
    t = tt(d)
    fb = f * (1 + 0.8 * np.exp(-t * 14))
    s = np.sin(2 * np.pi * np.cumsum(fb) / SR) * np.exp(-t * (2.2 if big else 3.8))
    n = rng.standard_normal(len(t)); n = np.convolve(n, np.ones(40) / 40, 'same')
    s += n * np.exp(-t * 25) * 0.9
    return np.tanh(s * 1.4)

def rin(f=880, d=4.5):
    t = tt(d)
    s = np.zeros_like(t)
    for m, a, dec in [(1, 1, 0.8), (2.76, 0.5, 1.3), (5.4, 0.25, 2.2), (8.93, 0.12, 3)]:
        s += a * np.sin(2 * np.pi * f * m * t + m) * np.exp(-t * dec) * (1 + 0.003 * np.sin(2 * np.pi * 4 * t))
    return s * np.minimum(1, t / 0.002) * 0.5

def pad(freqs, d, att=1.5, rel=2.0):
    t = tt(d)
    s = np.zeros_like(t)
    for f in freqs:
        for det in (-0.25, 0.25):
            for k, a in [(1, 1), (2, 0.35), (3, 0.15)]:
                s += a * np.sin(2 * np.pi * (f + det) * k * t + rng.random() * 6)
    env = np.minimum(1, t / att) * np.minimum(1, (d - t) / rel)
    return s * np.clip(env, 0, 1) / (len(freqs) * 3)

def whoosh(d, up=True):
    t = tt(d)
    n = rng.standard_normal(len(t))
    out = np.zeros_like(n); y = 0.0
    k = np.linspace(0.02, 0.35, len(t)) if up else np.linspace(0.35, 0.02, len(t))
    for i in range(len(n)):
        y += k[i] * (n[i] - y); out[i] = y
    env = (t / d) ** 2 if up else (1 - t / d) ** 2
    return out * env * 2.5

def boing(d=0.9):
    t = tt(d)
    f = 700 * np.exp(-t * 2.5) + 120 + 40 * np.sin(2 * np.pi * 14 * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3) * 0.6

def sparkle(t0, t1, density=6, gain=0.12, seed=1):
    r = np.random.default_rng(seed)
    t = t0
    while t < t1:
        f = 293.66 * 2 ** (r.choice(SCALE_ST[5:]) / 12) * 4
        add(rin(f, 1.2), t, gain * (0.5 + r.random() * 0.5), pan=r.uniform(-0.8, 0.8))
        t += r.exponential(1 / density)

# Miyako-bushi (D Eb G A Bb), semitones from D4 across 3 octaves
BASE = [0, 1, 5, 7, 8]
SCALE_ST = [s + 12 * o for o in (-1, 0, 1) for s in BASE]
D4 = 293.66
def note(idx): return D4 * 2 ** (SCALE_ST[int(np.clip(idx, 0, len(SCALE_ST) - 1))] / 12)

def melody(t0, t1, step, gain=0.22, seed=0, start=7, rest=0.2, lo=3, hi=13, pan=0.2, dur=2.2):
    r = np.random.default_rng(seed)
    i = start; t = t0
    while t < t1:
        if r.random() > rest:
            add(koto(note(i), dur), t, gain * (0.7 + 0.3 * r.random()), pan=pan + r.uniform(-0.2, 0.2))
            if r.random() < 0.15: add(koto(note(i - 5), dur), t, gain * 0.5, pan=-pan)
        i = int(np.clip(i + r.choice([-2, -1, -1, 1, 1, 2, 0]), lo, hi))
        t += step * (2 if r.random() < 0.15 else 1)

def drums(t0, t1, beat, pattern, gain=0.35):
    t = t0; k = 0
    while t < t1:
        c = pattern[k % len(pattern)]
        if c == 'p': add(tsuzumi(230), t, gain, pan=-0.3)
        elif c == 'q': add(tsuzumi(320), t, gain * 0.8, pan=-0.3)
        elif c == 'T': add(taiko(), t, gain * 1.2)
        elif c == 't': add(taiko(80, 0.8), t, gain * 0.6)
        t += beat; k += 1

Dm = [D4 / 2, D4 / 2 * 1.5, D4 * 2 ** (5 / 12)]       # D A G-ish (quartal)
WARM = [D4 / 2, D4 * 2 ** (-5 / 12), D4 * 2 ** (7 / 12) / 2]
TENSE = [D4 / 4, D4 / 4 * 2 ** (1 / 12), D4 / 2 * 2 ** (6 / 12)]

# ---- 0–14 kitchen
add(pad(Dm, 13.5, 3, 2), 0, 0.5)
melody(1.0, 11, 1.2, 0.18, seed=1, rest=0.25)
add(whoosh(3.0), 11.0, 0.35)
sparkle(11.5, 14, 8, 0.08, 2)
# ---- 14–20 title
add(taiko(55, 2.5, True), 14.0, 0.9)
add(rin(D4 * 2), 14.05, 0.5)
add(pad(WARM, 6.2, 0.5, 1.5), 14.0, 0.55)
for k, i in enumerate([5, 7, 8, 10, 12, 13, 12, 10]):
    add(koto(note(i), 2.5), 14.6 + k * 0.32, 0.22, pan=-0.4 + k * 0.1)
add(taiko(70, 1.2), 16.1, 0.4); add(rin(D4 * 3), 16.1, 0.25)
# ---- 20–32 street
add(rin(D4 * 2), 20.1, 0.3)
add(pad(Dm, 12.2, 1.5, 1.5), 20, 0.35)
melody(20.4, 31.6, 0.55, 0.2, seed=3)
drums(20.4, 31.6, 0.55, 'p--qp---', 0.3)
# ---- 32–50 banquet
add(pad(WARM, 14, 1.5, 0.3), 32, 0.4)
melody(32.3, 45.6, 0.65, 0.18, seed=4, rest=0.3)
drums(32.3, 45.6, 0.65, 'p-------', 0.25)
add(boing(), 45.9, 0.5)
add(taiko(90, 0.5), 45.9, 0.4)
melody(47.6, 49.8, 0.25, 0.12, seed=40, lo=8, hi=13)
# ---- 50–80 market (lively)
add(pad(Dm, 30.2, 1.0, 1.0), 50, 0.3)
melody(50.3, 79.5, 0.3, 0.17, seed=5, rest=0.25)
drums(50.3, 66.8, 0.3, 'p-q-p-pqT-q-p-q-', 0.28)
for k in range(3): add(rin(D4 * 4, 1.5), 54.0 + 6 * k + 0.6, 0.2)   # payment chimes
add(rin(D4 * 2 * 2 ** (7 / 12)), 75.6, 0.3)                       # "価値で勝つ"
drums(67.0, 79.5, 0.6, 't-------', 0.25)
# ---- 80–100 night
add(pad(WARM, 20.2, 2.0, 2.0), 80, 0.5)
melody(80.6, 92.5, 1.0, 0.17, seed=6, rest=0.25, hi=10)
sparkle(81.5, 89, 5, 0.07, 6)
add(rin(D4 * 2), 93.2, 0.35)
add(pad([D4 / 2, D4 * 2 ** (7 / 12) / 2, D4 * 2 ** (12 / 12) / 2 * 2 ** (5 / 12)], 7, 1.0, 2.0), 93, 0.45)
melody(93.4, 99.5, 0.8, 0.15, seed=61, start=10, lo=8, hi=14, rest=0.1)
# ---- 100–110 queue
add(pad(Dm, 10.2, 0.5, 1.0), 100, 0.3)
melody(100.2, 109.6, 0.3, 0.18, seed=7, rest=0.15, lo=6)
drums(100.2, 109.6, 0.3, 'p-q-p-pq', 0.28)
# ---- 110–123 rival & 対決
add(pad(TENSE, 8.4, 0.8, 0.6), 110, 0.55)
t = 110.3; gap = 0.8
while t < 118:
    add(taiko(58, 1.0), t, 0.45); t += gap; gap = max(0.28, gap * 0.9)
add(taiko(50, 2.5, True), 118.0, 0.8)
add(whoosh(1.0), 118.0, 0.2)
add(taiko(48, 3.0, True), 119.0, 1.0); add(koto(note(2), 3), 119.0, 0.35); add(koto(note(7), 3), 119.0, 0.25)
add(taiko(70, 1.5), 120.0, 0.7)
add(pad(TENSE, 4, 0.2, 1.5), 119.0, 0.4)
# ---- 123–140 tower
add(pad(Dm, 11, 0.8, 1.5), 123, 0.35)
for i in range(12):
    add(koto(note(3 + i), 1.6), 123.2 + i * 0.75 + 0.35, 0.22, pan=-0.5 + i * 0.08)
    add(tsuzumi(240), 123.2 + i * 0.75 + 0.35, 0.18)
sparkle(126, 134, 6, 0.06, 9)
add(taiko(52, 2.2, True), 129.8, 0.6)
add(pad(WARM, 6.5, 1.5, 1.5), 134, 0.3)
melody(134.6, 139.4, 0.9, 0.13, seed=8, rest=0.3, hi=9)
# ---- 140–152 soup (near silence)
add(pad([D4 / 2, D4 / 2 * 1.5], 7, 1.0, 1.5), 140, 0.3)
add(rin(D4 * 2, 6), 146.6, 0.5)
add(rin(D4 * 3, 6), 147.4, 0.22)
add(pad([D4, D4 * 1.5], 5, 2.0, 2.0), 147, 0.18)
# ---- 152–164 emotion
add(pad(WARM, 12.2, 2.0, 2.0), 152, 0.5)
melody(152.2, 158.2, 0.75, 0.16, seed=9, start=9, lo=6, hi=14, rest=0.1)
add(rin(D4 * 2), 153.9, 0.3)
add(taiko(52, 1.6), 159.4, 0.35)
melody(159.5, 163.5, 0.9, 0.13, seed=10, start=7, lo=3, hi=10, rest=0.2)
# ---- 164–175 ending kitchen
sparkle(163.2, 165.5, 10, 0.08, 11)
add(whoosh(1.6, up=False), 164.0, 0.2)
add(pad(Dm, 11.2, 1.5, 1.0), 164, 0.4)
melody(165.0, 168.6, 1.0, 0.15, seed=12, rest=0.2)
add(rin(D4 * 2, 5), 167.8, 0.35)
sparkle(167.8, 171, 4, 0.06, 12)
melody(169.2, 174.8, 0.8, 0.15, seed=13, start=9, lo=6, hi=13, rest=0.1)
# ---- 175–180 end card
add(pad(WARM, 6.0, 1.0, 2.5), 175, 0.55)
for k, i in enumerate([3, 5, 7, 8, 10, 12, 13, 15]):
    add(koto(note(i), 3), 175.2 + k * 0.22, 0.18, pan=-0.4 + k * 0.1)
add(taiko(50, 2.5, True), 177.8, 0.7)
add(rin(D4 * 2, 4), 177.8, 0.5)

# ---- simple reverb
def reverb(x, secs=2.2, mix=0.22):
    n = int(secs * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 3.2)
    ir[:int(0.02 * SR)] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]
    y /= np.max(np.abs(y)) + 1e-9
    return x + y * mix * np.max(np.abs(x))
L = reverb(L); Rr = reverb(Rr)
# fade out
fo = np.clip((DUR - 0.5 - np.arange(N) / SR) / 1.5, 0, 1)
L *= fo; Rr *= fo
peak = max(np.max(np.abs(L)), np.max(np.abs(Rr)))
L = np.tanh(L / peak * 1.1) * 0.85; Rr = np.tanh(Rr / peak * 1.1) * 0.85
pcm = (np.stack([L, Rr], 1) * 32767).astype(np.int16)
with wave.open('audio.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok')
