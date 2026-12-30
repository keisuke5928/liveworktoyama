// The world of the "map" reels (three.js, drawn from the video's time only): East Asia, Toyama, and Toyama cut open from the bay to Tateyama.
// Heights and pictures are real (tools/map_data.py); heights are stretched so they can be seen, and the cut says by how much.
(() => {
const T = window.THREE, D = window.LWT_DATA, G = window.LWT_MAP, W = 1080, H = 1920;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const rad = Math.PI / 180, my = (a) => Math.asinh(Math.tan(a * rad)) / rad;
const canvas = document.getElementById('gl');
const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, W / H, 0.05, 300);
cam.setViewOffset(W, H, 0, 50, W, H);  // the subject sits above the middle: the app covers the bottom
scene.add(new T.HemisphereLight(0xffffff, 0xb9c8d8, 1.9), cam);
const sun = new T.DirectionalLight(0xfff3dc, 2.1); sun.position.set(-6, 7, -4); scene.add(sun);

// textures come from <img> in the page; they are sent to the card when they are ready
const tex = {}, ready = {};
for (const k of ['wide', 'near', 'snow']) { const t = new T.Texture(document.getElementById(`tx-${k}`)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; tex[k] = t; }
const load = () => { for (const k in tex) if (!ready[k] && tex[k].image.complete && tex[k].image.naturalWidth) { tex[k].needsUpdate = true; ready[k] = 1; } };

for (const k of ['wide', 'near']) { const b = atob(G[k].data), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); G[k].h = new Int16Array(a.buffer); }
const hAt = (g, lon, lat) => {
  const [w, s, e, n] = g.box, x = Math.min(g.cols - 1.001, Math.max(0, (lon - w) / (e - w) * g.cols - 0.5)), y = Math.min(g.rows - 1.001, Math.max(0, (my(n) - my(lat)) / (my(n) - my(s)) * g.rows - 0.5));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, q = (a, b) => g.h[b * g.cols + a];
  return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
};
// wide: 1 unit = 1 degree; near: 10 units = 1 degree. up = units per metre
const MAPS = { wide: { g: G.wide, k: 1, up: 1 / 4200, nx: 380 }, near: { g: G.near, k: 10, up: 1 / 3400, nx: 440 } };
const pos = (m, lon, lat, h = 0) => { const [w, s, e, n] = m.g.box; return new T.Vector3((lon - (w + e) / 2) * m.k, h * m.up, ((my(n) + my(s)) / 2 - my(lat)) * m.k); };
const world = { wide: new T.Group(), near: new T.Group(), cut: new T.Group() };
Object.values(world).forEach((g) => scene.add(g));
for (const k of ['wide', 'near']) {
  const m = MAPS[k], [w, s, e, n] = m.g.box, X = (e - w) * m.k, Z = (my(n) - my(s)) * m.k, nx = m.nx, nz = Math.round(nx * Z / X);
  const g = new T.PlaneGeometry(X, Z, nx, nz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const a = Math.min(m.g.cols - 1, Math.floor(i / nx * m.g.cols)), b = Math.min(m.g.rows - 1, Math.floor(j / nz * m.g.rows));
    p.setY(j * (nx + 1) + i, Math.max(0, m.g.h[b * m.g.cols + a]) * m.up);
  }
  g.computeVertexNormals();
  world[k].add(new T.Mesh(g, new T.MeshLambertMaterial({ map: tex[k] })));
  if (k === 'near') { m.snow = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex.snow, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); world.near.add(m.snow); }
}

