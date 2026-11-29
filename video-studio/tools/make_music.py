import numpy as np, sys, wave
SR, BPM = 44100, 124
beat = 60.0 / BPM
TOTAL = float(sys.argv[1]); OUT = sys.argv[2]
n = int(TOTAL * SR)
L = np.zeros(n); R = np.zeros(n)
rng = np.random.default_rng(7)

def put(buf, t, x, gain=1.0):
    i = int(t * SR)
    if i >= len(buf): return
    m = min(len(x), len(buf) - i)
    buf[i:i+m] += x[:m] * gain

def env(nsamp, a=0.002, d=0.12, s=0.0, r=0.05):
    t = np.arange(nsamp) / SR
    e = np.ones(nsamp)
    ai = int(a*SR); di = int(d*SR)
    if ai: e[:ai] = np.linspace(0,1,ai)
    e[ai:ai+di] = np.linspace(1, s if s>0 else 0, min(di, nsamp-ai))
    e[ai+di:] = s
    ri = int(r*SR)
    if ri and ri < nsamp: e[-ri:] *= np.linspace(1,0,ri)
    return e

def kick():
    d = int(0.26*SR); t = np.arange(d)/SR
    f = 120*np.exp(-t*26) + 46
    return np.sin(2*np.pi*np.cumsum(f)/SR) * np.exp(-t*11)

def hat(open_=False):
    d = int((0.14 if open_ else 0.045)*SR); t = np.arange(d)/SR
    return rng.normal(0,1,d) * np.exp(-t*(26 if open_ else 95)) * 0.32

def clap():
    d = int(0.2*SR); t = np.arange(d)/SR
    x = rng.normal(0,1,d) * np.exp(-t*21)
    b = np.zeros(d)
    for o in (0, 110, 215): b[o:] += x[:d-o] if o else x
    return b * 0.3

def pluck(freq, dur_, kind='saw'):
    d = int(dur_*SR); t = np.arange(d)/SR
    ph = 2*np.pi*freq*t
    if kind == 'saw':
        w = sum(np.sin(ph*k)/k for k in range(1, 9)) * 0.42
    else:
        w = np.sin(ph) + 0.35*np.sin(2*ph)
    return w * env(d, 0.004, dur_*0.55, 0.22, dur_*0.35)

def bass(freq, dur_):
    d = int(dur_*SR); t = np.arange(d)/SR
    w = np.sin(2*np.pi*freq*t) + 0.3*np.sin(4*np.pi*freq*t)
    return w * env(d, 0.006, dur_*0.5, 0.5, dur_*0.3)

NOTE = lambda s: 440.0 * 2 ** ((s - 9) / 12)
# F minor-ish loop: Fm - Ab - Eb - Db   (4 bars)
chords = [[-4, 0, 3], [-1, 3, 7], [-6, -2, 2], [-8, -4, -1]]
roots  = [-16, -13, -18, -20]

bars = int(TOTAL / (beat*4)) + 1
for b in range(bars):
    t0 = b * beat * 4
    ch = chords[b % 4]; rt = roots[b % 4]
    for q in range(4):                       # kick on every beat
        put(L, t0+q*beat, kick(), 0.55); put(R, t0+q*beat, kick(), 0.55)
    for q in range(8):                       # hats
        o = t0 + q*beat/2
        h = hat(q % 4 == 3)
        put(L, o, h, 0.5); put(R, o, h, 0.44)
    for q in (1, 3):                         # clap on 2 and 4
        c = clap(); put(L, t0+q*beat, c, 0.45); put(R, t0+q*beat, c, 0.45)
    for q in range(8):                       # bass eighths
        f = NOTE(rt + (0 if q % 4 < 2 else 0))
        x = bass(f, beat*0.46)
        put(L, t0+q*beat/2, x, 0.30); put(R, t0+q*beat/2, x, 0.30)
    for q in range(16):                      # arp sixteenths
        f = NOTE(ch[q % 3] + (12 if (q//3) % 2 else 0))
        x = pluck(f, beat*0.3)
        pan = 0.5 + 0.28*np.sin(q*0.8)
        put(L, t0+q*beat/4, x, 0.13*(1-pan)*2); put(R, t0+q*beat/4, x, 0.13*pan*2)

for buf in (L, R):
    buf /= max(1e-9, np.abs(buf).max()) / 0.85
st = np.stack([L[:n], R[:n]], 1)
st = np.tanh(st*1.1)*0.93
pcm = (st * 32767).astype('<i2')
with wave.open(OUT,'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("music:", OUT, round(TOTAL,2), "s")
