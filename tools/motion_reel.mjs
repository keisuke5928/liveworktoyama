// Motion-graphics reels (dates, money, steps) made with HyperFrames (Apache-2.0, HTML to video). No AI footage, no cost.
// Used by tools/make_guide_reel.mjs when content/reels/<slug>.json has "scenes". Scene types:
//   flip   {title, easy, count_label, pages:[{date:"2027-01-01", ja, en}]}         day pages flip while a number counts up
//   grid   {start:"2027-04-25" (a Sunday), weeks, holidays:[dates], count_label,   calendar; days turn green step by step
//           steps:[{title, text, easy, fill:[dates], accent:[dates], sec}]}        the number is the count of filled days
//   amount {title, easy, from, rows:[{label, minus}], to, note,                    money; each row lowers the amount
//           paycalc:{pay, resident}}                                               optional: numbers must match tools/paycalc.py
//   rows   {title, easy, rows:[{label, tag, chips:[..]}]}                          a list, up to 5 rows (the tagged row is yellow)
// title is a list of 1-2 lines; *word* is yellow and ^word^ is orange. Optional on every scene: sec (seconds), note.
// A closing card (cta, site address, follow) is added at the end. Weekdays and counts come from the dates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeMusic } from './reel_music.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HF = 'hyperframes@0.10.60', GSAP = 'gsap@3.15.0';
const ENV = { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1' };
const B = 0.625;  // one beat of the music (96 BPM); scene changes land on beats
const DEF = { flip: 3.75, amount: 5, rows: 3.75 };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const mark = (s) => esc(s).replace(/\*([^*]+)\*/g, '<span class="y">$1</span>').replace(/\^([^^]+)\^/g, '<span class="o">$1</span>');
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
  const clicks = [];
  const title = (id, lines, tag = 'h2') => {
    const size = Math.min(124, Math.floor(880 / (Math.max(...lines.map((l) => plain(l).length)) * 0.5)));
    return `<${tag} class="hd" id="${id}" style="font-size:${size}px">${lines.map(mark).join('<br>')}</${tag}>`;
  };
  const up = (sel, at) => { js += `up(${JSON.stringify(sel)},${r3(at)});`; };
  const off = (sel, at) => { js += `out(${JSON.stringify(sel)},${r3(at - 0.2)});`; };
  const clip = (id, start, dur, inner, cls = '') => { body += `<section class="clip sc ${cls}" id="${id}" data-start="${r3(start)}" data-duration="${r3(dur)}" data-track-index="${trk++}">${inner}</section>\n`; };
  let trk = 1;
  cfg.scenes.forEach((s, k) => {
    const id = `s${k}`, first = k === 0;
    const T = title(`${id}t`, s.title || (s.steps && s.steps[0].title), first ? 'h1' : 'h2');
    const note = s.note ? `<p class="note" id="${id}n">${esc(s.note)}</p>` : '';
    if (s.type === 'flip') {
      const D = beats(s.sec || DEF.flip), n = s.pages.length;
      const pg = s.pages.map((p, i) => { const d = day(p.date); return `<div class="pg" data-layout-allow-overlap id="${id}p${i}" style="z-index:${90 - i}"><span class="wd">${WD[d.getUTCDay()]}</span><span class="dt">${d.getUTCMonth() + 1}/${d.getUTCDate()}</span><span class="ja">${esc(p.ja)}</span><span class="nm">${esc(p.en)}</span></div>`; }).join('');
      clip(id, t, D, `${T}<div class="pad" id="${id}pad"><div class="ring"><s></s><s></s></div>${pg}</div><div class="big mid" id="${id}c"><b id="${id}num">1</b><span>${esc(s.count_label)}</span></div><p class="ez mid" id="${id}e">${esc(s.easy)}</p>${note}`);
      const end = D - 0.68, start = 0.62;
      const F = s.pages.slice(0, -1).map((_, i) => r3(t + start + (end - start) * (n > 2 ? (i / (n - 2)) ** 0.8 : 0)));
      F.forEach((f, i) => { js += `tl.to("#${id}p${i}",{rotationX:102,duration:.27,ease:"power2.in"},${f}).set("#${id}p${i}",{opacity:0},${r3(f + 0.27)});`; clicks.push([f + 0.2, 0.16]); });
      js += `ticks.push(["${id}num",x=>${JSON.stringify(F)}.filter(f=>x>=f+.2).length+1]);`;
      if (!first) up(`#${id}t`, t);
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
      const calBottom = 560 + 94 + s.weeks * 154, filled = [];
      s.steps.forEach((st, m) => {
        const D = beats(st.sec || 3.75), q = `${id}x${m}`;
        clip(q, t, D, `${title(`${q}t`, st.title)}<div class="low" style="top:${calBottom + 260}px"><p class="tx" id="${q}w">${esc(st.text)}</p><p class="ez" id="${q}e">${esc(st.easy)}</p></div>`);
        up(`#${q}t`, t); up(`#${q}w`, t + 0.25); up(`#${q}e`, t + 0.35); off(`#${q}t`, t + D); off(`#${q}w,#${q}e`, t + D);
        const seq = [...(st.accent || []).map((x) => [at(x), 1]), ...(st.fill || []).map((x) => [at(x), 0])];
        const gap = Math.min(B / 2, 1.25 / Math.max(1, seq.length));
        seq.forEach(([i, a], j) => {
          const f = r3(t + B + j * gap);
          js += `tl.to("#${id}f${i}",{scaleY:1,duration:.24,ease:"power2.out"},${f});`;
          if (a) js += `tl.set("#${id}d${i}",{zIndex:5},${r3(f - 0.02)}).fromTo("#${id}d${i}",{scale:1},{scale:1.25,duration:.2,yoyo:true,repeat:1,ease:"power2.out"},${f});`;
          else js += `tl.to("#${id}d${i}",{color:"#fff",duration:.1},${r3(f + 0.05)});`;
          filled.push(f + 0.1); clicks.push([f + 0.05, a ? 0.3 : 0.14]);
        });
        if (m) js += `tl.fromTo("#${id}num",{scale:1},{scale:1.35,duration:.16,yoyo:true,repeat:1,ease:"power2.out",transformOrigin:"20% 80%"},${r3(filled.at(-1))});`;
        t += D;
      });
      clip(id, t0, t - t0, `<div class="cal" id="${id}k"><div class="wk">${[...'SMTWTFS'].map((x) => `<span>${x}</span>`).join('')}</div><div class="g">${cells}</div></div><div class="big" id="${id}c" style="top:${calBottom + 40}px"><b id="${id}num">0</b><span>${esc(s.count_label)}</span></div>${note}`);
      js += `tl.fromTo("#${id}k",{y:500,opacity:0,rotation:3},{y:0,opacity:1,rotation:0,duration:.55,ease:"power3.out"},${r3(t0)});`;
      up(`#${id}c`, t0 + B);
      js += `tl.to("#${id}k,#${id}c",{y:120,opacity:0,duration:.2,ease:"power2.in"},${r3(t - 0.2)});ticks.push(["${id}num",x=>Math.max(1,${JSON.stringify(filled.map(r3))}.filter(f=>x>=f).length)]);`;
    } else if (s.type === 'amount') {
      if (s.from - s.rows.reduce((a, r) => a + r.minus, 0) !== s.to) throw new Error('amount scene: from - rows is not equal to to');
      if (s.paycalc) checkPay(s);
      const D = beats(s.sec || DEF.amount), n = s.rows.length;
      const at = s.rows.map((_, i) => r3(t + 2 * B + i * B)), steps = [s.from];
      s.rows.forEach((r) => steps.push(steps.at(-1) - r.minus));
      clip(id, t, D, `${T}<div class="amt" id="${id}a"><b id="${id}num">${yen(s.from)}</b><div class="tr"><i id="${id}bar"></i></div></div><div class="rows" style="top:850px">${s.rows.map((r, i) => `<div class="row sm" id="${id}r${i}"><b>${esc(r.label)}</b><span class="mi">−${yen(r.minus)}</span></div>`).join('')}</div><p class="ez" id="${id}e" style="position:absolute;left:70px;top:${850 + n * 122 + 16}px;width:880px">${esc(s.easy)}</p>${note}`);
      if (!first) { up(`#${id}t`, t); up(`#${id}a`, t + 0.1); }
      up(`#${id}e`, first ? t + 0.3 : t + 0.4);
      at.forEach((f, i) => {
        js += `tl.fromTo("#${id}r${i}",{x:-1000},{x:0,duration:.35,ease:"power3.out"},${f}).to("#${id}bar",{scaleX:${(steps[i + 1] / s.from).toFixed(4)},duration:.4,ease:"power2.out"},${r3(f + 0.15)});`;
        clicks.push([f + 0.2, 0.25]);
      });
      js += `ticks.push(["${id}num",x=>{const f=${JSON.stringify(at)},v=${JSON.stringify(steps)};let a=v[0];f.forEach((q,i)=>{const p=Math.min(1,Math.max(0,(x-q-.15)/.4));a-=(v[i]-v[i+1])*p});return "¥"+Math.round(a).toLocaleString("en-US")}]);`;
      js += `tl.fromTo("#${id}num",{scale:1},{scale:1.1,duration:.18,yoyo:true,repeat:1,ease:"power2.out",transformOrigin:"0% 60%"},${r3(at.at(-1) + 0.6)});`;
      off(`#${id}t,#${id}a,#${id}e`, t + D);
      js += `tl.to("#${id} .rows",{x:-1000,duration:.2,ease:"power2.in"},${r3(t + D - 0.2)});`;
      t += D;
    } else if (s.type === 'rows') {
      if (s.rows.length > 5) throw new Error('rows scene: at most 5 rows');
      const D = beats(s.sec || DEF.rows);
      clip(id, t, D, `${T}<div class="rows" id="${id}l">${s.rows.map((r, i) => `<div class="row ${r.tag ? 'nx' : ''}" id="${id}r${i}"><b>${esc(r.label)}</b>${r.tag ? `<em>${esc(r.tag)}</em>` : ''}<span class="dd">${(r.chips || []).map((c) => `<u>${esc(c)}</u>`).join('')}</span></div>`).join('')}</div><p class="ez" id="${id}e" style="position:absolute;left:70px;top:${560 + s.rows.length * 156 + 20}px;width:880px">${esc(s.easy)}</p>${note}`);
      if (!first) up(`#${id}t`, t);
      s.rows.forEach((_, i) => { js += `tl.fromTo("#${id}r${i}",{x:-1000},{x:0,duration:.45,ease:"power3.out"},${r3(t + 0.15 + i * 0.13)});`; });
      up(`#${id}e`, t + 0.25);
      off(`#${id}t`, t + D);
      js += `tl.to("#${id}l,#${id}e",{x:-200,opacity:0,duration:.2,ease:"power2.in"},${r3(t + D - 0.2)});`;
      t += D;
    } else throw new Error(`unknown scene type ${s.type}`);
  });
  const E = beats(3.1);
  clip('end', t, E, `<div style="position:absolute;top:180px;left:0">${title('endt', cfg.cta_lines || [cfg.cta])}</div><p class="url" id="endu">liveworktoyama.com</p><p class="ez" id="ende">くわしくは プロフィールの リンクから</p><p class="fol" id="endf">Follow for Toyama tips</p>`);
  up('#endt', t); up('#endu', t + 0.3); up('#ende', t + 0.45);
  js += `tl.fromTo("#endf",{scale:0},{scale:1,duration:.4,ease:"back.out(1.6)",transformOrigin:"0% 50%"},${r3(t + B)});`;
  t = r3(t + E);
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#00255f}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
#bg{position:absolute;inset:0;background:linear-gradient(170deg,#0a3f86 0%,#00255f 45%,#001a45 100%)}
#sun{position:absolute;width:1100px;height:1100px;border-radius:50%;left:-10px;top:420px;background:#0b478f;opacity:.55}
#logo{position:absolute;left:70px;top:120px;height:76px}.sc{position:absolute;inset:0}
.hd{position:absolute;left:70px;top:240px;width:940px;line-height:1.02;letter-spacing:-.024em;font-weight:900;white-space:nowrap}.y{color:#ffd84d}.o{color:#ff9a4d}
.pad{position:absolute;left:210px;top:560px;width:600px;height:620px;perspective:1700px}
.ring{position:absolute;z-index:95;top:-26px;left:0;right:0;display:flex;justify-content:space-between;padding:0 130px}.ring s{width:26px;height:64px;border-radius:13px;background:#8fb4dd}
.pg{position:absolute;inset:0;background:#fffdf7;border-radius:30px;color:#00255f;text-align:center;transform-origin:50% 0;border-top:84px solid #037a50;display:flex;flex-direction:column;align-items:center;justify-content:center;backface-visibility:hidden}
.wd{font-size:44px;letter-spacing:5px;color:#4a6387}.dt{font-size:210px;line-height:1;letter-spacing:-8px}.ja{font-family:Zen;font-size:64px;color:#037a50;margin-top:14px}.nm{font-size:38px;color:#4a6387;margin-top:10px}
.big{position:absolute;left:70px;width:860px;display:flex;align-items:baseline;gap:26px;font-size:66px}.big b{font-size:190px;line-height:1;color:#ffd84d;letter-spacing:-6px;font-variant-numeric:tabular-nums}
.big.mid{top:1200px;justify-content:center}.ez{font-family:Zen;font-size:42px;line-height:1.4;color:#b9f0d6;word-break:keep-all}.ez.mid{position:absolute;top:1408px;left:70px;width:860px;text-align:center}
.cal{position:absolute;left:70px;top:560px;width:880px;background:#fffdf7;border-radius:34px;padding:26px 24px 28px;color:#00255f}
.wk,.g{display:grid;grid-template-columns:repeat(7,1fr);gap:8px}.wk span{text-align:center;font-size:34px;color:#4a6387;padding-bottom:10px}
.c{position:relative;height:146px;border-radius:18px;background:#eef2f7;display:flex;align-items:center;justify-content:center;font-size:62px;overflow:hidden}.c.hol{color:#037a50}
.c b{position:relative;z-index:2}.c em{position:absolute;z-index:2;top:8px;left:0;right:0;text-align:center;font-style:normal;font-size:28px}.c i{position:absolute;inset:0;background:#037a50;transform:scaleY(0);transform-origin:50% 100%}.c.acc i{background:#ff9a4d}
.low{position:absolute;left:70px;width:880px}.tx{font-size:56px;line-height:1.15}.low .ez{margin-top:18px}
.rows{position:absolute;left:70px;top:560px;width:880px;display:flex;flex-direction:column;gap:18px}
.row{height:138px;border-radius:26px;background:#fffdf7;color:#00255f;display:flex;align-items:center;justify-content:space-between;padding:0 28px 0 36px;font-size:66px;letter-spacing:-1px}.row.sm{height:104px;font-size:50px}.row.nx{background:#ffd84d}
.row em{font-style:normal;font-size:36px;letter-spacing:1px;margin-right:auto;margin-left:26px}.mi{color:#b3261e;font-variant-numeric:tabular-nums}
.dd{display:flex;gap:10px}.dd u{text-decoration:none;min-width:104px;height:78px;padding:0 14px;border-radius:16px;background:#037a50;color:#fff;font-size:34px;letter-spacing:0;display:flex;align-items:center;justify-content:center}
.amt{position:absolute;left:70px;top:560px;width:880px}.amt b{display:block;font-size:196px;line-height:1;letter-spacing:-7px;color:#ffd84d;font-variant-numeric:tabular-nums}.tr{height:34px;border-radius:17px;background:#0b478f;overflow:hidden;margin-top:26px}.tr i{display:block;height:100%;border-radius:17px;background:#2dbe85;transform-origin:0 50%}
.note{position:absolute;left:70px;top:1450px;width:880px;font-size:32px;line-height:1.25;color:#c3d6ee}
.url{position:absolute;left:70px;top:880px;font-size:80px;letter-spacing:-1px}#ende{position:absolute;left:70px;top:1000px}
.fol{position:absolute;left:70px;top:1130px;background:#ffd84d;color:#00255f;border-radius:60px;padding:24px 48px;font-size:58px}`;
  const script = `window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true}),ticks=[];
const up=(s,t)=>tl.fromTo(s,{y:70,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},t),out=(s,t)=>tl.to(s,{y:-60,opacity:0,duration:.2,ease:"power2.in"},t);
tl.fromTo("#sun",{y:300,scale:.9},{y:-260,scale:1.15,duration:${t},ease:"none"},0);
${js}
const upd=()=>ticks.forEach(([i,f])=>{document.getElementById(i).textContent=f(tl.time())});tl.eventCallback("onUpdate",upd);tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);upd();`;
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body><div id="root" data-composition-id="main" data-start="0" data-duration="${t}" data-width="1080" data-height="1920">
<div id="bg"></div><div id="sun"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="90" data-volume="1"></audio></div><script>${script}</script></body></html>`;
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
  const work = path.join(ROOT, '_reels', '.hf'), dir = path.join(work, cfg.guide), as = path.join(dir, 'assets');
  const c = compose(cfg);
  fs.mkdirSync(as, { recursive: true });
  if (!fs.existsSync(path.join(work, 'node_modules/hyperframes'))) {
    fs.writeFileSync(path.join(work, 'package.json'), '{"private":true}');
    execFileSync('npm', ['i', '--no-audit', '--no-fund', HF, GSAP], { cwd: work, env: ENV, stdio: 'ignore' });
  }
  fs.copyFileSync(path.join(work, 'node_modules/gsap/dist/gsap.min.js'), path.join(as, 'gsap.min.js'));
  fs.copyFileSync(path.join(ROOT, 'static/img/brand/wordmark-dark.png'), path.join(as, 'wordmark-dark.png'));
  const chars = [...new Set(`${c.body.replace(/<[^>]+>/g, '')}0123456789¥,−&`)].sort().join('');
  await font('Nunito:wght@900', chars, path.join(as, 'nun.woff2'));
  await font('Zen+Kaku+Gothic+New:wght@900', chars, path.join(as, 'zen.woff2'));
  writeMusic(path.join(as, 'music.wav'), c.dur, cfg.guide.length);
  addClicks(path.join(as, 'music.wav'), c.clicks);
  fs.writeFileSync(path.join(dir, 'index.html'), c.html);
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), '{}');
  const hf = (...a) => execFileSync(path.join(work, 'node_modules/.bin/hyperframes'), a, { cwd: dir, env: ENV, stdio: 'pipe' }).toString();
  try { hf('check'); } catch (e) { throw new Error(`HyperFrames check failed:\n${String(e.stdout).split('\n').filter((l) => /✗|error/.test(l)).slice(0, 20).join('\n')}`); }
  hf('render', '-f', '30', '--crf', '20', '-o', mp4, '--quiet');
  return c.dur;
}
