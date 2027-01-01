// Motion-graphics reels (dates, money, steps) made with HyperFrames (Apache-2.0, HTML to video). No AI footage, no cost.
// Used by tools/make_guide_reel.mjs when content/reels/<slug>.json has "scenes". Scene types:
//   flip   {title, easy, count_label, pages:[{date:"2027-01-01", ja, en}]}         day pages flip while a number counts up
//   grid   {start:"2027-04-25" (a Sunday), weeks, holidays:[dates], count_label,   calendar; days turn green step by step
//           steps:[{title, text, easy, fill:[dates], accent:[dates], sec}]}        the number is the count of filled days
//   amount {title, easy, from, rows:[{label, minus}], to, note,                    money; each row lowers the amount
//           from_label, to_label,                                                  small label over the number, before and after
//           paycalc:{pay, resident}}                                               optional: numbers must match tools/paycalc.py
//          An amount scene that starts where the last one ended keeps the number and the bar on screen across the cut.
//   rows   {title, easy, rows:[{label, tag, chips:[..]}]}                          a list, up to 5 rows (the tagged row is yellow)
//   art    {art:"street", title, easy, num}                                        a different animated illustration in every scene
//          (names in tools/reel_art.mjs; "end_art" next to "scenes" puts one on the closing card)
//   photo  {photo:"uchikawa-tateyama-owner", title, easy, num, fx:"snow", move}    a real photo (content/photos/tall/<name>.jpg) with a slow camera move
// title is a list of 1-2 lines (art: up to 3); *word* is yellow and ^word^ is orange. Optional on every scene: sec (seconds), note.
// Every word stays inside the Instagram Reels safe area (y 269-1248, x 65-1015); a word outside it stops the render.
// Sounds come from the HyperFrames npm package (Pixabay licence: fine inside a video, never commit the files).
// A closing card (cta, site address, follow) is added at the end. Weekdays and counts come from the dates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeMusic } from './reel_music.mjs';
import { ART, photo } from './reel_art.mjs';
import { composeTalk } from './talk_reel.mjs';
import { composeExplain } from './explain_reel.mjs';
import { composeRace } from './race_reel.mjs';
import { composeVersus } from './versus_reel.mjs';
import { composeMap } from './map_reel.mjs';
import { composePlaces } from './places_reel.mjs';
import { composeRank } from './rank_reel.mjs';
import { composeCities } from './cities_reel.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HF = 'hyperframes@0.10.60', GSAP = 'gsap@3.15.0', THREE = ['three@0.188.0', 'esbuild@0.25'];
const ENV = { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1' };
const B = 0.625;  // one beat of the music (96 BPM); scene changes land on beats
const DEF = { flip: 3.75, amount: 5, rows: 3.75, art: 3.75, photo: 3.75 };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// one span per word, so a title can arrive word by word
const words = (line) => {
  let cls = '';
  return line.split(' ').map((w) => {
    if (/^[*^]/.test(w)) { cls = w[0] === '*' ? 'y' : 'o'; w = w.slice(1); }
    const now = cls, end = w.match(/^(.*)[*^](.*)$/);
    if (end) { cls = ''; return `<span class="w"><span class="${now}">${esc(end[1])}</span>${esc(end[2])}</span>`; }
    return `<span class="w ${now}">${esc(w)}</span>`;
  }).join(' ');
};
const TOP = 296, LEFT = 70, WIDE = 890;  // safe area
const size = (lines, max = 104) => Math.min(max, Math.floor(WIDE / (Math.max(...lines.map((l) => plain(l).length)) * 0.5)));
const below = (lines, max) => Math.round(TOP + lines.length * size(lines, max) * 1.02 + 26);  // where the content starts under a title
const plain = (s) => String(s).replace(/[*^]/g, '');
const day = (iso) => { const d = new Date(`${iso}T00:00:00Z`); if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) throw new Error(`bad date ${iso}`); return d; };
const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const yen = (n) => `¥${n.toLocaleString('en-US')}`;
const beats = (sec) => Math.max(2, Math.round(sec / B)) * B;
const r3 = (x) => Math.round(x * 1000) / 1000;

