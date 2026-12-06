# FRIEDMANN MEDIA - TAKE 04 - score
import numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR=48000; DUR=15.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(20261206)

def idx(t): return int(t*SR)
def env(n, a, d, s=0.0, r=0.0, sl=0.0):
    e=np.zeros(n); p=0
    def seg(cnt, v0, v1):
        nonlocal p
        cnt=int(min(max(cnt,0), n-p))
        if cnt>0: e[p:p+cnt]=np.linspace(v0,v1,cnt); p+=cnt
    seg(a*SR, 0.0, 1.0)
    seg(d*SR, 1.0, sl)
    hold=n-p-int(r*SR)
    seg(hold, sl, sl)
    seg(n-p, sl, 0.0)
    if p<n: e[p:]=0.0
    return e
def expd(n, tau): return np.exp(-np.arange(n)/(SR*tau))
def put(buf_l, buf_r, t, sig, gain=1.0, pan=0.0):
    i=idx(t); n=len(sig)
    if i<0: sig=sig[-i:]; n=len(sig); i=0
    if i>=N: return
    if i+n>N: sig=sig[:N-i]; n=len(sig)
    gl=gain*np.sqrt((1-pan)/2+0.5*(1-abs(pan))*0); gl=gain*np.cos((pan+1)*np.pi/4)
    gr=gain*np.sin((pan+1)*np.pi/4)
    buf_l[i:i+n]+=sig*gl*1.414; buf_r[i:i+n]+=sig*gr*1.414

def bp(x, lo, hi, order=4):
    sos=butter(order,[max(20,lo)/(SR/2), min(hi,SR/2-200)/(SR/2)],btype='band',output='sos')
    return sosfilt(sos,x)
def lp(x, f, order=4):
    return sosfilt(butter(order, min(f,SR/2-200)/(SR/2), btype='low', output='sos'), x)
def hp(x, f, order=2):
    return sosfilt(butter(order, max(20,f)/(SR/2), btype='high', output='sos'), x)

# ---------- voices ----------
def mallet(f, dur, bright=1.0, noise=0.12):
    n=int(dur*SR); t=np.arange(n)/SR
    y =np.sin(2*np.pi*f*t)*expd(n,dur*0.30)
    y+=0.45*bright*np.sin(2*np.pi*f*2.76*t)*expd(n,dur*0.07)
    y+=0.22*bright*np.sin(2*np.pi*f*5.40*t)*expd(n,dur*0.035)
    y+=noise*bp(rng.standard_normal(n), f*1.4, f*5.0)*expd(n,0.012)
    return y*env(n,0.0012,dur*0.999)

def pluck(f, dur, damp=0.45, bright=0.6):
    n=int(dur*SR); D=max(2,int(SR/f))
    x=np.zeros(n); x[:D]=bp(rng.standard_normal(D), f*0.5, f*8)*np.hanning(D)
    a=np.zeros(D+1); a[0]=1.0; a[D]=-(1-damp*0.02)*0.5; a[D-1]=-(1-damp*0.02)*0.5
    y=lfilter([1.0],a,x)
    return lp(y, 400+6000*bright)*expd(n,dur*0.45)

def click(cf, dur, q=0.9, tone=0.0):
    n=int(dur*SR); t=np.arange(n)/SR
    y=bp(rng.standard_normal(n), cf*(1-0.45*q), cf*(1+0.9))*expd(n,dur*0.18)
    if tone: y+=tone*np.sin(2*np.pi*cf*0.55*t)*expd(n,dur*0.12)
    return y*env(n,0.0006,dur*0.999)

def sub(f0, f1, dur, drive=1.6):
    n=int(dur*SR); t=np.arange(n)/SR
    ph=2*np.pi*(f0*t + (f1-f0)*t*t/(2*dur))
    y=np.tanh(np.sin(ph)*drive)/np.tanh(drive)
    return y*expd(n,dur*0.34)*env(n,0.004,dur*0.996)

def bell(f, dur, inh=1.0):
    n=int(dur*SR); t=np.arange(n)/SR
    parts=[(1.0,1.0,1.0),(2.00*inh,0.55,0.62),(3.01*inh,0.32,0.40),(4.17*inh,0.20,0.26),(5.43*inh,0.12,0.17)]
    y=np.zeros(n)
    for m,a,dk in parts: y+=a*np.sin(2*np.pi*f*m*t+rng.random()*6.28)*expd(n,dur*dk*0.55)
    return y*env(n,0.002,dur*0.998)/1.9

