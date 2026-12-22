#!/usr/bin/env python3
"""Make a short vertical background clip for a guide reel with fal.ai (owner 2026-12-20: daily guide videos).

  python3 tools/fal_clip.py content/reels/<slug>.json      # writes the clip to the "video" path in the JSON
  python3 tools/fal_clip.py content/reels/<slug>.json --estimate

Uses the fal MCP relay (https://mcp.fal.ai/mcp-relay). The fal API key is never stored here: the network
proxy adds it to requests to mcp.fal.ai. Model: MiniMax text-to-video, 9:16, 768P, 6 s (about 0.48 USD).
The prompt is the JSON "prompt" plus a fixed style line (no text, no logos, no faces).
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://mcp.fal.ai/mcp-relay"
ENDPOINT = "minimax/h3-max/text-to-video"
STYLE = ("Vertical 9:16, cinematic, soft natural light, shallow depth of field, calm and warm mood, slow smooth camera "
         "movement, realistic, no text, no letters, no logos, no signs, no readable writing, no faces visible")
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


def main():
    cfg_path = Path(sys.argv[1])
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    if cfg.get("scenes"):
        raise SystemExit("this reel is motion graphics (scenes): no clip needed, run tools/make_guide_reel.mjs")
    inp = {"prompt": f"{cfg['prompt'].rstrip('. ')}. {STYLE}", "duration": 6, "resolution": "768P", "aspect_ratio": "9:16"}
    rpc("initialize", {"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "lwt", "version": "1"}})
    if "--estimate" in sys.argv:
        print(json.dumps(tool("estimate_cost", {"endpoint_id": ENDPOINT, "input": inp}), indent=1)[:600])
        return 0
    sub = tool("submit_jobs", {"requests": [{"index": 0, "endpoint_id": ENDPOINT, "input": inp}]})
    jobs = sub.get("jobs") or []
    if not jobs or not jobs[0].get("request_id"):
        raise SystemExit(f"fal did not accept the job: {json.dumps(sub)[:600]}")
    rid = jobs[0]["request_id"]
    print(f"submitted {rid}")
    video = None
    for _ in range(12):
        out = tool("wait_for_jobs", {"jobs": [{"endpoint_id": ENDPOINT, "request_id": rid}], "timeout_seconds": 55})
        s = json.dumps(out)
        import re
        m = re.search(r'https://[^"\s]+\.mp4', s)
        if m:
            video = m.group(0)
            break
        if '"failed"' in s or '"error"' in s.lower() and '"completed"' not in s:
            raise SystemExit(f"fal job failed: {s[:600]}")
        time.sleep(5)
    if not video:
        raise SystemExit("fal job did not finish in time")
    dest = ROOT / cfg["video"]
    dest.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(video, dest)
    print(f"saved {dest.relative_to(ROOT)} ({dest.stat().st_size / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
