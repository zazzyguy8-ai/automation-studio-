import numpy as np, wave
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
SR=48000; DUR=15.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N); rng=np.random.default_rng(23)

def bp(x,lo,hi,o=3):
    lo=max(lo,20);hi=min(hi,SR/2-200)
    return sosfilt(butter(o,[lo/(SR/2),hi/(SR/2)],btype='band',output='sos'),x)
def lp(x,f,o=3): return sosfilt(butter(o,min(f,SR/2-200)/(SR/2),btype='low',output='sos'),x)
def hp(x,f,o=3): return sosfilt(butter(o,max(f,20)/(SR/2),btype='high',output='sos'),x)

def P(sig,t0,pan=0.0,g=1.0):
    i=int(t0*SR)
    if i>=N or i<0: return
    n=min(len(sig),N-i)
    gl=np.cos((pan+1)*np.pi/4)*1.414; gr=np.sin((pan+1)*np.pi/4)*1.414
    L[i:i+n]+=sig[:n]*gl*g; R[i:i+n]+=sig[:n]*gr*g

def ar(n,a,d,curve=2.5):
    e=np.ones(n); ai=max(int(a*SR),1); di=max(int(d*SR),1)
    e[:ai]=np.linspace(0,1,ai)**0.6
    k=min(di,n-ai)
    if k>0: e[ai:ai+k]=(1-np.linspace(0,1,k))**curve
    e[ai+k:]=0
    return e

# ---------- instruments (each act gets its own) ----------
def pluck(f,dur,amp=1.0,damp=0.50,bright=0.5):
    """Karplus-Strong string"""
    Ln=max(int(SR/f),2); n=int(dur*SR)
    x=np.zeros(n); burst=rng.normal(0,1,Ln)
    burst=lp(burst,f*(4+12*bright))
    x[:Ln]=burst
    a=np.zeros(Ln+2); a[0]=1; a[Ln]=-damp; a[Ln+1]=-damp
    y=lfilter([1.0],a,x)
    y/= (np.max(np.abs(y))+1e-9)
    return y*ar(n,0.001,dur*0.98,1.8)*amp

def bell(f,dur,amp=1.0,inh=1.0):
    n=int(dur*SR); t=np.arange(n)/SR; s=np.zeros(n)
    parts=[(1,1.0,1.0),(2.76*inh,0.55,0.62),(5.40*inh,0.30,0.38),(8.93*inh,0.16,0.22),(13.3*inh,0.08,0.14)]
    for m,a,dec in parts:
        s+=np.sin(2*np.pi*f*m*t+rng.random()*6)*a*np.exp(-t/(dur*dec))
    return s/2.1*amp

