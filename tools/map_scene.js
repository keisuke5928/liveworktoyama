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
for (const k of ['wide', 'near', 'snow', ...(G.towns ? ['around'] : [])]) { const t = new T.Texture(document.getElementById(`tx-${k}`)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; tex[k] = t; }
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

// the 15 towns (thin lines, and one town filled with light), arrows that come in, and bars that grow out of the land
const TOWN = G.towns, near0 = world.near.children[0], lights = {}, TM = 2048;
const merc = (lon, lat, z) => { const n = 256 * 2 ** z; return [(lon + 180) / 360 * n, (1 - my(lat) * rad / Math.PI) / 2 * n]; };
const overlay = (names, paintTown, order) => {
  const [w, s, e, n] = G.near.box, [x0, y0] = merc(w, n, TOWN.z), [x1, y1] = merc(e, s, TOWN.z), [bx, by] = merc(TOWN.box[0], TOWN.box[3], TOWN.z), c = document.createElement('canvas');
  c.width = TM; c.height = Math.round(TM * (y1 - y0) / (x1 - x0)); const x = c.getContext('2d'), k = TM / (x1 - x0);
  x.setTransform(k, 0, 0, k, (bx - x0) * k, (by - y0) * k); x.lineJoin = 'round'; for (const nm of names) paintTown(x, new Path2D(TOWN.list[nm]), k);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(near0.geometry, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 })); m.renderOrder = order; world.near.add(m); return m;
};
let border = null;
if (TOWN) {
  const [w, s, e, n] = TOWN.around, a = pos(MAPS.near, w, n), b = pos(MAPS.near, e, s), g = new T.PlaneGeometry(b.x - a.x, b.z - a.z); g.rotateX(-Math.PI / 2);
  const far = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex.around })); far.position.set((a.x + b.x) / 2, -0.03, (a.z + b.z) / 2); world.near.add(far);
  const all = Object.keys(TOWN.list);
  border = overlay(all, (x, p, k) => { x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 4.5 / k; x.stroke(p); }, 3);
  for (const sh of D.shots) for (const l of sh.light || []) { const id = l.town + (l.color || 'y'); lights[id] ||= overlay([l.town], (x, p, k) => { x.fillStyle = { y: 'rgba(255,216,77,.72)', o: 'rgba(255,138,76,.66)', w: 'rgba(255,255,255,.45)' }[l.color || 'y']; x.fill(p); x.strokeStyle = '#fff'; x.lineWidth = 7 / k; x.stroke(p); }, 4); }
}
const barSets = D.shots.map((sh) => (sh.bars || []).map((b) => {
  const g = new T.Group(), p = pos(MAPS.near, b.at[0], b.at[1], 0), y = Math.max(0, hAt(G.near, ...b.at)) * MAPS.near.up, col = new T.Color(b.color);
  const m = new T.Mesh(new T.BoxGeometry(0.34, 1, 0.34), [0.72, 0.6, 1.15, 0.6, 0.95, 0.6].map((q) => new T.MeshBasicMaterial({ color: col.clone().multiplyScalar(Math.min(1, q)) })));
  const ring = new T.Mesh(new T.RingGeometry(0.27, 0.36, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: T.DoubleSide, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5;
  g.add(ring, m); g.position.set(p.x, y + 0.01, p.z); g.rotation.y = 0.5; m.renderOrder = 6; world.near.add(g); return { g, m, h: b.h, line: b.line };
}));
const arrows = [[136.3, 36.95, 136.78, 36.74], [136.25, 36.35, 136.78, 36.55], [136.95, 37.28, 137.08, 36.93], [137.75, 37.25, 137.5, 36.97], [138.1, 36.72, 137.7, 36.66], [137.55, 36.1, 137.35, 36.4]].map((a) => {
  const p = pos(MAPS.near, a[0], a[1]), q = pos(MAPS.near, a[2], a[3]), L = p.distanceTo(q), s = new T.Shape(); s.moveTo(0, -0.07); s.lineTo(L - 0.42, -0.07); s.lineTo(L - 0.42, -0.24); s.lineTo(L, 0); s.lineTo(L - 0.42, 0.24); s.lineTo(L - 0.42, 0.07); s.lineTo(0, 0.07); s.closePath();
  const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: 0xff8a4c, transparent: true, depthTest: false, side: T.DoubleSide })); m.renderOrder = 7; m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(q.z - p.z), q.x - p.x)); world.near.add(m);
  return { m, p, d: q.clone().sub(p) };
});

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

