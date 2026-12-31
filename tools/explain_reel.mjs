// "Explainer" guide reels (2026-12-31, the owner sent a screen recording: dark blue stage, glowing line drawings, a small white person,
// big numbers and words that change with the voice). Only the mechanism is used; the person, the drawings and the text are our own. Free.
// content/reels/<id>.json: {"id", "guide", "hook", "hook_easy", "points", "cta", "follow", "sources", "cover_ms", "caption",
//   "explain": {"voice", "speed", "note" (always on screen), "full" (money that fills the bar), "credit", "shots": [{
//     "lines": [{"say": [["spoken words", "words on screen"], ...], "easy"}],        *word* on screen = yellow
//     "money": {"label", "from", "to", "at", "to_xy": [x, y]}                          the bar at the top; the part that goes flies to to_xy
//     "people": [{"x", "s", "from" (walks in from this x), "hat", "ghost", "poses": [["0.0", "stand"], ["1.0", "think"]]}],
//     "items": [{"k": "icon"|"chip"|"big"|"split"|"follow", "at", "x", "y", ...}]}]}}
// "at" = "line.chunk" (0.1 = the second piece of the first line). x, y = the middle of the item. The floor is y 985; items stay in y 420-960.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b>$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;
const yen = (n) => `¥${n.toLocaleString('en-US')}`;
// line drawings on a 200 x 200 field: d = lines (drawn one after another), f = filled shapes behind them, w = lit windows
const win = (x, y, w = 16, h = 14) => `M${x} ${y}h${w}v${h}h${-w}z`;
export const ICONS = {
  factory: { d: ['M10 190V92l44 28V92l44 28V92l44 28V34h34v156z', 'M150 20c0-14 14-10 14-22', 'M84 190v-34h30v34'], w: [win(26, 136), win(52, 136), win(126, 136), win(148, 136)] },
  clock: { d: ['M100 18a82 82 0 1 0 .1 0z', 'M100 52v48l34 22', 'M100 28v8M100 164v8M28 100h8M164 100h8'] },
  slip: { d: ['M34 12h132v176l-22-14-22 14-22-14-22 14-22-14-22 14z', 'M56 44h50', 'M56 74h88M56 98h88M56 122h88', 'M56 148h40'] },
  house: { d: ['M12 98L100 22l88 76', 'M32 84v104h136V84', 'M84 188v-54h32v54'], w: [win(48, 112, 22, 22), win(130, 112, 22, 22)] },
  bowl: { d: ['M14 100h172c0 48-34 78-60 82H74C48 178 14 148 14 100z', 'M34 98c8-34 38-48 66-48s58 14 66 48', 'M128 14l-34 60M150 20l-38 56', 'M68 34c-8-8 8-12 0-22'] },
  bulb: { d: ['M100 14c-36 0-60 26-60 58 0 30 26 42 30 70h60c4-28 30-40 30-70 0-32-24-58-60-58z', 'M74 160h52M82 178h36', 'M84 142l-8-50 24 14 24-14-8 50'] },
  drop: { d: ['M100 12c34 46 60 76 60 110a60 60 0 0 1-120 0c0-34 26-64 60-110z', 'M68 124a32 32 0 0 0 28 32'] },
  phone: { d: ['M62 10h76a14 14 0 0 1 14 14v152a14 14 0 0 1-14 14H62a14 14 0 0 1-14-14V24a14 14 0 0 1 14-14z', 'M48 156h104M94 172h12', 'M74 92l18 18 36-40'] },
  train: { d: ['M48 16h104a16 16 0 0 1 16 16v100a24 24 0 0 1-24 24H56a24 24 0 0 1-24-24V32a16 16 0 0 1 16-16z', 'M32 92h136M100 40v52M60 40h80', 'M62 156l-26 34M138 156l26 34M50 176h100', 'M58 122h16M126 122h16'] },
  shirt: { d: ['M70 22l-56 32 18 42 24-10v96h88V86l24 10 18-42-56-32c-6 18-54 18-60 0z'] },
  ticket: { d: ['M60 70h80c30 0 46 74 28 92-16 14-34-24-48-24H80c-14 0-32 38-48 24-18-18-2-92 28-92z', 'M62 90v28M48 104h28', 'M134 94v.1M148 110v.1M126 116v.1'] },
  heart: { d: ['M100 178C40 136 18 104 18 70a42 42 0 0 1 82-14 42 42 0 0 1 82 14c0 34-22 66-82 108z'] },
  calendar: { d: ['M22 34h156v150H22z', 'M22 74h156', 'M60 18v30M140 18v30'] },
  envelope: { d: ['M14 44h172v118H14z', 'M14 44l86 66 86-66', 'M14 162l62-66M186 162l-62-66'] },
};

