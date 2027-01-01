// "Same pay, different cities" reels (owner 2027-01-01: "make this for Toyama and the big cities"): every city starts with the same pile of notes,
// tax, rent, the way to work and daily costs are taken away one after another, and the order changes. Our own drawings, GSAP + local voices, $0.
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "cities". Sample: content/reels/same-pay-six-cities.json
//   cities.pay     250000          the same pay for everyone; tax and insurance come from static/assets/paycalc.js + content/paycalc.json (single, no children, under 40)
//   cities.sides   [{name, ja, pref, at:[lon, lat], pin:[x, y], art}]   art: see ART; pin: where the face stands on the opening map
//   cities.shots   {type:"map", title, easy, lines}
//                  {type:"cut", title, easy, cuts:"tax" | ["10098*25/3.3", ..], crown:true, drop:{side, text}, lines}   the costs turn red (line 1), then fall (last line, or "fall": line number)
//                  {type:"rank", title, easy, change:{side, cut, tag}, lines}   what is left, best first; change = one city with another cost instead of cut number "cut"
//                  {type:"list", title, easy, items:[{en, easy}], lines}        line 2.. open item 1..
//                  {type:"table", title, easy, cols:[["Rent", 1], ["Left", "left"]], lines}   the numbers to the nearest 100 yen, to save
//   lines          [{v: words to say, s: subtitle ("|" splits it), e: easy Japanese, who: "b" = the friend}]
//   cities.expect  ["Sapporo 68229", ..] what must be left at the end: the film stops when a sum no longer gives the number that is said
// Say what is not counted (credit, list). Numbers in "sources". Text stays in the Instagram safe area.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;
const calc = (x) => { if (!/^[\d+*/().\s-]+$/.test(String(x))) throw new Error(`not a sum: ${x}`); return Math.round(Function(`return ${x}`)()); };
const k = (n) => `${Math.round(n / 1000)}K`, yen = (n) => `¥${(Math.round(n / 100) * 100).toLocaleString('en-US')}`;
const face = (y, c = '#14284b') => `<circle cx="43" cy="${y}" r="4.6" fill="${c}"/><circle cx="67" cy="${y}" r="4.6" fill="${c}"/><path d="M48 ${y + 9}Q55 ${y + 17} 62 ${y + 9}" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/><circle cx="33" cy="${y + 9}" r="5" fill="#ff8f8f" opacity=".7"/><circle cx="77" cy="${y + 9}" r="5" fill="#ff8f8f" opacity=".7"/>`;
const legs = '<path d="M44 106V116M66 106V116" stroke="#14284b" stroke-width="6" stroke-linecap="round"/>';
const o = 'stroke="#14284b" stroke-width="4" stroke-linejoin="round"';
// 110 x 118, feet at the bottom
const ART = {
  clock: `${legs}<path d="M22 50H88V108H22z" fill="#fff" ${o}/><path d="M14 52 55 30 96 52z" fill="#c9503f" ${o}/><path d="M42 12H68V38H42z" fill="#fff" ${o}/><path d="M38 14 55 1 72 14z" fill="#c9503f" ${o}/><circle cx="55" cy="25" r="8" fill="#ffe08a" ${o}/><path d="M55 25V20M55 25H59" stroke="#14284b" stroke-width="2.5"/>${face(72)}`,
  tower: `${legs}<path d="M55 2V20" stroke="#14284b" stroke-width="5" stroke-linecap="round"/><path d="M48 18H62L90 108H20z" fill="#ff7a45" ${o}/><path d="M43 38H67M35 56 75 56" stroke="#fff" stroke-width="6"/><path d="M34 46H76V56H34z" fill="#fff" ${o}/>${face(76)}`,
  castle: `${legs}<path d="M24 66H86V108H24z" fill="#fff" ${o}/><path d="M10 68Q30 62 34 46H76Q80 62 100 68z" fill="#3f9c86" ${o}/><path d="M38 30H72V46H38z" fill="#fff" ${o}/><path d="M26 32Q42 28 46 14H64Q68 28 84 32z" fill="#3f9c86" ${o}/><path d="M46 15Q40 8 46 2M64 15Q70 8 64 2" fill="none" stroke="#e8b21e" stroke-width="6" stroke-linecap="round"/>${face(82)}`,
  tako: `<path d="M26 84Q14 108 26 114M42 92Q38 112 44 115M68 92Q72 112 66 115M84 84Q96 108 84 114" fill="none" stroke="#e0503f" stroke-width="12" stroke-linecap="round"/><path d="M16 56A39 39 0 0 1 94 56Q94 96 55 96Q16 96 16 56z" fill="#e0503f" ${o}/><path d="M22 36Q55 48 88 36" fill="none" stroke="#fff" stroke-width="10"/><path d="M22 36Q55 48 88 36" fill="none" stroke="#2b5fb0" stroke-width="3"/>${face(62)}`,
  ramen: `${legs}<path d="M30 44Q26 28 34 20M52 42Q48 24 56 14M74 44Q70 30 78 20" fill="none" stroke="#9db4cc" stroke-width="6" stroke-linecap="round"/><path d="M10 52H100Q98 108 55 108Q12 108 10 52z" fill="#fff" ${o}/><path d="M10 52H100L98 64H12z" fill="#c9372e" ${o}/><path d="M18 51Q28 42 38 50 48 41 58 50 68 41 78 50 86 44 92 51z" fill="#f5cf73" ${o}/>${face(80)}`,
  mount: `${legs}<path d="M4 108 38 34Q46 20 55 20 64 20 72 34L106 108z" fill="#2c7fc0" ${o}/><path d="M38 34Q46 20 55 20 64 20 72 34L82 56 70 48 62 60 54 48 44 60 28 56z" fill="#fff" ${o}/>${face(78, '#0b1f40')}`,
};

