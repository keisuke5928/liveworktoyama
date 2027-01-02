// "Map" reels (owner 2026-12-30: "make a Toyama video like this"): a camera flies over real terrain and satellite pictures, cuts the land
// open from the side, and labels, wind, clouds and snow explain one question. three.js + HyperFrames + tools/map_data.py + a local voice, $0.
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "map" (see why-toyama-snow.json):
//   id     the file name; guide = the guide it leads to
//   map.shots [{map:"wide"|"near"|"cut", cam:[from, to], lines:[{voice, title:[..], easy}], labels:[..], fx:[..], snow:[a, b]}]
//     cam     wide / near: [lon, lat, distance, pitch, heading (0 = looking north)];  cut: [km from the left, height m, distance]
//     labels  {at:[lon, lat, height m] or [km, height m] (cut), text, sub, kind:"pin"|"big"|"y"|"r", line: shown from this line, dx, dy (px), after: seconds later, until: gone from this spoken line, stay: true = a note that never leaves the screen (tateyama)}
//     fx      wind, clouds, columns, towers, rise, fall (snow), current / bay / deep (fish; add low on the end card), melt (snow water), boat (drawn in tools/map_scene.js); snow = how white the land is, from -> to
//     towns   true = draw the 15 towns; light:[{town:"滑川市", line, color:"y"|"o"|"w"}] fills one from that spoken line (near map only)
//     bars    [{at:[lon, lat], v, max (the value of the tallest bar), text, sub, line, color, dx, dy}] a bar that grows on the near map, with its label
//     panel   {line, people: 3.84, text} ten people, so many coloured;  {line, chart:[{k, v, text, hi, line}], text} flat bars (v can be negative)
//     fx "movers" = arrows that come into the prefecture;  map.facts = ["19571-19907=-336", ..] sums that are checked before the video is made
//     stage   {at:[lon, lat], kind:"bridge|zip|machine|crane|robot|flask|brass|bank|chip|patch|wafer|power|server|car|care|globe|hotel|jet|steel", color:"#.."} a toy table lands there, drawn in tools/stage_models.js
//     card    {rank, name, sub, place, does, v, note} the card under it: the amount counts up, the bar is compared with map.average {v, text} (see first-pay-top10-toyama.json)
//             or {rank: 1, name, sub, place, does, need: "N3 or higher", note} = no money: the Japanese level in big letters (see they-hired-foreign-students.json)
//     table   {head, rows:[[rank, name, place, amount]], foot} the whole list, to save
//   map.quakes: true = earthquakes (content/quakes.json, real epicentres and faults). fx "quakes" = the dots appear, "quakes-all" = all there, "plates" = the ocean floor
//     pushes (wide), "faults" (near); shot.felt = [[lon, lat, v, tallest v, colour, line]] columns (wide); shot.shake = [lon, lat, size, colour] rings (see why-few-earthquakes.json)
//   map.world: "tateyama" = another world instead of the maps: the Tateyama mountains cut open (tools/tate_scene.js says what a shot's "x" and "fx" can do;
//     cam = [lon, lat, height m, distance km, pitch, heading]; see inside-tateyama.json)
//   map.world: "diorama" = a toy model of Toyama and eight small sets (tools/dio_scene.js says what "set", "cam" and "fx" can do). Two voices: a line with "who": "friend" is the
//     second voice in an orange bubble. shot.pin = [lon, lat] on the small map in the corner; shot.ring = [lon, lat, size] on the big one (see toyama-land.json)
//   map.world: "houses" = two houses go up at the same time, top and bottom half (tools/house_scene.js). names: [top, bottom]; kinds: [[text, easy], [text, easy]] = what kind of house, always on the screen; shot.stage 1-6 or "all"; shot.pair: the text of each half;
//     lines[0] is said for the top, lines[1] for the bottom (only the line with a "title" changes the heading). See toyama-usa-houses.json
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
  const v = cfg.map, film = v.film, own = v.world === 'tateyama', dio = v.world === 'diorama', duo = v.world === 'houses', name = cfg.id, data = path.join(root, own ? '_reels/.tate' : '_reels/.map'), vdir = path.join(root, '_reels/.tts/out', name);
  if (!film && !duo && !fs.existsSync(path.join(data, 'map.json'))) execFileSync('python3', [own ? 'tools/tate_data.py' : 'tools/map_data.py', data], { cwd: root, stdio: 'ignore' });
  for (const f of v.facts || []) {
    const [a, b] = f.split('=');
    if (!/^[\d.+\-*/() ]+$/.test(a + b) || Math.abs(Function(`return ${a}`)() - Number(b)) > 0.051) throw new Error(`sum is wrong: ${f}`);
  }
  const town = dio || v.shots.some((x) => x.towns), pdir = path.join(root, '_reels/.places');
  if (town && !fs.existsSync(path.join(pdir, 'around.jpg'))) execFileSync('python3', ['tools/places_map.py', pdir], { cwd: root, stdio: 'ignore' });
  const COL = { y: '#ffd84d', o: '#ff8a4c', w: '#d5dde6' }, TALL = 1.75;  // TALL = the tallest bar, in map units
  for (const x of v.shots) for (const b of x.bars || []) {
    b.h = Math.max(0.05, b.v / b.max * TALL);
    (x.labels ||= []).push({ at: [...b.at, b.h * 3400 + (b.up || 0)], text: b.text, sub: b.sub, kind: `bar ${b.color || 'o'}`, line: b.line, dx: b.dx, dy: -64 + (b.dy || 0) });
  }
  const person = '<svg viewBox="0 0 60 100"><circle cx="30" cy="20" r="18"/><path d="M4 100V66a26 24 0 0 1 52 0v34z"/></svg>';
  const panel = (id, p) => {
    if (p.people) return `<div class="pn" id="${id}"><div class="pp">${Array.from({ length: 10 }, (_, i) => `<span>${person}<em id="${id}e${i}" style="width:${Math.round(Math.max(0, Math.min(1, p.people - i)) * 100)}%">${person}</em></span>`).join('')}</div><p class="pt">${rich(p.text)}</p></div>`;
    const m = Math.max(...p.chart.map((c) => Math.abs(c.v))), neg = p.chart.some((c) => c.v < 0), H = neg ? 165 : 330;
    return `<div class="pn" id="${id}"><div class="ch${neg ? ' ng' : ''}">${p.chart.map((c, i) => {
      const h = Math.round(Math.abs(c.v) / m * H), down = c.v < 0, b = `<b${c.hi ? ' class="y"' : ''}>${esc(c.text)}</b>`, u = `<u>${esc(c.k)}</u>`;
      const bar = `<i id="${id}b${i}"${down ? ' class="dn"' : ''} style="height:${h}px;background:${down ? '#8fa3b8' : c.hi ? '#ffd84d' : '#ff8a4c'}"></i>`;  // a minus hangs below the line
      return `<div class="cb" id="${id}c${i}"${neg ? ` style="margin-top:${down ? H + 48 : H - h}px"` : ''}>${down ? u + bar + b : b + bar + u}</div>`;
    }).join('')}</div>${p.text ? `<p class="pt">${rich(p.text)}</p>` : ''}</div>`;
  };
  const where = ([lon, lat]) => { const n = 256 * 2 ** 11, y = (a) => (1 - Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI) / 2 * n; return [r3((lon - 136.35) / 360 * n), r3(y(lat) - y(37.5))]; };  // a place on the small map in the corner (diorama)
  const texts = [];
  const add = (l) => texts.push({ text: l.voice || '', voice: l.who === 'friend' ? v.friend || 'am_puck' : v.narrator || 'af_heart', speed: v.speed || 1.08 }) - 1;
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
    const big = Math.min(duo ? 88 : 104, Math.floor(900 / (Math.max(...l.title.map((x) => x.replace(/\*/g, '').length)) * 0.56)));
    if (l.who === 'friend') return `<div class="hd fr" id="${id}"><p class="tt" style="font-size:${Math.min(84, big)}px">${l.title.map(rich).join('<br>')}</p><p class="ez">${esc(l.easy)}</p></div>`;
    return `<div class="hd" id="${id}"><p class="tt" style="font-size:${big}px">${l.title.map(rich).join('<br>')}</p><p class="ez">${esc(l.easy)}</p></div>`;
  };
  v.shots.forEach((s, k) => {
    let x = t + (k ? 0.28 : 0.1);
    const st = say[k].map((n) => { const a = r3(x); voices.push([n, a]); x += spoken[n].sec + 0.16; return a; });
    const d = r3(x - t + (s.hold || 0.12));
    s.lines.forEach((l, i) => {
      const a = i ? st[i] - 0.06 : t, b = i + 1 < st.length ? st[i + 1] - 0.06 : t + d;
      if (!l.title) return;
      clip(`s${k}l${i}`, a, duo ? (s.lines.findIndex((q, j) => j > i && q.title) > 0 ? b : t + d) - a : b - a, head(`s${k}h${i}`, l).replace('class="hd"', s.stage && !duo ? 'class="hd st"' : 'class="hd"'));
      if ((duo || !s.stage) && (k || i)) pop(`#s${k}h${i}`, a + 0.02);
    });
    // houses: what each half shows now; pair = [[text, easy], [text, easy]], the line of the same number says it
    if (duo && v.kinds && s.stage === 6) js += `tl.set(".nk",{opacity:0},${t}).set(".nk",{opacity:1},${r3(t + d)});`;
    if (duo && s.pair) s.pair.forEach((q, i) => { const a = s.lines[i] && i ? st[i] - 0.06 : t; clip(`q${k}x${i}`, a, t + d - a, `<div class="pr" id="q${k}x${i}p" style="top:${i ? 1112 : 546}px">${q[2] ? `<b class="sq" id="sq${i}">${s.sqm[i]} m²</b>` : ''}<span>${rich(q[0])}</span><i>${esc(q[1])}</i></div>`); pop(`#q${k}x${i}p`, a + 0.04, 16); });
    (s.labels || []).forEach((l, i) => {
      const a = (l.line ? st[l.line] - 0.02 : t) + (l.after || 0), z = l.until ? st[l.until] : t + d, id = `m${k}x${i}`;
      clip(id, a, z - a, `<div class="lb" id="${id}p"><span class="${l.kind || 'pin'}" id="${id}s">${rich(l.text)}${l.sub ? `<i>${esc(l.sub)}</i>` : ''}</span></div>`);
      if (film) js += `tl.set("#${id}p",{x:${l.xy[0]},y:${l.xy[1]}},0);`; else marks.push({ id: `${id}p`, at: l.at, dx: l.dx || 0, dy: l.dy || 0, stay: l.stay });
      if (k || l.line) { pop(`#${id}s`, a + (l.line ? 0.05 : 0.3 + i * 0.12), 20); if (l.line) sfx.push(['pop', a + 0.05, 0.5]); }
    });
    if (s.panel) {
      const p = s.panel, a = p.line ? st[p.line] - 0.02 : t + 0.1, id = `s${k}pn`;
      clip(`s${k}pc`, a, t + d - a, panel(id, p)); pop(`#${id}`, a + 0.02, 30);
      if (p.people) for (let i = 0; i < Math.ceil(p.people); i++) { js += `tl.fromTo("#${id}e${i}",{opacity:0},{opacity:1,duration:.18},${r3(a + 0.5 + i * 0.16)});`; sfx.push(['pop', a + 0.5 + i * 0.16, 0.35]); }
      else p.chart.forEach((c, i) => { const q = c.line ? st[c.line] : a + 0.25 + i * 0.16; js += `tl.fromTo("#${id}c${i}",{opacity:0},{opacity:1,duration:.15},${r3(q)}).fromTo("#${id}b${i}",{scaleY:0},{scaleY:1,duration:.5,ease:"power3.out"},${r3(q)});`; sfx.push(['pop', q, 0.35]); });
    }
    if (s.card) {
      const c = s.card, avg = v.average || {}, id = `s${k}cd`, top = Math.max(...v.shots.map((o) => o.card?.v || 0)) * 1.04, pc = (n) => r3(n / top * 100);
      clip(`${id}c`, t, d, `<div class="card" id="${id}" style="--c:${s.stage.color}"><div class="cn"><b>${c.rank}</b><p><span style="font-size:${Math.min(58, Math.floor(1310 / c.name.length))}px">${esc(c.name)}</span><i>${esc(c.sub)}</i></p></div><p class="cw">${esc(c.place)} · ${esc(c.does)}</p>${c.v ? `<div class="ca"><b id="s${k}amt">¥${c.v.toLocaleString('en-US')}</b><u>${rich(c.note)}</u></div><div class="cb2"><em id="s${k}fill" style="width:${pc(c.v)}%"></em><s style="left:${pc(avg.v)}%"></s></div><p class="cg" style="left:${pc(avg.v)}%">${esc(avg.text)}</p>` : `<div class="cj"><u>Japanese needed</u><b>${esc(c.need)}</b></div><p class="cq">${rich(c.note)}</p>`}</div>`);
      if (k) { js += `tl.fromTo("#${id}",{y:60,opacity:0},{y:0,opacity:1,duration:.3,ease:"power3.out"},${r3(t + 0.42)});`; sfx.push(['pop', t + 0.55, 0.5]); }
    }
    if (s.table) {
      const id = `s${k}tb`, q = s.table; clip(`${id}c`, t, d, `<div class="tb" id="${id}"><p class="th">${rich(q.head)}</p>${q.rows.map((r, i) => `<div class="tr" id="${id}${i}"><b style="background:${r[4] || '#d5dde6'}">${esc(r[0])}</b><span>${esc(r[1])}<i>${esc(r[2])}</i></span><u>${esc(r[3])}</u></div>`).join('')}<p class="tf">${q.foot.split("<br>").map(rich).join("<br>")}</p></div>`);
      pop(`#${id}`, t + 0.05, 30); q.rows.forEach((r, i) => { js += `tl.fromTo("#${id}${i}",{opacity:0,x:-30},{opacity:1,x:0,duration:.2},${r3(t + 0.2 + i * 0.07)});`; });
    }
    if (k) {
      sfx.push(['whoosh', t, 0.45]);
      if (!film && !duo && (dio ? v.shots[k - 1].set !== s.set : v.shots[k - 1].map !== s.map)) js += `tl.fromTo("#fl",{opacity:0},{opacity:1,duration:.16,ease:"power1.in"},${r3(t - 0.16)}).to("#fl",{opacity:0,duration:.34,ease:"power1.out"},${t});`;
    }
    shots.push({ t, d, scene: s.scene, map: s.map, ...(duo ? { stage: s.stage, sqm: s.sqm } : {}), ...(dio ? { set: s.set, pin: s.pin && where(s.pin), ring: s.ring, ease: s.ease, rise: s.rise, grow: s.grow, lift: s.lift, noruler: s.noruler, snow: s.snow } : {}), x: s.x, cam: s.cam, fx: s.fx || [], snow: s.snow || (dio ? undefined : [0, 0]), st, towns: s.towns, ...(duo ? {} : { stage: s.stage }), card: s.card && { v: s.card.v }, from: s.from, light: s.light, felt: s.felt, shake: s.shake, dark: s.panel || s.table ? 1 : 0, bars: (s.bars || []).map((b) => ({ at: b.at, h: b.h, line: b.line || 0, color: COL[b.color || 'o'] })) });
    if ((s.fx || []).includes('towers')) for (let i = 0; i < 12; i++) clicks.push([st.at(-1) + i * 0.1, 0.2]);
    t = r3(t + d);
  });
  const E = r3(Math.max(3.75, spoken[last].sec + 0.9)), z = v.shots.at(-1);
  voices.push([last, r3(t + 0.3)]);
  shots.push({ t, d: E, ...(duo ? { stage: 'all' } : {}), scene: v.end_scene, map: z.map, set: v.end_set, x: v.end_x, cam: film || duo ? [] : v.end_cam || [z.cam[1], z.cam[1]], fx: v.end_fx || ['fall'], snow: dio ? v.end_snow : [z.snow?.[1] || 0, z.snow?.[1] || 0], st: [] });
  clip('end', t, E, `${head('endh', { title: cfg.cta_lines, easy: 'くわしくは プロフィールの リンクから' })}<div class="ecard" id="ende"${duo ? ' style="top:690px"' : ''}><p class="url"${cfg.short ? ' style="font-size:66px"' : ''}>liveworktoyama.com${cfg.short ? `/${esc(cfg.short)}` : ''}</p><p class="fol">${esc(cfg.follow || 'Follow for Toyama tips')}</p>${v.silent ? '' : '<p class="aiv">AI voice · AIの こえ</p>'}<p class="aiv cr">${esc(v.credit)}</p></div>`);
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
.half,.halfb{position:absolute;left:0;width:1080px}.halfb{height:12px;background:#0b2447}.duo .hd{top:290px}.duo #logo{top:150px}.nm{position:absolute;left:66px;height:64px;padding:0 22px;background:#0b2447;border-radius:14px;font-size:44px;line-height:62px;white-space:nowrap}
.nk{position:absolute;left:66px;padding:5px 14px 7px;background:#ffd84d;color:#0b2447;border-radius:12px;font-size:27px;line-height:1.18;white-space:nowrap}
.pr{position:absolute;left:346px;width:640px;color:#0b2447;text-align:left}.pr span{display:block;font-size:41px;line-height:1.08;white-space:nowrap}.pr i{display:block;font-family:Zen;font-style:normal;font-size:31px;line-height:1.3;white-space:nowrap}.pr .y{color:#b3261e}.pr .sq{display:block;font-size:58px;line-height:.95}.pr .sq~span{font-size:37px}.pr .sq~i{font-size:28px;line-height:1.15}
#loc{position:absolute;left:72px;top:1086px;width:150px;height:150px;background:#0b2447;border:5px solid #fff;border-radius:50%;opacity:0}#locp{fill:#8ecb5a;stroke:#8ecb5a;stroke-width:6}
.hd.fr{left:110px;width:860px;background:#ff8a4c;border:7px solid #0b2447;border-radius:46px;padding:20px 24px 18px}.hd.fr::after{content:'';position:absolute;right:120px;bottom:-37px;width:54px;height:54px;background:#ff8a4c;border:7px solid #0b2447;border-width:0 7px 7px 0;transform:rotate(45deg)}.hd.fr .tt{color:#0b2447;-webkit-text-stroke:0}.hd.fr .tt .y{color:#fff;-webkit-text-stroke:12px #0b2447}.hd.fr .ez{color:#0b2447;-webkit-text-stroke:0;margin-top:4px;font-size:38px}
.lb{position:absolute;left:0;top:0;width:0;height:0;display:flex;align-items:center;justify-content:center}.lb span{flex:none;white-space:nowrap;text-align:center;border-radius:40px;padding:10px 26px;font-size:42px;line-height:1.1;background:#0b2447;border:4px solid #fff}
.lb i{display:block;font-family:Zen;font-style:normal;font-size:32px;line-height:1.25}.lb .big{border-radius:26px;font-size:92px;line-height:1;padding:16px 32px 14px;color:#ffd84d}.lb .big i{color:#fff;font-family:Nun,Zen;font-size:38px}
.lb .yl{background:#ffd84d;color:#0b2447;border-color:#0b2447}.lb .r{background:#b3261e}.lb .sm{font-size:30px;padding:6px 18px;border-width:3px}
.lb .bar{background:none;border:0;padding:0;font-size:64px;line-height:1;${edge(14)}}.lb .bar i{font-family:Nun,Zen;font-size:36px;line-height:1.1;margin-bottom:2px}.lb .bar.y{color:#ffd84d;font-size:84px}.lb .bar.y i{color:#fff;font-size:42px}.lb span.bar{display:flex;flex-direction:column-reverse}
.pn{position:absolute;left:72px;width:932px;top:600px;text-align:center}.pp{display:flex;justify-content:center;gap:10px}.pp span{position:relative;width:82px;height:137px}.pp svg{width:82px;height:137px;display:block;fill:#fff;stroke:#0b2447;stroke-width:6;paint-order:stroke}.pp em{position:absolute;left:0;top:0;height:137px;overflow:hidden}.pp em svg{fill:#ff8a4c}
.pt{font-size:54px;line-height:1.15;margin-top:26px;${edge(13)}}.ch{display:flex;justify-content:center;align-items:flex-end;gap:26px;height:470px}.cb{width:150px;display:flex;flex-direction:column;align-items:center}.cb b{font-size:50px;line-height:1.1;${edge(12)}}.cb i{display:block;width:104px;border:5px solid #0b2447;border-radius:12px 12px 0 0;transform-origin:50% 100%}.cb u{text-decoration:none;font-size:36px;line-height:1.1;margin-top:8px;white-space:nowrap;${edge(10)}}
.ch.ng{gap:110px;align-items:flex-start;height:520px;position:relative}.ch.ng::after{content:'';position:absolute;left:60px;right:60px;top:266px;height:6px;background:#fff;border-radius:3px}.ng .cb{width:300px}.ng .cb b{font-size:92px}.ng .cb i{width:190px}.ng .cb u{font-size:44px;height:53px;margin:0;line-height:53px}.cb i.dn{border-radius:0 0 12px 12px;transform-origin:50% 0}
.hd.st .tt{font-size:74px!important}.hd.st .ez{font-size:36px;margin-top:6px}.card{position:absolute;left:72px;width:932px;top:880px;height:366px;background:#fffdf7;color:#0b2447;border:6px solid #0b2447;border-radius:34px;padding:20px 30px}.cn{display:flex;align-items:center;gap:22px;height:104px}.cn>b{flex:none;width:104px;height:104px;border-radius:50%;background:var(--c);color:#fff;font-size:66px;line-height:104px;text-align:center}.cn span{display:block;line-height:1.05;white-space:nowrap}.cn i{font-family:Zen;font-style:normal;font-size:32px;line-height:1.2;display:block}
.cj{display:flex;align-items:baseline;gap:18px;white-space:nowrap;margin-top:8px}.cj u{text-decoration:none;font-size:32px;color:#44546a}.cj b{font-size:62px;line-height:1.1}.cq{font-size:40px;line-height:1.15;margin-top:12px}.cw{font-size:36px;line-height:1.1;margin-top:10px;white-space:nowrap}.ca{display:flex;align-items:baseline;gap:20px;white-space:nowrap;margin-top:2px}.ca>b{font-size:92px;line-height:1.02;letter-spacing:-.02em;min-width:410px}.ca u{text-decoration:none;font-size:32px;line-height:1.12;white-space:normal}.card .y{color:#b3261e}
.cb2{position:relative;height:26px;border-radius:13px;background:#e3e8ee;margin-top:6px}.cb2 em{position:absolute;left:0;top:0;height:26px;border-radius:13px;background:var(--c);transform-origin:0 50%}.cb2 s{position:absolute;top:-6px;width:6px;height:38px;margin-left:-3px;background:#0b2447}.cg{position:relative;width:max-content;transform:translateX(-96%);font-size:27px;line-height:1;margin-top:9px}
.tb{position:absolute;left:72px;width:932px;top:470px;background:#fffdf7;color:#0b2447;border:6px solid #0b2447;border-radius:34px;padding:16px 26px 14px}.th{font-size:36px;line-height:1.1;text-align:center;margin-bottom:6px}.tr{display:flex;align-items:center;gap:16px;height:58px;border-top:2px solid #e3e8ee;white-space:nowrap}.tr b{flex:none;width:46px;height:46px;line-height:46px;border-radius:50%;color:#fff;text-align:center;font-size:28px}.tr span{flex:1;font-size:36px}.tr i{font-style:normal;font-size:28px;margin-left:12px;color:#44546a}.tr u{text-decoration:none;font-size:42px}.tf{font-size:27px;line-height:1.2;text-align:center;border-top:2px solid #e3e8ee;padding-top:8px}.tb .y{color:#b3261e}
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
  const info = duo ? {} : JSON.parse(fs.readFileSync(path.join(data, 'map.json'), 'utf8'));
  const pics = duo ? [] : own ? ['land'] : dio ? [] : ['wide', 'near', 'snow'];
  if (dio) delete info.wide;
  for (const k of duo ? [] : own ? ['land'] : dio ? ['near'] : ['wide', 'near']) info[k].data = fs.readFileSync(path.join(data, `${k}.bin`)).toString('base64');
  if (town) { const pm = JSON.parse(fs.readFileSync(path.join(pdir, 'places.json'), 'utf8')); info.towns = { box: [136.35, 35.95, 138.15, 37.5], z: 11, around: [133.9, 34.0, 140.6, 39.6], list: Object.fromEntries(Object.entries(pm.towns).map(([n, x]) => [n, x.d])) }; }
  if (v.quakes) info.quakes = JSON.parse(fs.readFileSync(path.join(root, 'content/quakes.json'), 'utf8'));
  fs.writeFileSync(path.join(vdir, 'grid.js'), `window.LWT_MAP=${JSON.stringify(info)};`);
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root"${duo ? ' class="duo"' : ''} data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
${[...pics, ...(town && !dio ? ['around'] : [])].map((k) => `<img class="tx" id="tx-${k}" src="assets/${k}.jpg" alt="">`).join('')}<div class="sky"${own ? ' style="background:linear-gradient(180deg,#16264f 0%,#3c4a80 20%,#a97893 36%,#f0bd94 50%,#f0bd94 100%)"' : ''}></div>${duo ? `<div class="half" id="sky0" style="top:530px;height:565px"></div><div class="half" id="sky1" style="top:1095px;height:825px"></div>` : ''}<canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas>${duo ? `<div class="halfb" style="top:1089px"></div>${v.names.map((n, i) => `<div class="nm" style="top:${i ? 1112 : 546}px">${esc(n)}</div>${v.kinds ? `<div class="nk" style="top:${i ? 1184 : 618}px">${esc(v.kinds[i][0])}<br>${esc(v.kinds[i][1])}</div>` : ''}`).join('')}` : ''}<div id="shade"${duo ? ' style="background:#0b2447;height:530px;bottom:auto"' : dio ? ' style="background:linear-gradient(180deg,rgba(6,28,60,.42) 0%,rgba(6,28,60,.2) 20%,rgba(6,28,60,0) 32%)"' : v.shots.some((x) => x.stage) ? ' style="background:linear-gradient(180deg,rgba(6,28,60,.6) 0%,rgba(6,28,60,.42) 17%,rgba(6,28,60,0) 27%)"' : ''}></div>${dio ? '<svg id="loc" viewBox="470 560 1620 1620" aria-hidden="true"><g id="locp"></g><g id="locdot"><circle r="105" fill="#fff"/><circle r="72" fill="#ff5a3c"/></g></svg>' : ''}<div id="fl"></div><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="0.3"></audio>${sounds}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, marks, dur: t })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);</script><script src="assets/three.min.js"></script><script src="assets/grid.js"></script>${!duo && v.shots.some((x) => x.stage) ? '<script src="assets/stage.js"></script>' : ''}<script src="assets/scene.js"></script></body></html>`;
  return { html, body, dur: t, clicks, scene: path.join(root, own ? 'tools/tate_scene.js' : dio ? 'tools/dio_scene.js' : duo ? 'tools/house_scene.js' : 'tools/map_scene.js'),
    files: [...voices.map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]), [path.join(vdir, 'grid.js'), 'grid.js'], ...pics.map((k) => [path.join(data, `${k}.jpg`), `${k}.jpg`]), ...(town && !dio ? [[path.join(pdir, 'around.jpg'), 'around.jpg']] : []), ...(!duo && v.shots.some((x) => x.stage) ? [[path.join(root, 'tools/stage_models.js'), 'stage.js']] : [])] };
}
