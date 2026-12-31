// "Versus" reels (owner 2026-12-30: "a video like this, but useful for foreign residents"): two 3D characters compare what
// something costs. Notes land on their heads, they talk in speech bubbles, and the winner changes. three.js + HyperFrames, $0.
// Used by tools/make_guide_reel.mjs when content/reels/<slug>.json has "versus":
//   sides  [{model:"office"|"laptop"|"hospital"|"card"|"tokyo"|"toyama", name, ja}]   left (orange) and right (blue). New models go in tools/versus_scene.js.
//   note   1000                                    yen per note
//   fees   "online-fee"                            every pair of amounts must be in the table of tools/onlinefee.py
//          "medical-cap"                           a hospital bill ("cost") at 30% and with the monthly cap (MEDICAL_CAP, from August 2026)
//   shots  {type:"say", side, text:[..], easy}                     one of them talks
//          {type:"round", title:[..], easy, amounts:[a, b], sky}   the notes land and the prices count
//          {type:"result", win:0|1, title:[..], easy}              the winner jumps; the difference is checked if "diff" is given
//          {type:"list", side, title:[..], items:[{en, easy}]}     up to 3 things to remember
//          round: unit:"m2"|"cm"|"hour"|"car"      piles of tatami mats, snow, clocks or cars instead of notes (UNITS); a new pile starts from nothing
//          round: fact:[a, b]                       where the amounts come from, checked: numbers, or sums such as "1280*160-94802"
//          result: more:true, badge:[win, lose]     the bigger one wins ("BIGGER"/"SMALLER" by default)
//          round: size:80                            the biggest letters of the title (short enough for the pin mark on the profile grid)
//          round, result: names:[[name, ja], [name, ja]]   other labels for this shot
//          every shot: props "bag"|"veg"|"milk"|"bills"|"home" puts these things in front of the two (PROPS in tools/versus_scene.js; also "globe", "zero", "factory", "piggy")
//          units "usd" (billions of dollars) and "people" (millions); "tril" and "mil" (trillions and millions of yen). Side model "country": a globe with a face and a flag (tools/versus_scene.js)
//          board: a ranking of countries {side, title, items[{flag vn|cn|id|ph|br, en, easy, yen}] lowest first, voice [title, one per row], show: the text of the amount, us:true marks our row, flat:true = bars of one length}
//          every shot: sec (seconds, at least), sky:"dusk", voice (owner 2026-12-30: "read it aloud"): the words to read, a string or a
//          list. The last two lines of a round start with the two amounts; line 2, 3 ... of a list start with item 1, 2 ...
//   narrator, sides[].voice   Kokoro voices (tools/voice.py, $0): af_ / am_ American, bf_ / bm_ British. end_voice: the closing card
// Write numbers in words ("ten thousand yen"). The shot grows to fit its words and the mouth follows the sound.
// title lines: *word* yellow, ^word^ orange (left), ~word~ blue (right). Text stays in the Instagram safe area.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const B = 0.625, WIDE = 900;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s) => String(s).replace(/[*^~]/g, '');
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b class="y">$1</b>').replace(/\^([^^]+)\^/g, '<b class="o">$1</b>').replace(/~([^~]+)~/g, '<b class="c">$1</b>');
const r3 = (x) => Math.round(x * 1000) / 1000;
const yen = (n) => `¥${n.toLocaleString('en-US')}`;
// how other things than yen are piled up: pile = what the 3D world draws, per = how much one piece is, post = what is written after the number
const UNITS = { yen: { pile: 'note' }, m2: { pile: 'mat', per: 2, post: ' m²' }, cm: { pile: 'snow', per: 5, post: ' cm' },
  hour: { pile: 'clock', per: 40, h: 4.6, post: ' hours' }, car: { pile: 'car', per: 40, h: 14.5, post: ' cars' },
  usd: { pile: 'note', per: 1, pre: '$', post: 'B' }, people: { pile: 'person', per: 1, h: 7, post: 'M' },
  tril: { pile: 'note', per: 1.4, pre: '¥', post: 'T' }, mil: { pile: 'note', per: 0.1, pre: '¥', post: 'M', step: 0.01 } };  // trillions and millions of yen (a round's own "per" makes the pile higher or lower)  // billions of dollars, millions of people
