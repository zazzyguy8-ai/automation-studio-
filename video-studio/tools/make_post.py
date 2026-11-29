"""plan.json -> the caption text that goes with the upload"""
import json, sys, os
from pathlib import Path
EP=Path(sys.argv[1]); plan=json.load(open(EP/"plan.json")); post=plan.get("post",{})
link=os.environ.get("KAKOBUY_LINK","").strip()
tags=post.get("hashtags") or ["reselling","kakobuy","haul","sidehustle","fyp"]
body=post.get("caption") or plan.get("title","")
print(body)
if link: print(f"\n{link}")
print("\n"+" ".join("#"+t.lstrip("#") for t in tags))
