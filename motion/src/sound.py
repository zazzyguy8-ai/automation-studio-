import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; DUR=15.0; N=int(SR*DUR)
L=np.zeros(N); R=np.zeros(N)
rng=np.random.default_rng(7)

def add(buf_l,buf_r,sig,t0,pan=0.0,gain=1.0):
    i=int(t0*SR); n=len(sig)
    if i>=N: return
    n=min(n,N-i)
    gl=gain*np.sqrt((1-pan)/2*2)/1.0; gr=gain*np.sqrt((1+pan)/2*2)/1.0
    buf_l[i:i+n]+=sig[:n]*gl; buf_r[i:i+n]+=sig[:n]*gr

def env(n,a=0.003,d=0.3,s=0.0,r=0.1,curve=3.0):
    t=np.arange(n)/SR; e=np.ones(n)
    ai=int(a*SR); di=int(d*SR)
    if ai>0: e[:ai]=np.linspace(0,1,ai)**0.5
    dn=min(di,n-ai)
    if dn>0: e[ai:ai+dn]=np.linspace(1,s,dn)**curve if s>0 else (1-np.linspace(0,1,dn))**curve
    e[ai+dn:]=s
    ri=int(r*SR)
    if ri>0 and n>ri: e[-ri:]*=np.linspace(1,0,ri)**1.5
    return e

def bp(x,lo,hi,order=3):
    lo=max(lo,20); hi=min(hi,SR/2-200)
    sos=butter(order,[lo/(SR/2),hi/(SR/2)],btype='band',output='sos'); return sosfilt(sos,x)
def lp(x,f,order=3):
    sos=butter(order,min(f,SR/2-200)/(SR/2),btype='low',output='sos'); return sosfilt(sos,x)
def hp(x,f,order=3):
    sos=butter(order,max(f,20)/(SR/2),btype='high',output='sos'); return sosfilt(sos,x)

def sub(f0,f1,dur,amp=1.0,drive=1.6):
    n=int(dur*SR); t=np.arange(n)/SR
    f=f0*(f1/f0)**(t/dur)
    ph=2*np.pi*np.cumsum(f)/SR
    s=np.sin(ph)
    s=np.tanh(s*drive)/np.tanh(drive)
    return s*env(n,0.001,dur*0.9,0,dur*0.1,2.2)*amp

def noiseband(dur,lo,hi,amp=1.0,a=0.002,d=None,curve=3.0):
    n=int(dur*SR); d=d if d else dur*0.85
    return bp(rng.normal(0,1,n),lo,hi)*env(n,a,d,0,dur*0.12,curve)*amp

def whoosh(dur,amp=1.0,up=True,lo0=250,lo1=2600,width=3.2,a=None):
    """crossfaded band-limited noise sweep"""
    n=int(dur*SR); src=rng.normal(0,1,n)
    K=9; cents=np.geomspace(lo0,lo1,K) if up else np.geomspace(lo1,lo0,K)
    out=np.zeros(n); t=np.linspace(0,1,n)
    for k,fc in enumerate(cents):
        band=bp(src,fc/width,fc*width,2)
        pos=k/(K-1)
        w=np.clip(1-np.abs(t-pos)*(K-1),0,1)
        out+=band*w
    e=env(n,a if a else dur*0.35,dur*0.55,0,dur*0.25,1.6) if up else env(n,0.004,dur*0.9,0,dur*0.1,2.0)
    return out*e*amp

def click(amp=1.0,f=2200,dur=0.05):
    n=int(dur*SR)
    s=bp(rng.normal(0,1,n),f*0.5,f*3,2)*env(n,0.0005,dur*0.5,0,dur*0.4,5)
    s+=np.sin(2*np.pi*np.linspace(0,f*dur,n))*env(n,0.0005,dur*0.25,0,dur*0.3,6)*0.4
    return s*amp

def impact(amp=1.0,body=70,dur=1.1,bright=0.6):
    s=sub(body*2.6,body*0.55,dur,1.0)
    s+=noiseband(0.10,900,9000,0.42*bright,0.0006,0.05,5)[:len(s)].__add__(0) if False else 0
    tr=noiseband(0.14,500,11000,0.45*bright,0.0005,0.07,5)
    s[:len(tr)]+=tr
    cl=lp(rng.normal(0,1,int(0.25*SR)),300)*env(int(0.25*SR),0.001,0.2,0,0.05,2.5)*0.5
    s[:len(cl)]+=cl
    return s*amp