// earthquakes: real epicentres (wide), what the ocean floor does, fault lines and shaking rings (near)
const QK = G.quakes, flat = (w, h, color, op, parent, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, side: T.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = order; parent.add(m); return m; };
const disc = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 27, 0, 7); x.fill(); x.lineWidth = 5; x.strokeStyle = 'rgba(90,10,0,.75)'; x.stroke(); return new T.CanvasTexture(c); })();
const dots = QK && (() => { const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: disc, transparent: true, opacity: 0.92, depthTest: false }), QK.m5.length); m.frustumCulled = false; m.renderOrder = 5; const a = new T.Color(0xffc23d), b = new T.Color(0xff3b2f), c = new T.Color(); QK.m5.forEach((q, i) => m.setColorAt(i, c.copy(a).lerp(b, Math.min(1, (q[2] - 5) / 2)))); world.wide.add(m); return m; })();
const plates = QK && [[147.0, 39.6, 144.0, 40.0], [146.0, 36.9, 142.9, 37.5], [144.9, 34.0, 142.0, 34.8], [138.9, 31.3, 138.2, 33.3], [136.2, 30.6, 135.3, 32.6], [133.6, 29.6, 132.9, 31.5]].map((a) => {
  const p = pos(MAPS.wide, a[0], a[1]), q = pos(MAPS.wide, a[2], a[3]), L = p.distanceTo(q), s = new T.Shape(); s.moveTo(0, -0.2); s.lineTo(L - 0.95, -0.2); s.lineTo(L - 0.95, -0.55); s.lineTo(L, 0); s.lineTo(L - 0.95, 0.55); s.lineTo(L - 0.95, 0.2); s.lineTo(0, 0.2);
  const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, side: T.DoubleSide })); m.renderOrder = 7; m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(q.z - p.z), q.x - p.x)); world.wide.add(m); return { m, p, d: q.clone().sub(p) };
});
const faults = QK && QK.faults.map(([nm, [a, b]]) => { const N = 24, g = []; for (let i = 0; i <= N; i++) { const lo = a[0] + (b[0] - a[0]) * i / N, la = a[1] + (b[1] - a[1]) * i / N; g.push(pos(MAPS.near, lo, la, Math.max(0, hAt(G.near, lo, la)) + 120)); } const cv = new T.CatmullRomCurve3(g), hi = nm === 'Kurehayama', mk = (r, c, o) => { const m = new T.Mesh(new T.TubeGeometry(cv, 60, r, 8), new T.MeshBasicMaterial({ color: c, transparent: true, depthTest: false })); m.renderOrder = o; world.near.add(m); return m; }; return { hi, e: mk(hi ? 0.075 : 0.055, 0xffffff, 4), m: mk(hi ? 0.05 : 0.034, 0xe0281c, 5) }; });
const rings = [0, 1, 2, 3].map(() => { const m = new T.Mesh(new T.RingGeometry(0.93, 1, 90).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, depthTest: false, side: T.DoubleSide })); m.renderOrder = 6; scene.add(m); return m; });
// shot.felt: [[lon, lat, value, value of the tallest, colour, line]] = columns on the wide map that grow from that spoken line
const felt = D.shots.map((sh) => (sh.felt || []).map(([lo, la, v, top, color, line]) => { const h = Math.max(0.03, v / top * 1.9), p = pos(MAPS.wide, lo, la, 300), m = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 1, 40), new T.MeshLambertMaterial({ color })), b = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.03, 40), new T.MeshLambertMaterial({ color: 0xffffff })); m.position.copy(p); b.position.copy(p); m.renderOrder = b.renderOrder = 6; world.wide.add(m, b); return { m, b, h, y: p.y, line: line || 0 }; }));

