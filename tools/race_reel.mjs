// "Race" reels (owner 2026-12-31: "make one like this"): three vehicles with faces travel side by side on a moving road, notes rain onto
// them, the numbers count up and the order changes. three.js + HyperFrames, $0. Our own drawings, not real cars or banknotes.
// Used by tools/make_guide_reel.mjs when content/reels/<name>.json has "race":
//   sides   [{model:"bike"|"train"|"kei", name, ja, voice}] x3   left (yellow), middle (blue), right (orange). Models: tools/race_scene.js
//           about: 1000: this side is an estimate, shown rounded with ≈
//   note    5000                      yen per note
//   shots   {type:"count", title:[..], easy, amounts:[a,b,c], fact:["7070", "10800/12+..", ..], sky, fresh, sad, stop}
//             the notes land and the prices count, then the places 1st-3rd are shown (worked out here, never written by hand).
//             fact: how each amount is made (+ - * / and brackets, rounded): it is checked. Voice: the last 3 lines start with each amount.
//           {type:"say", side, text:[..], easy}                one of them talks
//           {type:"info", title:[..], easy}                    a title over the race
//           {type:"list", side, title:[..], items:[{en, easy}]}  up to 3 things
//           every shot: voice (string or list), sec (at least), sky: day | dusk | night | snow, cam: race | side
//   narrator, end_voice, credit
// title: *word* yellow. Write numbers in words in "voice". Text stays in the Instagram safe area.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s) => String(s).replace(/\*/g, '');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;
const yen = (n) => `¥${n.toLocaleString('en-US')}`;
const calc = (x) => { if (!/^[\d+*/().\s-]+$/.test(String(x))) throw new Error(`not a sum: ${x}`); return Math.round(Function(`return ${x}`)()); };
const MIN = { count: 4.5, say: 2, info: 2.5, list: 4 }, LEFT = [205, 522, 838];