def swish(dur, up=True, cf0=300, cf1=5000):
    n=int(dur*SR)
    x=rng.standard_normal(n)
    out=np.zeros(n); step=max(1,n//48)
    for i in range(0,n,step):
        p=i/max(1,n-1); p = p if up else 1-p
        f=cf0*(cf1/cf0)**p
        seg=bp(x[i:i+step], f*0.6, f*1.7)
        out[i:i+step]=seg
    e=np.linspace(0,1,n)**2 if up else np.linspace(1,0,n)**2
    return out*e

def pad(f, dur, det=0.006, bright=1400, parts=(1,1.5,2,3,4.5)):
    n=int(dur*SR); t=np.arange(n)/SR; y=np.zeros(n)
    for k,m in enumerate(parts):
        for d in (-det,0,det):
            y+=(1.0/(1+k*0.9))*np.sin(2*np.pi*f*m*(1+d)*t + rng.random()*6.28)
    y*= (1+0.05*np.sin(2*np.pi*0.23*t+1.1))
    return lp(y, bright)/6.0

# ---------- reverb IRs ----------
def ir(dur, tau, lo, hi):
    n=int(dur*SR); x=rng.standard_normal(n)*expd(n,tau)
    x=bp(x, lo, hi); x[:int(0.004*SR)]*=np.linspace(0,1,int(0.004*SR))
    return x/np.sqrt(np.sum(x**2))*1.0
IR_ROOM=ir(1.6,0.33,160,7000)
IR_PLATE=ir(3.2,0.95,110,5200)

# ---------- timeline ----------
T=[0.00,1.00,1.62,2.48,3.74,4.58,5.32,6.06,6.80,7.44,8.78,9.94,10.46,10.98]
TEND=12.28

HL=np.zeros(N); HR=np.zeros(N)   # hits bus (gets room)
PL=np.zeros(N); PR=np.zeros(N)   # pad bus (gets plate)
DL=np.zeros(N); DR=np.zeros(N)   # dry/sub bus

# --- pad sections ---------------------------------------------------
def section(t0,t1,root,parts,bright,gain,fade=0.40):
    d=t1-t0+fade
    y=pad(root,d,parts=parts,bright=bright)
    n=len(y); y*=env(n,fade*0.9,0.001,0,fade,1.0)
    put(PL,PR,t0-fade*0.5,y,gain,-0.12); put(PL,PR,t0-fade*0.5,np.roll(y,311),gain,0.12)

section(0.00,3.74,110.0,(1,1.5,2,3,4.5,6),1500,0.30)        # A  open fifth
section(3.74,8.78, 92.5,(1,1.2,1.5,2,2.4,3),950,0.40)       # F# darker, closer
section(8.78,12.28,110.0,(1,1.5,2,2.5,3,5),1900,0.30)       # back up, brighter
section(12.28,15.0,146.8,(1,1.5,2,3,4,6,8),2600,0.34,0.55)  # D resolve

# gentle sub pulse through the dark act (drive without a repeated transient)
n2=idx(8.78)-idx(3.74); t2=np.arange(n2)/SR
pulse=np.sin(2*np.pi*46.25*t2)*(0.55+0.45*np.sin(2*np.pi*(1/0.74)*t2-1.2))**2
pulse*=env(n2,0.45,0.001,0,0.6,1.0)
DL[idx(3.74):idx(3.74)+n2]+=pulse*0.085; DR[idx(3.74):idx(3.74)+n2]+=pulse*0.085

# --- one distinct hit per word --------------------------------------
# 0 nerobím : soft mallet
put(HL,HR,T[0], mallet(440,0.90,0.8,0.10), 0.42, -0.10)
# 1 len : dry woodblock
put(HL,HR,T[1], click(1750,0.11,0.95,0.35), 0.40, 0.22)
# 2 pekné : plucked string (the human hand)
put(HL,HR,T[2], pluck(329.6,1.10,0.5,0.55), 0.46, -0.24)
# 3 videá : low tom + air
put(HL,HR,T[3], sub(132,74,0.42,1.3), 0.50, 0.0)
put(HL,HR,T[3], bp(rng.standard_normal(int(0.30*SR)),900,5200)*expd(int(0.30*SR),0.035), 0.16, 0.18)
# 4 robím : THE FLIP - reverse swish in, sub drop, gated snap
put(HL,HR,T[4]-0.52, swish(0.52,True,260,6200), 0.26, 0.0)
put(DL,DR,T[4], sub(62,38,1.05,2.1), 0.72, 0.0)
sn=bp(rng.standard_normal(int(0.16*SR)),700,8000)*expd(int(0.16*SR),0.022)
put(HL,HR,T[4], sn, 0.34, 0.0)
# 5 pohyb : rim click + short tone
put(HL,HR,T[5], click(2600,0.08,1.0,0.0), 0.30, -0.26)
put(HL,HR,T[5], mallet(659.3,0.26,0.4,0.0), 0.18, -0.10)
# 6 svetlo : inharmonic bell
put(HL,HR,T[6], bell(880,1.00,1.03), 0.30, 0.26)
# 7 rytmus : two ticks, a 16th apart
put(HL,HR,T[7], click(3200,0.055,1.0), 0.26, 0.12)
put(HL,HR,T[7]+0.105, click(2300,0.05,1.0), 0.19, -0.18)
# 8 tón : bowed swell
nb=int(0.52*SR); tb=np.arange(nb)/SR
bow=(np.sin(2*np.pi*293.7*tb)+0.4*np.sin(2*np.pi*587.3*tb)+0.18*np.sin(2*np.pi*881*tb))
bow*=env(nb,0.16,0.10,0,0.26,0.75)
put(HL,HR,T[8], lp(bow,2400)/1.5, 0.30, -0.14)
# 9 značku : the brand mark - impact + shine
put(DL,DR,T[9], sub(55,41,0.90,2.0), 0.60, 0.0)
im=bp(rng.standard_normal(int(0.26*SR)),400,9000)*expd(int(0.26*SR),0.030)
put(HL,HR,T[9], im, 0.30, 0.0)
put(HL,HR,T[9]+0.03, bell(1760,1.30,1.0), 0.20, 0.30)
# 10 celok. : FLIP back - upward swish, soft kick, glass
put(HL,HR,T[10]-0.46, swish(0.46,True,500,9000), 0.22, 0.0)
put(DL,DR,T[10], sub(84,52,0.58,1.5), 0.42, 0.0)
put(HL,HR,T[10], bell(1318.5,0.80,0.99), 0.17, -0.22)
# 11 nie / 12 jednu : two dry, different ticks
put(HL,HR,T[11], click(1400,0.065,0.9,0.25), 0.30, -0.20)
put(HL,HR,T[12], click(2050,0.060,0.9,0.20), 0.30, 0.20)
# 13 kampaň. : mallet + sub, the sentence lands
put(HL,HR,T[13], mallet(523.3,1.00,0.9,0.08), 0.42, 0.0)
put(DL,DR,T[13], sub(98,58,0.70,1.4), 0.40, 0.0)
# end : reverse cymbal into the lockup, then one bell
put(HL,HR,TEND-0.60, swish(0.60,True,700,11000), 0.24, 0.0)
put(HL,HR,TEND, bell(659.3,2.60,1.004), 0.34, 0.06)
put(DL,DR,TEND, sub(73,44,1.20,1.5), 0.42, 0.0)

# --- buses ----------------------------------------------------------
def conv(x, k, wet):
    y=fftconvolve(x,k)[:len(x)]
    return x*(1-wet*0.35)+y*wet

HL=conv(HL,IR_ROOM,0.30); HR=conv(HR,IR_ROOM[::-1].copy(),0.30)
PL=conv(PL,IR_PLATE,0.40); PR=conv(PR,IR_PLATE[::-1].copy(),0.40)

L=HL+PL+DL; R=HR+PR+DR

# air lift + a touch of width
L=L+0.10*hp(L,6500); R=R+0.10*hp(R,6500)

# master fades
fi=int(0.02*SR); L[:fi]*=np.linspace(0,1,fi); R[:fi]*=np.linspace(0,1,fi)
fo=int(0.75*SR); L[-fo:]*=np.linspace(1,0,fo)**1.6; R[-fo:]*=np.linspace(1,0,fo)**1.6

# soft clip + normalise
st=np.stack([L,R],1)
st=np.tanh(st*1.05)/np.tanh(1.05)
st=st/ (np.max(np.abs(st))+1e-9) * 0.94
wavfile.write('audio.wav',SR,(st*32767).astype(np.int16))
print('audio.wav', round(len(st)/SR,2),'s  peak',round(float(np.max(np.abs(st))),3))
