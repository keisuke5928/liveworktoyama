#!/usr/bin/env python3
"""Render the shots of a realistic reel and join them -> _reels/.bl/<name>/bg.mp4. Needs plan.json (written by tools/make_guide_reel.mjs).
  python3 tools/blender/film.py <name>     Blender (bpy, free) is installed once in _reels/.bl/venv. Finished pictures are kept, so it can be stopped and started again."""
import json, math, os, shutil, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; BL = ROOT/'_reels/.bl'; HERE = Path(__file__).parent; PY = BL/'venv/bin/python'; FPS = 24
if not PY.exists(): subprocess.run(['uv', 'venv', '-q', '-p', 'python3.13', BL/'venv'], check=True); subprocess.run(['uv', 'pip', 'install', '-q', '-p', PY, 'bpy', 'numpy', 'scipy', 'pillow', 'opencv-python-headless'], check=True)
if not (BL/'land.jpg').exists(): subprocess.run([PY, HERE/'peaks.py', BL], check=True)
PH = 'https://dl.polyhaven.org/file/ph-assets/'                                      # real skies, a room and a wooden table (Poly Haven, CC0)
(BL/'ph').mkdir(exist_ok=True)
for name, url in [*((f'{h}.hdr', f'HDRIs/hdr/2k/{h}_2k.hdr') for h in ('kloofendal_48d_partly_cloudy_puresky', 'belfast_sunset_puresky', 'brown_photostudio_02')), *((f'dark_wood_{k}.jpg', f'Textures/jpg/2k/dark_wood/dark_wood_{k}_2k.jpg') for k in ('diff', 'nor_gl', 'rough'))]:
    if not (BL/'ph'/name).exists(): subprocess.run(['curl', '-sfL', '-o', BL/'ph'/name, PH+url], check=True)
if not (BL/'fishphoto/photofish.json').exists():                                          # real fish photos (CC BY 4.0, see fishphoto/README.md), cut out once
    shutil.copytree(HERE/'fishphoto', BL/'fishphoto', dirs_exist_ok=True); subprocess.run([PY, HERE/'photofish.py', BL/'fishphoto'], check=True)
work = BL/sys.argv[1]; txt = (work/'plan.json').read_text(); plan = json.loads(txt); env = {'W': '720', 'H': '1280', 'S': '10', **os.environ, 'DATA': str(BL)}; PIC = (json.loads((ROOT/'content/reels'/(sys.argv[1]+'.json')).read_text()).get('map') or {}).get('pictures', {}); SEA = {'hero', 'anchovy', 'aji', 'buri'}; seen = []; need = {}
total = round(plan['dur']*FPS); cuts = [round(s['t']*FPS) for s in plan['shots']]+[total]; frames = []
for s, a, b in zip(plan['shots'], cuts, cuts[1:]): need[s['scene']] = max(need.get(s['scene'], 0), b-a); frames += [(s['scene'], i) for i in range(b-a)]
for k, n in need.items():
    raw = work/k; cmd = [PY, HERE/'shots.py', k, str(math.ceil(n/FPS*10)/10), '0', str(n), '1', raw]; raw.mkdir(exist_ok=True)
    if k in PIC: subprocess.run([PY, HERE/'living.py', k, ROOT/PIC[k], str(n), raw], check=True)   # a still picture brought to life
    elif len(list(raw.glob('*.png'))) < n: print('render', k, n, flush=True); subprocess.run(list(map(str, cmd)), check=True, env=env if k not in SEA else {**env, 'W': '1080', 'H': '1920', 'S': '8'}, stdout=subprocess.DEVNULL)
    if k == 'mountain': (work/(k+'_p')).mkdir(exist_ok=True); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw/'%04d.png', '-start_number', '0', '-vf', 'eq=contrast=1.16:saturation=1.25', work/(k+'_p')/'%04d.png'], check=True)      # clear winter air
    if k in SEA: subprocess.run([PY, HERE/'post.py', raw, work/(k+'_p')], check=True)
lst = work/'list.txt'; lst.write_text(''.join(f"file '{work/(k+'_p' if k in SEA or k == 'mountain' else k)}/{i:04d}.png'\nduration {1/FPS:.6f}\n" for k, i in frames))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-r', str(FPS), '-f', 'concat', '-safe', '0', '-i', lst, '-vf', f'scale=1080:1920:flags=lanczos,fps={FPS}', '-frames:v', str(total), '-c:v', 'libx264', '-crf', '15', '-g', '24', '-pix_fmt', 'yuv420p', work/'bg.mp4'], check=True)
(work/'bg.json').write_text(txt); print('made', work/'bg.mp4', total, 'frames')