function japan(root) {  // the country, and the far islands in a small box; Natural Earth 1:10m, the version with Japan's view of borders
  const g = JSON.parse(fs.readFileSync(path.join(root, '_reels/.rank/countries.geojson'), 'utf8')).features.find((f) => (f.properties.ADM0_A3 || f.properties.adm0_a3) === 'JPN').geometry;
  const mer = (la) => Math.asinh(Math.tan(la * Math.PI / 180)) * 180 / Math.PI, S = 30, X = (lo) => (lo - 127.2) * S + 200, Y = (la) => (mer(45.7) - mer(la)) * S + 530;
  const part = (pick, fx, fy) => g.coordinates.map((p) => p[0]).filter(pick).map((ring) => { let last = [-99, -99], d = ''; ring.forEach(([lo, la]) => { const q = [fx(lo), fy(la)]; if (Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.4) { d += `${d ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`; last = q; } }); return `${d}z`; }).join('');
  const main = part((r) => r[0][1] > 30, X, Y), far = part((r) => r[0][1] < 29 && r[0][0] < 131, (lo) => (lo - 122.6) * 24 + 92, (la) => (mer(29.2) - mer(la)) * 24 + 556);
  return { X, Y, svg: `<svg viewBox="0 0 1080 1920" class="jp" aria-hidden="true"><path d="${main}${far}" fill="#8fd3a8" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M84 705H300V550" fill="none" stroke="#7fa6cc" stroke-width="3"/>` };
}

