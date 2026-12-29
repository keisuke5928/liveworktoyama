// Free animated illustrations for reels: drawn here as SVG and moved with GSAP, one different picture per scene (no AI, no cost).
// Used by tools/motion_reel.mjs for scenes {type:"art", art:"<name>"} and for "end_art" on the closing card.
// Each function gets (i = id prefix, t = start, D = length) and returns {light, svg, js, sfx}. The canvas is 1080x1920.
// The title sits above y 620, so the moving part of a picture belongs between y 650 and 1250; below that only ground.
// light: true means navy text and the colour logo; false means white text and the white logo.
const N = '#00255f', G = '#037a50', G2 = '#2dbe85', Y = '#ffd84d', O = '#ff9a4d', C = '#fffdf7', B = '#7cc4ef', R = '#c9372e';
const r = (x) => Math.round(x * 1000) / 1000;
const sky = (i, a, b) => `<defs><linearGradient id="${i}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#${i}sky)"/>`;
const mountains = (y, back = '#9cc3e4', front = '#6fa3cf') => `<g transform="translate(0 ${y})"><path fill="${back}" d="M-60 330 90 160 170 220 330 30 430 130 540 0 680 180 770 90 900 220 1000 130 1140 280V520H-60z"/><path fill="#fff" d="M330 30 250 126 292 112 330 146 366 108 412 128 430 130zM540 0 462 90 506 78 542 116 580 76 632 118zM90 160 40 216 78 208 104 232 134 196zM770 90 716 144 756 134 790 158 832 152z"/><path fill="${front}" d="M-60 420 160 300 340 380 520 290 720 390 900 310 1140 410V560H-60z"/></g>`;
const house = (x, y, w, wall, roof, lit) => `<g transform="translate(${x} ${y})"><path fill="${roof}" d="M-34 0 ${w / 2} -110 ${w + 34} 0z"/><rect y="0" width="${w}" height="250" fill="${wall}"/><path fill="${roof}" d="M-20 118h${w + 40}l14 26h-${w + 68}z"/><rect x="${w * 0.14}" y="34" width="${w * 0.28}" height="58" rx="5" fill="${lit}"/><rect x="${w * 0.58}" y="34" width="${w * 0.28}" height="58" rx="5" fill="${lit}"/><rect x="${w * 0.12}" y="160" width="${w * 0.32}" height="90" rx="5" fill="${N}" opacity=".75"/><rect x="${w * 0.56}" y="168" width="${w * 0.32}" height="50" rx="5" fill="${lit}"/><path fill="#fff" d="M${w / 2 - 74} -66 ${w / 2} -112 ${w / 2 + 74} -66 ${w / 2 + 44} -74 ${w / 2 + 16} -58 ${w / 2 - 18} -74 ${w / 2 - 44} -60z"/></g>`;
// a tied clear bag with coloured garbage inside; its bottom middle is at 0,0
const bag = (tint = '#fff', a = O, b = B, c = G2) => `<ellipse cx="0" cy="2" rx="92" ry="12" fill="#00255f" opacity=".18"/><circle cx="-34" cy="-46" r="28" fill="${a}"/><rect x="-6" y="-74" width="52" height="50" rx="10" fill="${b}" transform="rotate(14 20 -50)"/><circle cx="4" cy="-96" r="22" fill="${c}"/><path fill="${tint}" fill-opacity=".62" stroke="${N}" stroke-width="7" stroke-linejoin="round" d="M-18 -150C-70 -130 -100 -70 -84 -22 -76 2 76 2 84 -22 100 -70 70 -130 18 -150 30 -166 44 -180 34 -190 18 -200 10 -176 0 -176 -10 -176 -18 -200 -34 -190 -44 -180 -30 -166 -18 -150z"/><path d="M-24 -150H24" stroke="${N}" stroke-width="9" stroke-linecap="round"/><path d="M-56 -92C-66 -70 -66 -50 -60 -36" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none"/>`;
const bottle = `<path fill="${B}" stroke="${N}" stroke-width="7" stroke-linejoin="round" d="M-16 -170h32v26c0 16 24 24 24 54v74q0 16-16 16h-48q-16 0-16-16v-74c0-30 24-38 24-54z"/><rect x="-20" y="-190" width="40" height="24" rx="6" fill="${G}" stroke="${N}" stroke-width="7"/><rect x="-40" y="-84" width="80" height="40" fill="${C}"/>`;
const can = `<rect x="-42" y="-130" width="84" height="130" rx="14" fill="${O}" stroke="${N}" stroke-width="7"/><rect x="-42" y="-92" width="84" height="46" fill="${C}"/><ellipse cx="0" cy="-128" rx="40" ry="12" fill="#dfe7f0" stroke="${N}" stroke-width="7"/>`;
const paper = `<rect x="-62" y="-26" width="124" height="26" rx="5" fill="#d9b48a" stroke="${N}" stroke-width="7"/><rect x="-56" y="-52" width="112" height="26" rx="5" fill="${C}" stroke="${N}" stroke-width="7"/><rect x="-60" y="-78" width="120" height="26" rx="5" fill="${Y}" stroke="${N}" stroke-width="7"/><path d="M0 -80V0" stroke="${N}" stroke-width="7"/>`;
const battery = `<rect x="-24" y="-196" width="48" height="26" rx="7" fill="#b9c6d6" stroke="${N}" stroke-width="8"/><rect x="-56" y="-172" width="112" height="172" rx="16" fill="${N}" stroke="${N}" stroke-width="8"/><path fill="${Y}" d="M-52 -168h104v56h-104z"/><path d="M0 -96v52M-26 -70h52" stroke="#fff" stroke-width="12" stroke-linecap="round"/>`;
const spray = `<rect x="-18" y="-252" width="36" height="34" rx="8" fill="${C}" stroke="${N}" stroke-width="8"/><path fill="#b9c6d6" stroke="${N}" stroke-width="8" stroke-linejoin="round" d="M-52 -178q0-42 52-42t52 42z"/><rect x="-52" y="-180" width="104" height="180" rx="14" fill="${G2}" stroke="${N}" stroke-width="8"/><path fill="${C}" d="M-48 -122h96v64h-96z"/>`;
const flame = `<path fill="${O}" d="M0 -120C44 -78 66 -44 48 -4 34 26 -34 26 -48 -4 -60 -34 -30 -52 -26 -82 -10 -72 -4 -60 -4 -48 12 -70 12 -96 0 -120z"/><path fill="${Y}" d="M4 -46C26 -24 30 -4 18 10 8 20 -14 20 -22 8 -30 -8 -6 -20 4 -46z"/>`;

