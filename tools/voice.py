#!/usr/bin/env python3
"""Read lines aloud with Kokoro-82M (Apache-2.0, runs here, no account, $0). Used by tools/versus_reel.mjs. 2026-12-30

  python3 tools/voice.py lines.json outdir     lines.json: [{"text", "voice", "speed"}] -> outdir/0.wav, 1.wav ... and lengths on stdout
Model and packages are downloaded once to _reels/.tts (not committed). Every line is kept by its text, so only new lines are made.
A Japanese name that is read wrong can carry its sound: "[Kurobe](/kˈuːɹoʊbˌeɪ/) City" (IPA, the way espeak writes it).
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
import urllib.request
import venv
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent / "_reels/.tts"
URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FILES = ("kokoro-v1.0.onnx", "voices-v1.0.bin")
PY = HOME / "venv/bin/python"


def setup():
    HOME.mkdir(parents=True, exist_ok=True)
    if not PY.exists():
        venv.create(HOME / "venv", with_pip=True)
    if not (HOME / "ready").exists():
        subprocess.run([PY, "-m", "pip", "install", "-q", "kokoro-onnx==0.5.*", "soundfile"], check=True, stdout=sys.stderr)
        for f in FILES:
            tmp = HOME / (f + ".part")
            with urllib.request.urlopen(URL + f, timeout=120) as r, tmp.open("wb") as o:
                shutil.copyfileobj(r, o)
            tmp.rename(HOME / f)
        (HOME / "ready").touch()


def speak(lines, out):
    import numpy as np
    import soundfile as sf
    cache = HOME / "cache"
    cache.mkdir(exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    k, res = None, []
    for i, x in enumerate(lines):
        c = cache / (hashlib.sha1(json.dumps([x["text"], x["voice"], x["speed"]]).encode()).hexdigest() + ".wav")
        if not c.exists():
            if k is None:
                from kokoro_onnx import Kokoro
                k = Kokoro(str(HOME / FILES[0]), str(HOME / FILES[1]))
            lang, text, own = "en-gb" if x["voice"][0] == "b" else "en-us", x["text"], "](/" in x["text"]
            if own:
                text = "".join(p if j % 2 else (" " if p[:1] == " " else "") + k.tokenizer.phonemize(p, lang).strip() + (" " if p[-1:] == " " else "")
                               for j, p in enumerate(re.split(r"\[[^\]]+\]\(/([^/]+)/\)", text)) if p)
            a, sr = k.create(text, voice=x["voice"], speed=x["speed"], lang=lang, is_phonemes=own)
            loud = np.flatnonzero(np.abs(a) > 0.01)  # cut the silence around the words
            a = a[max(0, loud[0] - sr // 50): loud[-1] + sr // 12]
            rms = np.sqrt(np.mean(a[np.abs(a) > 0.02] ** 2))
            a = np.clip(a * (0.16 / rms), -0.97, 0.97)  # the same loudness for every voice
            sf.write(c, a, sr)
        a, sr = sf.read(c)
        shutil.copy(c, out / f"{i}.wav")
        n = sr // 30
        mouth = [round(min(1.0, float(np.sqrt(np.mean(a[j:j + n] ** 2))) / 0.22), 2) for j in range(0, len(a), n)]
        res.append({"sec": len(a) / sr, "mouth": mouth})  # how open the mouth is, 30 times a second
    print(json.dumps(res))


if __name__ == "__main__":
    if Path(sys.prefix) != HOME / "venv":
        setup()
        sys.exit(subprocess.run([PY, *sys.argv]).returncode)
    speak(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")), Path(sys.argv[2]))