export function composeCities(cfg, root) {
  const v = cfg.cities, S = v.sides, N = S.length, vdir = path.join(root, '_reels/.tts/out', cfg.id), req = createRequire(import.meta.url);
  const net = req(path.join(root, 'static/assets/paycalc.js'))(JSON.parse(fs.readFileSync(path.join(root, 'content/paycalc.json'), 'utf8')).rates);
  const cuts = v.shots.filter((s) => s.type === 'cut').map((s) => S.map((c, i) => s.cuts === 'tax' ? v.pay - net({ pay: v.pay, pref: c.pref, dep: 0, work: 'general', insured: true, care: false, resident: true }).net : calc(s.cuts[i])));
  const left = S.map((_, i) => cuts.reduce((a, c) => a - c[i], v.pay));
  const got = S.map((c, i) => `${c.name} ${left[i]}`);
  for (const e of v.expect || []) if (!got.includes(e)) throw new Error(`the sums changed: expected ${e}, now ${got.join(', ')}`);
  const texts = [], add = (l) => texts.push({ text: l.v, voice: l.who === 'b' ? v.friend || 'am_puck' : v.narrator || 'af_heart', speed: v.speed || 1.12 }) - 1;
  const say = v.shots.map((s) => s.lines.map(add)), last = add({ v: v.end_voice });
  fs.mkdirSync(vdir, { recursive: true }); fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  const spoken = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  let t = 0, body = '', js = '', trk = 1, nsub = 0;
  const voices = [], sfx = [], clicks = [];
  const clip = (id, at, d, inner, z = 2) => { body += `<section class="clip sc" id="${id}" style="z-index:${z}" data-start="${r3(at)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 24) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.26,ease:"back.out(1.6)"},${r3(at)});`; };
  const show = (sel, a, b) => { js += `tl.set(${JSON.stringify(sel)},{opacity:0},0);tl.set(${JSON.stringify(sel)},{opacity:1},${r3(a)});`; if (b) js += `tl.set(${JSON.stringify(sel)},{opacity:0},${r3(b)});`; };
  const sub = (l, at, d) => { const ps = l.s.split('|'), es = (l.e || '').split('|'), len = ps.map((q) => q.length + 4), all = len.reduce((a, b) => a + b, 0); let x = at; ps.forEach((q, i) => { const e = d * len[i] / all; clip(`sb${nsub}`, x, e + (i === ps.length - 1 ? 0.1 : 0), `<div class="sub${l.who === 'b' ? ' b' : ''}"><p>${esc(q)}</p>${es[i] ? `<i>${esc(es[i])}</i>` : ''}</div>`, 6); nsub++; x = r3(x + e); }); };
  const head = (s) => { const n = Math.max(...s.title.map((q) => q.replace(/\*/g, '').length)); return `<p class="tt" style="font-size:${Math.min(84, Math.floor(900 / (n * 0.54)))}px">${s.title.map(rich).join('<br>')}</p><p class="ez">${esc(s.easy)}</p>`; };
  const svg = (i, w = 110) => `<svg viewBox="0 0 110 118" width="${w}" height="${r3(w * 118 / 110)}" aria-hidden="true">${ART[S[i].art]}</svg>`;
  const BASE = 985, PITCH = 151, X0 = 88, W = 126, x = (n) => X0 + n * PITCH + (PITCH - W) / 2;
  const name = (i, n, extra = '') => `<div class="nm${i === v.home ? ' h' : ''}" style="left:${X0 + n * PITCH}px">${esc(S[i].name)}<i>${esc(S[i].ja)}</i>${extra}</div>`;
  const crown = '<svg viewBox="0 0 60 44" width="62" height="46" aria-hidden="true"><path d="M5 40 2 10 17 22 30 3 43 22 58 10 55 40z" fill="#ffc928" stroke="#14284b" stroke-width="4" stroke-linejoin="round"/></svg>';

  // times first: every shot is as long as its voices
  const T = v.shots.map((s, q) => { let a = t + (q ? 0.35 : 0.15); const st = say[q].map((n, i) => { const b = r3(a); voices.push([n, b]); sub(s.lines[i], b, spoken[n].sec + 0.06); a += spoken[n].sec + 0.16; return b; }); const d = r3(a - t + (s.hold || 0.25)), z = { t, d, st }; t = r3(t + d); return z; });
  const first = v.shots.findIndex((s) => s.type === 'cut'), lastCut = v.shots.map((s) => s.type).lastIndexOf('cut');
  const C0 = T[first].t, C1 = r3(T[lastCut].t + T[lastCut].d), sc = 372 / v.pay;  // px per yen
  let now = S.map(() => v.pay), cur = null, col = S.map(() => ''), lab = S.map(() => '');
  const H = (n) => r3(n * sc), dy = (n) => r3((v.pay - n) * sc);
  let q = 0;
  v.shots.forEach((s, n) => {
    const { t: a, d, st } = T[n], id = `s${n}`;
    if (n) sfx.push(['whoosh', a, 0.25]);
    if (s.type === 'map') {
      const J = japan(root);
      clip(id, a, d, `${J.svg}${S.map((c) => { const X = J.X(c.at[0]), Y = J.Y(c.at[1]); return `<path d="M${r3(X)} ${r3(Y)}L${c.pin[0]} ${c.pin[1] - 20}" stroke="#14284b" stroke-width="5"/><circle cx="${r3(X)}" cy="${r3(Y)}" r="10" fill="#ff6b57" stroke="#14284b" stroke-width="4"/>`; }).join('')}</svg>${S.map((c, i) => `<div class="pin" id="${id}p${i}" style="left:${c.pin[0] - 90}px;top:${c.pin[1] - 118}px">${svg(i)}<b${i === v.home ? ' class="h"' : ''}>${esc(c.name)}</b></div>`).join('')}<div class="hd" id="${id}h">${head(s)}</div>`);
      S.forEach((_, i) => { js += `tl.fromTo("#${id}p${i}",{y:0},{y:-16,duration:.22,yoyo:true,repeat:1,ease:"power2.out"},${r3((st[1] ?? a + 1) + i * 0.13)});`; sfx.push(['pop', (st[1] ?? a + 1) + i * 0.13, 0.3]); });
    } else if (s.type === 'cut') {
      const c = cuts[q++], r = st[s.red || 0] + 0.25, f = r3(st[s.fall ?? st.length - 1] + 0.1), next = now.map((m, i) => m - c[i]);
      clip(id, a, d, `<div class="hd" id="${id}h">${head(s)}</div>`, 4); pop(`#${id}h`, a + 0.05, 14);
      S.forEach((_, i) => {
        const e = `${id}r${i}`, b = r3(r + i * 0.07), g = r3(f + i * 0.05);
        col[i] += `<div class="rd" id="${e}" style="top:${dy(now[i])}px;height:${H(c[i])}px"></div>`;
        js += `tl.set("#${e}",{opacity:0},0);tl.set("#${e}",{opacity:1},${b});tl.fromTo("#${e}",{scaleY:0},{scaleY:1,duration:.35,ease:"power2.out"},${b});tl.to("#${e}",{y:${120 + (i % 3) * 30},rotation:${[-16, 12, -9, 15, -12, 10][i % 6]},opacity:0,duration:.5,ease:"power1.in"},${g});tl.set("#st${i}",{clipPath:"inset(${dy(next[i])}px 0px 0px 0px)"},${g});tl.to("#mv${i}",{y:${dy(next[i])},duration:.5,ease:"bounce.out"},${g});`;
        lab[i] += `<span class="m" id="${id}m${i}">−¥${k(c[i])}</span><span id="${id}l${i}">¥${k(next[i])}</span>`;
        show(`#${id}m${i}`, b, g); S.forEach((__, w) => w === i && (js += `tl.set("#${cur || 'l0'}l${i}",{opacity:0},${b});`)); S[i].lastLabel = `${id}l${i}`; show(`#${id}l${i}`, g);
      });
      clicks.push(...Array.from({ length: 10 }, (_, i) => [r + i * 0.05, 0.14]), ...Array.from({ length: 14 }, (_, i) => [f + i * 0.04, 0.2])); sfx.push(['pop', r, 0.5], ['whoosh', f, 0.4]);
      const best = next.indexOf(Math.max(...next));
      if (s.crown !== false) { S.forEach((_, i) => { js += `tl.set("#cr${i}",{opacity:${i === best ? 1 : 0}},${r3(f + 0.55)});`; }); js += `tl.fromTo("#cr${best}",{scale:.3},{scale:1,duration:.3,ease:"back.out(2.2)"},${r3(f + 0.55)});tl.fromTo("#bd${best}",{y:0},{y:-22,duration:.18,yoyo:true,repeat:3,ease:"power2.out"},${r3(f + 0.6)});`; sfx.push(['chime', f + 0.55, 0.45]); }
      if (s.drop) { const pl = (m, i) => 1 + m.filter((z) => z > m[i]).length, i = s.drop.side, txt = `${s.drop.text}`; if (txt !== `${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][pl(now, i)]} → ${['', '1st', '2nd', '3rd', '4th', '5th', '6th'][pl(next, i)]}`) throw new Error(`${id}: ${S[i].name} goes from ${pl(now, i)} to ${pl(next, i)}`); clip(`${id}d`, f + 0.5, d - (f + 0.5 - a), `<p class="dp" id="${id}dd" style="left:${Math.min(x(i) + W / 2 - 130, 740)}px;top:${BASE - H(next[i]) - 262}px">${esc(txt)}</p>`, 7); pop(`#${id}dd`, f + 0.5); }
      now = next; cur = id;
    } else if (s.type === 'rank') {
      const val = [...left]; if (s.change) val[s.change.side] = left[s.change.side] + cuts[s.change.cut][s.change.side] - calc(s.change.fact);
      const ord = S.map((_, i) => i).sort((m, n2) => val[n2] - val[m]), u = 330 / Math.max(...val), g = r3((st[s.grow || 0]) + 0.2);
      if (s.expect && s.expect !== `${S[ord[0]].name} ${val[ord[0]]}`) throw new Error(`${id}: first is ${S[ord[0]].name} ${val[ord[0]]}`);
      clip(id, a, d, `<div class="hd" id="${id}h">${head(s)}</div><div class="gr"></div>${ord.map((i, n2) => { const h = r3(val[i] * u), e = `${id}c${n2}`; js += `tl.fromTo("#${e}s",{clipPath:"inset(${h}px 0px 0px 0px)"},{clipPath:"inset(0px 0px 0px 0px)",duration:.8,ease:"power2.out"},${g});tl.fromTo("#${e}g",{y:${h}},{y:0,duration:.8,ease:"power2.out"},${g});`; pop(`#${e}n`, g + 0.75, 10); return `<div class="stk" id="${e}s" style="left:${x(n2)}px;top:${r3(BASE - h)}px;height:${h}px"></div><div class="who" id="${e}g" style="left:${x(n2) - 20}px;top:${r3(BASE - h - 170)}px"><div class="lb big" id="${e}n"><span>¥${k(val[i])}</span></div>${svg(i)}${n2 ? '' : `<u class="cw" id="${e}w">${crown}</u>`}</div>${name(i, n2, s.change && s.change.side === i ? `<em>${esc(s.change.tag)}</em>` : `<em class="p">${n2 + 1}</em>`)}`; }).join('')}`, 3);
      pop(`#${id}h`, a + 0.05, 14); js += `tl.fromTo("#${id}c0w",{scale:0},{scale:1,duration:.3,ease:"back.out(2.2)"},${r3(g + 0.85)});`; sfx.push(['chime', g + 0.85, 0.5]);
      clicks.push(...Array.from({ length: 16 }, (_, i) => [g + i * 0.05, 0.18]));
    } else if (s.type === 'list') {
      clip(id, a, d, `<div class="hd" id="${id}h">${head(s)}</div><div class="ls">${s.items.map((m, i) => `<div class="it" id="${id}i${i}"><b>${i + 1}</b><p>${esc(m.en)}<i>${esc(m.easy)}</i></p></div>`).join('')}</div>`, 3); pop(`#${id}h`, a + 0.05, 14);
      s.items.forEach((_, i) => { const b = st[i + 1] ?? a + 0.5 + i * 0.5; pop(`#${id}i${i}`, b); sfx.push(['pop', b, 0.5]); });
    } else if (s.type === 'table') {
      const ord = S.map((_, i) => i).sort((m, n2) => left[n2] - left[m]);
      const row = (i, c2) => c2 === 'left' ? left[i] : cuts[c2][i];
      clip(id, a, d, `<div class="hd" id="${id}h">${head(s)}</div><table id="${id}t"><thead><tr><th></th>${s.cols.map(([c2]) => `<th>${esc(c2)}</th>`).join('')}</tr></thead><tbody>${ord.map((i) => `<tr class="${i === v.home ? 'h' : ''}"><th>${esc(S[i].name)}</th>${s.cols.map(([, c2]) => `<td class="${c2 === 'left' ? 'lf' : ''}">${yen(row(i, c2))}</td>`).join('')}</tr>`).join('')}${s.extra ? `<tr class="x"><th>${esc(s.extra.name)}</th>${s.cols.map(([, c2]) => { const e = calc(s.extra.fact), i = s.extra.side; return `<td class="${c2 === 'left' ? 'lf' : ''}">${yen(c2 === 'left' ? left[i] + cuts[s.extra.cut][i] - e : c2 === s.extra.cut ? e : cuts[c2][i])}</td>`; }).join('')}</tr>` : ''}</tbody></table>`, 3); pop(`#${id}h`, a + 0.05, 14); pop(`#${id}t`, a + 0.15); sfx.push(['pop', a + 0.15, 0.5]);
    } else throw new Error(`unknown cities shot ${s.type}`);
  });
  // the piles live through all the "cut" shots
  const full = H(v.pay), top = r3(BASE - full);
  clip('run', C0, C1 - C0, `<div class="gr"></div>${S.map((_, i) => `<div class="stk" id="st${i}" style="left:${x(i)}px;top:${top}px;height:${full}px"></div><div class="cl" style="left:${x(i)}px;top:${top}px">${col[i]}</div><div class="who" id="mv${i}" style="left:${x(i) - 20}px;top:${r3(top - 170)}px"><div class="lb"><span id="l0l${i}">¥${k(v.pay)}</span>${lab[i]}</div><div id="bd${i}">${svg(i)}</div><u class="cw" id="cr${i}">${crown}</u></div>${name(i, i)}`).join('')}`, 3);
  js = S.map((_, i) => `tl.set("#cr${i}",{opacity:0},0);tl.set("#st${i}",{clipPath:"inset(0px 0px 0px 0px)"},0);`).join('') + js;
  // each red label hides the amount that was there before
  const end = t, E = r3(Math.max(6.4, spoken[last].sec + 1)), total = r3(end + E);
  voices.push([last, r3(end + 0.35)]);
  clip('end', end, E, `<div class="hd" id="endh"><p class="tt" style="font-size:84px">${cfg.cta_lines.map(rich).join('<br>')}</p><p class="ez">${esc(cfg.cta_easy || 'くわしくは プロフィールの リンクから')}</p></div><div class="row6" id="endr">${S.map((_, i) => svg(i, 128)).join('')}</div><div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">${esc(cfg.follow || 'Follow for Toyama tips')}</p><p class="aiv">AI voice · AIの こえ</p><p class="cr">${esc(v.credit)}</p></div>`, 7);
  pop('#endh', end + 0.05); pop('#endr', end + 0.2); pop('#ende', end + 0.35); sfx.push(['whoosh', end, 0.3], ['chime', end + 0.35, 0.4]);
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#d9efff}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#14284b;background:linear-gradient(180deg,#bfe2fb 0%,#e6f5ff 42%,#dcf0fc 100%)}i,em{font-style:normal}u{text-decoration:none}
.sc{position:absolute;inset:0}.jp{position:absolute;inset:0;width:1080px;height:1920px}#hills{position:absolute;left:0;bottom:0;width:1080px;height:640px}
#logo{position:absolute;left:70px;top:176px;height:60px;z-index:9}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#037a50;transform-origin:0 50%;z-index:9}
.hd{position:absolute;left:80px;top:286px;width:910px;text-align:center}.tt{line-height:1.05;letter-spacing:-.02em;white-space:nowrap}.y{color:#037a50}.ez{font-family:Zen;font-size:37px;line-height:1.3;margin-top:6px;color:#3a5478}
.pin{position:absolute;width:180px;text-align:center}.pin svg{display:block;margin:0 auto}.pin b{display:inline-block;margin-top:2px;padding:2px 14px;border-radius:22px;background:#14284b;color:#fff;font-size:34px;line-height:1.25}.pin b.h{background:#ffc928;color:#14284b}
.gr{position:absolute;left:76px;top:${BASE}px;width:930px;height:6px;border-radius:3px;background:#14284b}
.stk{position:absolute;width:${W}px;border-radius:6px 6px 0 0;background:repeating-linear-gradient(0deg,#1f8f63 0 2px,#8fdcb4 2px 8px);box-shadow:inset 0 0 0 3px #1f8f63}.stk::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:26px;margin-left:-13px;background:repeating-linear-gradient(0deg,#1f8f63 0 2px,#e9fbf1 2px 8px)}
.cl{position:absolute;width:${W}px}.rd{position:absolute;left:0;width:${W}px;transform-origin:50% 0;background:repeating-linear-gradient(0deg,#b3261e 0 2px,#ff9c8f 2px 8px);box-shadow:inset 0 0 0 3px #b3261e;border-radius:4px}
.who{position:absolute;width:166px;height:170px;text-align:center}.who svg{display:block;margin:0 auto}.who>div[id^=bd]{position:absolute;left:0;top:0;width:166px;height:170px}.who>svg,.who>div>svg{position:absolute;left:28px;bottom:0}.lb{position:absolute;left:-6px;right:-6px;top:0;height:48px;font-size:42px;line-height:48px;letter-spacing:-1px;color:#04593b}.lb span{position:absolute;inset:0;text-align:center}.lb .m{color:#b3261e}.lb.big{font-size:48px}
.cw{position:absolute;left:52px;top:-46px;width:62px;height:46px}
.nm{position:absolute;top:${BASE + 12}px;width:${PITCH}px;text-align:center;font-size:32px;line-height:1.05;letter-spacing:-1px}.nm i{display:block;font-family:Zen;font-size:28px;line-height:1.15;letter-spacing:-1px;color:#3a5478}.nm.h{color:#a14a00}.nm em{position:absolute;left:50%;top:-70px;transform:translateX(-50%);background:#14284b;color:#fff;border-radius:26px;min-width:52px;height:52px;line-height:52px;font-size:34px}.nm em:not(.p){background:#ffc928;color:#14284b;font-size:30px;padding:0 12px;white-space:nowrap}
.dp{position:absolute;width:260px;text-align:center;background:#b3261e;color:#fff;border-radius:40px;font-size:50px;line-height:72px}
.ls{position:absolute;left:95px;top:440px;width:880px}.it{display:flex;align-items:center;gap:26px;background:#fff;border:5px solid #14284b;border-radius:30px;padding:14px 30px;margin-bottom:16px}.it b{flex:none;width:72px;height:72px;border-radius:50%;background:#037a50;color:#fff;font-size:44px;line-height:72px;text-align:center}.it p{font-size:43px;line-height:1.1;letter-spacing:-.5px}.it i{display:block;font-family:Zen;font-size:32px;line-height:1.3;color:#3a5478;letter-spacing:0;margin-top:4px}
table{position:absolute;left:85px;top:436px;width:905px;border-collapse:separate;border-spacing:0 8px;font-size:42px;line-height:1.1}thead th{font-size:33px;text-align:right;padding:0 22px 0 0;color:#3a5478}tbody th{text-align:left;padding:13px 0 13px 24px;background:#fff;border-radius:18px 0 0 18px;letter-spacing:-1px}td{text-align:right;padding:13px 22px 13px 0;background:#fff;font-variant-numeric:tabular-nums;letter-spacing:-1px}td:last-child{border-radius:0 18px 18px 0}.lf{color:#04593b}tr.h th,tr.h td{background:#ffe9a8}tr.x th,tr.x td{background:#c9f0da}tr.x th{font-size:32px;line-height:1.15}
.sub{position:absolute;left:100px;width:860px;top:1092px;text-align:center}.sub p{font-size:50px;line-height:1.1;text-wrap:balance;letter-spacing:-.5px}.sub.b p{color:#0b5fa8}.sub i{display:block;font-family:Zen;font-size:33px;line-height:1.3;margin-top:4px;color:#3a5478}
.row6{position:absolute;left:100px;top:540px;width:880px;display:flex;justify-content:space-between}.ecard{position:absolute;left:90px;width:900px;top:730px;text-align:center}.url{font-size:78px;letter-spacing:-1px}.fol{display:inline-block;margin-top:14px;background:#037a50;color:#fff;border-radius:60px;padding:16px 44px;font-size:50px}.aiv{font-size:31px;margin-top:18px}.cr{font-size:28px;line-height:1.3;margin-top:10px;color:#2a4265}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, a, b], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, a + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${391 + (i % 5)}" data-volume="${r3(b * 0.55)}"></audio>`).join('')
    + voices.map(([n, a]) => `<audio id="vo${n}" src="assets/vo${n}.wav" data-start="${a}" data-duration="${r3(spoken[n].sec)}" data-track-index="${400 + (n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${total}">
<svg id="hills" viewBox="0 0 1080 640" aria-hidden="true"><path fill="#9cc4e6" d="M0 300 130 150 220 230 360 70 470 190 560 90 700 230 800 140 920 40 1080 190V640H0z"/><path fill="#fff" d="M360 70 286 155 330 140 362 172 398 132 440 158zM560 90 505 152 542 140 566 166 604 134zM920 40 838 110 888 100 920 136 962 96 1010 124z"/><path fill="#5fae86" d="M0 420Q200 330 420 400T820 380 1080 420V640H0z"/><path fill="#037a50" d="M0 520Q260 430 540 500T1080 500V640H0z"/></svg>
${body}<div id="bar"></div><img id="logo" src="assets/wordmark.png" alt=""><audio id="au" src="assets/music.wav" data-start="0" data-duration="${total}" data-track-index="390" data-volume="0.28"></audio>${sounds}</div>
<script>window.__timelines=window.__timelines||{};gsap.config({force3D:false});const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(total - 0.02)},ease:"none"},0);
${js}
tl.to({},{duration:.01},${r3(total - 0.01)});window.__timelines.main=tl;tl.seek(0);</script></body></html>`;
  console.log(`left: ${got.join(', ')}`);
  return { html, body, dur: total, clicks, files: voices.map(([n]) => [path.join(vdir, `${n}.wav`), `vo${n}.wav`]) };
}
