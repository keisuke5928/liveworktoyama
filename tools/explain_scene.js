// The stage of the "explain" reels, drawn from the video's time only: night-blue background with a glowing floor (2D canvas), our small
// white worker (three.js, own design) and the money bar. Data and times come from tools/explain_reel.mjs.
(() => {
const T = window.THREE, D = window.LWT_DATA, W = 1080, H = 1920, FLOOR = 985, PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const q = document.getElementById('sky').getContext('2d');
const sky = (t) => {
  const g = q.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#050b1c'); g.addColorStop(0.36, '#081330'); g.addColorStop(FLOOR / H, '#1c3f7e'); g.addColorStop(FLOOR / H + 0.001, '#12295a'); g.addColorStop(0.68, '#07102a'); g.addColorStop(1, '#040816');
  q.fillStyle = g; q.fillRect(0, 0, W, H);
  const v = q.createRadialGradient(W / 2, FLOOR, 200, W / 2, FLOOR, 900); v.addColorStop(0, 'rgba(5,11,28,0)'); v.addColorStop(1, 'rgba(5,11,28,.75)'); q.fillStyle = v; q.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { const x = (hash(i) * W + 14 * Math.sin(t * 0.7 + i)) % W, y = (((hash(i + 0.5) * H - t * (12 + 26 * hash(i * 3))) % H) + H) % H; q.globalAlpha = 0.12 + 0.4 * hash(i * 5) * (0.6 + 0.4 * Math.sin(t * 2 + i)); q.fillStyle = '#bcd9ff'; q.beginPath(); q.arc(x, y, 1.5 + 3 * hash(i * 7), 0, 7); q.fill(); }
  q.globalAlpha = 1; q.fillStyle = '#8cc6ff'; q.fillRect(0, FLOOR - 1, W, 3);
};
const r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1); r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping;
const s = new T.Scene(), cam = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 6000); cam.position.set(0, 0, 3000);
const key = new T.DirectionalLight(0xfff4e2, 3.1); key.position.set(-900, 1500, 1800); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -900, right: 900, top: 1200, bottom: -900, near: 10, far: 5000 }); key.shadow.normalBias = 2; key.shadow.radius = 5;
const rim = new T.DirectionalLight(0x5fa8ff, 3); rim.position.set(1500, 500, -700); s.add(key, rim, new T.HemisphereLight(0xc9defc, 0x4a6aa6, 1.7));
const M = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5, ...o });
const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
// our worker: a big round head, a short body, a yellow helmet and an orange towel around the neck (1 = about a third of the height)
function worker(p) {
  const o = new T.Group(), gh = p.ghost ? { transparent: true, opacity: 0.38 } : {}, wh = M(0xf2f6fd, gh), ye = M(0xffc93c, { clearcoat: 1, ...gh }), or = M(0xe5721b, gh);
  const body = new T.Group(); o.add(body);
  const b = add(body, new T.CapsuleGeometry(0.36, 0.52, 12, 32), wh, 0, 1.12, 0); b.scale.set(1.08, 1, 0.84);
  const tw = add(body, new T.TorusGeometry(0.27, 0.095, 16, 40), or, 0, 1.6, 0.02); tw.rotation.x = PI / 2 - 0.12; const te = add(body, new T.CapsuleGeometry(0.075, 0.22, 6, 12), or, 0.13, 1.42, 0.31); te.rotation.set(-0.1, 0, 0.12);
  const head = new T.Group(); head.position.y = 1.68; body.add(head); add(head, new T.SphereGeometry(0.52, 48, 32), wh, 0, 0.42, 0);
  const ink = new T.MeshBasicMaterial({ color: 0x14233f }), eyes = [-1, 1].map((d) => { const e = add(head, new T.SphereGeometry(0.062, 20, 14), ink, d * 0.18, 0.37, 0.475); e.castShadow = false; return e; });
  if (p.hat) { const hat = new T.Group(); add(hat, new T.SphereGeometry(0.565, 48, 20, 0, PI * 2, 0, PI / 2), ye); add(hat, new T.CylinderGeometry(0.66, 0.68, 0.05, 48), ye, 0, 0, 0.06); const rb = add(hat, new T.TorusGeometry(0.56, 0.055, 10, 40, PI), ye); rb.rotation.y = PI / 2; hat.position.set(0, 0.56, -0.02); hat.rotation.x = -0.14; head.add(hat); }
  const limb = (x, y, l, w) => { const g = new T.Group(); g.position.set(x, y, 0); add(g, new T.CapsuleGeometry(w, l, 8, 20), wh, 0, -l / 2 - w * 0.4, 0); o.add(g); return g; };
  const fore = (g, l, w) => { const e = new T.Group(); e.position.y = -l - w * 0.4; add(e, new T.CapsuleGeometry(w * 0.96, l, 8, 20), wh, 0, -l / 2, 0); add(e, new T.SphereGeometry(w * 1.3, 20, 16), wh, 0, -l - w * 0.6, 0); g.add(e); return e; };
  const arms = [-1, 1].map((d) => { const g = limb(d * 0.4, 1.46, 0.26, 0.105); body.add(g); return { g, e: fore(g, 0.26, 0.105), d }; });
  const legs = [-1, 1].map((d) => { const g = limb(d * 0.2, 0.78, 0.5, 0.15); const f = add(g, new T.SphereGeometry(0.19, 24, 16), wh, 0, -0.68, 0.07); f.scale.set(0.95, 0.58, 1.35); return g; });
  s.add(o); return { o, body, head, eyes, arms, legs };
}
// pose: [left arm out, left elbow, right arm out, right elbow, arms forward, head side, head down]
const POSE = { stand: [0.16, 0.1, 0.16, 0.1, 0, 0, 0], think: [0.2, 0.15, 0.35, 2.35, 0.65, 0.16, 0.1], shrug: [0.75, 1.25, 0.75, 1.25, 0.25, 0.14, 0], happy: [2.6, 0.25, 2.6, 0.25, 0.1, 0, -0.12], wave: [0.2, 0.1, 2.35, 0.55, 0.1, -0.12, -0.05], point: [0.16, 0.1, 1.75, 0, 0.35, -0.1, -0.1], sad: [0.06, 0.05, 0.06, 0.05, 0.2, 0, 0.3], shock: [1.9, 1.5, 1.9, 1.5, 0.2, 0, -0.1] };
const cast = D.shots.map((q2) => q2.people.map((p) => ({ p, w: worker(p) })));
const $ = (i) => document.getElementById(i), yen = (n) => `¥${(Math.round(n / 100) * 100).toLocaleString('en-US')}`;