// the cut: from the deep bay (left) over the plain to Tateyama (right). 1 unit = 10 km, heights x EX
const A = [137.21, 37.02], B = [137.6197, 36.5758], KM = 61, EX = 12, U0 = -14, U1 = 78, V1 = 34;
const cutLL = (u, v) => { const f = u / KM; return [A[0] + (B[0] - A[0]) * f + v * 0.806 / 89.2, A[1] + (B[1] - A[1]) * f + v * 0.598 / 111]; };  // v = km behind the cut
const cy = (h) => h / 10000 * EX;
{
  const N = 260, pr = [];
  for (let i = 0; i <= N; i++) { const u = U0 + (U1 - U0) * i / N; pr.push([u / 10, hAt(G.near, ...cutLL(u, 0))]); }
  // rock
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const cols = ['#6d5a4d', '#83705f', '#5c5049', '#94806b', '#77675b', '#4f4742', '#8a7360'];
  let y = 0, i = 0;
  while (y < 1100) { const th = 9 + hash(i) * 26; x.fillStyle = cols[Math.floor(hash(i + 40) * cols.length)]; x.beginPath(); for (let q = 0; q <= 1024; q += 16) x.lineTo(q, y - 30 + 16 * Math.sin(q / 163 + i * 0.12) + 5 * Math.sin(q / 41 + i)); x.lineTo(1024, 1100); x.lineTo(0, 1100); x.fill(); y += th; i++; }
  const rock = new T.CanvasTexture(c); rock.colorSpace = T.SRGBColorSpace; rock.wrapS = rock.wrapT = T.RepeatWrapping; rock.repeat.set(1 / 5, 1 / 5);
  const strip = (top, bot, mat, z) => { const v = [], uv = [], id = []; pr.forEach(([a, h], k) => { v.push(a, top(h), z, a, bot(h), z); uv.push(a, top(h), a, bot(h)); if (k) { const q = k * 2; id.push(q - 2, q - 1, q, q, q - 1, q + 1); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); const m = new T.Mesh(g, mat); world.cut.add(m); return g; };
  strip((h) => cy(h), () => -9, new T.MeshBasicMaterial({ map: rock }), 0);
  strip((h) => cy(h), (h) => cy(h) - 0.05, new T.MeshBasicMaterial({ color: 0xe9e2d2 }), 0.004);
  const wg = strip(() => 0, (h) => Math.min(0, cy(h)), new T.MeshBasicMaterial({ vertexColors: true }), 0.008);
  const wc = [], q = wg.attributes.position, top = new T.Color(0x4fb4e8), low = new T.Color(0x0b3a86), o = new T.Color();
  for (let k = 0; k < q.count; k++) { o.copy(top).lerp(low, Math.min(1, -q.getY(k) / cy(1000))); wc.push(o.r, o.g, o.b); }
  wg.setAttribute('color', new T.Float32BufferAttribute(wc, 3));
  // the land and the sea behind
  const nu = 320, nv = 120, v = [], uv = [], id = [], [w, s, e, n] = G.near.box;
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) { const u = U0 + (U1 - U0) * a / nu, k = V1 * b / nv, [lo, la] = cutLL(u, k); v.push(u / 10, Math.max(0, cy(hAt(G.near, lo, la))), -k / 10); uv.push((lo - w) / (e - w), (my(la) - my(s)) / (my(n) - my(s))); if (a && b) { const z = b * (nu + 1) + a; id.push(z, z - 1, z - nu - 2, z, z - nu - 2, z - nu - 1); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
  world.cut.add(new T.Mesh(g, new T.MeshLambertMaterial({ map: tex.near, side: T.DoubleSide })));
  world.cutSnow = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex.snow, side: T.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); world.cut.add(world.cutSnow);
}
// twelve towers, one on another (our own drawing): 333 m each
const towers = [];
{
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), w = (y) => 5 + 50 * Math.pow(Math.max(0, (y - 40) / 216), 1.7);
  const shape = (g) => { x.beginPath(); x.moveTo(64 - g, 2); x.lineTo(64 + g, 2); for (let y = 40; y <= 256; y += 6) x.lineTo(64 + w(y) + g, y); for (let y = 256; y >= 40; y -= 6) x.lineTo(64 - w(y) - g, y); x.closePath(); };
  shape(7); x.fillStyle = '#fff'; x.fill(); shape(2); x.save(); x.clip();
  for (let k = 0; k < 7; k++) { x.fillStyle = k % 2 ? '#fff4ea' : '#e2442f'; x.fillRect(0, k * 37, 128, 37); }
  x.fillStyle = '#7c2318'; x.fillRect(0, 150, 128, 14); x.restore();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.PlaneGeometry(0.34, cy(333)), new T.MeshBasicMaterial({ map: t, transparent: true, depthTest: false })); m.renderOrder = 5; world.cut.add(m); towers.push(m); }
}
const line = (x0, y0, x1, y1, w, c) => { const m = new T.Mesh(new T.PlaneGeometry(1, w), new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })); m.renderOrder = 4; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.03); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); m.scale.x = Math.hypot(x1 - x0, y1 - y0); world.cut.add(m); return m; };
const lines = [line(0.3, cy(3000), 6.1, cy(3000), 0.035, 0xffd84d), line(0.3, cy(-1000), 2.0, cy(-1000), 0.035, 0xffd84d)];