export const ART = {
  // early morning: bags land at the collection point and the net goes over them just before the crow arrives
  street(i, t, D) {
    const xs = [330, 520, 710];
    const net = Array.from({ length: 13 }, (_, k) => `M${-300 + k * 50} -250L${-360 + k * 60} 20`).join('') + Array.from({ length: 7 }, (_, k) => `M${-304 - k * 8} ${-226 + k * 38}H${304 + k * 8}`).join('');
    return {
      light: true, sfx: [['pop', t + 0.6, 0.5], ['pop', t + 0.9, 0.5], ['whoosh', t + 1.35, 0.3]],
      svg: `${sky(i, '#bfe3fb', '#ffe9c9')}<circle id="${i}sun" cx="790" cy="800" r="92" fill="${Y}"/>${mountains(690)}<rect y="1120" width="1080" height="800" fill="#e9f1f8"/>${house(40, 900, 250, '#f3e3cd', '#3d5a80', Y)}${house(800, 880, 270, '#e2ebe4', '#5b4a42', Y)}<path d="M-20 1150H1100V1190H-20z" fill="#c5d3e0"/><path fill="#8da2b8" d="M-20 1360H1100V1930H-20z"/><path d="M40 1610h150M330 1610h150M620 1610h150M910 1610h150" stroke="#fff" stroke-width="18"/><rect x="190" y="1200" width="660" height="70" rx="14" fill="#a9bacb"/>
${xs.map((x, k) => `<g transform="translate(${x} 1236)"><g id="${i}b${k}">${bag('#fff', [O, G2, Y][k], [B, O, B][k], [G2, Y, O][k])}</g></g>`).join('')}
<g transform="translate(520 1240)"><g id="${i}net"><path d="${net}" stroke="${G}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M-306 -254Q0 -286 306 -254" stroke="${G}" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M-364 22H364" stroke="${N}" stroke-width="16" stroke-linecap="round"/></g></g>
<g id="${i}crow"><path fill="#1c2230" d="M0 0c30-34 84-34 112-4l40 4-40 16c-20 40-84 44-122 14l-46 18 20-32z"/><path fill="${O}" d="M150 0l34 8-38 8z"/><circle cx="112" cy="-2" r="6" fill="#fff"/><path id="${i}wing" fill="#2d3650" d="M10 4C20 -50 60 -84 100 -92 84 -50 84 -20 62 8z"/></g>
${[...Array(16)].map((_, k) => `<circle class="${i}sn" cx="${(k * 197) % 1080}" cy="${640 + (k * 131) % 560}" r="${7 + (k % 3) * 3}" fill="#fff"/>`).join('')}`,
      js: `tl.fromTo("#${i}sun",{y:150},{y:-40,duration:${D},ease:"none"},${t});`
        + xs.map((_, k) => k ? `tl.fromTo("#${i}b${k}",{y:-360,opacity:0,rotation:${k % 2 ? 14 : -12}},{y:0,rotation:0,duration:.42,ease:"bounce.out"},${r(t + 0.1 + k * 0.3)}).to("#${i}b${k}",{opacity:1,duration:.08},${r(t + 0.1 + k * 0.3)});` : '').join('')
        + `tl.fromTo("#${i}net",{y:-330,opacity:0},{y:0,opacity:1,duration:.5,ease:"back.out(1.2)"},${r(t + 1.3)});`
        + `tl.fromTo("#${i}crow",{x:-240,y:700},{x:330,y:880,duration:1.1,ease:"power2.out"},${r(t + 1.1)}).to("#${i}crow",{x:1180,y:640,duration:1,ease:"power2.in"},${r(t + 2.25)});`
        + `tl.to("#${i}wing",{scaleY:-.5,transformOrigin:"50% 100%",duration:.12,yoyo:true,repeat:17,ease:"sine.inOut"},${r(t + 1.05)});`
        + `tl.to(".${i}sn",{y:170,x:-30,duration:${D},ease:"none"},${t});`,
    };
  },
  // a wall calendar drops in, the marks for each kind of garbage appear one by one
  calendar(i, t, D) {
    const at = [[0, 1, 'f'], [2, 0, 'b'], [3, 1, 'f'], [1, 2, 'c'], [4, 1, 'p'], [0, 2, 'f'], [3, 2, 'f'], [2, 3, 'b'], [4, 3, 'c']];
    const px = (c) => 262 + c * 139, py = (q) => 868 + q * 96;
    const mark = { f: `<circle r="38" fill="#ffe7d3"/><g transform="translate(0 22) scale(.5)">${flame}</g>`, b: `<circle r="38" fill="#d9effc"/><g transform="translate(0 30) scale(.31)">${bottle}</g>`, c: `<circle r="38" fill="#ffeec2"/><g transform="translate(0 25) scale(.38)">${can}</g>`, p: `<circle r="38" fill="#dcf3e8"/><g transform="translate(0 20) scale(.45)">${paper}</g>` };
    const marks = at.map(([c, q, k], n) => `<g transform="translate(${px(c)} ${py(q)})"><g id="${i}m${n}">${mark[k]}</g></g>`).join('');
    return {
      light: true, sfx: [['whoosh', t + 0.2, 0.3], ...at.filter((_, n) => n % 2 === 0).map((_, n) => ['pop', t + 0.95 + n * 0.4, 0.4])],
      svg: `<rect width="1080" height="1920" fill="#d8f0e4"/><circle cx="960" cy="640" r="260" fill="#c3e6d5"/><circle cx="70" cy="1180" r="200" fill="#c3e6d5"/><path fill="#d7a873" d="M-20 1420H1100V1470H-20z"/><path fill="#b98552" d="M-20 1470H1100V1930H-20z"/>
<g id="${i}cal"><path d="M540 640 340 742M540 640 740 742" stroke="${N}" stroke-width="8"/><circle cx="540" cy="640" r="16" fill="${R}"/><rect x="172" y="752" width="736" height="484" rx="34" fill="#00255f" opacity=".14"/><rect x="160" y="736" width="736" height="484" rx="34" fill="${C}" stroke="${N}" stroke-width="9"/><path fill="${G}" d="M160 806v-36q0-34 34-34h668q34 0 34 34v36z"/>${[0, 1, 2, 3, 4].map((c) => `<rect x="${px(c) - 26}" y="762" width="52" height="16" rx="8" fill="#fff" opacity=".85"/>`).join('')}${[0, 1, 2, 3].map((q) => [0, 1, 2, 3, 4].map((c) => `<rect x="${px(c) - 58}" y="${py(q) - 42}" width="116" height="84" rx="14" fill="#edf2f7"/>`).join('')).join('')}${marks}</g>
<g transform="translate(850 1425)"><path fill="${G2}" stroke="${N}" stroke-width="7" d="M0 -80C-70 -130 -80 -200 -50 -240 -10 -210 10 -150 0 -80zM0 -80C60 -110 100 -160 90 -210 40 -200 0 -150 0 -80z"/><path fill="${O}" stroke="${N}" stroke-width="7" d="M-56 -90H56L40 0H-40z"/></g>
<g transform="translate(250 1424) scale(1.05)">${bag('#fff', B, O, Y)}</g>`,
      js: `tl.fromTo("#${i}cal",{y:-900,rotation:-9,svgOrigin:"540 640"},{y:0,rotation:4,duration:.5,ease:"power3.out"},${r(t + 0.1)}).to("#${i}cal",{rotation:-2.4,duration:.4,ease:"sine.inOut"},${r(t + 0.6)}).to("#${i}cal",{rotation:0,duration:.4,ease:"sine.inOut"},${r(t + 1)});`
        + at.map((_, n) => `tl.fromTo("#${i}m${n}",{scale:0},{scale:1,duration:.3,ease:"back.out(2.4)"},${r(t + 0.85 + n * 0.2)});`).join(''),
    };
  },
  // the clock runs to 8:00 while a person carries a bag to the collection point
  clock(i, t, D) {
    const ticks = [...Array(12)].map((_, k) => `<path d="M0 -178V-${k % 3 ? 162 : 146}" stroke="${N}" stroke-width="${k % 3 ? 8 : 14}" stroke-linecap="round" transform="rotate(${k * 30})"/>`).join('');
    const run = r(Math.min(2.1, D - 1.1));
    return {
      light: true, sfx: [['chime', t + 0.3 + run, 0.45], ['pop', t + 0.35 + run, 0.5]],
      svg: `${sky(i, '#ffd9b0', '#fff3d6')}<rect id="${i}day" width="1080" height="1920" fill="#bfe6ff" opacity="0"/><g transform="translate(0 200)">${mountains(690, '#b9cfe4', '#8fb3d3')}</g><rect y="1290" width="1080" height="700" fill="#8fcfa8"/><path fill="#8da2b8" d="M-20 1380H1100V1930H-20z"/><path d="M40 1640h150M330 1640h150M620 1640h150M910 1640h150" stroke="#fff" stroke-width="18"/>
<g transform="translate(600 842) scale(.88)"><g id="${i}clk"><circle r="216" fill="${N}"/><circle r="194" fill="${C}"/>${ticks}<path id="${i}hh" d="M0 18V-96" stroke="${N}" stroke-width="22" stroke-linecap="round"/><path id="${i}mh" d="M0 26V-140" stroke="${G}" stroke-width="14" stroke-linecap="round"/><circle r="16" fill="${O}"/></g></g>
<g transform="translate(890 1400)"><path d="M-130 0H150" stroke="${N}" stroke-width="14" stroke-linecap="round"/><g transform="translate(-50 -4) scale(.86)">${bag('#fff', G2, B, O)}</g><g transform="translate(80 -4) scale(.8)">${bag('#fff', Y, O, B)}</g></g>
<g id="${i}man"><g id="${i}bob"><path id="${i}l1" d="M0 -120V-6h26" stroke="#2b3a55" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path id="${i}l2" d="M0 -120V-6h26" stroke="${N}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path fill="${G}" stroke="${N}" stroke-width="7" d="M-52 -262q0-34 52-34t52 34l8 150q-60 24-120 0z"/><circle cx="4" cy="-346" r="50" fill="#e9b48a"/><path fill="#2a2320" d="M-50 -340C-62 -410 20 -430 52 -384 30 -376 6 -376 -10 -366 -14 -350 -20 -330 -34 -318z"/><path d="M-50 -286Q4 -262 50 -290" stroke="${O}" stroke-width="26" stroke-linecap="round" fill="none"/><g id="${i}arm"><path d="M14 -246 70 -170" stroke="${G}" stroke-width="32" stroke-linecap="round"/><circle cx="74" cy="-164" r="17" fill="#e9b48a"/><g transform="translate(80 -6) scale(.8)">${bag('#fff', O, B, Y)}</g></g></g></g>`,
      js: `tl.fromTo("#${i}clk",{scale:0},{scale:1,duration:.45,ease:"back.out(1.6)"},${r(t + 0.12)});`
        + `tl.fromTo("#${i}hh",{rotation:195,svgOrigin:"0 0"},{rotation:240,duration:${run},ease:"power2.inOut"},${r(t + 0.3)}).fromTo("#${i}mh",{rotation:-540,svgOrigin:"0 0"},{rotation:0,duration:${run},ease:"power2.inOut"},${r(t + 0.3)});`
        + `tl.to("#${i}clk",{scale:1.1,duration:.14,yoyo:true,repeat:3,ease:"power1.inOut"},${r(t + 0.3 + run)}).to("#${i}day",{opacity:.75,duration:${run},ease:"none"},${r(t + 0.3)});`
        + `tl.fromTo("#${i}man",{x:-170,y:1404},{x:500,y:1404,duration:${r(run + 0.3)},ease:"none"},${t});`
        + `tl.fromTo("#${i}l1",{rotation:26,svgOrigin:"0 -120"},{rotation:-26,duration:.26,yoyo:true,repeat:${Math.floor((run + 0.3) / 0.26) - 1},ease:"sine.inOut"},${t}).fromTo("#${i}l2",{rotation:-26,svgOrigin:"0 -120"},{rotation:26,duration:.26,yoyo:true,repeat:${Math.floor((run + 0.3) / 0.26) - 1},ease:"sine.inOut"},${t});`
        + `tl.to("#${i}l1,#${i}l2",{rotation:0,duration:.15},${r(t + run + 0.32)}).fromTo("#${i}bob",{y:0},{y:-12,duration:.13,yoyo:true,repeat:${2 * Math.floor((run + 0.3) / 0.26) - 1},ease:"sine.inOut"},${t});`,
    };
  },
  // a battery and a spray can jump toward the burnable bag, bounce off, and get a cross
  danger(i, t, D) {
    const cross = (k, x) => `<g transform="translate(${x} 1060)"><g id="${i}x${k}"><circle r="74" fill="#fff"/><path d="M-36 -36 36 36M36 -36-36 36" stroke="${R}" stroke-width="26" stroke-linecap="round"/></g></g>`;
    return {
      light: false, sfx: [['pop', t + 0.75, 0.6], ['pop', t + 1.15, 0.6], ['whoosh', t + 1.5, 0.35]],
      svg: `${sky(i, '#7a1f2b', '#c4502f')}${[...Array(12)].map((_, k) => `<path class="${i}ray" fill="#fff" opacity=".07" d="M540 1010 ${r(540 + 1700 * Math.cos(k * 0.5236))} ${r(1010 + 1700 * Math.sin(k * 0.5236))} ${r(540 + 1700 * Math.cos(k * 0.5236 + 0.26))} ${r(1010 + 1700 * Math.sin(k * 0.5236 + 0.26))}z"/>`).join('')}<path fill="#5d1622" d="M-20 1330H1100V1930H-20z"/>
<g transform="translate(540 1345) scale(1.9)"><g id="${i}bag">${bag('#fff', '#d9b48a', C, G2)}<g transform="translate(0 -44) scale(.62)">${flame}</g></g></g>
<g transform="translate(190 1330)"><g id="${i}bt">${battery}</g></g><g transform="translate(890 1330)"><g id="${i}sp">${spray}</g></g>${cross(0, 190)}${cross(1, 890)}`,
      js: `tl.fromTo("#${i}bt",{x:-420,y:-420,rotation:-60},{x:170,y:-190,rotation:30,duration:.42,ease:"power2.in"},${r(t + 0.3)}).to("#${i}bt",{x:0,y:0,rotation:-8,duration:.5,ease:"bounce.out"},${r(t + 0.72)});`
        + `tl.fromTo("#${i}sp",{x:420,y:-420,rotation:60},{x:-170,y:-170,rotation:-30,duration:.42,ease:"power2.in"},${r(t + 0.7)}).to("#${i}sp",{x:0,y:0,rotation:8,duration:.5,ease:"bounce.out"},${r(t + 1.12)});`
        + `tl.fromTo("#${i}bag",{rotation:0,transformOrigin:"50% 100%"},{rotation:5,duration:.1,yoyo:true,repeat:9,ease:"sine.inOut"},${r(t + 0.72)});`
        + [0, 1].map((k) => `tl.fromTo("#${i}x${k}",{scale:0,rotation:-40},{scale:1,rotation:0,duration:.32,ease:"back.out(2.6)"},${r(t + 1.5 + k * 0.18)});`).join(''),
    };
  },
  // closing card: a bottle, a can and paper hop into their own bins
  bins(i, t, D) {
    const it = [[220, G, bottle, 1], [540, O, can, 1.05], [860, B, paper, 1]];
    return {
      light: true, sfx: it.map((_, k) => ['pop', t + 0.75 + k * 0.3, 0.4]),
      svg: `<path fill="#d8f0e4" d="M-20 1560H1100V1930H-20z"/>${it.map(([x, c, p, s], k) => `<g transform="translate(${x} 1580)"><g transform="translate(0 -110) scale(${s})"><g id="${i}i${k}">${p}</g></g><g id="${i}n${k}"><path fill="${c}" stroke="${N}" stroke-width="9" stroke-linejoin="round" d="M-122 -200H122L98 0H-98z"/><rect x="-136" y="-226" width="272" height="46" rx="16" fill="${c}" stroke="${N}" stroke-width="9"/><path d="M-46 -140 -38 -44M46 -140 38 -44M0 -140V-44" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".7"/></g></g>`).join('')}`,
      js: it.map((_, k) => `tl.fromTo("#${i}i${k}",{y:-330,rotation:-30,opacity:0},{y:-250,rotation:0,opacity:1,duration:.25,ease:"power2.out"},${r(t + 0.2 + k * 0.3)}).to("#${i}i${k}",{y:20,duration:.35,ease:"power2.in"},${r(t + 0.5 + k * 0.3)}).fromTo("#${i}n${k}",{scaleY:1,transformOrigin:"50% 100%"},{scaleY:.9,duration:.1,yoyo:true,repeat:1,ease:"power1.out"},${r(t + 0.8 + k * 0.3)});`).join(''),
    };
  },
};

