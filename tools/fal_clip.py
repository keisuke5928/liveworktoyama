#!/usr/bin/env python3
"""Make the background pictures of a reel with fal.ai: one picture for every scene (owner 2026-12-29).

  python3 tools/fal_clip.py content/reels/<slug>.json   # guide reel: "images" has one prompt per scene (hook, 3 points, end)
  python3 tools/fal_clip.py <news id>                   # news reel: "reel_images" in meta.json, one prompt per point
  add --only 2,4 to make some of them again (after a look), --estimate to see the price

Writes _reels/fal/<slug or id>-<scene number>.jpg. Pictures that exist are kept, so a second run costs nothing.
Uses the fal MCP relay (https://mcp.fal.ai/mcp-relay). The fal API key is never stored here: the network
proxy adds it to requests to mcp.fal.ai. Model: google/nano-banana-3, 9:16, 2K (about 0.07 USD a picture).
Each prompt gets a fixed style line (no text, no logos, no faces). Always look at the pictures before posting.
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://mcp.fal.ai/mcp-relay"
ENDPOINT = "google/nano-banana-3"
STYLE = ("Photorealistic editorial photograph, vertical 9:16, everyday life in Japan, soft natural light, shallow depth of "
         "field, calm and warm mood, 35mm. The main subject is in the upper half of the picture, the lower half is a simple surface or blurred. No faces "
         "visible, no text, no letters, no numbers, no logos, no signs, no readable writing, no flags")
HDR = {"content-type": "application/json", "accept": "application/json, text/event-stream",
       "Authorization": "Key proxy-injected"}  # replaced by the network proxy
SID = None


def rpc(method, params, rid=1):
    global SID
    h = dict(HDR)
    if SID:
        h["mcp-session-id"] = SID
    req = urllib.request.Request(URL, data=json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode(), headers=h)
    with urllib.request.urlopen(req, timeout=180) as r:
        SID = SID or r.headers.get("mcp-session-id")
        body = r.read().decode()
    for line in body.splitlines():
        if line.startswith("data: "):
            d = json.loads(line[6:])
            if "error" in d:
                raise SystemExit(f"fal error: {d['error']}")
            return d.get("result", {})
    return {}


def tool(name, args):
    res = rpc("tools/call", {"name": name, "arguments": args}, 2)
    text = "".join(c.get("text", "") for c in res.get("content", []))
    if res.get("isError"):
        raise SystemExit(f"fal {name} failed: {text[:500]}")
    try:
        return json.loads(text)
    except ValueError:
        return {"text": text}


def scenes(arg):
    """(name, {scene number: prompt}) of a guide reel or a news article."""
    if arg.endswith(".json"):
        cfg = json.loads(Path(arg).read_text(encoding="utf-8"))
        if cfg.get("scenes"):
            raise SystemExit("this reel is motion graphics (scenes): no pictures needed, run tools/make_guide_reel.mjs")
        if (cfg.get("map") or {}).get("picture_prompts"):  # film reels made from stills: one prompt per scene name
            global STYLE  # the words are at the top of these reels, so the subject has to be lower
            STYLE = STYLE.replace("The main subject is in the upper half of the picture, the lower half is a simple surface or blurred",
                                  "The main subject is small and in the lower half of the picture, the upper 45 percent is empty calm background")
            return cfg["id"], cfg["map"]["picture_prompts"]
        if not cfg.get("images"):
            raise SystemExit('write "images" in the JSON first: one prompt for every scene (hook, each point, end)')
        return cfg["guide"], dict(enumerate(cfg["images"], 1))
    meta = json.loads((ROOT / "content/news" / arg / "meta.json").read_text(encoding="utf-8"))
    # scene 1 is the article's own photo and the last one a real Toyama photo, so the points start at 2
    return arg, dict(enumerate(meta.get("reel_images") or [], 2))


def main():
    args = sys.argv[1:]
    only = args[args.index("--only") + 1] if "--only" in args else ""
    name, todo = scenes(args[0])
    out = {n: ROOT / f"_reels/fal/{name}-{n}.jpg" for n in todo}
    again = {int(x) if x.isdigit() else x for x in only.split(",") if x}
    todo = {n: p for n, p in todo.items() if (n in again if again else not out[n].exists())}
    if not todo:
        print("all pictures are there")
        return 0
    reqs = [{"index": k, "endpoint_id": ENDPOINT, "input": {"prompt": f"{p.rstrip('. ')}. {STYLE}", "aspect_ratio": "9:16",
             "resolution": "2K", "output_format": "jpeg", "num_images": 1}} for k, p in enumerate(todo.values())]
    rpc("initialize", {"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "lwt", "version": "1"}})
    if "--estimate" in args:
        cost = tool("estimate_cost", {"endpoint_id": ENDPOINT, "input": reqs[0]["input"]}).get("estimated_cost_usd")
        print(f"{len(reqs)} pictures, about {float(cost or 0) * len(reqs):.2f} USD")
        return 0
    jobs = tool("submit_jobs", {"requests": reqs}).get("jobs") or []
    if len(jobs) != len(reqs) or not all(j.get("request_id") for j in jobs):
        raise SystemExit(f"fal did not accept the jobs: {json.dumps(jobs)[:600]}")
    failed = []
    for n, job in zip(todo, sorted(jobs, key=lambda j: j["index"])):
        url = None
        for _ in range(8):
            got = json.dumps(tool("wait_for_jobs", {"jobs": [{"index": 0, "endpoint_id": ENDPOINT, "request_id": job["request_id"]}],
                                                    "timeout_seconds": 55}))
            m = re.search(r'https://[^"\\\s]+\.(?:jpe?g|png|webp)', got)
            if m:
                url = m.group(0)
                break
            if '"failed"' in got:
                break
            time.sleep(3)
        if not url:
            failed.append(n)
            continue
        out[n].parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(url, out[n])
        print(f"saved {out[n].relative_to(ROOT)}")
    if failed:
        raise SystemExit(f"no picture for scene {failed}: run again")
    return 0


if __name__ == "__main__":
    sys.exit(main())
