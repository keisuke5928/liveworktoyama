// "Map" reels (owner 2026-12-30: "make a Toyama video like this"): a camera flies over real terrain and satellite pictures, cuts the land
// open from the side, and labels, wind, clouds and snow explain one question. three.js + HyperFrames + tools/map_data.py + a local voice, $0.
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "map" (see why-toyama-snow.json):
//   id     the file name; guide = the guide it leads to
//   map.shots [{map:"wide"|"near"|"cut", cam:[from, to], lines:[{voice, title:[..], easy}], labels:[..], fx:[..], snow:[a, b]}]
//     cam     wide / near: [lon, lat, distance, pitch, heading (0 = looking north)];  cut: [km from the left, height m, distance]
//     labels  {at:[lon, lat, height m] or [km, height m] (cut), text, sub, kind:"pin"|"big"|"y"|"r", line: shown from this line, dx, dy (px)}
//     fx      wind, clouds, columns, towers, rise, fall (snow), current / bay / deep (fish; add low on the end card), melt (snow water), boat (drawn in tools/map_scene.js); snow = how white the land is, from -> to
//   map.film: true = realistic 3D film instead of the map: every shot has "scene" (tools/blender/shots.py) and labels are {xy:[x, y], text, sub, kind};
//     tools/blender/film.py renders the shots (about 10 s a picture, 24 a second) after the first run wrote the times
//   map.credit   the sources, shown small on the last card
// Every number on the screen must be in the guide or an official page (write them in "sources").
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;

export function composeMap(cfg, root) {
  const v = cfg.map, film = v.film, name = cfg.id, data = path.join(root, '_reels/.map'), vdir = path.join(root, '_reels/.tts/out', name);
  if (!film && !fs.existsSync(path.join(data, 'map.json'))) execFileSync('python3', ['tools/map_data.py', data], { cwd: root, stdio: 'ignore' });
  const texts = [];
  const add = (l) => texts.push({ text: l.voice || '', voice: v.narrator || 'af_heart', speed: v.speed || 1.08 }) - 1;
  const say = v.shots.map((s) => s.lines.map(add)), last = add({ voice: v.end_voice });
  fs.mkdirSync(vdir, { recursive: true });
  fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  // map.silent: true = music only; every line then has "sec" (and map.end_sec) instead of "voice"
  const secs = [...v.shots.flatMap((x) => x.lines.map((l) => l.sec)), v.end_sec], spoken = v.silent ? secs.map((sec) => ({ sec })) : JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }));
  let t = 0, body = '', js = '', trk = 1;
  const voices = [], sfx = [], shots = [], marks = [], clicks = [];
  const clip = (id, at, d, inner) => { body += `<section class="clip sc" id="${id}" data-start="${r3(at)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 40) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.28,ease:"back.out(1.7)"},${r3(at)});`; };
  const head = (id, l) => {
    const big = Math.min(104, Math.floor(900 / (Math.max(...l.title.map((x) => x.replace(/\*/g, '').length)) * 0.56)));
    return `<div class="hd" id="${id}"><p class="tt" style="font-size:${big}px">${l.title.map(rich).join('<br>')}</p><p class="ez">${esc(l.easy)}</p></div>`;
  };
  v.shots.forEach((s, k) => {
    let x = t + (k ? 0.28 : 0.1);
    const st = say[k].map((n) => { const a = r3(x); voices.push([n, a]); x += spoken[n].sec + 0.16; return a; });
    const d = r3(x - t + (s.hold || 0.12));
    s.lines.forEach((l, i) => {
      const a = i ? st[i] - 0.06 : t, b = i + 1 < st.length ? st[i + 1] - 0.06 : t + d;
      clip(`s${k}l${i}`, a, b - a, head(`s${k}h${i}`, l));
      if (k || i) pop(`#s${k}h${i}`, a + 0.02);
    });
    (s.labels || []).forEach((l, i) => {
      const a = l.line ? st[l.line] - 0.02 : t, id = `m${k}x${i}`;
      clip(id, a, t + d - a, `<div class="lb" id="${id}p"><span class="${l.kind || 'pin'}" id="${id}s">${rich(l.text)}${l.sub ? `<i>${esc(l.sub)}</i>` : ''}</span></div>`);
      if (film) js += `tl.set("#${id}p",{x:${l.xy[0]},y:${l.xy[1]}},0);`; else marks.push({ id: `${id}p`, at: l.at, dx: l.dx || 0, dy: l.dy || 0 });
      if (k || l.line) { pop(`#${id}s`, a + (l.line ? 0.05 : 0.3 + i * 0.12), 20); if (l.line) sfx.push(['pop', a + 0.05, 0.5]); }
    });
    if (k) {
      sfx.push(['whoosh', t, 0.45]);
      if (!film && v.shots[k - 1].map !== s.map) js += `tl.fromTo("#fl",{opacity:0},{opacity:1,duration:.16,ease:"power1.in"},${r3(t - 0.16)}).to("#fl",{opacity:0,duration:.34,ease:"power1.out"},${t});`;
    }
    shots.push({ t, d, scene: s.scene, map: s.map, cam: s.cam, fx: s.fx || [], snow: s.snow || [0, 0], st });
    if ((s.fx || []).includes('towers')) for (let i = 0; i < 12; i++) clicks.push([st.at(-1) + i * 0.1, 0.2]);
    t = r3(t + d);
  });
  const E = r3(Math.max(3.75, spoken[last].sec + 0.9)), z = v.shots.at(-1);
  voices.push([last, r3(t + 0.3)]);
  shots.push({ t, d: E, scene: v.end_scene, map: z.map, cam: film ? [] : v.end_cam || [z.cam[1], z.cam[1]], fx: v.end_fx || ['fall'], snow: [z.snow?.[1] || 0, z.snow?.[1] || 0], st: [] });
  clip('end', t, E, `${head('endh', { title: cfg.cta_lines, easy: 'くわしくは プロフィールの リンクから' })}<div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">${esc(cfg.follow || 'Follow for Toyama tips')}</p>${v.silent ? '' : '<p class="aiv">AI voice · AIの こえ</p>'}<p class="aiv cr">${esc(v.credit)}</p></div>`);
  pop('#endh', t + 0.1); pop('#ende', t + 0.4); sfx.push(['whoosh', t, 0.3], ['chime', t + 0.4, 0.4]);
  t = r3(t + E);
  const edge = (w) => `-webkit-text-stroke:${w}px #0b2447;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#8fc3ea}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
.sky{position:absolute;inset:0;background:linear-gradient(180deg,#3f86c8 0%,#6fadde 34%,#a9d2ef 56%)}.tx{position:absolute;left:0;top:0;width:8px;height:8px}
#gl{position:absolute;inset:0;width:1080px;height:1920px}#shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,28,60,.62) 0%,rgba(6,28,60,.42) 24%,rgba(6,28,60,0) 36%)}
#fl{position:absolute;inset:0;background:#f3f9fe;opacity:0}
#logo{position:absolute;left:70px;top:176px;height:64px;filter:brightness(0) invert(1)}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%}
.hd{position:absolute;left:90px;top:300px;width:900px;text-align:center}.tt{line-height:1.03;letter-spacing:-.02em;white-space:nowrap;${edge(20)}}.y{color:#ffd84d;font-weight:900}
.ez{font-family:Zen;font-size:42px;line-height:1.3;margin-top:12px;word-break:keep-all;${edge(12)}}
.lb{position:absolute;left:0;top:0;width:0;height:0;display:flex;align-items:center;justify-content:center}.lb span{flex:none;white-space:nowrap;text-align:center;border-radius:40px;padding:10px 26px;font-size:42px;line-height:1.1;background:#0b2447;border:4px solid #fff}
.lb i{display:block;font-family:Zen;font-style:normal;font-size:32px;line-height:1.25}.lb .big{border-radius:26px;font-size:92px;line-height:1;padding:16px 32px 14px;color:#ffd84d}.lb .big i{color:#fff;font-family:Nun,Zen;font-size:38px}
.lb .yl{background:#ffd84d;color:#0b2447;border-color:#0b2447}.lb .r{background:#b3261e}.lb .sm{font-size:30px;padding:6px 18px;border-width:3px}
.ecard{position:absolute;left:90px;width:900px;top:800px;text-align:center}.url{font-size:78px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:20px;background:#ffd84d;color:#0b2447;border:6px solid #0b2447;border-radius:60px;padding:18px 44px;font-size:52px}
.aiv{font-size:30px;margin-top:16px;${edge(9)}}.cr{font-size:28px;line-height:1.35;margin-top:8px}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${191 + (i % 4)}" data-volume="${r3(a * 0.55)}"></audio>`).join('')
    + (v.silent ? [] : voices).map(([n, a]) => `<audio id="vo${n}" src="assets/vo${n}.wav" data-start="${a}" data-duration="${r3(spoken[n].sec)}" data-track-index="${200 + (n % 2)}" data-volume="1"></audio>`).join('');
  if (film) {
    const work = path.join(root, '_reels/.bl', name), bg = path.join(work, 'bg.mp4'), plan = JSON.stringify({ dur: t, shots: shots.map((s) => ({ scene: s.scene, t: s.t, d: s.d })) });
    fs.mkdirSync(work, { recursive: true });
    fs.writeFileSync(path.join(work, 'plan.json'), plan);
    if (!process.env.REEL_CHECK_ONLY && (!fs.existsSync(bg) || fs.readFileSync(path.join(work, 'bg.json'), 'utf8') !== plan)) { console.error(`film not ready: run python3 tools/blender/film.py ${name}`); process.exit(1); }
    const page = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}#bg{position:absolute;inset:0;width:1080px;height:1920px;object-fit:cover}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