def wood(f,dur,amp=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    s=np.sin(2*np.pi*f*t*np.exp(-t*7))*np.exp(-t*26)
    s+=bp(rng.normal(0,1,n),f*1.4,f*7)*np.exp(-t*52)*0.8
    return s*amp

def pad(freqs,dur,amp=1.0,a=0.9,detune=0.004,warm=True):
    n=int(dur*SR); t=np.arange(n)/SR; s=np.zeros(n)
    for f in freqs:
        for d in (-detune,0,detune):
            ph=2*np.pi*f*(1+d)*t+rng.random()*6
            s+=np.sin(ph)*0.5
            if warm: s+=np.sin(ph*2)*0.11+np.sin(ph*3)*0.05
            else:    s+=np.sin(ph*2.01)*0.16+np.sin(ph*4.02)*0.07
    s/= (len(freqs)*3)
    s=lp(s,2800 if warm else 5200)
    return s*ar(n,a,dur-a,1.3)*amp

def friction(dur,amp=1.0,speed=None,lo=700,hi=7000):
    """pencil / brush on paper"""
    n=int(dur*SR); t=np.linspace(0,1,n)
    nz=rng.normal(0,1,n)
    s=bp(nz,lo,hi,2)
    mod=0.55+0.45*np.sin(2*np.pi*t*np.linspace(5,13,n))*np.sin(2*np.pi*t*31)
    env=speed(t) if speed is not None else np.ones(n)
    return s*mod*env*amp

def sweep(f0,f1,dur,amp=1.0,kind='sine',a=0.01):
    n=int(dur*SR); t=np.arange(n)/SR
    f=f0*(f1/f0)**(t/dur)
    ph=2*np.pi*np.cumsum(f)/SR
    s=np.sin(ph) if kind=='sine' else np.sign(np.sin(ph))*0.42
    return s*ar(n,a,dur-a,1.4)*amp

def blip(f,dur=0.045,amp=1.0,crush=0):
    n=int(dur*SR); t=np.arange(n)/SR
    s=np.sign(np.sin(2*np.pi*f*t))*0.5+np.sin(2*np.pi*f*t)*0.5
    if crush: s=np.round(s*crush)/crush
    return s*ar(n,0.0008,dur,4)*amp

def grain(f,dur=0.03,amp=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    return np.sin(2*np.pi*f*t)*np.hanning(n)*amp

def air(dur,amp=1.0,lo=200,hi=1400):
    n=int(dur*SR)
    return bp(rng.normal(0,1,n),lo,hi,2)*ar(n,dur*0.4,dur*0.6,1.2)*amp

def thump(f0,f1,dur,amp=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    f=f0*(f1/f0)**(t/dur)
    s=np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*1.5)/np.tanh(1.5)
    return s*ar(n,0.001,dur,2.6)*amp

# =================== ARRANGEMENT ===================
t=np.arange(N)/SR

# --- room tone bed (very low, continuous, evolving) ---
bedn=lp(rng.normal(0,1,N),240)
bed=bedn*0.030*np.clip(np.minimum(t/1.5,(DUR-t)/1.2),0,1)
bed+=np.sin(2*np.pi*48.0*t)*0.020+np.sin(2*np.pi*72.0*t)*0.010
L+=bed; R+=bed*0.96

# ===== ACT 1 (0.00–2.30) — paper, pencil, one wooden tap =====
sp=lambda u: np.clip(np.sin(np.pi*np.clip((u*1.42-0.03),0,1))**0.7,0,1)*(0.6+0.4*np.sin(u*34))
P(friction(1.30,0.30,speed=sp,lo=900,hi=9000),0.07,-0.12)
P(friction(1.30,0.16,speed=sp,lo=180,hi=900),0.07, 0.14)
P(pad([110.0,164.8],2.6,0.085,a=1.0,warm=True),0.05,0,1)
P(wood(190,0.45,0.42),1.30,0.05)          # pen lifts
P(air(0.9,0.10,300,2000),1.32,0)
for i,f in enumerate([523.3,659.3,784.0]):   # 3 soft pings with the headline
    P(bell(f,1.0,0.055,1.0),1.10+i*0.16,(i-1)*0.4)

# ===== ACT 2 (2.30–4.60) — scanner: digital, cold, chirpy =====
P(sweep(2800,180,0.90,0.10,'sine',0.004),2.30,0)      # scan head descending
P(bp(rng.normal(0,1,int(0.90*SR)),2000,9000)*ar(int(0.90*SR),0.01,0.88,1.0)*0.055,2.31,0)
scale=[587.3,659.3,784.0,880.0,1046.5,1174.7,1318.5]
for i in range(22):                                    # data chirps, varied pitch+pan
    f=scale[rng.integers(0,len(scale))]*(1 if rng.random()<0.7 else 2)
    P(blip(f,0.030+rng.random()*0.03,0.052,crush=6),2.36+i*0.036,float(rng.uniform(-0.85,0.85)))
P(sweep(90,440,0.55,0.07,'square',0.02),3.00,0)        # lock-on
for i,f in enumerate([1318.5,1567.9]):
    P(bell(f,0.7,0.045,1.6),3.02+i*0.09,0.3*(i*2-1))
P(pad([146.8,220.0,293.7],2.0,0.055,a=0.6,warm=False),2.72,0)
P(wood(320,0.3,0.26),3.02,0)                            # bbox snap

# ===== ACT 3 (4.60–7.10) — granular multiplication =====
dens=0
tt=4.62
gl=[]
while tt<6.55:
    step=0.085*(1-0.82*((tt-4.62)/1.95))+0.006
    f=rng.choice([392,440,523.3,587.3,659.3,784,880,1046.5])*(1 if rng.random()<0.6 else 2)
    P(grain(f,0.020+rng.random()*0.022,0.042),tt,float(rng.uniform(-1,1)))
    tt+=step
P(bp(rng.normal(0,1,int(2.0*SR)),1200,11000)*(np.linspace(0,1,int(2.0*SR))**2.2)*0.075,4.70,0)
P(sweep(140,900,1.9,0.055,'sine',0.6),4.72,0)
P(pad([110.0,174.6,261.6],2.3,0.050,a=1.2,warm=False),4.75,0)
P(thump(150,52,0.8,0.42),4.62,0)            # one soft low landing on the cut
P(bell(1046.5,1.6,0.05,1.9),6.46,0.2)

# ===== ACT 4 (7.10–9.30) — near-silence, then ONE clean select =====
# duck: nothing new for 0.25 s
P(air(0.7,0.09,250,1600),7.12,0)
P(bell(880.0,1.9,0.115,1.0),7.52,0.0)       # the choice — marimba-ish bell
P(wood(540,0.22,0.30),7.52,0.0)
P(pluck(196.0,2.2,0.10,0.498,0.35),7.58,-0.3)
P(pluck(293.7,2.0,0.075,0.497,0.3),7.74,0.35)
P(pad([98.0,146.8,196.0],2.6,0.080,a=1.1,warm=True),7.70,0)
P(sweep(1200,260,0.5,0.045,'sine',0.02),8.72,0)

# ===== ACT 5 (9.30–11.60) — the braid: musical, two voices, no hits =====
P(pad([130.8,196.0,261.6,392.0],2.5,0.115,a=1.1,warm=True),9.30,-0.35)
P(pad([164.8,246.9,329.6,493.9],2.4,0.095,a=1.4,warm=False),9.55,0.35)
for i,f in enumerate([392.0,493.9,587.3,784.0,659.3,880.0]):
    P(pluck(f,1.9,0.062,0.4985,0.45),9.62+i*0.235,float(np.sin(i*1.7)*0.6))
shim=np.zeros(int(2.2*SR)); ts=np.arange(len(shim))/SR
for k,f in enumerate([1567.9,2093.0,2637.0]):
    shim+=np.sin(2*np.pi*f*ts+np.sin(2*np.pi*0.7*ts)*2)*(0.3/(k+1))
P(shim*ar(len(shim),1.0,1.2,1.2)*0.048,9.70,0)
P(sweep(60,150,2.0,0.05,'sine',1.2),10.4,0)   # swell into the resolve
P(bell(329.6,2.4,0.085,1.0),11.02,0)          # the mark resolves
P(thump(120,44,1.0,0.38),11.02,0)

# ===== ACT 6 (11.60–13.25) — three different hits, one per line =====
P(wood(140,0.55,0.50),11.76,-0.3)                        # low wood
P(thump(130,48,0.7,0.30),11.76,0)
P(pluck(130.8,1.6,0.14,0.4988,0.3),11.97,0.0)            # body / string
P(bell(659.3,1.5,0.085,1.2),12.18,0.28)                  # bell
P(wood(900,0.14,0.16),12.18,0.28)
P(pad([98.0,130.8,196.0],1.8,0.075,a=0.8,warm=True),11.80,0)
for i in range(2):
    P(blip([880,1174.7][i],0.05,0.035,8),12.72+i*0.07,(i*2-1)*0.5)

# ===== ACT 7 (13.25–15.00) — resolve =====
P(thump(160,40,1.4,0.52),13.28,0)
P(pad([87.3,130.8,174.6,261.6],1.9,0.125,a=0.35,warm=True),13.28,0)
P(pad([110.0,164.8,220.0,329.6],1.7,0.070,a=0.7,warm=False),13.46,0)
P(pluck(261.6,1.9,0.085,0.4989,0.4),13.34,-0.4)
P(pluck(392.0,1.8,0.070,0.4989,0.4),13.52,0.4)
P(bell(523.3,2.4,0.095,1.0),13.72,0)
P(bell(1046.5,2.0,0.040,1.0),14.10,0.25)
P(air(1.3,0.055,200,1200),13.70,0)

# =================== BUS ===================
def reverb(x,dur,mix,pre=0.015,damp=5200,seed=1):
    n=int(dur*SR); r=np.random.default_rng(seed)
    ir=r.normal(0,1,n)*np.exp(-np.linspace(0,6.2,n))
    ir=lp(ir,damp); ir[:int(pre*SR)]=0; ir/=np.max(np.abs(ir))+1e-9
    w=fftconvolve(x,ir)[:len(x)]
    w*= (np.max(np.abs(x))+1e-12)/(np.max(np.abs(w))+1e-12)
    return x*(1-mix)+w*mix
L=reverb(L,1.7,0.22,0.014,5000,1); R=reverb(R,1.8,0.22,0.017,4700,2)
L=hp(L,30); R=hp(R,30)
mx=max(np.max(np.abs(L)),np.max(np.abs(R))); L/=mx; R/=mx
soft=lambda x,th=0.90: np.tanh(x/(th*1.3))*th*1.3
L=soft(L*0.93); R=soft(R*0.93)
fi=int(0.02*SR); fo=int(0.45*SR)
for b in (L,R): b[:fi]*=np.linspace(0,1,fi); b[-fo:]*=np.linspace(1,0,fo)**1.3
st=np.stack([L,R],1)
w=wave.open('audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((np.clip(st,-1,1)*32767).astype('<i2').tobytes()); w.close()
print('audio.wav ok  peak',round(float(np.max(np.abs(st))),3))