export function composeRace(cfg, root) {
  const v = cfg.race, note = v.note || 5000, shots = [], moves = [], sfx = [], clicks = [], voices = [], texts = [];
  const say = [...v.shots, { voice: v.end_voice }].map((s) => [].concat(s.voice || []).map((text) => texts.push({ text, voice: (s.side === undefined ? v.narrator : v.sides[s.side].voice) || 'af_heart', speed: v.speed || 1.1 }) - 1));
  const vdir = path.join(root, '_reels/.tts/out', cfg.id || cfg.guide);
  fs.mkdirSync(vdir, { recursive: true }); fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
  const spoken = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }));
  let t = 0, body = '', js = '', now = [0, 0, 0], trk = 1;
  const speak = (k, lead) => { let x = t + lead; const starts = say[k].map((n) => { const a = r3(x); voices.push({ n, t: a, sec: spoken[n].sec, side: v.shots[k]?.side ?? -1, mouth: spoken[n].mouth }); x += spoken[n].sec + 0.12; return a; }); return { starts, need: starts.length ? x - t + 0.16 : 0 }; };
  const clip = (id, d, inner) => { body += `<section class="clip sc" id="${id}" data-start="${r3(t)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 50) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.32,ease:"back.out(1.7)"},${r3(at)});`; };
  const head = (id, lines, easy) => { const big = Math.min(116, Math.floor(900 / (Math.max(...lines.map((l) => plain(l).length)) * 0.56))); return `<div class="hd" id="${id}"><p class="tt" style="font-size:${big}px">${lines.map(rich).join('<br>')}</p>${easy ? `<p class="ez">${esc(easy)}</p>` : ''}</div>`; };
  v.shots.forEach((s, k) => {
    const id = `s${k}`, sp = speak(k, k ? 0.2 : 0.1), d = Math.ceil(Math.max(s.sec || MIN[s.type], sp.need) * 8) / 8, o = { t, d, sky: s.sky || 'day', cam: s.cam || 'race', sad: s.sad, stop: s.stop };
    if (k) sfx.push(['whoosh', t, 0.25]);
    if (s.type === 'say' || s.type === 'list') {
      o.cam = `s${s.side}`; o.low = s.type === 'list';
      clip(id, d, `<div class="bub c${s.side}${s.type === 'list' ? ' li' : ''}" id="${id}b"><p>${(s.text || s.title).map(rich).join('<br>')}</p>${s.easy ? `<p class="be">${esc(s.easy)}</p>` : ''}${(s.items || []).map((x, i) => `<div class="it" id="${id}i${i}"><u>${i + 1}</u><span>${esc(x.en)}<em>${esc(x.easy)}</em></span></div>`).join('')}<i></i></div>`);
      pop(`#${id}b`, t + 0.1); sfx.push(['pop', t + 0.1, 0.6]);
      (s.items || []).forEach((_, i) => { const at = sp.starts[i + 1] ?? t + 0.5 + i * 0.6; js += `tl.fromTo("#${id}i${i}",{x:-40,opacity:0},{x:0,opacity:1,duration:.3,ease:"power3.out"},${r3(at)});`; sfx.push(['pop', at, 0.55]); });
      js += `tl.to("#${id}b",{opacity:0,y:-20,duration:.14},${r3(t + d - 0.16)});`;
    } else if (s.type === 'info') { clip(id, d, head(`${id}h`, s.title, s.easy)); pop(`#${id}h`, t + 0.1); }
    else if (s.type === 'count') {
      s.amounts.forEach((a, n) => { if (!s.fact || calc(s.fact[n]) !== a) throw new Error(`${id} ${v.sides[n].name}: ${s.fact?.[n]} is ${s.fact && calc(s.fact[n])}, not ${a}`); });
      const place = s.amounts.map((a) => 1 + s.amounts.filter((b) => b < a).length), first = place.indexOf(1);
      if (s.fresh) { now.forEach((a, n) => { if (a) moves.push({ t: r3(t + 0.05), side: n, from: a, to: 0, dur: 0.3 }); }); now = [0, 0, 0]; }
      const cue = sp.starts.length > 3 ? sp.starts.slice(-3) : null, len = 0.95, f = [];
      clip(id, d, `${head(`${id}h`, s.title, s.easy)}${v.sides.map((q, n) => `<div class="fw" style="left:${LEFT[n]}px"><div class="ft"><span class="bd ${place[n] === 1 ? 'w' : ''}" id="${id}b${n}">${['', '1st', '2nd', '3rd'][place[n]]}</span><span class="nm k${n}">${esc(q.name)} <i>${esc(q.ja)}</i></span><span class="pr" id="${id}p${n}"></span></div></div>`).join('')}`);
      s.amounts.forEach((a, n) => {
        const at = r3(k ? (cue ? cue[n] : t + 0.7 + n * 0.45) : -1.6);  // first frame (the thumbnail): the piles are already there
        if (a !== now[n]) moves.push({ t: at, side: n, from: now[n], to: a, dur: len });
        f.push([at, now[n], a, v.sides[n].about || 0]);
        if (k && a !== now[n]) { const c = Math.min(12, Math.abs(Math.floor(a / note) - Math.floor(now[n] / note))); if (a > now[n]) for (let i = 0; i < c; i++) clicks.push([at + 0.12 + (i / c) * len, 0.16]); sfx.push(['pop', at + len + 0.1, 0.5]); js += `tl.fromTo("#${id}p${n}",{scale:1},{scale:1.14,duration:.13,yoyo:true,repeat:1,ease:"power2.out"},${r3(at + len + 0.1)});`; }
      });
      js += `ticks.push(x=>{${JSON.stringify(f)}.forEach(([a,p,q,g],n)=>{const u=Math.min(1,Math.max(0,(x-a-.1)/${len})),w=u===1&&!g?1:u===1?g:100;document.getElementById("${id}p"+n).textContent=(g?"≈¥":"¥")+(Math.round((p+(q-p)*u)/w)*w).toLocaleString("en-US")})});`;
      const bt = k ? Math.min(t + d - 1.1, Math.max(...f.map((q) => q[0])) + len + 0.15) : t;
      if (k) { [0, 1, 2].forEach((n) => pop(`#${id}b${n}`, bt + (place[n] - 1) * 0.12, 20)); sfx.push(['chime', bt, 0.5]); pop(`#${id}h`, t + 0.1); }
      Object.assign(o, { win: first, wt: r3(Math.max(0, bt - t)) }); now = [...s.amounts];
    } else throw new Error(`unknown race shot ${s.type}`);
    shots.push(o); t = r3(t + d);
  });
  const es = speak(v.shots.length, 0.25), E = Math.ceil(Math.max(4, es.need) * 8) / 8;
  shots.push({ t, d: E, sky: 'day', cam: 'end' }); now.forEach((a, n) => { if (a) moves.push({ t: r3(t + 0.05), side: n, from: a, to: 0, dur: 0.3 }); }); sfx.push(['whoosh', t, 0.3], ['pop', t + 0.6, 0.5]);
  clip('end', E, `${head('endh', cfg.cta_lines, 'あなたは どれ？ コメントで おしえてください')}<div class="ecard" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">Follow for Toyama tips</p><p class="aiv">AI voice · AIの こえ</p><p class="crd">${esc(v.credit)}</p></div>`);
  pop('#endh', t + 0.1); pop('#ende', t + 0.5); t = r3(t + E);
  shots.forEach((s) => { if (s.sky !== 'day') js += `tl.set("#${s.sky}",{opacity:1},${s.t}).set("#${s.sky}",{opacity:0},${r3(s.t + s.d)});`; });
  const edge = (w) => `-webkit-text-stroke:${w}px #0b2447;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#3f8fd6}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
.sky{position:absolute;inset:0;background:linear-gradient(180deg,#2f7ecb 0%,#7dbdec 30%,#d3e9f8 46%)}#dusk,#night,#snow{opacity:0}#dusk{background:linear-gradient(180deg,#6f4a86 0%,#e9815c 28%,#ffd0a0 46%)}#night{background:linear-gradient(180deg,#0a1738 0%,#1b3163 30%,#2f4c84 46%)}#snow{background:linear-gradient(180deg,#7f9ab4 0%,#b9cbdb 28%,#e3ecf3 46%)}
#gl{position:absolute;inset:0;width:1080px;height:1920px}
#logo{position:absolute;left:70px;top:176px;height:64px;filter:brightness(0) invert(1)}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%}
.hd{position:absolute;left:90px;top:290px;width:900px;text-align:center}.tt{line-height:1.03;letter-spacing:-.02em;white-space:nowrap;${edge(20)}}.tt b{font-weight:900}
.ez{font-family:Zen;font-size:42px;line-height:1.3;margin-top:10px;word-break:keep-all;${edge(12)}}.y{color:#ffd84d}
.fw{position:absolute;top:1042px;width:0}.ft{position:absolute;left:-165px;bottom:-164px;width:330px;display:flex;flex-direction:column;align-items:center;white-space:nowrap}
.nm{font-size:44px;line-height:1.1;${edge(12)}}.nm i{font-family:Zen;font-style:normal;font-size:31px}.k0{color:#ffd84d}.k1{color:#7be0ff}.k2{color:#ffad5c}.pr{font-size:62px;line-height:1.08;letter-spacing:-2px;font-variant-numeric:tabular-nums;${edge(15)}}
.bd{font-size:36px;line-height:1;padding:9px 24px;border-radius:40px;background:#fff;color:#0b2447;border:5px solid #0b2447;margin-bottom:6px}.bd.w{background:#ffd84d}
.bub{position:absolute;left:90px;width:900px;top:292px;background:#fffdf7;color:#0b2447;border:8px solid #ffc93c;border-radius:44px;padding:34px 40px 30px;text-align:center;font-size:82px;line-height:1.06;letter-spacing:-1px}.bub.c1{border-color:#4fc6ea}.bub.c2{border-color:#ff9a52}
.bub>i{position:absolute;left:416px;bottom:-46px;width:0;height:0;border:26px solid transparent;border-top:46px solid #ffc93c;border-bottom:0}.bub.c1>i{border-top-color:#4fc6ea}.bub.c2>i{border-top-color:#ff9a52}
.be{font-family:Zen;font-size:42px;line-height:1.35;color:#036644;margin-top:12px;letter-spacing:0;word-break:keep-all}.bub .y{color:#b3261e}
.li{font-size:62px;padding:26px 36px 24px}.it{display:flex;align-items:center;gap:22px;text-align:left;font-size:47px;line-height:1.08;margin-top:15px;letter-spacing:-.5px}.it u{flex:none;width:60px;height:60px;border-radius:50%;background:#00255f;color:#fff;text-decoration:none;display:flex;align-items:center;justify-content:center;font-size:36px}.it em{display:block;font-family:Zen;font-style:normal;font-size:33px;line-height:1.3;color:#036644;letter-spacing:0;word-break:keep-all}
.ecard{position:absolute;left:90px;width:900px;top:925px;text-align:center}.url{font-size:68px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:12px;background:#ffd84d;color:#0b2447;border:6px solid #0b2447;border-radius:60px;padding:12px 40px;font-size:44px}.aiv{font-size:28px;margin-top:10px;${edge(9)}}.crd{font-size:27px;line-height:1.3;margin-top:8px;${edge(9)}}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${191 + (i % 4)}" data-volume="${r3(a * 0.55)}"></audio>`).join('') + voices.map((x) => `<audio id="vo${x.n}" src="assets/vo${x.n}.wav" data-start="${x.t}" data-duration="${r3(x.sec)}" data-track-index="${200 + (x.n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
<div class="sky"></div><div class="sky" id="dusk"></div><div class="sky" id="night"></div><div class="sky" id="snow"></div><canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="0.3"></audio>${sounds}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, moves, note, dur: t, sides: v.sides, voices: voices.filter((x) => x.side >= 0).map(({ t: a, side, mouth }) => ({ t: a, side, mouth })) })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true}),ticks=[];
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
const upd=()=>ticks.forEach(f=>f(tl.time()));tl.eventCallback("onUpdate",upd);tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);upd();</script><script src="assets/three.min.js"></script><script src="assets/scene.js"></script></body></html>`;
  return { html, body: `${body}¥≈0123456789,`, dur: t, clicks, files: voices.map((x) => [path.join(vdir, `${x.n}.wav`), `vo${x.n}.wav`]), scene: path.join(root, 'tools/race_scene.js') };
}
