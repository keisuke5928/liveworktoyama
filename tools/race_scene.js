// The 3D world of the "race" reels (three.js, drawn from the video's time only). Copied next to three.min.js by tools/motion_reel.mjs.
// Three vehicles with faces travel side by side towards us, away from the Tateyama mountains; what each one costs lands on it as notes.
// Everything is our own drawing; the notes are not real banknotes.
(() => {
const T = window.THREE, D = window.LWT_DATA;  // {shots, sides, moves, voices, note, dur}
const W = 1080, H = 1920, X = 2.62, NOTE_H = 0.027, SPEED = 9;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const mat = (c, o = {}) => new T.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const add = (g, geo, c, x, y, z) => { const m = new T.Mesh(geo, typeof c === 'object' ? c : mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const box = (g, w, h, d, c, x, y, z) => add(g, new T.BoxGeometry(w, h, d), c, x, y, z);
const cyl = (g, r, h, c, x, y, z, ax) => { const m = add(g, new T.CylinderGeometry(r, r, h, 24), c, x, y, z); if (ax === 'x') m.rotation.z = Math.PI / 2; if (ax === 'z') m.rotation.x = Math.PI / 2; return m; };

const r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(45, W / H, 0.1, 200);
const hemi = new T.HemisphereLight(0xffffff, 0xb9cfa8, 2.1), sun = new T.DirectionalLight(0xfff1d6, 2.1);
sun.position.set(-6, 12, 13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 13, bottom: -10, near: 1, far: 48 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
scene.add(hemi, sun); scene.fog = new T.Fog(0xffffff, 26, 80);

// colours for each time of day
const SKY = {
  day: { fog: 0xcfe8f7, grass: 0x8cc474, sun: 0xfff1d6, top: 0xffffff, low: 0xb9cfa8, k: 1 },
  dusk: { fog: 0xffc79a, grass: 0xb0a968, sun: 0xffb37a, top: 0xffe3cf, low: 0xc9a08e, k: 1 },
  night: { fog: 0x223a66, grass: 0x3d6a5c, sun: 0xaec6ff, top: 0x9fb6e6, low: 0x33475f, k: 0.72 },
  snow: { fog: 0xdfe9f2, grass: 0xf1f6fa, sun: 0xffffff, top: 0xffffff, low: 0xc7d6e4, k: 0.95 },
};
const flat = (w, d, c, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
const grass = flat(180, 150, 0x8cc474, 0, 0, -30);
// three lanes: a bike path, a railway, a road
flat(2.1, 130, 0x4f9d8f, -X, 0.012, -30); flat(2.3, 130, 0xa99a86, 0, 0.012, -30); flat(2.35, 130, 0x59636f, X, 0.012, -30);
[-X - 1.0, -X + 1.0, X - 1.12, X + 1.12].forEach((x) => flat(0.07, 130, 0xffffff, x, 0.018, -30));
[-0.72, 0.72].forEach((x) => { const m = new T.Mesh(new T.BoxGeometry(0.1, 0.12, 130), mat(0x6b7683)); m.position.set(x, 0.12, -30); m.receiveShadow = true; scene.add(m); });
// things that pass by: {m, z0, gap}: the world moves away from us
const roll = [], pass = (m, z0, len) => { scene.add(m); roll.push({ m, z0, len }); };
for (let i = 0; i < 52; i++) { const m = new T.Mesh(new T.BoxGeometry(1.95, 0.08, 0.3), mat(0x7b604b)); m.position.y = 0.05; m.receiveShadow = true; pass(m, i, 52); }
for (let i = 0; i < 18; i++) for (const x of [-X, X]) { const m = new T.Mesh(new T.PlaneGeometry(0.1, 1.3), mat(0xffffff)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, 0); pass(m, i * 3, 54); }
const leaf = [], cap = [];
for (let i = 0; i < 34; i++) {
  const s = i % 2 ? 1 : -1, g = new T.Group(), k = 0.75 + hash(i + 90) * 0.75; box(g, 0.25, 0.7, 0.25, 0x7b5a43, 0, 0.35, 0);
  [[1.05, 1.5, 1.3], [0.8, 1.3, 2.1], [0.52, 1.0, 2.8]].forEach(([w, h, y], j) => { const c = mat(0x3f8a68); (j ? cap : leaf).push(c); const m = new T.Mesh(new T.ConeGeometry(w, h, 7), c); m.position.y = y; m.castShadow = true; g.add(m); });
  g.position.x = s * (5.6 + hash(i) * 9); g.scale.setScalar(k); pass(g, i * 1.7, 58);
}
for (let i = 0; i < 6; i++) {  // houses with dark tiled roofs
  const s = i % 2 ? 1 : -1, g = new T.Group(); box(g, 2.4, 1.5, 2.2, [0xfff3dc, 0xf3e4d2, 0xe9eef3][i % 3], 0, 0.75, 0);
  const f = new T.Mesh(new T.ConeGeometry(2.05, 0.95, 4), mat(0x3c4c5e)); f.rotation.y = Math.PI / 4; f.position.y = 1.95; f.castShadow = true; g.add(f); box(g, 0.5, 0.5, 0.05, 0x8fc4e6, 0.5, 0.85, 1.12);
  g.position.x = s * (7 + hash(i + 7) * 3); pass(g, i * 9.5, 57);
}
const lamps = []; for (let i = 0; i < 6; i++) { const g = new T.Group(); box(g, 0.1, 3.4, 0.1, 0x7a8794, 0, 1.7, 0); box(g, 0.9, 0.09, 0.14, 0x7a8794, -0.4, 3.4, 0); const c = new T.MeshBasicMaterial({ color: 0xffffff }); lamps.push(c); const m = new T.Mesh(new T.BoxGeometry(0.42, 0.1, 0.22), c); m.position.set(-0.7, 3.32, 0); g.add(m); g.position.x = X + 1.75; pass(g, i * 9, 54); }
// the Tateyama mountains
const peak = (x, z, h, w, i) => {
  const g = new T.ConeGeometry(w, h, 7, 5), p = g.attributes.position, col = [], a = new T.Color(0x7f9fc4), b = new T.Color(0xffffff);
  for (let k = 0; k < p.count; k++) { const n = hash(Math.round(p.getX(k) * 7) + Math.round(p.getZ(k) * 13) + i * 31); if (p.getY(k) < h / 2 - 0.01) { p.setX(k, p.getX(k) * (0.86 + n * 0.3)); p.setY(k, p.getY(k) + (n - 0.5) * h * 0.09); } }
  const q = g.toNonIndexed(), y = q.attributes.position;
  for (let k = 0; k < y.count; k += 3) { const m = (y.getY(k) + y.getY(k + 1) + y.getY(k + 2)) / 3, c = m > h * hash(k + i) * 0.12 ? b : a; for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b); }
  q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.computeVertexNormals();
  const m = new T.Mesh(q, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })); m.position.set(x, h / 2 - 0.4, z); m.rotation.y = i; scene.add(m);
};
[[-24, -46, 9, 10], [-14, -50, 12, 11], [-5, -48, 10, 9], [3, -52, 14, 12], [12, -49, 11, 10], [21, -47, 13, 11], [30, -50, 10, 10]].forEach((a, i) => peak(...a, i));
// snowfall
const SN = 420, sg = new T.InstancedMesh(new T.IcosahedronGeometry(0.055, 0), new T.MeshBasicMaterial({ color: 0xffffff }), SN); sg.frustumCulled = false; scene.add(sg);

const face = (g, y, z, s = 1) => {
  const eyes = [-0.36, 0.36].map((x) => { const e = new T.Group(), a = new T.Mesh(new T.SphereGeometry(0.15 * s, 20, 14), mat(0x12263f, { flatShading: false })), b = new T.Mesh(new T.SphereGeometry(0.05 * s, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff })); a.scale.set(1, 1.2, 0.5); b.position.set(0.05 * s, 0.07 * s, 0.07 * s); e.add(a, b); e.position.set(x * s, y, z); g.add(e); return e; });
  const mouth = new T.Mesh(new T.SphereGeometry(0.17 * s, 20, 14), mat(0xb3403a, { flatShading: false })); mouth.position.set(0, y - 0.34 * s, z); mouth.scale.set(1, 0.3, 0.3); g.add(mouth);
  [-0.66, 0.66].forEach((x) => { const c = new T.Mesh(new T.CircleGeometry(0.12 * s, 20), new T.MeshBasicMaterial({ color: 0xff9d8a, transparent: true, opacity: 0.8 })); c.position.set(x * s, y - 0.22 * s, z + 0.012); g.add(c); });
  return { eyes, mouth };
};
const wheel = (g, R, w, x, y, z) => { const p = new T.Group(); cyl(p, R, w, 0x26303b, 0, 0, 0, 'x'); cyl(p, R * 0.55, w + 0.03, 0xd9e1e8, 0, 0, 0, 'x'); box(p, w + 0.05, R * 0.95, R * 0.16, 0x8996a3, 0, 0, 0); p.position.set(x, y, z); g.add(p); return p; };
// each model: g (the body, its feet at y = 0), top (where the notes go), wheels (they turn), f (face), tz (depth of the pile)
const MODELS = {
  bike() {  // a city bicycle: the front basket is its head
    const g = new T.Group(), c = 0xffc93c, tube = (a, b, R = 0.055) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), m = add(g, new T.CylinderGeometry(R, R, p.distanceTo(q), 12), c, 0, 0, 0); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); return m; };
    const spin = (z) => { const p = new T.Group(); const t = new T.Mesh(new T.TorusGeometry(0.5, 0.07, 12, 32), mat(0x26303b, { flatShading: false })); t.rotation.y = Math.PI / 2; t.castShadow = true; p.add(t); for (let i = 0; i < 4; i++) { const s = new T.Mesh(new T.BoxGeometry(0.02, 0.98, 0.02), mat(0xcfd8e0)); s.rotation.x = i * Math.PI / 4; p.add(s); } p.position.set(0, 0.57, z); g.add(p); return p; };
    const w = [spin(0.62), spin(-1.15)];
    [-0.12, 0.12].forEach((x) => tube([x, 0.57, 0.62], [x, 1.1, 0.42], 0.035)); tube([0, 1.0, 0.45], [0, 0.55, -0.35]); tube([0, 0.5, -0.4], [0, 1.25, -0.62]); tube([0, 0.55, -0.4], [0, 0.57, -1.15], 0.04); tube([0, 1.0, -0.55], [0, 0.57, -1.15], 0.035); tube([0, 1.0, 0.45], [0, 1.72, 0.28]);
    box(g, 0.42, 0.13, 0.55, 0x6b4a3a, 0, 1.3, -0.65); tube([-0.95, 1.72, 0.1], [0.95, 1.72, 0.1], 0.045); [-0.95, 0.95].forEach((x) => box(g, 0.14, 0.13, 0.42, 0x6b4a3a, x, 1.72, -0.05));
    box(g, 1.62, 1.02, 0.85, 0xffd766, 0, 1.36, 0.72); box(g, 1.72, 0.12, 0.95, 0xe6a91e, 0, 1.87, 0.72); box(g, 1.72, 0.1, 0.95, 0xe6a91e, 0, 0.9, 0.72);
    return { g, top: 1.94, wheels: w, f: face(g, 1.5, 1.16, 0.88), tz: 0.72 };
  },
  train() {  // a local train
    const g = new T.Group(), b = 0xf6fafc, c = 0x2f8fc4;
    for (let i = 0; i < 2; i++) { const z = -2.2 - i * 5.1; box(g, 1.95, 1.75, 4.9, b, 0, 1.4, z); box(g, 1.99, 0.32, 4.92, c, 0, 0.78, z); box(g, 1.7, 0.14, 4.6, 0xb8c6d2, 0, 2.31, z); for (let j = 0; j < 5; j++) box(g, 2.0, 0.55, 0.62, 0x2c4460, 0, 1.68, z - 1.9 + j * 0.95); }
    box(g, 1.55, 0.72, 0.05, 0xdff3ff, 0, 1.63, 0.27); box(g, 1.7, 0.4, 0.3, 0x55636f, 0, 0.42, 0.05); [-0.72, 0.72].forEach((x) => cyl(g, 0.12, 0.08, new T.MeshBasicMaterial({ color: 0xfff3b0 }), x, 0.78, 0.3, 'z'));
    const w = []; [-0.3, -3.6].forEach((z) => [-0.72, 0.72].forEach((x) => w.push(wheel(g, 0.3, 0.16, x, 0.45, z))));
    return { g, top: 2.38, wheels: w, f: face(g, 1.62, 0.32, 0.86), tz: -0.7 };
  },
  kei() {  // a small boxy car (no brand)
    const g = new T.Group(), c = 0xf08a4b;
    box(g, 1.9, 0.72, 3.0, c, 0, 0.78, -0.7); box(g, 1.72, 0.85, 2.3, c, 0, 1.5, -0.95); box(g, 1.52, 0.66, 0.05, 0xdff3ff, 0, 1.5, 0.21); box(g, 1.76, 0.5, 1.8, 0x2c4460, 0, 1.52, -1.05); box(g, 1.78, 0.1, 2.36, 0xffa869, 0, 1.96, -0.95);
    box(g, 1.94, 0.2, 0.2, 0xf4f7fa, 0, 0.48, 0.82); box(g, 0.8, 0.14, 0.05, 0x39434e, 0, 0.72, 0.81); [-0.7, 0.7].forEach((x) => cyl(g, 0.16, 0.08, new T.MeshBasicMaterial({ color: 0xfff6cf }), x, 0.86, 0.81, 'z')); [-1.04, 1.04].forEach((x) => box(g, 0.2, 0.17, 0.12, c, x, 1.28, 0.1));
    const w = []; [0.2, -1.6].forEach((z) => [-0.84, 0.84].forEach((x) => w.push(wheel(g, 0.36, 0.24, x, 0.36, z))));
    return { g, top: 2.01, wheels: w, f: face(g, 1.56, 0.25, 0.8), tz: -0.75 };
  },
};
const who = D.sides.map((s, i) => { const m = MODELS[s.model](), w = new T.Group(); w.add(m.g); w.position.set((i - 1) * X, i === 1 ? 0.03 : 0.02, 0); scene.add(w); return { ...m, w, x: (i - 1) * X }; });