// shot.stage {at, kind, color, tiny}: a toy table that lands on the map (tools/stage_models.js); an arrow flies there from the table before it
const SR = 1.3, stages = D.shots.map((sh) => { if (!sh.stage) return null; const o = window.LWT_STAGE(T, sh.stage.kind, sh.stage.color), p = pos(MAPS.near, ...sh.stage.at, 0); p.y = Math.max(0, ...Array.from({ length: 25 }, (_, i) => { const a = i * 2.4, q = Math.sqrt(i / 24) * SR * 0.1; return hAt(G.near, sh.stage.at[0] + Math.cos(a) * q, sh.stage.at[1] + Math.sin(a) * q * 0.8); })) * MAPS.near.up + 0.03; o.g.position.copy(p); world.near.add(o.g); return { ...o, p }; });
const hops = D.shots.map((sh, j) => {
  const a = stages[j - 1]?.p || (sh.from && pos(MAPS.near, ...sh.from, 1200)), b = stages[j]?.p; if (!a || !b) return null;
  const c = a.clone().lerp(b, 0.5); c.y += 0.9 + a.distanceTo(b) * 0.35; const q = new T.QuadraticBezierCurve3(a.clone().setY(a.y + 0.2), c, b.clone().setY(b.y + 0.3)), m = new T.Mesh(new T.TubeGeometry(q, 60, 0.045, 8), new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true })), h = new T.Mesh(new T.ConeGeometry(0.14, 0.36, 24), new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true }));
  world.near.add(m, h); return { m, h, q };
});

// wind, clouds and falling snow: everything is a function of t
const blob = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const inst = (n, mat, parent = scene) => { const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, n); m.frustumCulled = false; parent.add(m); return m; };
const wind = inst(90, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
const puffs = inst(170, new T.MeshBasicMaterial({ map: blob, color: 0xf6fafd, transparent: true, opacity: 0.62, depthWrite: false })); puffs.renderOrder = 6;
const flakes = inst(260, new T.MeshBasicMaterial({ map: blob, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), cam); flakes.renderOrder = 7;
const drops = inst(320, new T.MeshBasicMaterial({ map: blob, color: 0xffffff, transparent: true, depthWrite: false, depthTest: false }), world.cut); drops.renderOrder = 6;
// fish (our own drawing, three colours) and a small boat
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const fishTex = [['#2f5f9e', '#eaf2f8', '#ffd84d'], ['#d8483a', '#ffe3d6', '#b3261e'], ['#4b7f86', '#f4f8f6', '#2c5660']].map(([back, belly, mark]) => paint(256, 128, (x) => {
  const body = () => { x.beginPath(); x.moveTo(246, 66); x.bezierCurveTo(212, 16, 118, 8, 58, 58); x.lineTo(12, 18); x.quadraticCurveTo(34, 64, 12, 110); x.lineTo(58, 72); x.bezierCurveTo(118, 122, 212, 114, 246, 66); x.closePath(); };
  body(); x.lineJoin = 'round'; x.lineWidth = 14; x.strokeStyle = '#fff'; x.stroke(); x.save(); x.clip(); x.fillStyle = back; x.fillRect(0, 0, 256, 128); x.fillStyle = belly; x.beginPath(); x.ellipse(150, 112, 120, 44, 0, 0, 7); x.fill(); x.fillStyle = mark; x.fillRect(50, 60, 156, 8); x.restore();
  x.fillStyle = back; x.beginPath(); x.moveTo(120, 24); x.lineTo(152, 4); x.lineTo(176, 22); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(212, 54, 11, 0, 7); x.fill(); x.fillStyle = '#0b2447'; x.beginPath(); x.arc(214, 54, 6, 0, 7); x.fill(); x.strokeStyle = back; x.lineWidth = 4; x.beginPath(); x.arc(182, 64, 24, -1, 1); x.stroke();
}));
const FISH = 14, fish = fishTex.map((map) => { const m = inst(FISH, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide })); m.renderOrder = 5; return m; });
const boat = new T.Mesh(new T.PlaneGeometry(1, 0.75), new T.MeshBasicMaterial({ transparent: true, depthTest: false, side: T.DoubleSide, map: paint(256, 192, (x) => {
  x.lineJoin = 'round'; const hull = () => { x.beginPath(); x.moveTo(14, 104); x.lineTo(242, 88); x.lineTo(206, 158); x.lineTo(44, 158); x.closePath(); }, cab = () => { x.beginPath(); x.rect(84, 44, 74, 58); };
  x.strokeStyle = '#0b2447'; x.lineWidth = 14; hull(); x.stroke(); cab(); x.stroke(); x.fillStyle = '#fff'; hull(); x.fill(); cab(); x.fill(); x.fillStyle = '#037a50'; x.beginPath(); x.moveTo(30, 132); x.lineTo(220, 130); x.lineTo(206, 158); x.lineTo(44, 158); x.fill(); x.fillStyle = '#7be0ff'; x.fillRect(96, 56, 22, 22); x.fillRect(126, 56, 22, 22); x.strokeStyle = '#0b2447'; x.lineWidth = 7; x.beginPath(); x.moveTo(182, 94); x.lineTo(182, 22); x.lineTo(222, 56); x.stroke(); }) }));