// two columns of snow: a year of snowfall in Toyama City and in Tokyo
const cols = [[137.21, 36.7, 253], [139.75, 35.69, 8]].map(([lo, la, cm]) => { const h = cm / 253 * 1.8, m = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, h, 40), new T.MeshLambertMaterial({ color: 0xffffff })), p = pos(MAPS.wide, lo, la, 300); m.position.set(p.x, p.y + h / 2, p.z); const b = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.03, 40), new T.MeshLambertMaterial({ color: 0xffd84d })); b.position.set(p.x, p.y + 0.02, p.z); world.wide.add(m, b); return { m, b, h, y: p.y }; });

// wind, clouds and falling snow: everything is a function of t
const blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const inst = (n, mat, parent = scene) => { const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, n); m.frustumCulled = false; parent.add(m); return m; };
const wind = inst(90, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
const puffs = inst(170, new T.MeshBasicMaterial({ map: blob, color: 0xf6fafd, transparent: true, opacity: 0.62, depthWrite: false })); puffs.renderOrder = 6;
const flakes = inst(260, new T.MeshBasicMaterial({ map: blob, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), cam); flakes.renderOrder = 7;
const drops = inst(320, new T.MeshBasicMaterial({ map: blob, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), world.cut); drops.renderOrder = 6;
const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), NONE = new T.Matrix4().makeScale(0, 0, 0), I = new T.Quaternion();
const lane = (i) => { const f = hash(i + 200); return [[113 + f * 22 + hash(i) * 3, 43 + f * 9 + hash(i + 7) * 5], [131.5 + f * 9, 34.8 + f * 6 + hash(i + 3) * 0.8]]; };  // from the continent to the west coast of Japan
const fill = (m, n, f) => { for (let i = 0; i < n; i++) m.setMatrixAt(i, f(i) || NONE); m.instanceMatrix.needsUpdate = true; };

function draw(t) {
  load();
  t = Math.min(t, D.dur - 0.001);
  let k = D.shots.findIndex((s) => t < s.t + s.d); if (k < 0) k = D.shots.length - 1;
  const s = D.shots[k], x = t - s.t, u = x / s.d, q = ease(u), c = s.cam[0].map((a, i) => a + (s.cam[1][i] - a) * q), on = (f) => s.fx.includes(f);
  for (const g of ['wide', 'near', 'cut']) world[g].visible = g === s.map;
  if (s.map === 'cut') { P.set(c[0] / 10, cy(c[1]), 0); cam.position.set(P.x + 0.2, P.y + c[2] * 0.17, c[2]); cam.lookAt(P); }
  else { const m = MAPS[s.map], a = pos(m, c[0], c[1], 0), p = c[3] * rad, h = c[4] * rad, d = c[2]; cam.position.set(a.x - Math.sin(h) * Math.cos(p) * d, Math.sin(p) * d, a.z + Math.cos(h) * Math.cos(p) * d); cam.lookAt(a); }
  cam.updateMatrixWorld();
  const sn = s.snow[0] + (s.snow[1] - s.snow[0]) * ease(x / Math.min(2.4, s.d * 0.8));
  MAPS.near.snow.material.opacity = world.cutSnow.material.opacity = sn; MAPS.near.snow.visible = world.cutSnow.visible = sn > 0.01;
  scene.fog = s.map === 'near' ? (scene.fog || new T.Fog(0xd9e9f5, 9, 26)) : null;
  cols.forEach((o, i) => { const v = on('columns'); o.m.visible = o.b.visible = v; const g = k ? ease((x - i * 0.25) / 0.7) : 1; o.m.scale.y = Math.max(0.001, g); o.m.position.y = o.y + o.h * g / 2; });
  wind.visible = on('wind');
  if (wind.visible) fill(wind, 90, (i) => {
    const [a, b] = lane(i), f = (t * (0.15 + hash(i + 5) * 0.07) + hash(i + 9)) % 1, p = pos(MAPS.wide, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 0.8);
    const e = pos(MAPS.wide, b[0], b[1]), z = Math.atan2(-(e.z - p.z), e.x - p.x); Q.setFromEuler(new T.Euler(-Math.PI / 2, 0, z)); p.y = 0.75;
    return M.compose(p, Q, S.set(1.7 * Math.sin(f * Math.PI) + 0.01, 0.085, 1));
  });
  puffs.visible = on('clouds') || on('rise');
  if (on('clouds') && s.map === 'wide') fill(puffs, 170, (i) => {
    const [a, b] = lane(i * 1.7 + 31), f = 0.42 + ((t * 0.075 + hash(i + 9)) % 1) * 0.58, g = on('dry') ? 1 : ease((x - (s.st.at(-1) - s.t) * 0.25 - hash(i + 60) * 1.4) / 1.0), p = pos(MAPS.wide, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 0.8); p.y = 0.55;
    return M.compose(p, cam.quaternion, S.setScalar(Math.max(0.001, g * (0.3 + 2.1 * (f - 0.42) / 0.58) * Math.min(1, (1 - f) * 9) * (0.7 + hash(i + 77) * 0.6))));
  });
  if (on('clouds') && s.map === 'near') fill(puffs, 170, (i) => {
    const f = (t * 0.07 + hash(i + 9)) % 1, w = hash(i + 14), p = pos(MAPS.near, 137.0 + w * 0.55 + f * 0.36, 37.2 + w * 0.08 - f * 0.5, 1500 + 800 * f + hash(i + 70) * 400);
    return M.compose(p, cam.quaternion, S.setScalar(0.62 * Math.sin(f * Math.PI) * (0.6 + hash(i + 77) * 0.7) + 0.001));
  });
  puffs.material.opacity = on('rise') ? 0.8 : 0.62;
  const cx = (f) => -10 + f * 66, ch = (u) => 1700 + 1750 * ease((u - 20) / 36);  // clouds come in low and climb before the wall
  if (on('rise')) fill(puffs, 170, (i) => { const f = (t * 0.1 + hash(i + 9)) % 1, z = cx(f); P.set(z / 10, cy(ch(z) + (hash(i + 70) - 0.5) * 800), 0.1 - hash(i + 71) * 1.2); return M.compose(P, cam.quaternion, S.setScalar(Math.max(0.001, 1.25 * Math.min(1, f * 6) * Math.min(1, (1 - f) * 6) * (0.6 + hash(i + 77) * 0.7)))); });
  drops.visible = on('rise');
  if (on('rise')) { const from = s.st.at(-1) - 0.1; fill(drops, 320, (i) => { if (t < from + hash(i + 5) * 0.8) return null; const z = 21 + hash(i) * 37, top = ch(z) - 300, low = Math.max(0, hAt(G.near, ...cutLL(z, 0))), f = (t * 0.55 + hash(i + 9)) % 1; if (top < low) return null; P.set(z / 10 + 0.06 * Math.sin(t * 3 + i), cy(top + (low - top) * f), 0.15); return M.compose(P, cam.quaternion, S.setScalar(0.09)); }); }
  flakes.visible = on('fall');
  if (on('fall')) fill(flakes, 260, (i) => { const d = 3 + hash(i + 2) * 6, hh = d * 0.95, f = (t * (0.14 + 0.1 * hash(i + 6)) * 5 / d + hash(i + 9)) % 1; P.set((hash(i) - 0.5) * d * 0.5 + 0.12 * Math.sin(t * 1.3 + i), hh * (0.5 - f), -d); return M.compose(P, I, S.setScalar(0.035 + hash(i + 4) * 0.045)); });
  const tw = on('towers');
  towers.forEach((m, i) => { const f = tw ? (t - s.st.at(-1) - i * 0.1) / 0.22 : -1; m.visible = f > 0; if (m.visible) { const g = 1 - Math.min(1, f); m.position.set(0.75, cy(-1000 + 333.3 * (i + 0.5)) + g * g * 1.4, 0.06); } });
  lines.forEach((m) => { m.visible = tw && t > s.st[1]; });
  for (const l of D.marks) {
    const e = document.getElementById(l.id), sh = D.shots[+l.id.slice(1).split('x')[0]];
    if (sh !== s) continue;
    if (s.map === 'cut') P.set(l.at[0] / 10, cy(l.at[1]), 0.05); else P.copy(pos(MAPS[s.map], ...l.at));
    P.project(cam);
    // labels stay where the Instagram buttons and caption do not cover them
    const b = e.firstElementChild, hw = b.offsetWidth / 2, hh = b.offsetHeight / 2, clamp = (v, a, z) => Math.round(Math.min(z, Math.max(a, v)));
    e.style.transform = `translate(${clamp((P.x + 1) * W / 2 + l.dx, 72 + hw, 1004 - hw)}px,${clamp((1 - P.y) * H / 2 + l.dy, 276 + hh, 1236 - hh)}px)`;
  }
  r.render(scene, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time));
window.LWT_DRAW = draw;
draw(0);
for (const k in tex) if (!ready[k]) tex[k].image.addEventListener('load', () => draw(window.__timelines.main.time()));
})();