function checkPay(s) {
  const p = s.paycalc;
  const out = JSON.parse(execFileSync('python3', ['-c',
    'import sys,json;sys.path.insert(0,"tools");import paycalc;p=json.loads(sys.argv[1]);print(json.dumps(paycalc.compute(pay=p["pay"],resident=bool(p.get("resident")))))',
    JSON.stringify(p)], { cwd: ROOT }));
  if (s.from !== p.pay || s.to !== out.net) throw new Error(`amount scene: paycalc gives ${out.net}, the JSON says ${s.to}`);
}

function compose(cfg) {
  let t = 0, body = '', js = '';
  const clicks = [], sfx = [];
  const say = (sel, at) => { js += `words(${JSON.stringify(sel)},${r3(at)});`; };
  const amounts = cfg.scenes.filter((s) => s.type === 'amount');
  const amtTop = Math.max(0, ...amounts.map((s) => below(s.title, 88)));
  let full = 0;
  const title = (id, lines, tag = 'h2', max) => {
    return `<${tag} class="hd" id="${id}" style="font-size:${size(lines, max)}px">${lines.map(words).join('<br>')}</${tag}>`;
  };
  const up = (sel, at) => { js += `up(${JSON.stringify(sel)},${r3(at)});`; };
  const off = (sel, at) => { js += `out(${JSON.stringify(sel)},${r3(at - 0.2)});`; };
  const clip = (id, start, dur, inner, cls = '') => { body += `<section class="clip sc ${cls}" id="${id}" data-start="${r3(start)}" data-duration="${r3(dur)}" data-track-index="${trk++}">${inner}</section>\n`; };
  let trk = 1;
  cfg.scenes.forEach((s, k) => {
    const id = `s${k}`, first = k === 0;
    const T = title(`${id}t`, s.title || (s.steps && s.steps[0].title), first ? 'h1' : 'h2', s.type === 'amount' ? 88 : undefined);
    const top = below(s.title || s.steps[0].title);
    const note = (y) => (s.note ? `<p class="note" id="${id}n" style="top:${y}px">${esc(s.note)}</p>` : '');
    if (!first) sfx.push(['whoosh', t, 0.3]);
    if (s.type === 'flip') {
      const D = beats(s.sec || DEF.flip), n = s.pages.length;
      const pg = s.pages.map((p, i) => { const d = day(p.date); return `<div class="pg" data-layout-allow-overlap id="${id}p${i}" style="z-index:${90 - i}"><span class="wd">${WD[d.getUTCDay()]}</span><span class="dt">${d.getUTCMonth() + 1}/${d.getUTCDate()}</span><span class="ja">${esc(p.ja)}</span><span class="nm">${esc(p.en)}</span></div>`; }).join('');
      clip(id, t, D, `${T}<div class="pad" id="${id}pad" style="top:${top + 26}px"><div class="ring"><s></s><s></s></div>${pg}</div><div class="big mid" id="${id}c" style="top:${top + 484}px"><b id="${id}num">1</b><span>${esc(s.count_label)}</span></div><p class="ez mid" id="${id}e" style="top:${top + 636}px">${esc(s.easy)}</p>${note(top + 700)}`);
      const end = D - 0.68, start = 0.95;
      const F = s.pages.slice(0, -1).map((_, i) => r3(t + start + (end - start) * (n > 2 ? (i / (n - 2)) ** 0.72 : 0)));
      F.forEach((f, i) => { js += `tl.to("#${id}p${i}",{rotationX:102,duration:.27,ease:"power2.in"},${f}).set("#${id}p${i}",{opacity:0},${r3(f + 0.27)});`; clicks.push([f + 0.2, 0.16]); });
      js += `ticks.push(["${id}num",x=>${JSON.stringify(F)}.filter(f=>x>=f+.2).length+1]);`;
      if (!first) say(`#${id}t`, t);
      off(`#${id}t`, t + D);
      js += `tl.to("#${id}pad,#${id}c,#${id}e",{y:120,opacity:0,duration:.2,ease:"power2.in"},${r3(t + D - 0.2)});`;
      t += D;
    } else if (s.type === 'grid') {
      const t0 = t, d0 = day(s.start);
      if (d0.getUTCDay() !== 0) throw new Error('grid start must be a Sunday');
      const days = Array.from({ length: 7 * s.weeks }, (_, i) => new Date(d0.getTime() + i * 864e5));
      const at = (iso) => { const i = Math.round((day(iso) - d0) / 864e5); if (i < 0 || i >= days.length) throw new Error(`${iso} is outside the grid`); return i; };
      const hol = new Set((s.holidays || []).map(at)), acc = new Set(s.steps.flatMap((x) => x.accent || []).map(at));
      const cells = days.map((d, i) => `<div class="c ${hol.has(i) ? 'hol' : ''} ${acc.has(i) ? 'acc' : ''}" id="${id}d${i}"><i id="${id}f${i}"></i><b>${d.getUTCDate()}</b>${i === 0 || d.getUTCDate() === 1 ? `<em>${MON[d.getUTCMonth()]}</em>` : ''}</div>`).join('');
      const gt = Math.max(...s.steps.map((x) => below(x.title))), calBottom = gt + 82 + s.weeks * 118, filled = [];
      s.steps.forEach((st, m) => {
        const D = beats(st.sec || 3.75), q = `${id}x${m}`;
        clip(q, t, D, `${title(`${q}t`, st.title)}<div class="low" style="top:${calBottom + 156}px"><p class="tx" id="${q}w">${esc(st.text)}</p><p class="ez" id="${q}e">${esc(st.easy)}</p></div>`);
        say(`#${q}t`, t); up(`#${q}w`, t + 0.25); up(`#${q}e`, t + 0.35); off(`#${q}t`, t + D); off(`#${q}w,#${q}e`, t + D);
        const seq = [...(st.accent || []).map((x) => [at(x), 1]), ...(st.fill || []).map((x) => [at(x), 0])];
        const gap = Math.min(B / 2, 1.25 / Math.max(1, seq.length));
        seq.forEach(([i, a], j) => {
          const f = r3(t + B + j * gap);
          js += `tl.to("#${id}f${i}",{scaleY:1,duration:.24,ease:"power2.out"},${f});`;
          if (a) js += `tl.set("#${id}d${i}",{zIndex:5},${r3(f - 0.02)}).fromTo("#${id}d${i}",{scale:1},{scale:1.25,duration:.2,yoyo:true,repeat:1,ease:"power2.out"},${f});`;
          else js += `tl.to("#${id}d${i}",{color:"#fff",duration:.1},${r3(f + 0.05)});`;
          filled.push(f + 0.1); clicks.push([f + 0.05, 0.14]); if (a) sfx.push(['pop', f, 0.7]);
        });
        if (m) js += `tl.fromTo("#${id}num",{scale:1},{scale:1.35,duration:.16,yoyo:true,repeat:1,ease:"power2.out",transformOrigin:"20% 80%"},${r3(filled.at(-1))});`;
        t += D;
      });
      clip(id, t0, t - t0, `<div class="cal" id="${id}k" style="top:${gt}px"><div class="wk">${[...'SMTWTFS'].map((x) => `<span>${x}</span>`).join('')}</div><div class="g">${cells}</div></div><div class="big" id="${id}c" style="top:${calBottom + 14}px"><b id="${id}num">0</b><span>${esc(s.count_label)}</span></div>${note(calBottom + 306)}`);
      js += `tl.fromTo("#${id}k",{y:500,opacity:0,rotation:3},{y:0,opacity:1,rotation:0,duration:.55,ease:"power3.out"},${r3(t0)});`;
      up(`#${id}c`, t0 + B);
      js += `tl.to("#${id}k,#${id}c",{y:120,opacity:0,duration:.2,ease:"power2.in"},${r3(t - 0.2)});ticks.push(["${id}num",x=>Math.max(1,${JSON.stringify(filled.map(r3))}.filter(f=>x>=f).length)]);`;
    } else if (s.type === 'amount') {
      if (s.from - s.rows.reduce((a, r) => a + r.minus, 0) !== s.to) throw new Error('amount scene: from - rows is not equal to to');
      if (s.paycalc) checkPay(s);
      const D = beats(s.sec || DEF.amount), n = s.rows.length, prev = cfg.scenes[k - 1], next = cfg.scenes[k + 1];
      const carried = prev && prev.type === 'amount' && prev.to === s.from, carry = next && next.type === 'amount' && next.from === s.to;
      if (!carried) full = s.from;
      const Y = amtTop, px = (v) => r3((v / full) * WIDE);
      const at = s.rows.map((_, i) => r3(t + 2 * B + i * B)), steps = [s.from];
      s.rows.forEach((r) => steps.push(steps.at(-1) - r.minus));
      const paid = r3(at.at(-1) + B);  // the answer lands one beat after the last row
      // the bar is the whole pay; each deduction is a piece that turns orange, breaks off and becomes its row
      const segs = s.rows.map((r, i) => `<i class="sg" id="${id}g${i}" data-layout-allow-overlap style="left:${px(steps[i + 1])}px;width:${px(r.minus)}px"></i>`).join('');
      const label = s.from_label ? `<p class="lb" id="${id}la" data-layout-allow-overlap>${esc(s.from_label)}</p><p class="lb o" id="${id}lb" data-layout-allow-overlap>${esc(s.to_label)}</p>` : '';
      clip(id, t, D, `${T}<div class="amt" id="${id}a" style="top:${Y}px">${label}<b id="${id}num">${yen(s.from)}</b><div class="tr"><i class="nt" style="width:${px(s.to)}px"></i>${segs}</div></div><div class="rows" style="top:${Y + 276}px;gap:8px">${s.rows.map((r, i) => `<div class="row sm" id="${id}r${i}"><b>${esc(r.label)}</b><span class="mi">−${yen(r.minus)}</span></div>`).join('')}</div><p class="ez" id="${id}e" style="position:absolute;left:${LEFT}px;top:${Y + 276 + n * 78 + 8}px;width:${WIDE}px">${esc(s.easy)}</p>${note(Y + 276 + n * 78 + 70)}`);
      if (!first) say(`#${id}t`, t);
      if (!first && !carried) up(`#${id}a`, t + 0.1);
      at.forEach((f, i) => {
        js += `tl.to("#${id}g${i}",{backgroundColor:"#ff9a4d",duration:.1},${r3(f - 0.12)}).to("#${id}g${i}",{y:${62 + i * 78},opacity:0,duration:.34,ease:"power3.in"},${f});`;
        js += `tl.fromTo("#${id}r${i}",{clipPath:"inset(0% 0% 0% 100% round 22px)"},{clipPath:"inset(0% 0% 0% 0% round 22px)",duration:.36,ease:"expo.out"},${r3(f + 0.2)});`;
        sfx.push(['pop', f + 0.22, 0.55]);
      });
      js += `ticks.push(["${id}num",x=>{const f=${JSON.stringify(at)},v=${JSON.stringify(steps)};let a=v[0];f.forEach((q,i)=>{const p=Math.min(1,Math.max(0,(x-q-.1)/.4));a-=(v[i]-v[i+1])*p});return "¥"+Math.round(a).toLocaleString("en-US")}]);`;
      js += `tl.fromTo("#${id}num",{scale:1},{scale:1.08,duration:.16,yoyo:true,repeat:1,ease:"power2.out",transformOrigin:"0% 60%"},${paid});`;
      if (label) js += `tl.to("#${id}la",{opacity:0,duration:.13},${r3(paid - 0.1)}).fromTo("#${id}lb",{opacity:0,filter:"blur(8px)"},{opacity:1,filter:"blur(0px)",duration:.18},${paid});`;
      up(`#${id}e`, paid + 0.1);
      sfx.push(['chime', paid, 0.45]);
      off(`#${id}t,#${id}e${s.note ? `,#${id}n` : ''}`, t + D);
      js += `tl.to("#${id} .row",{x:-1000,duration:.2,stagger:.02,ease:"power2.in"},${r3(t + D - 0.28)});`;
      if (!carry) off(`#${id}a`, t + D);
      t += D;
    } else if (s.type === 'rows') {
      if (s.rows.length > 5) throw new Error('rows scene: at most 5 rows');
      const D = beats(s.sec || DEF.rows);
      clip(id, t, D, `${T}<div class="rows" id="${id}l" style="top:${top}px">${s.rows.map((r, i) => `<div class="row ${r.tag ? 'nx' : ''}" id="${id}r${i}"><b>${esc(r.label)}</b>${r.tag ? `<em>${esc(r.tag)}</em>` : ''}<span class="dd">${(r.chips || []).map((c) => `<u>${esc(c)}</u>`).join('')}</span></div>`).join('')}</div><p class="ez" id="${id}e" style="position:absolute;left:70px;top:${top + s.rows.length * 112 + 8}px;width:890px">${esc(s.easy)}</p>${note(top + s.rows.length * 112 + 76)}`);
      if (!first) say(`#${id}t`, t);
      s.rows.forEach((_, i) => { js += `tl.fromTo("#${id}r${i}",{y:60,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},${r3(t + 0.15 + i * 0.13)});`; });
      up(`#${id}e`, t + 0.25);
      off(`#${id}t`, t + D);
      js += `tl.to("#${id}l,#${id}e",{x:-200,opacity:0,duration:.2,ease:"power2.in"},${r3(t + D - 0.2)});`;
      t += D;
    } else if (s.type === 'art' || s.type === 'photo') {
      if (s.type === 'art' && !ART[s.art]) throw new Error(`unknown picture ${s.art}: see tools/reel_art.mjs`);
      const D = beats(s.sec || DEF.art), a = s.type === 'photo' ? photo(id, t, D, s, k) : ART[s.art](id, t, D), next = cfg.scenes[k + 1];
      // the picture stays under the next one while that slides in from the right
      const T2 = T.replace('class="hd"', 'class="hd" data-layout-allow-overlap');
      clip(id, t, D + (next && /^(art|photo)$/.test(next.type) ? 0.5 : 0.2), `<div class="full ${a.light ? 'lt' : ''}${s.type === 'photo' ? ' ph' : ''}" id="${id}w"><svg class="art" viewBox="0 0 1080 1920" aria-hidden="true" data-layout-allow-overflow>${a.svg}</svg>${T2}<p class="ez" id="${id}e" data-layout-allow-overlap style="position:absolute;left:70px;width:890px;top:${top - 8}px">${esc(s.easy)}</p>${s.num ? `<p class="no" data-layout-allow-overlap>${esc(s.num)}</p>` : ''}</div>`, 'pic');
      if (!first) {
        js += `tl.fromTo("#${id}w",{x:1080},{x:0,duration:.42,ease:"power3.out"},${r3(t)});`;
        say(`#${id}t`, t + 0.12);
      }
      js += `tl.set("#logo",{opacity:${a.light ? 0 : 1}},${r3(t + (first ? 0 : 0.12))}).set("#logo2",{opacity:${a.light ? 1 : 0}},${r3(t + (first ? 0 : 0.12))});${a.js}`;
      sfx.push(...a.sfx);
      t += D;
    } else throw new Error(`unknown scene type ${s.type}`);
  });
  const E = beats(3.1), ea = cfg.end_art ? ART[cfg.end_art]('ea', t + 0.3, E) : null;
  if (ea) { js += ea.js; sfx.push(...ea.sfx); }
  clip('end', t, E, `${ea ? `<svg class="art" viewBox="0 0 1080 1920" aria-hidden="true" data-layout-allow-overflow>${ea.svg}</svg>` : ''}${title('endt', cfg.cta_lines || [cfg.cta])}<p class="url" id="endu">liveworktoyama.com</p><p class="ez" id="ende">くわしくは プロフィールの リンクから</p><p class="fol" id="endf">Follow for Toyama tips</p>`);
  js += `tl.fromTo("#flood",{scale:0},{scale:1,duration:.5,ease:"power2.inOut"},${r3(t - 0.3)}).set("#logo",{opacity:0},${r3(t - 0.06)}).set("#logo2",{opacity:1},${r3(t - 0.06)});`;
  sfx.push(['whoosh', t - 0.2, 0.4], ['pop', t + B, 0.5]);
  say('#endt', t + 0.12); up('#endu', t + 0.45); up('#ende', t + 0.55);
  js += `tl.fromTo("#endf",{scale:0},{scale:1,duration:.4,ease:"back.out(1.6)",transformOrigin:"0% 50%"},${r3(t + B)});`;
  t = r3(t + E);
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#00255f}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
#bg{position:absolute;inset:0;background:linear-gradient(170deg,#0a3f86 0%,#00255f 45%,#001a45 100%)}
#sun{position:absolute;width:1100px;height:1100px;border-radius:50%;left:-10px;top:420px;background:#0b478f;opacity:.55}
#logo,#logo2{position:absolute;left:70px;top:166px;height:70px}#logo2{opacity:0}#hills{position:absolute;left:0;bottom:0;width:1080px;height:600px}#flood{position:absolute;left:-760px;top:-400px;width:2600px;height:2600px;border-radius:50%;background:#fffdf7;transform:scale(0)}#end{color:#00255f}#end .y{color:#037a50}#end .ez{color:#037a50}.w{display:inline-block}.sc{position:absolute;inset:0}
.pic{z-index:1}.pic~#end{z-index:3}.full,.art{position:absolute;inset:0;width:1080px;height:1920px}.has-art #flood{z-index:2}.has-art #logo,.has-art #logo2{z-index:4}
.ph .hd{text-shadow:0 4px 26px rgba(0,15,40,.7)}.ph .ez{color:#fff;text-shadow:0 2px 14px rgba(0,15,40,.9)}.lt{color:#00255f}.lt .y,.lt .ez{color:#037a50}.lt .o{color:#b3261e}.no{position:absolute;left:934px;top:290px;width:76px;height:76px;border-radius:50%;background:#ffd84d;color:#00255f;font-size:50px;line-height:76px;text-align:center}
.hd{position:absolute;left:70px;top:296px;width:940px;line-height:1.02;letter-spacing:-.024em;font-weight:900;white-space:nowrap}.y{color:#ffd84d}.o{color:#ff9a4d}
.pad{position:absolute;left:215px;width:600px;height:440px;perspective:1700px}
.ring{position:absolute;z-index:95;top:-26px;left:0;right:0;display:flex;justify-content:space-between;padding:0 130px}.ring s{width:26px;height:64px;border-radius:13px;background:#8fb4dd}
.pg{position:absolute;inset:0;background:#fffdf7;border-radius:30px;color:#00255f;text-align:center;transform-origin:50% 0;border-top:60px solid #037a50;display:flex;flex-direction:column;align-items:center;justify-content:center;backface-visibility:hidden}
.wd{font-size:44px;letter-spacing:5px;color:#4a6387}.dt{font-size:170px;line-height:1;letter-spacing:-8px}.ja{font-family:Zen;font-size:54px;color:#037a50;margin-top:4px}.nm{font-size:38px;color:#4a6387;margin-top:4px}
.big{position:absolute;left:70px;width:890px;display:flex;align-items:baseline;gap:22px;font-size:58px}.big b{font-size:138px;line-height:1;color:#ffd84d;letter-spacing:-6px;font-variant-numeric:tabular-nums}
.big.mid{justify-content:center}.ez{font-family:Zen;font-size:42px;line-height:1.4;color:#b9f0d6;word-break:keep-all}.ez.mid{position:absolute;left:70px;width:890px;text-align:center}
.cal{position:absolute;left:70px;width:890px;background:#fffdf7;border-radius:30px;padding:18px 22px 16px;color:#00255f}
.wk,.g{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}.wk span{text-align:center;font-size:30px;line-height:40px;color:#4a6387}
.c{position:relative;height:110px;border-radius:18px;background:#eef2f7;display:flex;align-items:center;justify-content:center;font-size:54px;overflow:hidden}.c.hol{color:#037a50}
.c b{position:relative;z-index:2}.c em{position:absolute;z-index:2;top:2px;left:0;right:0;text-align:center;font-style:normal;font-size:28px;line-height:30px}.c i{position:absolute;inset:0;background:#037a50;transform:scaleY(0);transform-origin:50% 100%}.c.acc i{background:#ff9a4d}
.low{position:absolute;left:70px;width:890px}.tx{font-size:54px;line-height:1.15}.low .ez{margin-top:8px}
.rows{position:absolute;left:70px;width:890px;display:flex;flex-direction:column;gap:12px}
.row{height:100px;border-radius:24px;background:#fffdf7;color:#00255f;display:flex;align-items:center;justify-content:space-between;padding:0 28px 0 36px;font-size:58px;letter-spacing:-1px}.row.sm{height:70px;font-size:44px;border-radius:22px}.row.nx{background:#ffd84d}
.row em{font-style:normal;font-size:36px;letter-spacing:1px;margin-right:auto;margin-left:26px}.mi{color:#b3261e;font-variant-numeric:tabular-nums}
.dd{display:flex;gap:10px}.dd u{text-decoration:none;min-width:100px;height:66px;padding:0 14px;border-radius:16px;background:#037a50;color:#fff;font-size:34px;letter-spacing:0;display:flex;align-items:center;justify-content:center}
.amt{position:absolute;left:70px;width:890px}.lb{position:absolute;left:0;top:0;font-size:44px;line-height:50px}.amt b{display:block;margin-top:50px;font-size:152px;line-height:1;letter-spacing:-5px;color:#ffd84d;font-variant-numeric:tabular-nums}
.tr{position:relative;height:40px;border-radius:14px;background:#0b478f;margin-top:14px}.tr i{position:absolute;top:0;height:100%;background:#2dbe85}.tr .nt{left:0;border-radius:14px 0 0 14px}
.note{position:absolute;left:70px;width:890px;font-size:30px;line-height:1.25;color:#c3d6ee}
.url{position:absolute;left:70px;top:700px;font-size:80px;letter-spacing:-1px}#ende{position:absolute;left:70px;top:812px}
.fol{position:absolute;left:70px;top:925px;background:#00255f;color:#fff;border-radius:60px;padding:24px 48px;font-size:58px}`;
  const script = `window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true}),ticks=[];
const words=(s,t)=>tl.fromTo(s+" .w",{opacity:0,filter:"blur(6px)"},{opacity:1,filter:"blur(0px)",duration:.16,stagger:.067,ease:"none"},t);
const up=(s,t)=>tl.fromTo(s,{y:/e$/.test(s)?24:70,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},t),out=(s,t)=>tl.to(s,{opacity:0,filter:"blur(8px)",duration:.18,ease:"power2.in"},t);
tl.fromTo("#sun",{y:300,scale:.9},{y:-260,scale:1.15,duration:${r3(t)},ease:"none"},0);
${js}
const upd=()=>ticks.forEach(([i,f])=>{document.getElementById(i).textContent=f(tl.time())});tl.eventCallback("onUpdate",upd);tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);upd();`;
  // the first strong part of each sound lands one frame after the picture
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, v], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${91 + (i % 4)}" data-volume="${v}"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body><div id="root" class="${cfg.scenes.some((s) => /^(art|photo)$/.test(s.type)) ? 'has-art' : ''}" data-composition-id="main" data-start="0" data-duration="${t}" data-width="1080" data-height="1920">
<div id="bg"></div><div id="sun" data-layout-allow-overflow></div><div id="flood" data-layout-allow-overflow></div><svg id="hills" viewBox="0 0 1080 600" aria-hidden="true"><path fill="#1d62b3" d="M0 330 110 210 190 270 330 90 420 170 510 60 640 215 720 150 850 30 960 190 1080 110V600H0z"/><path fill="#cfe0f7" d="M330 90 262 178 300 168 332 196 366 158 398 190 420 170zM510 60 440 144 482 132 514 168 552 134 600 168zM850 30 759 114 812 104 846 146 884 104 922 134z"/><path fill="#0f4a92" d="M0 420 170 320 320 400 470 300 660 410 830 320 1080 430V600H0z"/><path fill="#037a50" d="M0 520C180 430 330 440 520 500S880 440 1080 490V600H0z"/></svg><img id="logo" src="assets/wordmark-dark.png" alt="" data-layout-allow-overlap><img id="logo2" src="assets/wordmark.png" alt="" data-layout-allow-overlap>
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="90" data-volume="1"></audio>${sounds}</div><script>${script}</script></body></html>`;
  return { html, body, dur: t, clicks };
}

async function font(css2, chars, file) {
  const u = `https://fonts.googleapis.com/css2?family=${css2}&text=${encodeURIComponent(chars)}`;
  const css = execFileSync('curl', ['-sf', '--retry', '3', '-A', 'Mozilla/5.0 Chrome/120', '--', u]).toString();
  const m = css.match(/url\((https:[^)]+)\)/);
  if (!m) throw new Error('font not found');
  execFileSync('curl', ['-sf', '--retry', '3', '-o', file, '--', m[1]]);
}

// soft paper ticks under the music when a page flips, a day fills or a row lands (made here, no samples)
function addClicks(file, clicks) {
  const b = fs.readFileSync(file), ch = b.readUInt16LE(22), sr = b.readUInt32LE(24);
  let s = 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const [t, a] of clicks) {
    let lp = 0;
    for (let i = 0; i < sr * 0.07; i++) {
      lp += 0.35 * (rnd() - lp);
      const v = lp * a * Math.exp(-i / (sr * 0.014)) * 32767;
      for (let c = 0; c < ch; c++) {
        const o = 44 + ((Math.floor(t * sr) + i) * ch + c) * 2;
        if (o + 2 <= b.length) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(b.readInt16LE(o) + v))), o);
      }
    }
  }
  fs.writeFileSync(file, b);
}

export async function renderMotion(cfg, mp4) {
  const work = path.join(ROOT, '_reels', '.hf'), dir = path.join(work, cfg.id || cfg.guide), as = path.join(dir, 'assets');
  const c = cfg.explain ? composeExplain(cfg, ROOT) : cfg.talk ? composeTalk(cfg, ROOT) : cfg.race ? composeRace(cfg, ROOT) : cfg.versus ? composeVersus(cfg, ROOT) : cfg.map ? composeMap(cfg, ROOT) : cfg.places ? composePlaces(cfg, ROOT) : cfg.rank ? composeRank(cfg, ROOT) : cfg.cities ? composeCities(cfg, ROOT) : compose(cfg);
  fs.mkdirSync(as, { recursive: true });
  if (!fs.existsSync(path.join(work, 'node_modules/hyperframes'))) {
    fs.writeFileSync(path.join(work, 'package.json'), '{"private":true}');
    execFileSync('npm', ['i', '--no-audit', '--no-fund', HF, GSAP], { cwd: work, env: ENV, stdio: 'ignore' });
  }
  fs.copyFileSync(path.join(work, 'node_modules/gsap/dist/gsap.min.js'), path.join(as, 'gsap.min.js'));
  fs.copyFileSync(path.join(ROOT, 'static/img/brand/wordmark-dark.png'), path.join(as, 'wordmark-dark.png'));
  fs.copyFileSync(path.join(ROOT, 'static/img/brand/wordmark.png'), path.join(as, 'wordmark.png'));
  for (const s of cfg.scenes || []) if (s.photo) fs.copyFileSync(path.join(ROOT, 'content/photos/tall', `${s.photo}.jpg`), path.join(as, `${s.photo}.jpg`));
  for (const [a, b] of c.files || []) fs.copyFileSync(a, path.join(as, b));
  if (c.scene) {  // the 3D reels
    if (!fs.existsSync(path.join(work, 'node_modules/three')) || !fs.existsSync(path.join(work, 'node_modules/.bin/esbuild'))) execFileSync('npm', ['i', '--no-audit', '--no-fund', ...THREE], { cwd: work, env: ENV, stdio: 'ignore' });
// three.js as a library file of its own (it has an unused clock and random ids inside), our scene as plain code the check reads
    execFileSync(path.join(work, 'node_modules/.bin/esbuild'), [path.join(work, 'node_modules/three/build/three.module.js'), '--bundle', '--format=iife', '--global-name=THREE', '--minify', `--outfile=${path.join(as, 'three.min.js')}`], { env: ENV, stdio: 'pipe' });
    fs.copyFileSync(c.scene, path.join(as, 'scene.js'));
  }
  const lib = path.join(work, 'node_modules/hyperframes/dist/skills/media-use/audio/assets/sfx');
  for (const [a, b] of [['pop', 'pop'], ['whoosh-short', 'whoosh'], ['chime', 'chime']]) fs.copyFileSync(path.join(lib, `${a}.mp3`), path.join(as, `${b}.mp3`));
  const chars = [...new Set(`${c.body.replace(/<[^>]+>/g, '')}0123456789¥,−&`)].sort().join('');
  await font('Nunito:wght@900', chars, path.join(as, 'nun.woff2'));
  await font('Zen+Kaku+Gothic+New:wght@900', chars, path.join(as, 'zen.woff2'));
  writeMusic(path.join(as, 'music.wav'), c.dur, cfg.guide.length);
  addClicks(path.join(as, 'music.wav'), c.clicks);
  fs.writeFileSync(path.join(dir, 'index.html'), c.html);
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), '{}');
  const hf = (...a) => execFileSync(path.join(work, 'node_modules/.bin/hyperframes'), a, { cwd: dir, env: ENV, stdio: 'pipe' }).toString();
  let rep;
  try { rep = hf('check', '--safe-zone', 'reels'); } catch (e) { throw new Error(`HyperFrames check failed:\n${String(e.stdout).split('\n').filter((l) => /✗|error/.test(l)).slice(0, 20).join('\n')}`); }
  const hidden = rep.split('\n').filter((l) => /outside_safe_zone/.test(l));
  if (hidden.length) throw new Error(`text can be hidden by the Instagram buttons:\n${hidden.join('\n')}`);
  rep.split('\n').filter((l) => /⚠/.test(l) && !/nested_structure|track_too_dense|duplicate_audio_track/.test(l)).forEach((l) => console.log(l.trim()));
  const raw = path.join(dir, 'raw.mp4');
  if (process.env.REEL_CHECK_ONLY) return c.dur;
  hf('render', '-f', String(c.fps || 30), '--crf', '20', '-o', raw, '--quiet');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', mp4]);
  return c.dur;
}