// a real photo with a slow camera move (a different one for each scene) and, if asked, falling snow in three depths
export function photo(i, t, D, s, k) {
  const len = r(D + 0.2), m = [[1.04, 1.2, 0, 0], [1.2, 1.2, -70, 70], [1.22, 1.05, 0, 0], [1.2, 1.2, 70, -70]][k % 4];
  const flakes = s.fx === 'snow' ? [0, 1, 2].map((d) => `<g id="${i}f${d}" fill="#fff" opacity="${[0.55, 0.75, 0.9][d]}">${[...Array(26)].map((_, n) => `<circle cx="${(n * 211 + d * 97) % 1120 - 20}" cy="${(n * 337 + d * 151) % 2300 - 380}" r="${[4, 7, 12][d] + (n % 3)}"/>`).join('')}</g>`).join('') : '';
  return {
    light: false, sfx: [],
    svg: `<defs><linearGradient id="${i}sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#001a45" stop-opacity=".82"/><stop offset=".34" stop-color="#001a45" stop-opacity=".62"/><stop offset=".5" stop-color="#001a45" stop-opacity=".08"/><stop offset="1" stop-color="#001a45" stop-opacity=".25"/></linearGradient></defs><image id="${i}im" href="assets/${s.photo}.jpg" width="1080" height="1920" preserveAspectRatio="xMidYMid slice"/>${flakes}<rect width="1080" height="1920" fill="url(#${i}sh)"/>`,
    js: `tl.fromTo("#${i}im",{scale:${m[0]},x:${m[2]},svgOrigin:"540 1100"},{scale:${m[1]},x:${m[3]},duration:${len},ease:"none"},${r(t)});`
      + (flakes ? [0, 1, 2].map((d) => `tl.fromTo("#${i}f${d}",{y:0,x:0},{y:${[170, 270, 380][d]},x:${[-20, -45, -80][d]},duration:${len},ease:"none"},${r(t)});`).join('') : ''),
  };
}
