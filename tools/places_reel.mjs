// "Places" reels (owner 2026-12-31: "make a Toyama version of this"): a satellite map of Toyama with the towns drawn on it, full-screen photos of each
// town with one big fact, and a table to save at the end. Flat pictures and GSAP + a local voice, $0. Map: tools/places_map.py.
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "places" (see towns-that-pay-you.json):
//   places.shots [{type:"map"|"photo"|"route"|"table", tag, title:[..], easy, lines:[{voice, add:[{num|txt|warn}]}], ...}]
//     map     focus: ["朝日町", ..] or "all" (the camera), towns: [{name, text, sub, color:"y"|"o", line: lights up with this line}]
//     photo   photos: names in content/photos/tall, one after the other (only real photos of that place; no faces, no logos); zoom: 1.3 moves the subject down, under the text
//             a name from static/img/ai ("ai:topic-home") is an AI picture: it is shown in a frame and the screen says so
//     route   stops: [{at:[lon, lat], text, sub, dx, dy}] on a wider satellite map; a yellow line is drawn through them (via: true = no label); line = the spoken line that draws it
//     table   rows: [{group}] or [{a, b, c}] over the dark map
//     add     num = a big yellow line, txt = a white line, warn = a white line with a red mark; each comes with its spoken line
//   places.credit   the sources, shown small on the last card and in the caption
// Every amount must be on the town's own page ("sources"); say which visa the page asks for, and never call a place "the best".
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;
const COL = { y: '#ffd84d', o: '#ff8a4c' };