export function composeExplain(cfg, root) {
  const v = cfg.explain, vdir = path.join(root, '_reels/.tts/out', cfg.id), lines = v.shots.flatMap((s) => s.lines);
  fs.mkdirSync(vdir, { recursive: true }); fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(lines.map((l) => ({ text: l.say.map((x) => x[0]).join(' '), voice: v.voice || 'af_heart', speed: v.speed || 1.1 }))));
  const sp = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }));
  let t = 0, n = 0, body = '', js = '', trk = 1; const shots = [], voices = [], sfx = [];
  v.shots.forEach((s, k) => {
    const t0 = t, last = k === v.shots.length - 1, times = [];
    s.lines.forEach((l, j) => {
      const at = r3(t + (n ? 0.12 : 0.05)), sec = sp[n].sec, d = r3(Math.ceil((sec + (last && j === s.lines.length - 1 ? 1.6 : 0.24)) * 30) / 30);
      voices.push({ n, t: at, sec });
      // words change with the voice: a piece takes its share of the letters (and of the pause after a comma or a period)
      const w = l.say.map(([a]) => a.replace(/[^a-z]/gi, '').length + (/[.?!]$/.test(a) ? 5 : /,$/.test(a) ? 3 : 0)), sum = w.reduce((a, b) => a + b, 0) - (/[.?!]$/.test(l.say.at(-1)[0]) ? 5 : 0);
      let u = 0; const st = w.map((x) => { const y = at + (sec * u) / sum; u += x; return r3(y); }); st[0] = r3(t); times.push(st);
      l.say.forEach(([, show], i) => {
        const a = st[i], z = i + 1 < st.length ? st[i + 1] : r3(t + d), id = `c${n}_${i}`, size = Math.min(92, Math.floor(900 / (show.replace(/\*/g, '').length * 0.56)));
        body += `<section class="clip" id="${id}" data-start="${a}" data-duration="${r3(z - a)}" data-track-index="${trk++}"><p class="cap" id="${id}p" style="font-size:${size}px">${rich(show)}</p></section>\n`;
        if (n || i) js += `tl.fromTo("#${id}p",{scale:.86,opacity:.35},{scale:1,opacity:1,duration:.12,ease:"power2.out"},${a});`;
      });
      body += `<section class="clip" id="e${n}" data-start="${r3(t)}" data-duration="${d}" data-track-index="${trk++}"><p class="ez">${esc(l.easy)}</p></section>\n`;
      t = r3(t + d); n++;
    });
    const T = (a = '0.0') => { const [i, j] = String(a).split('.').map(Number); if (times[i]?.[j || 0] === undefined) throw new Error(`shot ${k}: no time ${a}`); return times[i][j || 0]; }, d = r3(t - t0);
    let h = '';
    (s.items || []).forEach((x, i) => {
      const id = `i${k}_${i}`, a = T(x.at), still = k === 0 && a === 0;
      const pos = `left:${x.x}px;top:${x.y}px`;
      if (x.k === 'icon') {
        const c = ICONS[x.n]; if (!c) throw new Error(`no drawing ${x.n}`); const z = x.w || 240;
        h += `<div class="it" id="${id}" style="${pos}"><svg class="ic ${x.c || ''}" width="${z}" height="${z}" viewBox="-6 -10 212 212" style="stroke-width:${r3(5 * 212 / z)}">${c.d.map((p, m) => `<path class="${m ? '' : 'bg'}" pathLength="1" d="${p}"/>`).join('')}${(c.w || []).map((p) => `<path class="lit" d="${p}"/>`).join('')}</svg></div>`;
        if (!still) js += `tl.fromTo("#${id} path:not(.lit)",{strokeDashoffset:1},{strokeDashoffset:0,duration:.45,stagger:.08,ease:"power2.inOut"},${a});${c.w ? `tl.fromTo("#${id} .lit",{opacity:0},{opacity:1,duration:.1,stagger:.07},${r3(a + 0.4)});` : ''}`;
      } else if (x.k === 'chip') h += `<div class="it" id="${id}" style="${pos}"><p class="chip ${x.c || ''}" style="font-size:${x.size || 46}px">${rich(x.t)}</p></div>`;
      else if (x.k === 'big') h += `<div class="it" id="${id}" style="${pos}"><p class="big ${x.c || ''}" style="font-size:${x.size || 130}px">${esc(x.t)}</p></div>`;
      else if (x.k === 'split') {
        const sum = x.parts.reduce((q, p) => q + p[1], 0); if (sum !== x.total) throw new Error(`split: the parts make ${sum}, not ${x.total}`);
        h += `<div class="it split" id="${id}" style="${pos}">${x.parts.map(([nm, val, col]) => `<div class="pt" style="width:${r3((900 * val) / sum)}px"><i style="background:${col}"></i><p>${esc(nm)}</p></div>`).join('')}</div>`;
        js += `tl.fromTo("#${id} i",{scaleX:0},{scaleX:1,duration:.3,stagger:.14,ease:"power2.out"},${a});`;
      } else if (x.k === 'follow') h += `<div class="it" id="${id}" style="${pos}"><p class="fol">+ ${esc(cfg.follow || 'Follow for Toyama tips')}</p></div>`;
      else throw new Error(`unknown item ${x.k}`);
      if (!still) { js += `tl.fromTo("#${id}",{${x.k === 'icon' ? 'scale:.9' : 'scale:.5,y:26,rotation:-3'},opacity:0},{${x.k === 'icon' ? 'scale:1' : 'scale:1,y:0,rotation:0'},opacity:1,duration:.28,ease:"back.out(1.9)"},${a});`; if (x.k !== 'icon') sfx.push(['pop', a, 0.34]); }
      if (x.out) js += `tl.to("#${id}",{opacity:0,scale:.9,duration:.18},${T(x.out)});`;
    });
    body += `<section class="clip" id="s${k}" data-start="${r3(t0)}" data-duration="${d}" data-track-index="${trk++}"><div class="st" id="s${k}b">${last ? `<p class="end">${esc(v.credit || '')}</p><p class="end two">AI voice · Animation made by us · AIの こえ</p>` : ''}${h}</div></section>\n`;
    if (!last) js += `tl.to("#s${k}b",{opacity:0,duration:.14},${r3(t - 0.15)});`;
    if (k) sfx.push(['whoosh', t0, 0.3]);
    const m = s.money; if (m) { const a = m.at ? T(m.at) : null; sfx.push(...(a !== null && m.from !== m.to ? [['whoosh', a + 0.1, 0.34]] : [])); }
    shots.push({ t: t0, d, money: m ? { ...m, t: m.at ? T(m.at) : 0 } : null, people: (s.people || []).map((p) => ({ ...p, poses: (p.poses || [['0.0', 'stand']]).map(([a, b]) => [T(a), b]) })) });
  });
  // the money bar stays on screen over the cuts
  const hud = shots.filter((s) => s.money);
  hud.forEach((s, i) => { if (i && s.money.from !== hud[i - 1].money.to) throw new Error(`money: ${s.money.from} does not follow ${hud[i - 1].money.to}`); });
  if (hud.length) { const a = hud[0].t, z = hud.at(-1).t + hud.at(-1).d; body += `<section class="clip" id="hud" data-start="${a}" data-duration="${r3(z - a)}" data-track-index="${trk++}"><p class="hl"><span id="hlab">${esc(hud[0].money.label)}</span> <b id="hnum">${yen(hud[0].money.from)}</b></p><div class="hb"><i id="hbar"></i><i id="hgo"></i></div></section>\n<i id="fly"></i>`; }
  body += `<section class="clip" id="nt" data-start="0" data-duration="${t}" data-track-index="${trk++}"><p class="note">${esc(v.note || '')}</p></section>`;
  const edge = (w, c = '#050b1c') => `-webkit-text-stroke:${w}px ${c};paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#050b1c}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}canvas{position:absolute;inset:0;width:1080px;height:1920px}
#logo{position:absolute;left:70px;top:176px;height:60px;filter:brightness(0) invert(1)}#pbar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffc93c;transform-origin:0 50%}
.note{position:absolute;left:90px;width:900px;top:272px;text-align:center;font-size:34px;line-height:1.3;color:#c6d8f5}
.cap{position:absolute;left:60px;width:960px;top:1010px;height:112px;line-height:112px;text-align:center;letter-spacing:-.01em;white-space:nowrap;${edge(20)}}.cap b,.chip b{font-weight:900;color:#ffc93c}
.ez{position:absolute;left:60px;width:960px;top:1132px;text-align:center;font-family:Zen;font-size:44px;line-height:1.35;color:#d5e4fb;word-break:keep-all;${edge(12)}}
.st{position:absolute;inset:0}.it{position:absolute;width:0;height:0;display:flex;align-items:center;justify-content:center}.it>*{flex:none}
.ic{overflow:visible;fill:none;stroke:#8cc6ff;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 10px rgba(90,165,255,.75))}.ic path{stroke-dasharray:1;stroke-dashoffset:0}.ic .bg{fill:#0d1f45}.ic .lit{fill:#ffd98a;stroke:none}.ic.red{stroke:#ff7a66;filter:drop-shadow(0 0 10px rgba(255,90,70,.7))}.ic.red .bg{fill:#3a1220}.ic.gold{stroke:#ffd15c;filter:drop-shadow(0 0 10px rgba(255,190,60,.7))}
.chip{background:#2b4474;border-radius:16px;padding:10px 28px;line-height:1.3;white-space:nowrap;box-shadow:0 0 26px rgba(80,140,240,.35)}.chip.red{background:#8f2420;box-shadow:0 0 26px rgba(240,80,60,.4)}.chip.gold{background:#ffc93c;color:#0b1a2e}
.big{line-height:1.05;letter-spacing:-.02em;white-space:nowrap;${edge(18)}}.big.red{color:#ff5c47}.big.gold{color:#ffc93c}.big.green{color:#5fe0a5}
#hud .hl{position:absolute;left:90px;width:900px;top:322px;text-align:center;font-size:44px;line-height:1.1;color:#d5e4fb}#hud b{font-size:74px;font-weight:900;color:#ffc93c;margin-left:14px}
.hb{position:absolute;left:90px;top:412px;width:900px;height:26px;border-radius:13px;background:#1b2f5c;overflow:hidden}#hbar,#hgo{position:absolute;left:0;top:0;height:26px;width:900px;background:#ffc93c;transform-origin:0 50%}#hgo{background:#ff5c47}
#fly{position:absolute;left:0;top:0;width:100px;height:26px;border-radius:8px;background:#ff5c47;box-shadow:0 0 24px rgba(255,90,70,.8);opacity:0}
.split{width:900px;margin-left:-450px;align-items:flex-start}.pt i{display:block;height:92px;border-right:5px solid #050b1c;transform-origin:0 50%}.pt p{font-size:36px;line-height:1.2;text-align:center;margin-top:12px}
.fol{background:#ffc93c;color:#0b1a2e;border-radius:22px;padding:16px 40px;font-size:52px;line-height:1.25;white-space:nowrap;box-shadow:0 0 40px rgba(255,190,60,.5)}
.end{position:absolute;left:70px;width:940px;top:326px;text-align:center;font-size:28px;line-height:1.35;color:#c6d8f5}.end.two{top:406px}`;
  const LEAD = { pop: 0.11, whoosh: 0.065 };
  const audio = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${f === 'pop' ? 0.6 : 0.5}" data-track-index="${391 + (i % 6)}" data-volume="${r3(a * 0.5)}"></audio>`).join('')
    + voices.map((x) => `<audio id="vo${x.n}" src="assets/vo${x.n}.wav" data-start="${x.t}" data-duration="${r3(x.sec)}" data-track-index="${400 + (x.n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
<canvas id="sky" width="1080" height="1920" aria-hidden="true"></canvas><canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas><div id="pbar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="390" data-volume="0.22"></audio>${audio}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, dur: t, full: v.full })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#pbar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);${js}tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script><script src="assets/three.min.js"></script><script src="assets/scene.js"></script></body></html>`;
  return { html, body, dur: t, clicks: [], files: voices.map((x) => [path.join(vdir, `${x.n}.wav`), `vo${x.n}.wav`]), scene: path.join(root, 'tools/explain_scene.js') };
}
