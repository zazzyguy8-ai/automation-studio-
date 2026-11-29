"""plan.json -> captions.ass  (word-by-word, pop-in, key words in yellow)"""
import json, sys
from pathlib import Path
EP = Path(sys.argv[1]); W,H = 720,1280
plan = json.load(open(EP/"plan.json"))
HITS = set((plan.get("post",{}).get("hilite") or
            ["free","sold","gone","bio","twice","nothing","zero"]))
def ts(t): t=max(0.0,t); return f"{int(t//3600)}:{int(t%3600//60):02d}:{t%60:05.2f}"
head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Montserrat ExtraBold,70,&H00FFFFFF,&H00FFFFFF,&H00141414,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,5,24,24,0,1
Style: Hit,Montserrat ExtraBold,76,&H003BE0FF,&H003BE0FF,&H00141414,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,5,24,24,0,1
Style: Hud,Montserrat ExtraBold,38,&H00FFFFFF,&H00FFFFFF,&H00141414,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
out=[]
for l in plan["lines"]:
    span = max(min(l.get("spoken", l["t1"]-l["t0"])+0.10, l["t1"]-l["t0"]+0.2),
               0.9*(l["t1"]-l["t0"]))
    words = l["text"].split()
    w=[len(x)+1.6 for x in words]; tot=sum(w)
    y=int(H*l.get("capY",0.765)); t=l["t0"]
    for word,wt in zip(words,w):
        d=span*wt/tot
        key=word.strip('.,!?€$').lower()
        style='Hit' if (key in HITS or key.replace('.','').isdigit()) else 'Cap'
        out.append(f"Dialogue: 0,{ts(t)},{ts(t+d)},{style},,0,0,0,,"
                   rf"{{\pos({W//2},{y})\fscx88\fscy88\t(0,70,\fscx100\fscy100)}}{word}")
        t+=d
(EP/"captions.ass").write_text(head+"\n".join(out)+"\n")
print(f"captions: {len(out)} events")

# ---------------------------------------------------------------- HUD
# A story can carry a running counter: [{"t":0,"l":"DAY 1","r":"€ 40"}, ...]
# Each entry shows from its t until the next one. Drawn into the same .ass
# file, so changing the numbers never costs a re-render.
from PIL import ImageFont
FONT_PATH = "/usr/share/fonts/opentype/montserrat/Montserrat-ExtraBold.otf"
hud = plan.get("hud") or []
if hud:
    f = ImageFont.truetype(FONT_PATH, 38)
    def width(t): b=f.getbbox(t); return b[2]-b[0]
    ev=[]
    TOP, Hh, PAD = 64, 62, 26
    for i,h in enumerate(hud):
        t0=h["t"]; t1=hud[i+1]["t"] if i+1<len(hud) else plan["total"]
        for side in ("l","r"):
            txt=h.get(side)
            if not txt: continue
            w=width(txt)+PAD*2
            x0 = 36 if side=="l" else W-36-w
            cx = x0+w/2
            ev.append(f"Dialogue: 0,{ts(t0)},{ts(t1)},Cap,,0,0,0,,"
                      rf"{{\an7\pos(0,0)\c&H1A1A1A&\alpha&H44&\bord0\shad0\p1}}"
                      f"m {x0:.0f} {TOP} l {x0+w:.0f} {TOP} {x0+w:.0f} {TOP+Hh} {x0:.0f} {TOP+Hh}"
                      r"{\p0}")
            ev.append(f"Dialogue: 1,{ts(t0)},{ts(t1)},Hud,,0,0,0,,"
                      rf"{{\an5\pos({cx:.0f},{TOP+Hh/2:.0f})}}{txt}")
    with open(EP/"captions.ass","a") as fh:
        fh.write("\n".join(ev)+"\n")
    print(f"hud: {len(ev)} events")