export function composePlaces(cfg, root) {
  const v = cfg.places, name = cfg.id, data = path.join(root, '_reels/.places'), vdir = path.join(root, '_reels/.tts/out', name);
  if (!fs.existsSync(path.join(data, 'around.jpg'))) execFileSync('python3', ['tools/places_map.py', data], { cwd: root, stdio: 'ignore' });
  const map = JSON.parse(fs.readFileSync(path.join(data, 'places.json'), 'utf8')), all = Object.keys(map.towns);
  const texts = [];
  const add = (l) => texts.push({ text: l.voice, voice: v.narrator || 'af_heart', speed: v.speed || 1.1 }) - 1;
  const say = v.shots.map((s) => s.lines.map(add)), last = add({ voice: v.end_voice });
  fs.mkdirSync(vdir, { recursive: true });
  fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  const spoken = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  let t = 0, body = '', js = '', trk = 1;
  const voices = [], sfx = [], files = [[path.join(data, 'places.jpg'), 'places.jpg']];
  const clip = (id, at, d, inner) => { body += `<section class="clip sc" id="${id}" data-start="${r3(at)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 30) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.92},{y:0,opacity:1,scale:1,duration:.26,ease:"back.out(1.6)"},${r3(at)});`; };
  const fit = (ns) => {  // map position that shows these towns in the middle of the screen
    const b = ns.map((n) => { if (!map.towns[n]) throw new Error(`no town ${n}`); return map.towns[n].box; });
    const x0 = Math.min(...b.map((q) => q[0])), y0 = Math.min(...b.map((q) => q[1])), x1 = Math.max(...b.map((q) => q[2])), y1 = Math.max(...b.map((q) => q[3]));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Math.min(980 / (x1 - x0), 700 / (y1 - y0), 1.45), cy: ns.length < all.length ? 1050 : 950, top: ns.length < all.length ? 900 : 0 };
  };
  const at = (c, k) => { const s = c.s * k; return `x:${r3(540 - c.x * s)},y:${r3(Math.max(1920 - map.h * s, Math.min(c.top, c.cy - c.y * s)))},scale:${r3(s)}`; };
  v.shots.forEach((s, k) => {
    let x = t + (k ? 0.22 : 0.1);
    const st = say[k].map((n) => { const a = r3(x); voices.push([n, a]); x += spoken[n].sec + 0.14; return a; }), d = r3(x - t + (s.hold || 0.14)), id = `s${k}`;
    const over = k + 1 < v.shots.length ? 0.3 : 0.2;  // the next picture fades in over this one
    if (s.type === 'photo') {
      const n = s.photos.length, each = d / n, notes = [];
      s.photos.forEach((p, i) => {
        const ai = p.startsWith('ai:'), from = ai ? path.join(root, 'static/img/ai', `${p.slice(3)}-720.jpg`) : path.join(root, 'content/photos/tall', `${p}.jpg`);
        p = p.replace('ai:', 'ai-');
        files.push([from, `${p}.jpg`]);
        clip(`${id}p${i}`, t + i * each, each + (i + 1 < n ? 0.3 : over), `<div class="full" id="${id}q${i}">${ai ? `<img class="ph bl" src="assets/${p}.jpg" alt=""><img class="card" id="${id}i${i}" src="assets/${p}.jpg" alt="">` : `<img class="ph"${s.zoom ? ' style="transform-origin:50% 0"' : ''} id="${id}i${i}" src="assets/${p}.jpg" alt="">`}</div>`);
        if (ai) { const b = t + i * each + (i || k ? 0.1 : 0); notes.push([`${id}n${i}`, b, t + (i + 1) * each - b]); }
        js += `tl.fromTo("#${id}q${i}",{opacity:0},{opacity:1,duration:.24,ease:"none"},${r3(t + i * each)});`
          + `tl.fromTo("#${id}i${i}",{scale:${r3((s.zoom || 1) * (i % 2 ? 1.12 : 1.02))}},{scale:${r3((s.zoom || 1) * (i % 2 ? 1.02 : 1.12))},duration:${r3(each + 0.3)},ease:"none"},${r3(t + i * each)});`;
      });
      clip(`${id}sh`, t, d + over, '<div class="shade"></div>');
      for (const q of notes) clip(...q, '<p class="nt ai"><span>AI-generated image</span></p>');
    } else if (s.type === 'route') {
      // the wide picture from tools/places_map.py: Web Mercator, zoom 9, from 133.9 E 39.6 N
      const n9 = 256 * 512, mx = (lo) => (lo + 180) / 360 * n9, my = (la) => (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n9, RW = 2439, RH = 2548;
      const P = s.stops.map((q) => [mx(q.at[0]) - mx(133.9), my(q.at[1]) - my(39.6)]), X = P.map((q) => q[0]), Y = P.map((q) => q[1]);
      const cx = (Math.min(...X) + Math.max(...X)) / 2, cy = (Math.min(...Y) + Math.max(...Y)) / 2, S = Math.min(700 / (Math.max(...X) - Math.min(...X)), 520 / (Math.max(...Y) - Math.min(...Y)), 1.3), ox = 520 - cx * S, oy = 990 - cy * S, a = st[s.line || 0];
      files.push([path.join(data, 'around.jpg'), 'around.jpg']);
      const pth = `M${P.map((q) => q.map((z) => r3(z)).join(' ')).join('L')}`, ln = (c, w, i) => `<path id="${id}w${i}" d="${pth}" pathLength="1" fill="none" stroke="${c}" stroke-width="${r3(w / S)}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="1 2"/>`;
      clip(`${id}m`, t, d + over, `<div class="full" id="${id}f"><div class="mp" id="${id}c" style="width:${RW}px;height:${RH}px;transform:translate(${r3(ox)}px,${r3(oy)}px) scale(${r3(S)})"><img src="assets/around.jpg" alt="" style="width:${RW}px;height:${RH}px"><svg viewBox="0 0 ${RW} ${RH}" width="${RW}" height="${RH}" aria-hidden="true">${ln('#0b2447', 24, 0)}${ln('#ffd84d', 13, 1)}</svg></div><div class="shade"></div><div class="low"></div></div>`);
      js += `tl.fromTo("#${id}f",{opacity:0},{opacity:1,duration:.24,ease:"none"},${t});tl.fromTo(["#${id}w0","#${id}w1"],{strokeDashoffset:1.02},{strokeDashoffset:0,duration:1.7,ease:"power1.inOut"},${r3(a + 0.1)});`;
      s.stops.forEach((q, i) => {
        if (q.via) return;
        const b = r3(a + (i ? 1.65 : 0)), l = r3(ox + P[i][0] * S), o = r3(oy + P[i][1] * S);
        clip(`${id}l${i}`, b, t + d - b, `<i class="dot" style="left:${l}px;top:${o}px"></i><div class="lb" style="left:${Math.round(l + (q.dx || 0))}px;top:${Math.round(o + (q.dy || 0))}px"><span class="y" id="${id}b${i}">${esc(q.text)}${q.sub ? `<i>${esc(q.sub)}</i>` : ''}</span></div>`);
        pop(`#${id}b${i}`, b + 0.02, 16); sfx.push(['pop', b, 0.5]);
      });
    } else {
      const c = fit(s.focus && s.focus !== 'all' ? s.focus : all), towns = s.towns || [];
      const lit = Object.fromEntries(towns.map((q) => [q.name, q]));
      const shapes = all.map((n) => { const q = lit[n]; return `<path d="${map.towns[n].d}" fill="rgba(10,30,60,.25)" stroke="#fff" stroke-opacity=".75" stroke-width="${r3(3 / c.s)}"/>${q ? `<path id="${id}t${all.indexOf(n)}" d="${map.towns[n].d}" fill="${COL[q.color || 'y']}" fill-opacity=".74" stroke="#fff" stroke-width="${r3(6 / c.s)}"/>` : ''}`; }).join('');
      clip(`${id}m`, t, d + over, `<div class="full" id="${id}f"><div class="mp" id="${id}c" style="width:${map.w}px;height:${map.h}px"><img src="assets/places.jpg" alt="" style="width:${map.w}px;height:${map.h}px"><svg viewBox="0 0 ${map.w} ${map.h}" width="${map.w}" height="${map.h}" aria-hidden="true">${shapes}</svg></div><div class="shade ${s.type === 'table' ? 'dk' : ''}"></div></div>`);
      if (k) js += `tl.fromTo("#${id}f",{opacity:0},{opacity:1,duration:.24,ease:"none"},${t});`;
      js += `tl.fromTo("#${id}c",{${at(c, s.focus && s.focus !== 'all' ? 0.72 : 0.94)}},{${at(c, 1)},duration:${s.focus && s.focus !== 'all' ? 1.5 : r3(d)},ease:"${s.focus && s.focus !== 'all' ? 'power3.out' : 'none'}"},${t});`;
      towns.forEach((q) => {
        const a = q.line == null ? t + (k ? 0.35 : 0) : st[q.line], sel = `#${id}t${all.indexOf(q.name)}`;
        if (k || q.line) js += `tl.fromTo("${sel}",{opacity:0},{opacity:1,duration:.3},${r3(a)});`;
        if (!q.text) return;
        const s1 = c.s, X = 540 - c.x * s1 + map.towns[q.name].c[0] * s1 + (q.dx || 0), Y = Math.max(1920 - map.h * s1, Math.min(c.top, c.cy - c.y * s1)) + map.towns[q.name].c[1] * s1 + (q.dy || 0), b = r3(Math.max(a, t + 0.05) + (s.focus && s.focus !== 'all' ? 0.9 : 0.15));
        clip(`${id}l${all.indexOf(q.name)}`, b, t + d - b, `<div class="lb" style="left:${Math.round(X)}px;top:${Math.round(Y)}px"><span class="${q.color || 'y'}" id="${id}b${all.indexOf(q.name)}">${esc(q.text)}${q.sub ? `<i>${esc(q.sub)}</i>` : ''}</span></div>`);
        pop(`#${id}b${all.indexOf(q.name)}`, b + 0.02, 16);
      });
    }
    const size = Math.min(s.max || 112, Math.floor(860 / (Math.max(...s.title.map((q) => q.replace(/\*/g, '').length)) * 0.54)));
    const extra = s.lines.flatMap((l, i) => (l.add || []).map((q, j) => {
      const e = `${id}a${i}x${j}`, kind = Object.keys(q)[0];
      if (k || i) { pop(`#${e}`, i ? st[i] : t + 0.3 + j * 0.14); if (i) sfx.push(['pop', st[i], 0.5]); }
      return `<p class="${kind}" id="${e}">${rich(q[kind])}</p>`;
    })).join('');
    const rows = (s.rows || []).map((q, i) => { const e = `${id}r${i}`; pop(`#${e}`, t + 0.25 + i * 0.13, 14); return q.group ? `<p class="gr ${q.color || 'y'}" id="${e}">${esc(q.group)}</p>` : `<p class="rw" id="${e}"><span>${esc(q.a)}</span><b class="y">${esc(q.b)}</b><i>${esc(q.c)}</i></p>`; }).join('');
    clip(id, t, d, `<div class="st">${s.tag ? `<p class="tag" id="${id}g"><span>${esc(s.tag)}</span></p>` : ''}<p class="tt" id="${id}h" style="font-size:${size}px">${s.title.map(rich).join('<br>')}</p>${s.easy ? `<p class="ez" id="${id}e">${esc(s.easy)}</p>` : ''}${extra}${rows ? `<div class="tb">${rows}</div>` : ''}</div>${s.note ? `<p class="nt"><span>${esc(s.note)}</span></p>` : ''}`);
    if (k) { if (s.tag) pop(`#${id}g`, t + 0.08); pop(`#${id}h`, t + 0.12); if (s.easy) pop(`#${id}e`, t + 0.2); sfx.push(['whoosh', t, 0.4]); }
    t = r3(t + d);
  });
  const E = r3(Math.max(5.2, spoken[last].sec + 0.9)), c = fit(all);
  voices.push([last, r3(t + 0.3)]);
  clip('endm', t, E, `<div class="full" id="endf"><div class="mp" id="endc" style="width:${map.w}px;height:${map.h}px"><img src="assets/places.jpg" alt="" style="width:${map.w}px;height:${map.h}px"></div><div class="shade dk"></div></div>`);
  js += `tl.fromTo("#endf",{opacity:0},{opacity:1,duration:.24,ease:"none"},${t});tl.fromTo("#endc",{${at(c, 1)}},{${at(c, 1.06)},duration:${E},ease:"none"},${t});`;
  clip('end', t, E, `<div class="st" id="endh"><p class="tt" style="font-size:92px">${cfg.cta_lines.map(rich).join('<br>')}</p><p class="ez">くわしくは プロフィールの リンクから</p></div><div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">${esc(cfg.follow || 'Follow for Toyama tips')}</p><p class="aiv">AI voice · AIの こえ</p><p class="cr">${esc(v.credit)}</p></div>`);
  pop('#endh', t + 0.1); pop('#ende', t + 0.35); sfx.push(['whoosh', t, 0.3], ['chime', t + 0.4, 0.4]);
  t = r3(t + E);
  const edge = (w) => `-webkit-text-stroke:${w}px #081a35;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#0a264a}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
.full{position:absolute;inset:0;width:1080px;height:1920px;overflow:hidden;background:#0a264a}.mp{position:absolute;left:0;top:0;transform-origin:0 0}.mp img,.mp svg{position:absolute;left:0;top:0;display:block}
.ph{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover;transform-origin:50% 60%}
.bl{filter:blur(26px) brightness(.55)}.card{position:absolute;left:60px;top:800px;width:960px;height:600px;object-fit:cover;border-radius:28px;border:6px solid #fff}
.shade{position:absolute;left:0;top:0;width:1080px;height:1920px;background:linear-gradient(180deg,rgba(6,22,48,.84) 0%,rgba(6,22,48,.62) 34%,rgba(6,22,48,.12) 56%,rgba(6,22,48,.3) 100%)}.shade.dk{background:rgba(6,22,48,.76)}
#logo{position:absolute;left:70px;top:176px;height:60px;filter:brightness(0) invert(1)}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%}
.st{position:absolute;left:80px;top:300px;width:900px;text-align:center}.st p{white-space:nowrap}
.tag{font-size:46px;line-height:1.2;margin-bottom:14px;color:#fff3c4}.tag span{display:inline-block;border-bottom:5px solid #fff3c4;padding:0 10px 6px;${edge(8)}}
.tt{line-height:1.04;letter-spacing:-.02em;${edge(18)}}.y{color:#ffd84d;font-weight:900}
.ez{font-family:Zen;font-size:40px;line-height:1.3;margin-top:10px;${edge(10)}}
.num{font-size:100px;line-height:1.05;margin-top:14px;color:#ffd84d;${edge(18)}}.txt{font-size:50px;line-height:1.2;margin-top:12px;${edge(12)}}
.warn{font-size:44px;line-height:1.2;margin:22px auto 0;width:max-content;background:rgba(8,26,53,.88);border-left:12px solid #ff6b57;border-radius:14px;padding:16px 26px}
.nt{position:absolute;left:90px;top:1146px;width:900px;text-align:center}.nt span{display:inline-block;text-wrap:balance;background:rgba(6,22,48,.82);border-radius:14px;padding:8px 20px;font-size:30px;line-height:1.25}
.low{position:absolute;left:0;bottom:0;width:1080px;height:560px;background:linear-gradient(180deg,rgba(10,38,74,0),#0a264a 72%)}.nt.ai{top:1184px}.lb{position:absolute;width:0;height:0;display:flex;align-items:center;justify-content:center}.lb span{flex:none;white-space:nowrap;text-align:center;border-radius:20px;padding:8px 18px;font-size:38px;line-height:1.05;color:#0b2447;border:4px solid #0b2447}.lb .y{background:#ffd84d}.lb .o{background:#ffb48a}.lb i{display:block;font-family:Zen;font-style:normal;font-size:28px;line-height:1.2}
.dot{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:#ff6b57;border:6px solid #fff}.tb{margin-top:22px}.gr{font-size:36px;line-height:1.2;text-align:left;margin-top:18px;padding:6px 18px;border-radius:10px;color:#0b2447;width:max-content}.gr.y{background:#ffd84d;color:#0b2447}.gr.o{background:#ffb48a}
.rw{display:flex;align-items:center;border-bottom:3px solid rgba(255,255,255,.35);padding:12px 6px;font-size:50px;line-height:1.1;text-align:left}.rw span{width:250px}.rw b{width:270px}.rw i{flex:1;font-style:normal;font-size:33px}
.ecard{position:absolute;left:90px;width:900px;top:640px;text-align:center}.url{font-size:78px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:24px;background:#ffd84d;color:#0b2447;border:6px solid #0b2447;border-radius:60px;padding:18px 44px;font-size:52px}
.aiv{font-size:32px;margin-top:26px}.cr{font-size:29px;line-height:1.4;margin-top:12px}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${191 + (i % 4)}" data-volume="${r3(a * 0.55)}"></audio>`).join('')
    + voices.map(([n, a]) => `<audio id="vo${n}" src="assets/vo${n}.wav" data-start="${a}" data-duration="${r3(spoken[n].sec)}" data-track-index="${200 + (n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
${body}<div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt=""><audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="0.3"></audio>${sounds}</div>
<script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script></body></html>`;
  return { html, body, dur: t, clicks: [], files: [...voices.map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]), ...files] };
}