// notes: our own pattern
const c2 = document.createElement('canvas'); c2.width = 256; c2.height = 128; const k = c2.getContext('2d');
k.fillStyle = '#dff0d2'; k.fillRect(0, 0, 256, 128); k.strokeStyle = '#3f8a5b'; k.lineWidth = 8; k.strokeRect(12, 12, 232, 104); k.fillStyle = '#3f8a5b'; k.beginPath(); k.arc(128, 64, 34, 0, 7); k.fill(); k.fillStyle = '#fffdf0'; k.font = '900 48px Nun'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('¥', 128, 67);
const tex = new T.CanvasTexture(c2); tex.colorSpace = T.SRGBColorSpace;
const top = new T.MeshLambertMaterial({ map: tex }), s1 = mat(0xf0efd0), s2 = mat(0xc6d6a8), MAXN = 420;
const piles = who.map(() => { const m = new T.InstancedMesh(new T.BoxGeometry(1.6, NOTE_H * 0.84, 0.8), [s1, s1, top, top, s2, s2], MAXN); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); const coin = add(scene, new T.CylinderGeometry(0.25, 0.25, 0.08, 28), mat(0xffc93c, { flatShading: false }), 0, 0, 0); return { m, coin }; });
const life = who.map(() => []), coins = who.map(() => []);
D.moves.forEach((m) => {
  const a = Math.floor(m.from / D.note), b = Math.floor(m.to / D.note), L = life[m.side];
  for (let i = b; i < a; i++) { const n = L.filter((x) => x.i === i).at(-1); if (n) n.off = m.t + (a - i) * 0.35 / (a - b); }
  for (let i = a; i < b; i++) L.push({ i, on: m.t + 0.12 + (i - a) / Math.max(1, b - a) * m.dur, off: 1e9 });
  if (coins[m.side].length) coins[m.side].at(-1).off = Math.min(coins[m.side].at(-1).off, m.t);
  if (m.to % D.note) coins[m.side].push({ on: m.t + m.dur + 0.18, off: 1e9, n: b });
});
const Q = new T.Quaternion(), Eu = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(1, 1, 1), M = new T.Matrix4(), NONE = new T.Matrix4().makeScale(0, 0, 0), va = new T.Vector3(), vb = new T.Vector3();