def tone(f,dur,amp=1.0,a=0.01,d=None,harm=(1,0.4,0.18)):
    n=int(dur*SR);t=np.arange(n)/SR;s=np.zeros(n)
    for i,h in enumerate(harm): s+=np.sin(2*np.pi*f*(i+1)*t)*h
    return s*env(n,a,d if d else dur*0.8,0,dur*0.2,2.0)*amp

def riser(dur,amp=1.0,f0=90,f1=1400):
    n=int(dur*SR);t=np.arange(n)/SR
    f=f0*(f1/f0)**((t/dur)**1.8)
    s=np.sin(2*np.pi*np.cumsum(f)/SR)*0.35
    s+=whoosh(dur,0.75,True,200,5000)
    # rising shepard-ish shimmer
    for k,mult in enumerate([1,1.5,2.01]):
        s+=np.sin(2*np.pi*np.cumsum(f*mult)/SR)*0.09*(t/dur)
    return s*(np.linspace(0,1,n)**1.6)*amp

# ---------------- arrangement ----------------
SUB=lambda *a,**k:(L,R)
hits=[]
def HIT(t,amp=1.0,body=70,pan=0,bright=0.6):
    s=impact(amp,body,1.1,bright); add(L,R,s,t,-abs(pan),1); add(R,L,s,t,0,0)  # placeholder
# simpler stereo add
def P(sig,t0,pan=0.0,g=1.0):
    gl=g*np.cos((pan+1)*np.pi/4); gr=g*np.sin((pan+1)*np.pi/4)
    i=int(t0*SR); n=min(len(sig),N-i)
    if i<0 or n<=0: return
    L[i:i+n]+=sig[:n]*gl*1.414; R[i:i+n]+=sig[:n]*gr*1.414

# --- bed: low drone + pulse
t=np.arange(N)/SR
drone=np.sin(2*np.pi*55*t)*0.055+np.sin(2*np.pi*82.5*t)*0.03+np.sin(2*np.pi*110*t)*0.02
drone*=np.clip(np.minimum(t/1.2,(DUR-t)/1.0),0,1)
drone=lp(drone,420)
L+=drone*0.9; R+=drone*0.9

# pulse 120bpm from 2.10
for i in range(0,70):
    bt=2.10+i*0.25
    if bt>14.2: break
    strong = (i%4==0)
    P(sub(130,46,0.22,0.30 if strong else 0.14,2.0),bt,0,1)
    if i%2==1: P(noiseband(0.05,3000,11000,0.05,0.0005,0.03,6),bt,0.15,1)

# --- S1 ignition
P(riser(0.60,0.42,70,900),0.00,0,1)
P(impact(0.95,62,1.3,0.7),0.60,0,1)
P(whoosh(0.55,0.30,True,300,3500),0.26,-0.3,1)
for i in range(9):
    P(click(0.085,1700+i*120,0.045),1.00+i*0.055,(i%3-1)*0.35,1)
for i in range(5):
    P(click(0.045,2600+i*200,0.03),1.50+i*0.07,0.4,1)
P(whoosh(0.34,0.55,True,400,6000),1.80,0,1)

def slam(t0,amp=1.0,body=60,pan=0):
    P(impact(amp,body,1.0,0.75),t0,pan,1)
    P(noiseband(0.22,1800,12000,0.10*amp,0.0006,0.12,4),t0,pan,1)
    P(whoosh(0.26,0.34*amp,False,500,7000),t0-0.22,-pan,1)

slam(2.10,1.00,58,0)
slam(2.64,0.88,72,-0.25)
slam(3.12,0.92,52,0.25)
for i,dly in enumerate([0.0,0.07,0.14]):
    slam(3.58+dly,0.55-0.08*i,66-i*8,(i-1)*0.4)

# --- S3 cards
P(whoosh(0.40,0.45,True,350,4200),4.12,0,1)
for i,d in enumerate([0.00,0.07,0.14,0.21,0.27,0.33]):
    P(noiseband(0.30,420+i*260,3200+i*700,0.17,0.004,0.16,3),4.22+d,(i%3-1)*0.45,1)
    P(click(0.05,1300+i*260,0.04),4.25+d,(i%3-1)*0.45,1)