// is a pile too high for the near camera? (h = how many notes high one piece is)
const tall = (un, amounts, note) => Math.max(...amounts) / (UNITS[un].per || note) * (UNITS[un].h || 1) > 38;
const calc = (x) => { if (!/^[\d+*/\s-]+$/.test(String(x))) throw new Error(`not a sum: ${x}`); return Function(`return ${x}`)(); };
const SEC = { say: 2.5, round: 4.375, result: 2.5, list: 4.375, board: 6.25 };
// simple drawings of the flags for the "board" shot (3:2)
const star = (x, y, r, a = 0) => `<polygon fill="#ffde00" points="${Array.from({ length: 10 }, (_, i) => { const q = a - Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.382 : r; return `${(x + k * Math.cos(q)).toFixed(2)},${(y + k * Math.sin(q)).toFixed(2)}`; }).join(' ')}"/>`;
const FLAGS = {
  vn: `<path fill="#da251d" d="M0 0h30v20H0z"/>${star(15, 10.4, 6)}`,
  cn: `<path fill="#ee1c25" d="M0 0h30v20H0z"/>${star(5, 5, 3)}${[[10, 2], [12, 4], [12, 7], [10, 9]].map(([x, y]) => star(x, y, 1, Math.atan2(5 - y, 5 - x) + Math.PI / 2)).join('')}`,
  id: '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#e70011" d="M0 0h30v10H0z"/>',
  ph: `<path fill="#0038a8" d="M0 0h30v10H0z"/><path fill="#ce1126" d="M0 10h30v10H0z"/><path fill="#fff" d="M0 0l17.3 10L0 20z"/><g stroke="#fcd116" stroke-width=".9">${[0, 1, 2, 3].map((i) => `<path d="M2.6 10h6.4" transform="rotate(${i * 45} 5.8 10)"/>`).join('')}</g><circle cx="5.8" cy="10" r="1.8" fill="#fcd116"/>${[[1.6, 2.9], [1.6, 17.1], [14.4, 10]].map(([x, y]) => star(x, y, 1.1).replace('#ffde00', '#fcd116')).join('')}`,
  sn: `<path fill="#00853f" d="M0 0h10v20H0z"/><path fill="#fdef42" d="M10 0h10v20H10z"/><path fill="#e31b23" d="M20 0h10v20H20z"/>${star(15, 10.3, 3.4).replace('#ffde00', '#00853f')}`,
  cy: '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#d57800" d="M8.4 9.2l3-.7 2.2-1.3 3.6-.2 5-3-3 4.200.4 1-2 1.600-1.200.5-2.200 1.600-3.400-.2-2.300-1.700z"/><path d="M10.500 14.200q4.500 3.200 9 0" stroke="#4e5b31" stroke-width="1" fill="none"/>',
  np: '<path fill="#eef3f7" d="M0 0h30v20H0z"/><path fill="#dc143c" stroke="#003893" stroke-width="1.1" stroke-linejoin="round" d="M8.500 1L20.500 9.500H13L20.500 19H8.500z"/><circle cx="12" cy="14.800" r="1.900" fill="#fff"/><path d="M10 6.200a2 2 0 0 0 4 0a2.300 2.300 0 0 1-4 0z" fill="#fff"/>',
  kh: '<path fill="#032ea1" d="M0 0h30v20H0z"/><path fill="#e00025" d="M0 5h30v10H0z"/><path fill="#fff" d="M9 13.500h12v-1.200h-1v-1.800h-1l-.6-1.600-.6 1.600h-1v-1.200h-.7L15 6.300l-1.100 3h-.7v1.200h-1l-.6-1.600-.6 1.600h-1v1.800H9z"/>',
  toyama: '<path fill="#d7eefc" d="M0 0h30v20H0z"/><path fill="#5a9ac4" d="M2 20L11 5l4 6 4-4 9 13z"/><path fill="#fff" d="M11 5l3.200 4.800-2 1.200-1.400-1.200-2 1.100zM19 7l3 4.200-1.800.8-1.400-1-1.300.6z"/>',
  br: '<path fill="#009c3b" d="M0 0h30v20H0z"/><path fill="#ffdf00" d="M15 1.8L27.4 10 15 18.2 2.6 10z"/><circle cx="15" cy="10" r="4.9" fill="#002776"/><path d="M10.3 9.1a12 12 0 0 1 9.3 3" stroke="#fff" stroke-width="1" fill="none"/>',
};
const beats = (s) => Math.max(2, Math.round(s / B)) * B;