function draw(t) {
  t = Math.min(t, D.dur - 0.001);
  let i = D.shots.findIndex((s) => t < s.t + s.d); if (i < 0) i = D.shots.length - 1;
  const s = D.shots[i], x = t - s.t, u = x / s.d, sky = s.sky || 'day', C = SKY[sky], close = s.cam.startsWith('s') ? +s.cam[1] : -1;
  const V = close >= 0 ? [[who[close].x + (1 - close) * 1.1 + 0.7, 2.7, 12.6], [who[close].x + (1 - close) * 0.8 - 0.5, 2.5, 11.7], [who[close].x, s.low ? 2.35 : 0.95, 0]]
    : { race: [[0.95, 4.3, 19.4], [-0.65, 4.0, 18.9], [0.15, 0.95, 0]], end: [[0.8, 4.3, 19.4], [-0.8, 4.0, 18.8], [0, -0.45, 0]], side: [[-5.5, 5.2, 18.0], [-3.6, 4.6, 18.2], [0, 1.1, -1]] }[s.cam];
  cam.position.lerpVectors(va.set(...V[0]), vb.set(...V[1]), ease(u)); cam.lookAt(...V[2]);
  scene.fog.color.set(C.fog); grass.material.color.set(C.grass); sun.color.set(C.sun); hemi.color.set(C.top); hemi.groundColor.set(C.low); sun.intensity = 2.1 * C.k; hemi.intensity = 2.1 * C.k;
  leaf.forEach((c) => c.color.set(sky === 'snow' ? 0x4c8b72 : 0x3f8a68)); cap.forEach((c) => c.color.set(sky === 'snow' ? 0xf4f9fc : 0x4a9a75)); lamps.forEach((c) => c.color.set(sky === 'night' ? 0xffe9a0 : 0xffffff));
  roll.forEach((o) => { let z = (o.z0 - t * SPEED) % o.len; if (z < 0) z += o.len; o.m.position.z = z - o.len + 15; });
  sg.visible = sky === 'snow';
  if (sg.visible) for (let j = 0; j < SN; j++) { const y = 11 - ((t * (1.6 + hash(j) * 1.2) + hash(j + 500) * 12) % 12), zz = 13 - ((t * 5 + hash(j + 900) * 32) % 32); M.compose(P.set((hash(j + 200) - 0.5) * 17 + Math.sin(t * 1.4 + j) * 0.25, y, zz), Q.identity(), S.setScalar(0.7 + hash(j + 33) * 0.9)); sg.setMatrixAt(j, M); }
  sg.instanceMatrix.needsUpdate = true; S.set(1, 1, 1);
  who.forEach((o, n) => {
    const vo = D.voices.find((q) => q.side === n && t >= q.t && t < q.t + q.mouth.length / 30), open = vo ? vo.mouth[Math.floor((t - vo.t) * 30)] || 0 : 0;
    const win = s.win === n && x > (s.wt || 0), wx = x - (s.wt || 0), sad = s.sad === n, off = s.stop === n;
    let y = Math.abs(Math.sin(t * (n === 1 ? 5 : 8.3) + n * 1.7)) * (n === 1 ? 0.018 : 0.04), sq = 1 + 0.012 * Math.sin(t * 5 + n);
    if (win) { y += Math.abs(Math.sin(Math.min(wx, 1.25) / 0.625 * Math.PI)) * 0.42 * Math.exp(-wx * 0.7); sq += 0.05 * Math.sin(wx * 10) * Math.exp(-wx * 2); }
    if (sad) sq -= 0.06; sq += 0.035 * open;
    o.g.scale.set(1 + (1 - sq) * 0.5, sq, 1); o.g.position.set(0, y, 0); o.g.rotation.z = (n === 1 ? 0.004 : 0.016) * Math.sin(t * 4.2 + n * 2) + (off ? 0.05 * Math.sin(t * 9) : 0);
    const z = 0.28 * Math.sin(t * 0.9 + n * 2.1); o.w.position.z = z;
    o.w.position.x = o.x; o.f.eyes.forEach((e, j) => { e.scale.set(1, sad ? 0.5 : ((t + 1 + n * 1.3) % 2.7) < 0.12 ? 0.12 : 1, 1); e.rotation.z = sad ? (j ? -0.35 : 0.35) : 0; });
    o.f.mouth.scale.set(sad && !open ? 0.7 : 1, open > 0.05 ? 0.3 + 0.75 * open : win ? 0.8 : sad ? 0.18 : 0.32, 0.3);
    o.wheels.forEach((q) => { q.rotation.x = t * SPEED * (n ? 2.2 : 1.7); });
    const p = piles[n], base = o.w.position.y + o.top * sq + y, tz = o.tz + z; for (let j = 0; j < MAXN; j++) p.m.setMatrixAt(j, NONE);
    life[n].forEach((l, j) => {
      const f = t - (l.on - 0.6); if (j >= MAXN || f < 0 || t > l.off + 1.1) return;
      const yy = base + (l.i + 0.5) * NOTE_H, jx = (hash(l.i * 3 + n) - 0.5) * 0.09 + 0.0009 * l.i * Math.sin(t * 2.6 + n * 2), jz = (hash(l.i * 5 + n) - 0.5) * 0.07;
      if (t > l.off) { const q = t - l.off, d = hash(l.i) > 0.5 ? 1 : -1; P.set(o.x + jx + d * q * (2 + hash(l.i) * 3), yy + q * 3.4 - q * q * 1.5 + hash(l.i + 9), tz - q * 9); Eu.set(q * 7 * (hash(l.i + 1) - 0.5), q * 6, q * 8 * (hash(l.i + 2) - 0.5)); }
      else { const g = 1 - Math.min(1, f / 0.6); P.set(o.x + jx + g * (hash(l.i + 20) - 0.5) * 2.4, yy + g * (1.6 + g * 5), tz + jz + g * (0.6 + hash(l.i + 30) * 1.6)); Eu.set(g * 5 * (hash(l.i + 1) - 0.5), (hash(l.i * 7 + n) - 0.5) * 0.12 + g * 4, g * 6 * (hash(l.i + 2) - 0.5)); }
      p.m.setMatrixAt(j, M.compose(P, Q.setFromEuler(Eu), S));
    });
    p.m.instanceMatrix.needsUpdate = true;
    const c = coins[n].find((l) => t >= l.on - 0.4 && t < l.off); p.coin.visible = !!c;
    if (c) { const g = 1 - Math.min(1, (t - c.on + 0.4) / 0.4); p.coin.position.set(o.x, base + c.n * NOTE_H + 0.05 + g * g * 5, tz + 0.1); p.coin.rotation.set(g * 9, 0, 0); }
  });
  r.render(scene, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time)); window.LWT_DRAW = draw;
r.compile(scene, cam); draw(0);
})();