P(riser(0.80,0.34,120,1800),5.40,0,1)
P(click(0.16,1500,0.06),5.95,0,1)
P(impact(0.55,80,0.8,0.5),6.15,0,1)
P(whoosh(0.30,0.55,False,600,9000),6.14,0.4,1)

# --- S4 burst
P(impact(1.15,48,1.6,0.85),6.42,0,1)
P(noiseband(1.25,300,13000,0.26,0.004,1.1,2.0),6.44,0,1)
P(riser(1.35,0.46,110,2600),6.48,0,1)
for i in range(16):
    P(noiseband(0.22,700+rng.integers(0,5000),9000,0.055,0.003,0.12,3),6.55+i*0.055,float(rng.uniform(-0.8,0.8)),1)
P(whoosh(0.52,0.62,False,350,8000),7.76,0,1)   # suck
P(impact(1.05,55,1.4,0.7),8.30,0,1)
P(tone(220,0.9,0.10,0.01,0.7,(1,0.3,0.12)),8.32,0,1)

# --- S5 grid
P(whoosh(0.28,0.30,True,500,5000),8.46,0,1)
for i in range(8):
    P(click(0.115,1150+i*145,0.05),8.72+i*0.055,((i%4)-1.5)/2.2,1)
    P(sub(170,70,0.1,0.07,1.5),8.72+i*0.055,0,1)
P(whoosh(0.34,0.42,True,450,6500),9.58,0,1)
P(impact(0.62,74,0.9,0.55),9.72,0,1)
P(whoosh(0.30,0.36,False,500,6000),10.46,0,1)
P(impact(0.55,64,0.8,0.5),10.82,0,1)

# --- S6 circle
P(noiseband(0.6,200,6000,0.14,0.004,0.5,2.2),11.00,0,1)
for i,f in enumerate([330,440,550]):
    P(tone(f,1.2,0.085,0.02,0.9,(1,0.25,0.1)),11.30+i*0.12,(i-1)*0.5,1)
for i in range(3):
    P(click(0.08,1900+i*260,0.04),11.32+i*0.12,(i-1)*0.5,1)
P(whoosh(0.34,0.40,False,420,7000),12.46,0,1)

# --- S7 end
P(impact(1.0,56,1.8,0.7),12.82,0,1)
for i in range(9):
    P(click(0.06,1500+i*110,0.04),13.00+i*0.035,(i%3-1)*0.3,1)
P(click(0.10,1200,0.05),13.52,0,1)
P(click(0.22,900,0.07),14.22,0,1)          # CTA click
P(sub(200,90,0.18,0.22,1.8),14.22,0,1)
P(tone(146.8,1.9,0.10,0.03,1.4,(1,0.45,0.2)),12.84,0,1)
P(tone(220.0,1.7,0.07,0.05,1.3,(1,0.3,0.12)),13.00,0,1)
P(tone(293.7,1.5,0.05,0.08,1.2,(1,0.3,0.1)),13.20,0,1)

# ---------------- bus processing ----------------
def reverb(x,dur=1.1,mix=0.16,pre=0.012):
    n=int(dur*SR)
    ir=rng.normal(0,1,n)*np.exp(-np.linspace(0,7,n))
    ir=lp(ir,5200); ir[:int(pre*SR)]=0; ir/=np.max(np.abs(ir))+1e-9
    w=fftconvolve(x,ir)[:len(x)]
    w/= (np.max(np.abs(w))+1e-9); w*=np.max(np.abs(x))
    return x*(1-mix)+w*mix

L=reverb(L,1.2,0.17); R=reverb(R,1.25,0.17)
L=hp(L,28); R=hp(R,28)

# gentle limiter
def limit(x,th=0.92):
    x=np.tanh(x/ (th*1.25))*th*1.25
    return x
mx=max(np.max(np.abs(L)),np.max(np.abs(R)))
L/=mx; R/=mx
L=limit(L*0.95); R=limit(R*0.95)
# fade edges
fi=int(0.02*SR); fo=int(0.35*SR)
for b in (L,R):
    b[:fi]*=np.linspace(0,1,fi); b[-fo:]*=np.linspace(1,0,fo)**1.4

st=np.stack([L,R],axis=1)
pcm=(np.clip(st,-1,1)*32767).astype('<i2')
import wave
w=wave.open('audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes(pcm.tobytes()); w.close()
print('wrote audio.wav', st.shape, 'peak', float(np.max(np.abs(st))))