function people(t, k) {
  cast.forEach((c, i) => c.forEach(({ w }) => { w.o.visible = i === k; })); const q2 = D.shots[k];
  cast[k].forEach(({ p, w }, n) => {
    const x = t - q2.t, go = p.from !== undefined ? clamp(x / (p.walk || 1.1)) : 1, px = p.from !== undefined ? p.from + (p.x - p.from) * go : p.x, wk = go < 1 ? 1 : 0;
    let a = POSE.stand, b = POSE.stand, u = 1; p.poses.forEach(([tt, nm]) => { if (t >= tt) { a = b; b = POSE[nm]; u = ease((t - tt) / 0.28); if (tt <= q2.t) u = 1; } });
    const m = b.map((v, i) => a[i] + (v - a[i]) * u), wv = b === POSE.wave ? 0.35 * Math.sin(t * 11) : 0, hop = b === POSE.happy || b === POSE.shock ? Math.abs(Math.sin(t * 7)) * 0.07 : 0, sw = wk ? Math.sin(x * 12) : 0;
    const end = k < D.shots.length - 1 ? clamp((q2.t + q2.d - t) / 0.14) : 1, inn = p.from === undefined && k ? ease(x / 0.2) : 1, S = p.s || 130;
    w.o.position.set(px - W / 2, H / 2 - FLOOR - 14 + hop * S, 0); w.o.scale.setScalar(S * (0.55 + 0.45 * inn) * (end < 1 ? 0.6 + 0.4 * end : 1)); w.o.rotation.set(0.1, wk ? Math.sign(p.x - p.from) * 0.95 : (p.turn || 0) + 0.12 * Math.sin(t * 1.1 + n), 0);
    w.body.position.y = 0.015 * Math.sin(t * 2.4) + Math.abs(sw) * 0.05; w.body.rotation.z = 0.02 * Math.sin(t * 1.7);
    w.arms.forEach(({ g, e, d }, i) => { const o2 = m[i * 2], el = m[i * 2 + 1]; g.rotation.set(-m[4] + (wk ? sw * d * 0.6 : 0), 0, d * o2); e.rotation.set(b === POSE.think && i ? -0.5 : 0, 0, d * (b === POSE.think && i ? -el : el) + (i ? wv : 0)); });
    w.legs.forEach((g, i) => { g.rotation.x = wk ? (i ? -1 : 1) * sw * 0.65 : 0; });
    w.head.rotation.set(m[6], 0.18 * Math.sin(t * 0.9), m[5] + 0.03 * Math.sin(t * 2)); const bl = (t + 1.3) % 2.7 < 0.1 ? 0.12 : 1; w.eyes.forEach((e) => e.scale.set(1, 1.35 * bl, 0.5));
  });
}
function money(t, k) {
  const fly = $('fly'); if (!fly) return; fly.style.opacity = 0; const m = D.shots[k].money; if (!m) return;
  const X = (v) => (v / D.full) * 900, x = m.from === m.to || !m.t ? 0 : t - m.t, dn = m.to < m.from, u = ease((x - 0.35) / 0.7), v = m.from + (m.to - m.from) * u;
  $('hnum').textContent = yen(v); $('hlab').textContent = (u > 0.5 && m.label2) || m.label;
  $('hbar').style.transform = `scaleX(${(dn && x > 0 ? m.to : v) / D.full})`; $('hgo').style.transform = `translateX(${X(m.to)}px) scaleX(${dn && x > 0 && x < 0.35 ? (m.from - m.to) / D.full : 0})`;
  if (dn && m.to_xy && x >= 0.35 && x < 1.05) { const w = X(m.from - m.to), e = ease((x - 0.35) / 0.65), cx = 90 + X(m.to) + w / 2, cy = 425; fly.style.width = `${w}px`; fly.style.opacity = x > 0.95 ? (1.05 - x) * 10 : 1; fly.style.transform = `translate(${cx + (m.to_xy[0] - cx) * e - w / 2}px,${cy + (m.to_xy[1] - cy) * e - 13}px) scale(${1 - 0.6 * e})`; }
}
function draw(t) {
  t = Math.min(t, D.dur - 0.001); let k = D.shots.findIndex((o) => t < o.t + o.d); if (k < 0) k = D.shots.length - 1;
  sky(t); people(t, k); money(t, k); r.render(s, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time)); window.LWT_DRAW = draw; r.compile(s, cam); draw(0);
})();
