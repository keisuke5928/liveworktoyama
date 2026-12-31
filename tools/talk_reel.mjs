// "Things that talk to you" guide reels (2026-12-31, the owner asked for videos in the style that spreads now: an everyday thing with a
// face that complains and warns you). Free: own 3D models, voices made here. Used by tools/make_guide_reel.mjs when the JSON has "talk".
// content/reels/<id>.json: {"id": <file name>, "guide", "hook", "hook_easy", "points", "cta", "sources": [...], "cover_ms",
//   "talk": {"end_voice", "end_set", "end_who", "shots": [{"set": "pipe"|"tap"|"heater"|"car"|"raicho" (our fixed character, with an April-May calendar), "who": voice, "tag": [en, ja],
//     "lines": [{"voice", "title": [one or two lines], "easy", "mood": -1 angry .. 1 sad}]}]}}
// The things only say what the guide says. The second line's start is given to the scene as cue2 (a window opens, a shovel digs).
// title: *word* yellow. Text stays in the Instagram safe area.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b>$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;

export function composeTalk(cfg, root) {
  const v = cfg.talk, vdir = path.join(root, '_reels/.tts/out', cfg.id);
  const all = [...v.shots, { set: v.end_set, who: v.end_who, end: 1, lines: [{ voice: v.end_voice, title: cfg.cta_lines, easy: 'くわしくは プロフィールの リンクから' }] }];
  const texts = all.flatMap((s) => s.lines.map((l) => ({ text: l.voice, voice: s.who, speed: l.speed || v.speed || 1.12 })));
  fs.mkdirSync(vdir, { recursive: true }); fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  const sp = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }));
  let t = 0, n = 0, body = '', js = '', trk = 1; const shots = [], voices = [], sfx = [];
  all.forEach((s, k) => {
    const t0 = t, o = { t, set: s.set, lines: [], moods: s.lines.map((l) => l.mood ?? null), end: s.end };
    s.lines.forEach((l, j) => {
      const id = `l${k}_${j}`, at = r3(t + (n ? 0.1 : 0.04)), sec = sp[n].sec, d = r3(Math.ceil((sec + (s.end ? 1.5 : 0.16)) * 30) / 30);
      o.lines.push(r3(t)); voices.push({ n, t: at, sec, shot: k, mouth: sp[n].mouth });
      const big = Math.min(108, Math.floor(900 / (Math.max(...l.title.map((x) => x.replace(/\*/g, '').length)) * 0.55)));
      body += `<section class="clip sc" id="${id}" data-start="${r3(t)}" data-duration="${d}" data-track-index="${trk++}"><div class="hd${s.tag ? '' : ' nt'}" id="${id}h">${s.tag ? `<p class="tag">${esc(s.tag[0])} <i>${esc(s.tag[1])}</i></p>` : ''}<p class="tt" style="font-size:${big}px">${l.title.map(rich).join('<br>')}</p><p class="ez">${esc(l.easy)}</p></div>${s.end ? '<div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">Follow for Toyama tips</p><p class="aiv">AI voices · 3D animation · AIの こえ</p></div>' : ''}</section>\n`;
      if (n) js += `tl.fromTo("#${id}h",{scale:.82,opacity:0},{scale:1,opacity:1,duration:.2,ease:"back.out(2.2)"},${r3(t + 0.04)});`;
      if (n) sfx.push(j ? ['pop', t + 0.05, 0.4] : ['whoosh', t, 0.35]);
      t = r3(t + d); n++;
    });
    if (o.lines[1] !== undefined) o.cue2 = r3(o.lines[1] - t0);
    o.d = r3(t - t0); shots.push(o);
  });
  js += `tl.fromTo("#ende",{y:40,opacity:0},{y:0,opacity:1,duration:.3,ease:"power3.out"},${r3(shots.at(-1).t + 0.4)});`;
  const edge = (w) => `-webkit-text-stroke:${w}px #0b1a2e;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#0d1d38}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}#gl{position:absolute;inset:0;width:1080px;height:1920px}
#logo{position:absolute;left:70px;top:176px;height:60px;filter:brightness(0) invert(1) drop-shadow(0 2px 6px rgba(0,0,0,.6))}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%}
.hd{position:absolute;left:90px;top:276px;width:900px;text-align:center}.nt{top:304px}.tt{line-height:1.02;letter-spacing:-.02em;white-space:nowrap;${edge(22)}}.tt b{font-weight:900;color:#ffd84d}
.ez{font-family:Zen;font-size:46px;line-height:1.3;margin-top:12px;word-break:keep-all;${edge(13)}}
.tag{display:inline-block;background:#ffd84d;color:#0b1a2e;border-radius:40px;padding:6px 30px;font-size:38px;line-height:1.25;margin-bottom:12px}.tag i{font-family:Zen;font-style:normal;font-size:33px}
.ecard{position:absolute;left:140px;width:800px;top:950px;text-align:center}.url{font-size:78px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:14px;background:#ffd84d;color:#0b1a2e;border:6px solid #0b1a2e;border-radius:60px;padding:16px 44px;font-size:50px}.aiv{font-size:30px;margin-top:12px;${edge(9)}}`;
  const LEAD = { pop: 0.11, whoosh: 0.065 };
  const audio = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${f === 'pop' ? 0.6 : 0.5}" data-track-index="${191 + (i % 4)}" data-volume="${r3(a * 0.6)}"></audio>`).join('')
    + voices.map((x) => `<audio id="vo${x.n}" src="assets/vo${x.n}.wav" data-start="${x.t}" data-duration="${r3(x.sec)}" data-track-index="${200 + (x.n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
<canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="0.28"></audio>${audio}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, dur: t, voices: voices.map(({ t: a, shot, mouth }) => ({ t: a, shot, mouth })) })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);${js}tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script><script src="assets/three.min.js"></script><script src="assets/scene.js"></script></body></html>`;
  return { html, body, dur: t, clicks: [], files: voices.map((x) => [path.join(vdir, `${x.n}.wav`), `vo${x.n}.wav`]), scene: path.join(root, 'tools/talk_scene.js') };
}
