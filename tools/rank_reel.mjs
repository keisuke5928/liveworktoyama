// "Ranking" reels (owner 2027-01-01: "the nationalities of people who live in Toyama, in the style of this video"): a satellite world map flies from
// country to country, a TOP 10 board opens from the bottom, a strip at the top fills with the answers to a second question, and the last part asks
// one more. Flat pictures and GSAP + local voices, $0. Map: tools/rank_map.py. Sample: content/reels/toyama-top10-nationalities.json
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "rank":
//   rank.board   {title, source, rows: [{name, iso, label, n, easy, at, s, badge}]}  first row = number 1; at/s move the camera; badge is shown in the row once its chip is found
//   rank.strip   {title, n}  the "? ? ?" boxes
//   rank.shots   [{type:"open", title:[..], easy, lines}, {type:"board", lines}, {type:"country", row, photo, cards:[{top, big, easy, color, line}], chip, lines}, {type:"ask", title, easy, lines}, {type:"grow", row, tag, top, bars:[{k, v}], big, lines}]
//   lines        [{v: the words to say, s: the subtitle ("|" splits it in time), e: easy Japanese, who: "b" = the friend (blue)}]
//   rank.facts   ["a/b=c"] sums that must be right (c may be rounded)
// Say nothing that ranks people or countries as good or bad; every number must be in "sources". photo: real pictures of that town only (content/photos/tall).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000, r5 = (x) => Math.round(x * 1e5) / 1e5;
const W = 8192, CY = 970;  // the world in zoom-5 pixels; where a country's middle sits on the screen
const merc = (lo, la) => [(lo + 180) / 360 * W, (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * W];

export function composeRank(cfg, root) {
  const v = cfg.rank, name = cfg.id, data = path.join(root, '_reels/.rank', name), vdir = path.join(root, '_reels/.tts/out', name), rows = v.board.rows;
  for (const f of v.facts || []) {
    const [l, r] = f.split('='), q = Function(`return ${l.replace(/[^0-9+\-*/.()]/g, '')}`)(), p = (r.split('.')[1] || '').length;
    if (q.toFixed(p) !== Number(r).toFixed(p)) throw new Error(`fact is wrong: ${f} (${q})`);
  }
  for (let i = 1; i < rows.length; i++) if (rows[i].n > rows[i - 1].n) throw new Error(`board order: ${rows[i].label}`);
  const views = JSON.stringify(rows.map(({ name: n, iso, at, s }) => ({ name: n, iso, at, s }))), vf = path.join(data, 'views.json');
  fs.mkdirSync(data, { recursive: true });
  if (!fs.existsSync(path.join(data, 'rank.json')) || !fs.existsSync(vf) || fs.readFileSync(vf, 'utf8') !== views) {
    fs.writeFileSync(vf, views);
    execFileSync('python3', ['tools/rank_map.py', data, vf], { cwd: root, stdio: 'ignore' });
  }
  const map = JSON.parse(fs.readFileSync(path.join(data, 'rank.json'), 'utf8'));
  const texts = [], add = (l) => texts.push({ text: l.v, voice: l.who === 'b' ? v.friend || 'am_puck' : v.narrator || 'af_heart', speed: v.speed || 1.12 }) - 1;
  const say = v.shots.map((s) => s.lines.map(add)), last = add({ v: v.end_voice });
  fs.mkdirSync(vdir, { recursive: true });
  fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  const spoken = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  let t = 0, body = '', js = '', trk = 1;
  const voices = [], sfx = [], files = [[path.join(data, 'world.jpg'), 'world.jpg']];
  const clip = (id, at, d, inner, z = 2) => { body += `<section class="clip sc" id="${id}" style="z-index:${z}" data-start="${r3(at)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 24) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.26,ease:"back.out(1.6)"},${r3(at)});`; };
  const fade = (sel, at, a, b, d = 0.22) => { js += `tl.fromTo(${JSON.stringify(sel)},{opacity:${a}},{opacity:${b},duration:${d},ease:"none",immediateRender:false},${r3(at)});`; };

  // the camera: [time, middle x, middle y, scale]; between two stops it rises, moves and comes down
  const cams = [], pose = (c) => `x:${r3(540 - c[0] * c[2])},y:${r3(CY - c[1] * c[2])},scale:${r5(c[2])}`;
  const fly = (at, d, to) => {
    const from = cams[cams.length - 1];
    if (!from) { cams.push(to); js += `tl.set("#world",{${pose(to)}},0);`; return; }
    const N = 16, dist = Math.hypot(to[0] - from[0], to[1] - from[1]), lo = Math.min(from[2], to[2], 620 / Math.max(1, dist));
    const ks = Array.from({ length: N }, (_, i) => {
      const e = (i + 1) / N, s = e * e * (3 - 2 * e), m = Math.max(0, Math.min(1, (s - 0.12) / 0.76)), mid = (Math.log(from[2]) + Math.log(to[2])) / 2;
      const c = [from[0] + (to[0] - from[0]) * m * m * (3 - 2 * m), from[1] + (to[1] - from[1]) * m * m * (3 - 2 * m), Math.exp(Math.log(from[2]) * (1 - s) + Math.log(to[2]) * s - Math.max(0, mid - Math.log(lo)) * Math.sin(Math.PI * s))];
      return `{${pose(i === N - 1 ? to : c)},duration:${r5(d / N)}}`;
    });
    js += `tl.to("#world",{keyframes:[${ks}],ease:"none",easeEach:"none"},${r3(at)});`;
    cams.push(to);
  };
  const drift = (at, d, k) => { const c = cams[cams.length - 1], to = [c[0], c[1], c[2] * k]; js += `tl.to("#world",{${pose(to)},duration:${r3(d)},ease:"none"},${r3(at)});`; cams.push(to); };
  const ty = merc(137.214, 36.701), asia = [merc(104, 0)[0], merc(0, 22)[1], 0.4];
  const key = (i) => rows[i].name.toLowerCase().replace(/ /g, '-'), view = (i) => { const m = map[rows[i].name]; return [m.at[0], m.at[1], m.s]; };

  // subtitles: each line, split in time by its "|"
  let nsub = 0;
  const sub = (l, at, d) => {
    const ps = l.s.split('|'), es = (l.e || '').split('|'), len = ps.map((q) => q.length + 4), all = len.reduce((a, b) => a + b, 0);
    let x = at;
    ps.forEach((q, i) => { const e = d * len[i] / all; clip(`sb${nsub}`, x, e + (i === ps.length - 1 ? 0.1 : 0), `<div class="sub${l.who === 'b' ? ' b' : ''}"><p>${esc(q)}</p>${es[i] ? `<i>${esc(es[i])}</i>` : ''}</div>`, 6); nsub++; x = r3(x + e); });
  };
  const T = [], boardOn = [], stripOn = [];
  let chips = 0;
  v.shots.forEach((s, k) => {
    let x = t + (k ? 0.3 : 0.15);
    const st = say[k].map((n, i) => { const a = r3(x); voices.push([n, a]); sub(s.lines[i], a, spoken[n].sec + 0.06); x += spoken[n].sec + 0.16; return a; }), d = r3(x - t + (s.hold || 0.1)), id = `s${k}`, more = k + 1 < v.shots.length;
    T.push([t, d]);
    const size = (q, m = 128) => Math.min(m, Math.floor(880 / (Math.max(...q.map((z) => z.replace(/\*/g, '').length)) * 0.55)));
    if (s.type === 'open') {
      fly(0, 0, asia); drift(0, d + 1, 1.07);
      clip(id, t, d, `<div class="st"><p class="tt" style="font-size:${size(s.title)}px">${s.title.map(rich).join('<br>')}</p><p class="ez">${esc(s.easy)}</p>${s.top ? `<p class="top">TOP <b>${esc(s.top)}</b></p>` : ''}</div>`, 4);
    } else if (s.type === 'board') {
      boardOn.push([t, t + d]); stripOn[0] = stripOn[0] ?? r3(st[s.strip_line || 0]);
    } else if (s.type === 'country') {
      const i = s.row, r = rows[i], c = st[1] ?? t + d * 0.5;
      fly(t - 0.25, 1.15, view(i)); drift(t + 0.9, d - 0.9 - 0.25, 1.05);
      boardOn.push([t, c - 0.05]);
      js += `tl.set("#rq${i}",{opacity:0},${r3(t + 0.5)});`; pop(`#rn${i}`, t + 0.5, 0); sfx.push(['pop', t + 0.5, 0.6], ['whoosh', t - 0.15, 0.35]);
      if (s.photo) {
        files.push([path.join(root, 'content/photos/tall', `${s.photo}.jpg`), `${s.photo}.jpg`]);
        const pa = r3(c + 0.9); clip(`${id}p`, pa, t + d - pa, `<div class="full" id="${id}q"><img class="ph" id="${id}i" src="assets/${s.photo}.jpg" alt=""><div class="shade"></div></div>`, 3);
        fade(`#${id}q`, pa, 0, 1); js += `tl.fromTo("#${id}i",{scale:1.03},{scale:1.13,duration:${r3(t + d - pa)},ease:"none"},${pa});`;
      }
      const cards = (s.cards || []).map((q, j) => { const e = `${id}c${j}`, a = q.line ? st[q.line] : c + 0.12 + j * 0.1; pop(`#${e}`, a); sfx.push(['pop', a, 0.5]); return `<div class="cd ${q.color || ''}" id="${e}"><p>${esc(q.top)}</p><b>${esc(q.big)}</b>${q.easy ? `<i>${esc(q.easy)}</i>` : ''}</div>`; }).join('');
      clip(id, c, t + d - c, `<div class="ct"><p class="pill" id="${id}g"><b>${i + 1}</b>${esc(r.label)}<span>${r.n.toLocaleString('en-US')} people</span></p>${cards}</div>`, 5);
      pop(`#${id}g`, c, 10);
      if (s.chip) { const a = c + 0.55, n = chips++; js += `tl.set("#cq${n}",{opacity:0},${r3(a)});`; pop(`#cn${n}`, a, 0); sfx.push(['chime', a, 0.35]); if (r.badge) js += `tl.set("#rb${i}",{opacity:1},${r3(a)});`; }
    } else if (s.type === 'ask') {
      fly(t - 0.2, 1.2, [asia[0], asia[1], 0.43]); drift(t + 1, d - 1.25, 1.04);
      stripOn[1] = t;
      clip(id, t, d, `<div class="st low"><p class="tt" id="${id}h" style="font-size:${size(s.title, 140)}px">${s.title.map(rich).join('<br>')}</p><p class="ez">${esc(s.easy)}</p></div>`, 4); pop(`#${id}h`, t + 0.1);
    } else if (s.type === 'grow') {
      const i = s.row, hi = Math.max(...s.bars.map((q) => q.v));
      fly(t - 0.25, 1.15, view(i)); drift(t + 0.9, d - 1.15, 1.06);
      const a1 = st[1] ?? t + 1, a2 = st[2] ?? t + d * 0.6;
      const bars = s.bars.map((q, j) => { const a = a1 + j * (s.gap || 1); js += `tl.fromTo("#${id}b${j}",{scaleX:0},{scaleX:1,duration:.7,ease:"power2.out"},${r3(a)});`; pop(`#${id}r${j}`, a, 8); sfx.push(['pop', a, 0.5]); return `<div class="br" id="${id}r${j}"><span>${esc(q.k)}</span><b class="${j ? 'y' : ''}">${q.v.toLocaleString('en-US')}</b><em><i id="${id}b${j}" class="${j ? 'y' : ''}" style="width:${r3(q.v / hi * 100)}%"></i></em></div>`; }).join('');
      clip(id, t, d, `<div class="ct"><p class="pill" id="${id}g">${esc(s.tag)}<span class="w">${esc(rows[i].label)}</span></p><div class="cd wide" id="${id}c"><p>${esc(s.top)}</p>${bars}</div><p class="huge" id="${id}x">${esc(s.big)}</p></div>`, 5);
      pop(`#${id}g`, t + 0.5, 10); pop(`#${id}c`, a1 - 0.15); pop(`#${id}x`, a2); sfx.push(['chime', a2, 0.5], ['whoosh', t - 0.1, 0.35]);
    }
    if (!more) T.end = r3(t + d);
    t = r3(t + d);
  });

  // one world for the whole film: the far picture, a sharp one behind each country, the shapes, and lines to Toyama in the opening
  const end = t, near = rows.map((r, i) => { const m = map[r.name], [a, b, c, d] = m.p; files.push([path.join(data, m.pic), m.pic]); return `<img class="nr" id="nr${i}" src="assets/${m.pic}" alt="" style="left:${a}px;top:${b}px;width:${r3(c - a)}px;height:${r3(d - b)}px">`; }).join('');
  const shapes = rows.map((r, i) => { const m = map[r.name], w = r3(m.o[2] - m.o[0]), h = r3(m.o[3] - m.o[1]); return `<svg class="sh" id="sh${i}" viewBox="0 0 ${w} ${h}" style="left:${m.o[0]}px;top:${m.o[1]}px;width:${w}px;height:${h}px" aria-hidden="true"><path d="${m.d}" fill="#ffd84d" fill-opacity=".8" stroke="#fff3c4" stroke-width="${r3(2.5 / m.s)}" stroke-linejoin="round"/></svg>`; }).join('');
  const ax = 4600, ay = 1900, aw = 3592, ah = 3000;
  const arcs = rows.map((r, i) => { let [x, y] = map[r.name].at; if (x < ax) { x = W; y = merc(0, 2)[1]; } const mx = (x + ty[0]) / 2, my = Math.min(y, ty[1]) - Math.abs(x - ty[0]) * 0.22 - 60; js += `tl.fromTo("#ar${i}",{strokeDashoffset:1.02},{strokeDashoffset:0,duration:1.1,ease:"power1.inOut"},${r3(0.25 + (rows.length - i) * 0.09)});`; return `<path id="ar${i}" d="M${r3(x - ax)} ${r3(y - ay)}Q${r3(mx - ax)} ${r3(my - ay)} ${r3(ty[0] - ax)} ${r3(ty[1] - ay)}" pathLength="1" fill="none" stroke="#ffd84d" stroke-width="9" stroke-linecap="round" stroke-dasharray="1 2"/>`; }).join('');
  const first = T[v.shots.findIndex((s) => s.type === 'country')][0];
  js += `tl.fromTo("#arcs",{opacity:1},{opacity:0,duration:.4,ease:"none"},${r3(first - 0.3)});tl.fromTo("#op",{opacity:1},{opacity:0,duration:.4,ease:"none"},${r3(first - 0.3)});`;
  rows.forEach((r, i) => {
    js += `tl.set(["#sh${i}","#nr${i}"],{opacity:0},0);`;
    v.shots.forEach((s, k) => { if (s.row !== i) return; const [a, d] = T[k]; fade(`#nr${i}`, a + 0.45, 0, 1, 0.35); fade(`#sh${i}`, a + 0.2, 0, 1, 0.3); fade(`#nr${i}`, a + d - 0.25, 1, 0, 0.2); fade(`#sh${i}`, a + d - 0.1, 1, 0, 0.25); });
  });
  const E = r3(Math.max(5.4, spoken[last].sec + 1)), total = r3(end + E);
  fly(end - 0.2, 1.2, [ty[0] - 260, ty[1] + 260, 0.62]); drift(end + 1, E - 1, 1.05);
  const opens = rows.map((r, i) => { const m = map[r.name], w = r3(m.o[2] - m.o[0]), h = r3(m.o[3] - m.o[1]); return m.at[0] < ax ? '' : `<svg class="sh" viewBox="0 0 ${w} ${h}" style="left:${m.o[0]}px;top:${m.o[1]}px;width:${w}px;height:${h}px" aria-hidden="true"><path d="${m.d}" fill="#ffd84d" fill-opacity=".42"/></svg>`; }).join('');
  clip('wm', 0, total, `<div class="full"><div id="world"><img src="assets/world.jpg" alt="" style="left:0;top:0;width:${W}px;height:${W}px">${near}<div id="op">${opens}</div>${shapes}<svg id="arcs" viewBox="0 0 ${aw} ${ah}" style="left:${ax}px;top:${ay}px;width:${aw}px;height:${ah}px" aria-hidden="true">${arcs}</svg><i id="pin" style="left:${r3(ty[0])}px;top:${r3(ty[1])}px"></i></div><div class="shade"></div></div>`, 1);
  fade('#pin', first - 0.3, 1, 0, 0.3); fade('#pin', end + 0.7, 0, 1, 0.3);
  // the board and the strip stay one element each, shown and hidden
  const b0 = boardOn[0][0], b1 = boardOn[boardOn.length - 1][1] + 0.3;
  clip('bd', b0, b1 - b0, `<div class="bd" id="bdi"><h2>${esc(v.board.title)}</h2>${rows.map((r, i) => `<div class="rw"><b>${i + 1}</b><div class="bx"><span class="q" id="rq${i}">? ? ?</span><span class="nm" id="rn${i}"><u>${esc(r.label)}</u>${r.badge ? `<em id="rb${i}">${esc(r.badge)}</em>` : ''}<s>${r.n.toLocaleString('en-US')}</s></span></div></div>`).join('')}<h3>${esc(v.board.source)}</h3></div>`, 5);
  rows.forEach((r, i) => { js += `tl.set("#rn${i}",{opacity:0},0);${r.badge ? `tl.set("#rb${i}",{opacity:0},0);` : ''}`; });
  let on = null;
  boardOn.forEach(([a, b], i) => { if (on !== a) fade('#bdi', a + (i ? 0.02 : 0), 0, 1, 0.16); const nx = boardOn[i + 1]; on = nx && Math.abs(nx[0] - b) < 0.02 ? nx[0] : null; if (on === null) fade('#bdi', b, 1, 0, 0.16); });
  const found = v.shots.filter((s) => s.chip).map((s) => rows[s.row].label);
  clip('sp', stripOn[0], (stripOn[1] ?? end) - stripOn[0], `<div class="sp" id="spi"><h2>${esc(v.strip.title)}</h2><div>${Array.from({ length: v.strip.n }, (_, i) => `<p><span id="cq${i}">?</span><b id="cn${i}">${esc(found[i])}</b></p>`).join('')}</div></div>`, 5);
  found.forEach((_, i) => { js += `tl.set("#cn${i}",{opacity:0},0);`; }); pop('#spi', stripOn[0], 12);
  if (found.length !== v.strip.n) throw new Error('strip: every box needs a country with "chip"');
  voices.push([last, r3(end + 0.4)]);
  clip('end', end, E, `<div class="shade dk" id="endd"></div><div class="st" id="endh"><p class="tt" style="font-size:88px">${cfg.cta_lines.map(rich).join('<br>')}</p><p class="ez">${esc(cfg.cta_easy || 'くわしくは プロフィールの リンクから')}</p></div><div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">${esc(cfg.follow || 'Follow for Toyama tips')}</p><p class="aiv">AI voice · AIの こえ</p><p class="cr">${esc(v.credit)}</p></div>`, 7);
  fade('#endd', end, 0, 1); pop('#endh', end + 0.1); pop('#ende', end + 0.35); sfx.push(['whoosh', end, 0.3], ['chime', end + 0.4, 0.4]);
  const edge = (w) => `-webkit-text-stroke:${w}px #081a35;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#0a1430}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}i,em{font-style:normal}h2,h3{font-weight:900}u,s{text-decoration:none}
.sc{position:absolute;inset:0}.full{position:absolute;inset:0;overflow:hidden;background:#0a1430}#world{position:absolute;left:0;top:0;width:${W}px;height:${W}px;transform-origin:0 0}#world img,#world svg{position:absolute;display:block;overflow:visible}#op{position:absolute;left:0;top:0}
#pin{position:absolute;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;background:#ff6b57;border:14px solid #fff}
.ph{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:cover;transform-origin:50% 60%}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,16,40,.72) 0%,rgba(6,16,40,.38) 30%,rgba(6,16,40,0) 46%,rgba(6,16,40,.2) 56%,rgba(6,16,40,.5) 72%)}.shade.dk{background:rgba(6,16,40,.8)}
#logo{position:absolute;left:70px;top:176px;height:60px;filter:brightness(0) invert(1);z-index:9}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%;z-index:9}
.st{position:absolute;left:70px;top:300px;width:920px;text-align:center}.st.low{top:440px}.st p{white-space:nowrap}.tt{line-height:1.06;letter-spacing:-.02em;${edge(18)}}.y{color:#ffd84d}
.ez{font-family:Zen;font-size:42px;line-height:1.3;margin-top:14px;${edge(10)}}.top{font-size:92px;line-height:1;margin-top:22px;${edge(18)}}.top b{font-size:190px;color:#ffd84d;letter-spacing:-.04em}
.sp{position:absolute;left:105px;top:262px;width:830px;background:rgba(10,18,44,.94);border:4px solid #ffd84d;border-radius:18px;padding:8px 14px 12px;text-align:center}.sp h2{font-size:32px;line-height:1.25}.sp div{display:flex;gap:12px;margin-top:6px}
.sp p{position:relative;flex:1;height:54px;border-radius:12px;background:#26345f;font-size:36px;line-height:54px}.sp span{color:#ffd84d}.sp b{position:absolute;inset:0;border-radius:12px;background:#0f8a5b}
.bd{position:absolute;left:105px;top:404px;width:830px;background:rgba(10,18,44,.94);border:4px solid #ffd84d;border-radius:22px;padding:8px 20px 8px}.bd h2{font-size:38px;line-height:1.25;text-align:center}.bd h3{font-size:24px;line-height:1.2;text-align:center;margin-top:8px;color:#dbe4ff}
.rw{display:flex;align-items:center;margin-top:6px}.rw>b{width:58px;font-size:38px;line-height:1;color:#ffd84d;text-align:center}.bx{position:relative;flex:1;height:50px;border-radius:9px;background:#26345f}.q{position:absolute;inset:0;text-align:center;font-size:34px;line-height:50px;color:#ffe68a}
.nm{position:absolute;inset:0;display:flex;align-items:center;padding:0 16px;border-radius:9px;background:#3a4c88;font-size:38px;line-height:1}.nm u{flex:1}.nm em{background:#0f8a5b;border-radius:8px;padding:5px 12px;font-size:30px;margin-right:16px}
.ct{position:absolute;left:105px;top:412px;width:830px;display:flex;flex-direction:column;align-items:center}.pill{background:rgba(10,18,44,.94);border:4px solid #ffd84d;border-radius:18px;padding:12px 26px;font-size:54px;line-height:1.1;white-space:nowrap}.pill b{color:#ffd84d;margin-right:18px}.pill span{font-size:36px;margin-left:20px}.pill span.w{font-size:54px;color:#ffd84d}
.cd{margin-top:22px;background:rgba(10,18,44,.94);border:4px solid #ffd84d;border-radius:22px;padding:14px 40px 18px;text-align:center}.cd p{font-size:38px;line-height:1.25}.cd>b{display:block;font-size:104px;line-height:1.1;color:#ffd84d;white-space:nowrap}.cd i{display:block;font-family:Zen;font-size:32px;line-height:1.3}.cd.c{border-color:#9fd0ff}.cd.c>b{color:#9fd0ff}
.cd.wide{width:760px;padding:16px 34px 26px}.br{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;margin-top:12px;font-size:40px;line-height:1.2}.br b{font-size:48px}.br em{display:block;width:100%;height:34px}.br em i{display:block;height:34px;border-radius:8px;background:#cfd8ea;transform-origin:0 50%}.br em i.y{background:#ffd84d}
.huge{font-size:190px;line-height:1.1;color:#ffd84d;letter-spacing:-.02em;margin-top:10px;${edge(24)}}
.sub{position:absolute;left:100px;width:840px;bottom:682px;text-align:center}.sub p{font-size:54px;line-height:1.14;text-wrap:balance;${edge(14)}}.sub.b p{color:#9fdcff}.sub i{display:block;font-family:Zen;font-size:34px;line-height:1.3;margin-top:4px;${edge(9)}}
.ecard{position:absolute;left:90px;width:900px;top:640px;text-align:center}.url{font-size:78px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:24px;background:#ffd84d;color:#0b2447;border:6px solid #0b2447;border-radius:60px;padding:18px 44px;font-size:52px}.aiv{font-size:32px;margin-top:26px}.cr{font-size:29px;line-height:1.4;margin-top:12px}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${391 + (i % 5)}" data-volume="${r3(a * 0.55)}"></audio>`).join('')
    + voices.map(([n, a]) => `<audio id="vo${n}" src="assets/vo${n}.wav" data-start="${a}" data-duration="${r3(spoken[n].sec)}" data-track-index="${400 + (n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${total}">
${body}<div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt=""><audio id="au" src="assets/music.wav" data-start="0" data-duration="${total}" data-track-index="390" data-volume="0.26"></audio>${sounds}</div>
<script>window.__timelines=window.__timelines||{};gsap.config({force3D:false});const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(total - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(total - 0.01)});window.__timelines.main=tl;tl.seek(0);</script></body></html>`;
  return { html, body, dur: total, clicks: [], files: [...voices.map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]), ...files] };
}
