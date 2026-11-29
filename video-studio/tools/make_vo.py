"""plan.json -> vo/vo.wav  (local neural TTS, each line fitted to its window)"""
import json, subprocess, sys
from pathlib import Path
EP = Path(sys.argv[1])
VOICE = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent.parent/"voices"/"en-us-ryan-high.onnx"
plan = json.load(open(EP/"plan.json"))
WORK = EP/"vo"; WORK.mkdir(parents=True, exist_ok=True)

def dur(p):
    return float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration",
        "-of","csv=p=0",str(p)],capture_output=True,text=True).stdout.strip())

parts=[]
for i,l in enumerate(plan["lines"]):
    win = l["t1"]-l["t0"]
    raw = WORK/f"r{i:03d}.wav"
    subprocess.run(["python3","-I","-m","piper","-m",str(VOICE),"--length-scale","0.95","-f",str(raw)],
                   input=l["text"], text=True, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tempo = max(0.80, min(dur(raw)/win, 1.30))
    fit = WORK/f"f{i:03d}.wav"
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(raw),"-filter:a",f"atempo={tempo:.4f}",
                    "-ar","44100","-ac","2",str(fit)],check=True)
    l["spoken"] = dur(fit)
    parts.append((l["t0"],fit))

ins,filt = [],[]
for n,(s,f) in enumerate(parts):
    ins += ["-i",str(f)]
    filt.append(f"[{n}:a]adelay={int(s*1000)}|{int(s*1000)}[d{n}]")
filt.append("".join(f"[d{n}]" for n in range(len(parts))) +
            f"amix=inputs={len(parts)}:normalize=0:dropout_transition=0[vo]")
subprocess.run(["ffmpeg","-v","error","-y",*ins,"-filter_complex",";".join(filt),
                "-map","[vo]","-t",str(plan["total"]),"-ar","44100","-ac","2",str(WORK/"vo.wav")],check=True)
json.dump(plan, open(EP/"plan.json","w"), indent=1)
over = [i for i,l in enumerate(plan["lines"]) if l["spoken"] > (l["t1"]-l["t0"])+0.25]
print(f"vo: {len(parts)} lines" + (f"  OVERRUN at {over}" if over else ""))
