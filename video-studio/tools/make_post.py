"""plan.json -> the caption that goes with the upload.

The affiliate link comes from $KAKOBUY_LINK, else channel.json. It is a
public referral link, not a secret, so it lives in the repo.
"""
import json, os, sys
from pathlib import Path

EP = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent
plan = json.load(open(EP / "plan.json"))
post = plan.get("post", {})

channel = {}
cf = ROOT / "channel.json"
if cf.exists():
    channel = json.load(open(cf))

link = (os.environ.get("KAKOBUY_LINK") or channel.get("affiliateLink") or "").strip()
tags = post.get("hashtags") or channel.get("defaultHashtags") or ["reselling", "kakobuy"]

print(post.get("caption") or plan.get("title", ""))
if link:
    print(f"\n{link}")
print("\n" + " ".join("#" + t.lstrip("#") for t in tags))