export function composeVersus(cfg, root) {
  const v = cfg.versus, note = v.note || 1000, shots = [], moves = [], sfx = [], clicks = [];
  // [30% of the bill, the cap] for standard monthly pay 280,000-500,000 and 260,000 or less, and both sides at the cap (up to age 69,
  // August 2026 to July 2027: kyoukaikenpo.or.jp). Check every August, together with the guide high-medical-costs.
  const cap = v.cost ? [85800 + Math.round((v.cost - 286000) * 0.01), 61500] : [];
  const fees = v.fees === 'medical-cap' ? cap.flatMap((c) => [[v.cost * 0.3, c], [c, c]]) : v.fees ? JSON.parse(execFileSync('python3', ['-c', 'import sys,json;sys.path.insert(0,"tools");import onlinefee;print(json.dumps(onlinefee.FEES))'], { cwd: root })) : null;
  // the voices: made first, because their length sets the length of each shot
  const texts = [], say = [...v.shots, { voice: v.end_voice }].map((s) => [].concat(s.voice || []).map((text) => texts.push({ text, voice: (s.side === undefined ? v.narrator : v.sides[s.side].voice) || 'af_heart', speed: v.speed || 1.08 }) - 1));
  let spoken = [];
  const vdir = path.join(root, '_reels/.tts/out', cfg.id || cfg.guide);
  if (texts.length) {
    fs.mkdirSync(vdir, { recursive: true });
    fs.writeFileSync(path.join(vdir, 'lines.json'), JSON.stringify(texts));
    spoken = JSON.parse(execFileSync('python3', ['tools/voice.py', path.join(vdir, 'lines.json'), vdir], { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'inherit'] }));
  }
  const voices = [];
  // puts the lines of a shot one after another; returns when each starts and how long the shot has to be
  const speak = (k, at, lead) => {
    let x = at + lead;
    const starts = say[k].map((n) => { const a = r3(x); voices.push({ n, t: a, sec: spoken[n].sec, side: k < v.shots.length ? v.shots[k].side ?? -1 : -1, mouth: spoken[n].mouth }); x += spoken[n].sec + 0.14; return a; });
    return { starts, need: starts.length ? x - at + 0.18 : 0 };
  };
  const fit = (need) => Math.ceil(need / (B / 2) - 0.001) * (B / 2);
  let t = 0, body = '', js = '', now = [0, 0], unit = 'yen', trk = 1;
  let nowPer = 1;
  const clip = (id, at, d, inner) => { body += `<section class="clip sc" id="${id}" data-start="${r3(at)}" data-duration="${r3(d)}" data-track-index="${trk++}">${inner}</section>\n`; };
  const pop = (sel, at, y = 50) => { js += `tl.fromTo(${JSON.stringify(sel)},{y:${y},opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.32,ease:"back.out(1.7)"},${r3(at)});`; };
  const head = (id, lines, easy, max = 112) => {
    const big = Math.min(max, Math.floor(WIDE / (Math.max(...lines.map((l) => plain(l).length)) * 0.56)));
    return `<div class="hd" id="${id}"><p class="tt" style="font-size:${big}px">${lines.map(rich).join('<br>')}</p>${easy ? `<p class="ez">${esc(easy)}</p>` : ''}</div>`;
  };
  const labels = (id, badge, names) => (names ? names.map(([name, ja]) => ({ name, ja })) : v.sides).map((s, n) => `<div class="fw" id="${id}w${n}" style="left:${n ? 775 : 305}px"><div class="ft" >${badge ? `<span class="bd ${badge.win === n ? 'w' : ''}">${badge.words[badge.win === n ? 0 : 1]}</span>` : ''}<span class="nm ${n ? 'c' : 'o'}">${esc(s.name)} <i>${esc(s.ja)}</i></span><span class="pr" id="${id}p${n}"></span></div></div>`).join('');
  v.shots.forEach((s, k) => {
    const id = `s${k}`, sp = speak(k, t, k ? 0.22 : 0.12), d = Math.max(beats(s.sec || SEC[s.type]), fit(sp.need));
    const o = { t, d, sky: s.sky || '', cam: 'near', props: s.props || '' };
    if (k) sfx.push(['whoosh', t, 0.25]);
    if (s.type === 'say') {
      Object.assign(o, { cam: `s${s.side}`, talk: s.side });
      clip(id, t, d, `<div class="bub ${s.side ? 'r' : 'l'}" id="${id}b"><p>${s.text.map(rich).join('<br>')}</p><p class="be">${esc(s.easy)}</p><i></i></div>`);
      pop(`#${id}b`, t + 0.12); sfx.push(['pop', t + 0.12, 0.6]);
    } else if (s.type === 'round') {
      if (fees && !fees.some(([a, b]) => a === s.amounts[0] && b === s.amounts[1])) throw new Error(`${s.amounts} is not in the fee table`);
      if (s.fact) s.fact.forEach((x, n) => { if (calc(x) !== s.amounts[n]) throw new Error(`${x} is ${calc(x)}, not ${s.amounts[n]}`); });
      const un = s.unit || 'yen', U = UNITS[un], per = s.per || U.per || note, swap = un !== unit || !!s.fresh;
      const piece = (a) => (U.per ? Math.max(1, Math.round(a / per)) * note : a);  // the 3D world counts in notes
      const was = now.map((a) => (UNITS[unit].per ? Math.max(1, Math.round(a / nowPer)) * note : a));
      if (swap && k) { now.forEach((a, n) => moves.push({ t: r3(t + 0.05), side: n, from: was[n], to: 0, dur: 0.3, pile: UNITS[unit].pile })); now = [0, 0]; sfx.push(['whoosh', t + 0.05, 0.5]); }
      unit = un; nowPer = per;
      const fmt = U.per ? { pre: U.pre || '', post: U.post, step: U.step || 1 } : { pre: '¥', post: '', step: note };
      const drop = s.amounts.some((a, n) => a < now[n]), t0 = k ? t + 0.75 : t + 0.05, len = k ? 1.05 : 0.8;
      o.cam = tall(un, s.amounts, note) ? 'tall' : 'near'; o.labels = 1;
      clip(id, t, d, `${head(`${id}h`, s.title, s.easy, s.size)}${labels(id, null, s.names)}`);
      const f = [];
      const cue = sp.starts.length > 2 ? sp.starts.slice(-2) : null;
      s.amounts.forEach((a, n) => {
        const at = cue && k ? cue[n] : k ? r3(t0 + n * (len + 0.3)) : r3(n * 0.35 - 1.6 + n * 1.45);  // first frame (the thumbnail): the left pile is already there
        moves.push({ t: at, side: n, from: swap ? 0 : was[n], to: piece(a), dur: len, pile: U.pile });
        f.push([at, now[n], a]);
        const c = Math.min(14, Math.abs(Math.floor(piece(a) / note) - Math.floor((swap ? 0 : was[n]) / note)));
        if (at < 0) return; if (a > now[n]) for (let i = 0; i < c; i++) clicks.push([at + 0.12 + (i / c) * len, 0.16]); else sfx.push(['whoosh', at, 0.5]);
        sfx.push(['pop', at + len + 0.2, 0.5]);
        js += `tl.fromTo("#${id}p${n}",{scale:1},{scale:1.16,duration:.13,yoyo:true,repeat:1,ease:"power2.out"},${r3(at + len + 0.18)});`;
      });
      js += `ticks.push(x=>{${JSON.stringify(f)}.forEach(([a,p,q],n)=>{const u=Math.min(1,Math.max(0,(x-a-.1)/${len}));const e=document.getElementById("${id}p"+n);e.textContent="${fmt.pre}"+(u===1?q:Math.round((p+(q-p)*u)/${fmt.step})*${fmt.step}).toLocaleString("en-US",{maximumFractionDigits:2,minimumFractionDigits:${fmt.step<1?2:0}})+"${fmt.post}"})});`;
      if (k) pop(`#${id}h`, t + 0.1);
      now = [...s.amounts]; void drop;
    } else if (s.type === 'result') {
      const diff = Math.round(Math.abs(now[0] - now[1]) * 100) / 100;
      if ((now[0] < now[1] ? 0 : 1) !== (s.more ? 1 - s.win : s.win)) throw new Error(`the winner is not the ${s.more ? 'bigger' : 'cheaper'} one`);
      if (s.diff !== diff) throw new Error(`the difference is ${diff}, the JSON says ${s.diff}`);
      Object.assign(o, { win: s.win, labels: 1, cam: tall(unit, now, note) ? 'tall' : 'near' });
      clip(id, t, d, `${head(`${id}h`, s.title, s.easy)}${labels(id, { win: s.win, words: s.badge || (s.more ? ['MORE', 'LESS'] : ['CHEAPER', 'MORE']) }, s.names)}`);
      js += `ticks.push(()=>{${JSON.stringify(now.map((a) => (UNITS[unit].per ? (UNITS[unit].pre || '') + (UNITS[unit].step ? a.toFixed(2) : a) + UNITS[unit].post : yen(a))))}.forEach((x,n)=>{document.getElementById("${id}p"+n).textContent=x})});`;
      pop(`#${id}h`, t + 0.08, 20); pop(`#${id} .bd`, t + 0.3, 20); sfx.push(['chime', t + 0.12, 0.5]);
    } else if (s.type === 'list') {
      Object.assign(o, { cam: `s${s.side}`, talk: s.side });
      clip(id, t, d, `<div class="bub ${s.side ? 'r' : 'l'} li" id="${id}b"><p>${s.title.map(rich).join('<br>')}</p>${s.items.map((x, i) => `<div class="it" id="${id}i${i}"><u>${i + 1}</u><span>${esc(x.en)}<em>${esc(x.easy)}</em></span></div>`).join('')}<i></i></div>`);
      pop(`#${id}b`, t + 0.1);
      s.items.forEach((_, i) => { const at = sp.starts[i + 1] ?? t + 0.5 + i * B; js += `tl.fromTo("#${id}i${i}",{x:-40,opacity:0},{x:0,opacity:1,duration:.3,ease:"power3.out"},${r3(at)});`; sfx.push(['pop', at, 0.55]); });
    } else if (s.type === 'board') {  // a ranking of countries with flags and amounts, lowest first
      Object.assign(o, { cam: `s${s.side}`, talk: s.side });
      const top = Math.max(...s.items.map((x) => x.yen));
      s.items.forEach((x, i) => { if (!FLAGS[x.flag]) throw new Error(`no flag ${x.flag}`); if (i && x.yen < s.items[i - 1].yen) throw new Error('the board goes from the lowest amount to the highest'); });
      clip(id, t, d, `<div class="bub ${s.side ? 'r' : 'l'} li bo" id="${id}b"><p>${s.title.map(rich).join('<br>')}</p>${s.items.map((x, i) => `<div class="ro${x.us ? ' us' : ''}" id="${id}i${i}"><svg viewBox="0 0 30 20">${FLAGS[x.flag]}</svg><span>${esc(x.en)}<em>${esc(x.easy)}</em></span><b class="am"><s style="width:${s.flat ? 230 : Math.round((x.yen / top) * 330)}px"></s><q>${x.show ? esc(x.show) : yen(x.yen)}</q></b></div>`).join('')}<i></i></div>`);
      pop(`#${id}b`, t + 0.1);
      s.items.forEach((_, i) => { const at = sp.starts[i + 1] ?? t + 0.5 + i * B; js += `tl.fromTo("#${id}i${i}",{x:-40,opacity:0},{x:0,opacity:1,duration:.3,ease:"power3.out"},${r3(at)});tl.fromTo("#${id}i${i} s",{scaleX:0},{scaleX:1,duration:.5,ease:"power2.out"},${r3(at + 0.1)});`; sfx.push(['pop', at, 0.55]); });
    } else throw new Error(`unknown versus shot ${s.type}`);
    if (s.type === 'say' || s.type === 'list' || s.type === 'board') js += `tl.to("#${id}b",{opacity:0,y:-20,duration:.14},${r3(t + d - 0.16)});`;
    shots.push(o); t = r3(t + d);
  });
  const es = speak(v.shots.length, t, 0.3), E = Math.max(beats(3.75), fit(es.need));
  shots.push({ t, d: E, sky: '', cam: tall(unit, now, note) ? 'tall' : 'near', win: v.end_win, labels: 0 });
  sfx.push(['whoosh', t, 0.3], ['pop', t + B, 0.5]);
  clip('end', t, E, `${head('endh', cfg.cta_lines || [cfg.cta], 'くわしくは プロフィールの リンクから')}<div class="ecard${v.credit ? ' tight' : ''}" id="ende"><p class="url">liveworktoyama.com</p><p class="fol">Follow for Toyama tips</p>${texts.length ? '<p class="aiv">AI voice · AIの こえ</p>' : ''}${v.credit ? `<p class="crd">${esc(v.credit)}</p>` : ''}</div>`);
  pop('#endh', t + 0.1); js += `tl.fromTo("#ende",{y:-50,opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.32,ease:"power3.out"},${r3(t + 0.5)});`;  // comes from above: from below its last line would pass behind the Instagram buttons
  t = r3(t + E);
  const dusk = shots.filter((s) => s.sky === 'dusk');
  dusk.forEach((s) => { js += `tl.set("#dusk",{opacity:1},${s.t}).set("#dusk",{opacity:0},${r3(s.t + s.d)});`; });
  const edge = (w) => `-webkit-text-stroke:${w}px #0b2447;paint-order:stroke fill`;
  const css = `@font-face{font-family:Nun;src:url(assets/nun.woff2);font-weight:900}@font-face{font-family:Zen;src:url(assets/zen.woff2);font-weight:900}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:#3f8fd6}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Nun,Zen,sans-serif;font-weight:900;color:#fff}
.sky{position:absolute;inset:0;background:linear-gradient(180deg,#2f7ecb 0%,#7dbdec 34%,#d3e9f8 52%)}#dusk{opacity:0;background:linear-gradient(180deg,#6f4a86 0%,#e9815c 30%,#ffd0a0 52%)}
#gl{position:absolute;inset:0;width:1080px;height:1920px}
#logo{position:absolute;left:70px;top:176px;height:64px;filter:brightness(0) invert(1)}#bar{position:absolute;left:0;top:0;width:1080px;height:12px;background:#ffd84d;transform-origin:0 50%}
.hd{position:absolute;left:90px;top:304px;width:900px;text-align:center}.tt{line-height:1.03;letter-spacing:-.02em;white-space:nowrap;${edge(20)}}.tt b{font-weight:900}
.ez{font-family:Zen;font-size:44px;line-height:1.3;margin-top:12px;word-break:keep-all;${edge(12)}}
.y{color:#ffd84d}.o{color:#ffad5c}.c{color:#7be0ff}
.fw{position:absolute;top:1046px;width:0}.ft{position:absolute;left:-220px;bottom:-164px;width:440px;display:flex;flex-direction:column;align-items:center;white-space:nowrap}
.nm{font-size:46px;line-height:1.1;${edge(12)}}.nm i{font-family:Zen;font-style:normal;font-size:36px}.pr{font-size:88px;line-height:1.05;letter-spacing:-2px;font-variant-numeric:tabular-nums;${edge(18)}}
.bd{font-size:38px;line-height:1;padding:12px 26px;border-radius:40px;background:#fff;color:#0b2447;border:5px solid #0b2447;margin-bottom:8px}.bd.w{background:#ffd84d}
.bub{position:absolute;left:80px;width:920px;top:296px;background:#fffdf7;color:#0b2447;border:8px solid #ffad5c;border-radius:44px;padding:36px 40px 34px;text-align:center;font-size:76px;line-height:1.08;letter-spacing:-1px}.bub.r{border-color:#4fc6ea}
.bub>i{position:absolute;left:430px;bottom:-46px;width:0;height:0;border:26px solid transparent;border-top:46px solid #ffad5c;border-bottom:0}.bub.r>i{border-top-color:#4fc6ea}
.be{font-family:Zen;font-size:42px;line-height:1.35;color:#036644;margin-top:14px;letter-spacing:0;word-break:keep-all}.bub .o{color:#b04a00}.bub .c{color:#00658a}.bub .y{color:#b3261e}
.li{font-size:64px;padding:30px 40px 26px}.it{display:flex;align-items:center;gap:24px;text-align:left;font-size:50px;line-height:1.08;margin-top:18px;letter-spacing:-.5px}.it u{flex:none;width:64px;height:64px;border-radius:50%;background:#00255f;color:#fff;text-decoration:none;display:flex;align-items:center;justify-content:center;font-size:38px}.it em{display:block;font-family:Zen;font-style:normal;font-size:34px;line-height:1.3;color:#036644;letter-spacing:0;word-break:keep-all}
.bo{padding:26px 34px 22px;font-size:60px}.ro{display:flex;align-items:center;gap:22px;text-align:left;font-size:48px;line-height:1.05;margin-top:15px;letter-spacing:-.5px}.ro svg{flex:none;width:102px;height:68px;border-radius:8px;box-shadow:0 0 0 2px #b8c4cf}.ro span{flex:1}.ro em{display:block;font-family:Zen;font-style:normal;font-size:30px;line-height:1.3;color:#036644;letter-spacing:0;white-space:nowrap}.ro.us{background:#dff3ff;border-radius:14px;box-shadow:0 0 0 8px #dff3ff}.ro.us .am s{background:#ffad5c}.am{position:relative;width:340px;height:68px;display:flex;align-items:center}.am s{position:absolute;left:0;top:0;height:68px;background:#ffd84d;border-radius:10px;transform-origin:0 50%}.am q{position:relative;quotes:none;padding-left:16px;font-size:52px;color:#0b2447}
.aiv{font-size:30px;margin-top:14px;${edge(9)}}.crd{font-size:28px;line-height:1.3;margin-top:10px;${edge(9)}}.ecard{position:absolute;left:140px;width:800px;top:940px;text-align:center}.url{font-size:78px;letter-spacing:-1px;${edge(18)}}.fol{display:inline-block;margin-top:20px;background:#ffd84d;color:#0b2447;border:6px solid #0b2447;border-radius:60px;padding:18px 44px;font-size:52px}.tight{left:100px;width:880px;top:905px}.tight .url{font-size:68px}.tight .fol{font-size:44px;margin-top:12px;padding:12px 40px}.tight .aiv{font-size:28px;margin-top:10px}`;
  const LEAD = { pop: 0.11, whoosh: 0.065, chime: 0.41 };
  const sounds = sfx.map(([f, x, a], i) => `<audio id="fx${i}" src="assets/${f}.mp3" data-start="${r3(Math.max(0, x + 0.033 - LEAD[f]))}" data-duration="${{ pop: 0.6, whoosh: 0.5, chime: 1.6 }[f]}" data-track-index="${191 + (i % 4)}" data-volume="${texts.length ? r3(a * 0.55) : a}"></audio>`).join('')
    + voices.map((x) => `<audio id="vo${x.n}" src="assets/vo${x.n}.wav" data-start="${x.t}" data-duration="${r3(x.sec)}" data-track-index="${200 + (x.n % 2)}" data-volume="1"></audio>`).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920"><title>reel</title><script src="assets/gsap.min.js"></script><style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${t}">