boat.renderOrder = 6; scene.add(boat);
const RIDE = new T.CatmullRomCurve3([[129.6, 34.2], [132.4, 35.9], [135.2, 36.5], [136.3, 37.6], [137.35, 37.85], [137.75, 37.35], [137.3, 36.98]].map((a) => pos(MAPS.wide, a[0], a[1], 0)));
const trail = [[136.995, 36.862], [137.05, 36.875], [137.1, 36.9]];  // Himi port to a net off the coast (drawn, not a real position)
const wake = inst(40, new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true, depthTest: false, side: T.DoubleSide })); wake.renderOrder = 4;
const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), NONE = new T.Matrix4().makeScale(0, 0, 0), I = new T.Quaternion();
const lane = (i) => { const f = hash(i + 200); return [[113 + f * 22 + hash(i) * 3, 43 + f * 9 + hash(i + 7) * 5], [131.5 + f * 9, 34.8 + f * 6 + hash(i + 3) * 0.8]]; };  // from the continent to the west coast of Japan
const fill = (m, n, f) => { for (let i = 0; i < n; i++) m.setMatrixAt(i, f(i) || NONE); m.instanceMatrix.needsUpdate = true; };

function draw(t) {
  load();
  t = Math.min(t, D.dur - 0.001);
  let k = D.shots.findIndex((s) => t < s.t + s.d); if (k < 0) k = D.shots.length - 1;
  const s = D.shots[k], x = t - s.t, u = x / s.d, q = ease(u), c = s.cam[0].map((a, i) => a + (s.cam[1][i] - a) * q), on = (f) => s.fx.includes(f);
  for (const g of ['wide', 'near', 'cut']) world[g].visible = g === s.map;
  const FLY = 0.95, was = k && D.shots[k - 1].map === s.map && (s.stage || D.shots[k - 1].stage) ? D.shots[k - 1].cam[1] : null, up = (o) => (o.stage ? 176 : 50);
  let lift = up(s);
  if (was) { const w = ease(x / FLY); for (let i = 0; i < c.length; i++) c[i] = was[i] + (c[i] - was[i]) * w; c[2] += Math.sin(Math.PI * w) * 3.2; lift = up(D.shots[k - 1]) * (1 - w) + lift * w; }
  cam.setViewOffset(W, H, 0, lift, W, H);
  stages.forEach((o, j) => { if (!o) return; const f = j === k ? (k ? Math.min(1, Math.max(0, (x - 0.5) / 0.4)) : 1) : j === k - 1 ? 1 - Math.min(1, x / 0.35) : 0, b = f < 1 && j === k ? f * (1 + 1.1 * (1 - f) * f * 2) : f; o.g.visible = f > 0.01; if (o.g.visible) { o.g.scale.setScalar(SR * b); o.g.rotation.y = -0.16 + 0.14 * Math.sin((t - D.shots[j].t) * 0.8); o.move(t, t - D.shots[j].t); } });
  hops.forEach((o, j) => { if (!o) return; const on1 = j === k && x < 1.25; o.m.visible = o.h.visible = on1; if (!on1) return; const f = ease(x / 0.72), z = Math.min(1, Math.max(0, (1.25 - x) / 0.35)); o.m.geometry.setDrawRange(0, Math.floor(60 * f) * 48); o.q.getPoint(f, o.h.position); o.q.getTangent(f, P); o.h.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), P); o.m.material.opacity = o.h.material.opacity = z; });
  if (s.card && s.card.v) { const e = document.getElementById(`s${k}amt`), f = k ? ease((x - 0.55) / 0.8) : 1; e.textContent = '¥' + (f === 1 ? s.card.v : Math.round(s.card.v * f / 100) * 100).toLocaleString('en-US'); document.getElementById(`s${k}fill`).style.transform = `scaleX(${f})`; }
  if (s.map === 'cut') { P.set(c[0] / 10, cy(c[1]), 0); cam.position.set(P.x + 0.2, P.y + c[2] * 0.17, c[2]); cam.lookAt(P); }
  else { const m = MAPS[s.map], a = pos(m, c[0], c[1], 0), p = c[3] * rad, h = c[4] * rad, d = c[2]; cam.position.set(a.x - Math.sin(h) * Math.cos(p) * d, Math.sin(p) * d, a.z + Math.cos(h) * Math.cos(p) * d); cam.lookAt(a); }
  cam.updateMatrixWorld();
  const sn = s.snow[0] + (s.snow[1] - s.snow[0]) * ease(x / Math.min(2.4, s.d * 0.8));
  MAPS.near.snow.material.opacity = world.cutSnow.material.opacity = sn; MAPS.near.snow.visible = world.cutSnow.visible = sn > 0.01;
  scene.fog = s.map === 'near' ? (scene.fog || new T.Fog(0xd9e9f5, 9, 26)) : null;
  if (scene.fog) { const far = !!s.towns; scene.fog.near = far ? 26 : 9; scene.fog.far = far ? 75 : 26; }
  cols.forEach((o, i) => { const v = on('columns'); o.m.visible = o.b.visible = v; const g = k ? ease((x - i * 0.25) / 0.7) : 1; o.m.scale.y = Math.max(0.001, g); o.m.position.y = o.y + o.h * g / 2; });
  felt.forEach((set, j) => set.forEach((o) => { const f = j === k ? (k || o.line ? (t - s.st[o.line]) / 0.8 : 1) : -1; o.m.visible = o.b.visible = f > 0; if (f > 0) { const g = Math.max(0.001, o.h * (1 - Math.pow(1 - Math.min(1, f), 3))); o.m.scale.y = g; o.m.position.y = o.y + g / 2; } }));
  if (QK) {
    dots.visible = on('quakes') || on('quakes-all');
    if (dots.visible) { const n = QK.m5.length, span = Math.min(3.6, s.d * 0.7); fill(dots, n, (i) => { const f = on('quakes-all') ? 1 : (x - 0.15 - i / n * span) / 0.25; if (f <= 0) return null; const [lo, la, mg] = QK.m5[i], e = Math.min(1, f), g = (0.13 + Math.pow(mg - 5, 1.5) * 0.11) * (1 + 0.9 * (1 - e)); P.copy(pos(MAPS.wide, lo, la, 200)); return M.compose(P, I, S.set(g, 1, g)); }); }
    plates.forEach((a, i) => { a.m.visible = on('plates'); if (a.m.visible) { const w = ((t * 0.45 + i * 0.13) % 1); a.m.position.copy(a.p).addScaledVector(a.d, w * 0.45 - 0.3); a.m.position.y = 0.3; a.m.material.opacity = 0.95 * Math.min(1, w * 5, (1 - w) * 5) * ease(x / 0.3); } });
    faults.forEach((a, i) => { const f = on('faults') ? ease((x - 0.3 - i * 0.12) / 0.7) : 0; a.m.visible = a.e.visible = f > 0; for (const q of [a.m, a.e]) q.geometry.setDrawRange(0, Math.floor(f * 60) * 48); a.m.material.color.set(a.hi ? 0xff2a1a : 0xff8a4c).multiplyScalar(a.hi ? 0.86 + 0.14 * Math.sin(t * 6) : 1); });
  }
  rings.forEach((m, i) => { m.visible = !!s.shake; if (!s.shake) return; const mm = MAPS[s.map], w = (x * 0.55 + i / 4) % 1, g = s.shake[2] * w; m.position.copy(pos(mm, s.shake[0], s.shake[1], 0)); m.position.y = 0.25; m.scale.set(g + 0.01, 1, g + 0.01); m.visible = x * 0.55 + i / 4 > (k ? 0.75 : 0); m.material.opacity = 0.95 * (1 - w); m.material.color.set(s.shake[3] || 0xff3b2f); });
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
  // fish: along the current (wide), round the bay (near), in the deep water (cut)
  const swim = on('current') || on('bay') || on('deep'), flatten = (z) => Q.setFromEuler(new T.Euler(-Math.PI / 2, 0, z));
  fish.forEach((m, k) => { m.visible = swim; if (swim) fill(m, FISH, (i) => {
    const n = i * 3 + k, a = hash(n + 5);
    if (on('current')) {
      const f = (t * 0.075 + n / (FISH * 3)) % 1; RIDE.getPoint(f, P); RIDE.getTangent(f, S); const z = Math.atan2(-S.z, S.x), o = (a - 0.5) * 0.75 * (1 - f * 0.6);
      P.x += -S.z * o; P.z += S.x * o; P.y = 0.4; flatten(z + 0.12 * Math.sin(t * 9 + n)); const g = 0.62 * Math.min(1, f * 10, (1 - f) * 12); return M.compose(P, Q, S.set(g, g * 0.5 * (Math.cos(z) < 0 ? -1 : 1), 1));
    }
    if (on('bay')) {
      const w = n * 2.4 + t * (0.22 + a * 0.12), R = 0.35 + 0.95 * hash(n + 8), c = pos(MAPS.near, 137.2, on('low') ? 37.08 : 36.93); P.set(c.x + Math.cos(w) * R * 1.05, 0.12, c.z + Math.sin(w) * R);
      const z = Math.atan2(-Math.cos(w) * R, -Math.sin(w) * R * 1.05); flatten(z + 0.1 * Math.sin(t * 9 + n)); return M.compose(P, Q, S.set(0.42, 0.21, 1));
    }
    const d = n % 2 ? 1 : -1, z = -6 + ((hash(n) * 32 + d * t * (1.0 + a) + 640) % 32), low = -hAt(G.near, ...cutLL(z, 0)), dep = 70 + hash(n + 3) * 880; if (dep > low - 60) return null;
    P.set(z / 10, cy(-dep), 0.06); Q.setFromEuler(new T.Euler(0, 0, 0.07 * Math.sin(t * 6 + n))); const g = (0.2 + a * 0.16) * ease((x - a * 0.7) / 0.4); return M.compose(P, Q, S.set(g * d, g * 0.5, 1));
  }); });
  if (on('melt')) { drops.visible = true; drops.material.color.set(0x5cc8ff); fill(drops, 320, (i) => { const f = (t * 0.16 + hash(i + 9)) % 1, z = 59 - f * 41, h = hAt(G.near, ...cutLL(z, 0)); P.set(z / 10, cy(Math.max(h, -240 * hash(i + 4))) + 0.05, 0.12); return M.compose(P, cam.quaternion, S.setScalar(0.15)); }); } else drops.material.color.set(0xffffff);
  boat.visible = wake.visible = on('boat');
  if (on('boat')) {
    const at = (f) => { const g = f * 2, i = Math.min(1, Math.floor(g)), [a, b] = [trail[i], trail[i + 1]]; return pos(MAPS.near, a[0] + (b[0] - a[0]) * (g - i), a[1] + (b[1] - a[1]) * (g - i), 60); }, f = ease((x - 0.3) / (s.d - 0.9));
    boat.position.copy(at(f)); boat.position.y += 0.2; boat.quaternion.copy(cam.quaternion); boat.scale.setScalar(0.62); 
    fill(wake, 40, (i) => { const g = i / 40; if (g > f) return null; const p = at(g), q2 = at(Math.min(1, g + 0.01)); flatten(Math.atan2(-(q2.z - p.z), q2.x - p.x)); p.y = 0.03; return M.compose(p, Q, S.set(0.02, 0.035, 1)); });
  }
  flakes.visible = on('fall');
  if (on('fall')) fill(flakes, 260, (i) => { const d = 3 + hash(i + 2) * 6, hh = d * 0.95, f = (t * (0.14 + 0.1 * hash(i + 6)) * 5 / d + hash(i + 9)) % 1; P.set((hash(i) - 0.5) * d * 0.5 + 0.12 * Math.sin(t * 1.3 + i), hh * (0.5 - f), -d); return M.compose(P, I, S.setScalar(0.035 + hash(i + 4) * 0.045)); });
  if (border) border.visible = !!s.towns;
  for (const id in lights) lights[id].visible = false;
  for (const l of s.light || []) { const m = lights[l.town + (l.color || 'y')], f = ease((t - (l.line ? s.st[l.line] : s.t)) / 0.4); m.visible = f > 0; m.material.opacity = f * (0.86 + 0.14 * Math.sin(t * 4)); }
  barSets.forEach((set, j) => set.forEach((b) => { const f = j === k ? (t - s.st[b.line]) / 0.7 : -1; b.g.visible = f > 0; if (f > 0) { const e = 1 - Math.pow(1 - Math.min(1, f), 3), h = Math.max(0.01, b.h * e); b.m.scale.y = h; b.m.position.y = h / 2; } }));
  arrows.forEach((a, i) => { a.m.visible = on('movers'); if (a.m.visible) { const f = k ? ease((x - 0.15 - i * 0.1) / 0.6) : 1, w = (1 - f) * -0.7 - 0.09 + 0.09 * Math.sin(t * 4 + i); a.m.position.copy(a.p).addScaledVector(a.d, w); a.m.position.y = 0.55; a.m.material.opacity = f; } });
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
    e.style.transform = `translate(${clamp((P.x + 1) * W / 2 + l.dx, 72 + hw, 1004 - hw)}px,${clamp((1 - P.y) * H / 2 + l.dy, 276 + hh, 1190 - hh)}px)`;
  }
  r.render(scene, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time));
window.LWT_DRAW = draw;
draw(0);
for (const k in tex) if (!ready[k]) tex[k].image.addEventListener('load', () => draw(window.__timelines.main.time()));
})();