${fs.existsSync(bg) ? `<video id="bg" class="clip" src="assets/bg.mp4" data-start="0" data-duration="${t}" data-track-index="0" muted playsinline></video>` : ''}<div id="shade"></div><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="${v.silent ? 0.9 : 0.3}"></audio>${sounds}</div>
<script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script></body></html>`;
    return { html: page, body, dur: t, clicks, fps: 24, files: [...(v.silent ? [] : voices).map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]), ...(fs.existsSync(bg) ? [[bg, 'bg.mp4']] : [])] };
  }
  const info = JSON.parse(fs.readFileSync(path.join(data, 'map.json'), 'utf8'));
  for (const k of ['wide', 'near']) info[k].data = fs.readFileSync(path.join(data, `${k}.bin`)).toString('base64');
  fs.writeFileSync(path.join(vdir, 'grid.js'), `window.LWT_MAP=${JSON.stringify(info)};`);
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
${['wide', 'near', 'snow'].map((k) => `<img class="tx" id="tx-${k}" src="assets/${k}.jpg" alt="">`).join('')}<div class="sky"></div><canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas><div id="shade"></div><div id="fl"></div><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="0.3"></audio>${sounds}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, marks, dur: t })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script><script src="assets/three.min.js"></script><script src="assets/grid.js"></script><script src="assets/scene.js"></script></body></html>`;
  return { html, body, dur: t, clicks, scene: path.join(root, 'tools/map_scene.js'),
    files: [...voices.map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]), [path.join(vdir, 'grid.js'), 'grid.js'], ...['wide', 'near', 'snow'].map((k) => [path.join(data, `${k}.jpg`), `${k}.jpg`])] };
}