<div class="sky"></div><div class="sky" id="dusk"></div><canvas id="gl" width="1080" height="1920" aria-hidden="true"></canvas><div id="bar"></div><img id="logo" src="assets/wordmark-dark.png" alt="">
${body}<audio id="au" src="assets/music.wav" data-start="0" data-duration="${t}" data-track-index="190" data-volume="${texts.length ? 0.3 : 1}"></audio>${sounds}</div>
<script>window.LWT_DATA=${JSON.stringify({ shots, moves, note, dur: t, sides: v.sides, voices: voices.filter((x) => x.side >= 0).map(({ t: a, side, mouth }) => ({ t: a, side, mouth })) })};window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true}),ticks=[];
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${r3(t - 0.02)},ease:"none"},0);
${js}
const upd=()=>ticks.forEach(f=>f(tl.time()));tl.eventCallback("onUpdate",upd);tl.to({},{duration:.01},${r3(t - 0.01)});window.__timelines.main=tl;tl.seek(0);upd();</script><script src="assets/three.min.js"></script><script src="assets/scene.js"></script></body></html>`;
  return { html, body: `${body} CHEAPERMORELESS${v.shots.flatMap((s) => s.badge || []).join('')}`, dur: t, clicks, files: voices.map((x) => [path.join(vdir, `${x.n}.wav`), `vo${x.n}.wav`]), scene: path.join(root, 'tools/versus_scene.js') };
}
