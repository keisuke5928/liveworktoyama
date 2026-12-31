// The 3D world of the "versus" reels (three.js, drawn from the video's time only). Copied next to three.min.js by tools/motion_reel.mjs.
// Two characters stand on the snowy plain in front of the Tateyama mountains; what each one costs lands on its head as notes
// (one note = note_value yen, a coin = the rest). The notes are our own design, not real banknotes.
(() => {
const T = window.THREE;
const D = window.LWT_DATA;  // {shots, sides, note, dur}
const W = 1080, H = 1920;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const out = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const mat = (c, o = {}) => new T.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof c === 'object' ? c : mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const X = 2.05, NOTE_H = 0.031;

const canvas = document.getElementById('gl');
const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1);
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(45, W / H, 0.1, 200);
const hemi = new T.HemisphereLight(0xffffff, 0xc3d3e2, 2.1), sun = new T.DirectionalLight(0xfff1d6, 2.0);
sun.position.set(-5, 11, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 12, bottom: -9, near: 1, far: 45 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
scene.add(hemi, sun);

// ground: snow, a cleared road for the camera to look along, tram rails behind the two
const ground = new T.Mesh(new T.PlaneGeometry(160, 120), mat(0xd3e2ee)); ground.rotation.x = -Math.PI / 2; ground.position.z = -20; ground.receiveShadow = true; scene.add(ground);
const flat = (w, d, c, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
flat(1.3, 40, 0x7d90a4, 0, 0.012, 16);
for (let i = 0; i < 16; i++) flat(0.12, 0.8, 0xffffff, 0, 0.02, 1 + i * 1.6);
flat(80, 2.1, 0x9aa9b6, 0, 0.012, -5.2);
[-5.75, -4.65].forEach((z) => scene.add(box(80, 0.07, 0.09, 0x5b6b7a, 0, 0.05, z)));
[[-X, 0xffb067], [X, 0x5fc9e8]].forEach(([x, c]) => { const m = new T.Mesh(new T.CylinderGeometry(1.75, 1.9, 0.16, 40), mat(c, { flatShading: false })); m.position.set(x, 0.08, 0); m.receiveShadow = true; scene.add(m); });
// mountains with snow caps
const peak = (x, z, h, w, i) => {
  const g = new T.ConeGeometry(w, h, 7, 5), p = g.attributes.position, col = [], a = new T.Color(0x7f9fc4), b = new T.Color(0xffffff), c = new T.Color();
  for (let k = 0; k < p.count; k++) { const n = hash(Math.round(p.getX(k) * 7) + Math.round(p.getZ(k) * 13) + i * 31); if (p.getY(k) < h / 2 - 0.01) { p.setX(k, p.getX(k) * (0.86 + n * 0.3)); p.setY(k, p.getY(k) + (n - 0.5) * h * 0.09); } }
  const q = g.toNonIndexed(), y = q.attributes.position;
  for (let k = 0; k < y.count; k += 3) { const m = (y.getY(k) + y.getY(k + 1) + y.getY(k + 2)) / 3; c.copy(m > h * (0.0 + hash(k + i) * 0.12) ? b : a); for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b); }
  q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.computeVertexNormals();
  const m = new T.Mesh(q, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })); m.position.set(x, h / 2 - 0.4, z); m.rotation.y = i; scene.add(m);
};
[[-21, -40, 8, 9], [-13, -44, 11, 10], [-5, -42, 9, 8], [2, -46, 13, 11], [10, -43, 10, 9], [18, -41, 12, 10], [27, -44, 9, 10]].forEach((a, i) => peak(...a, i));
// trees with snow
for (let i = 0; i < 26; i++) {
  const s = i % 2 ? 1 : -1, x = s * (5.4 + hash(i) * 13), z = -8.5 - hash(i + 50) * 14, k = 0.8 + hash(i + 90) * 0.7, g = new T.Group();
  g.add(box(0.25, 0.7, 0.25, 0x7b5a43, 0, 0.35, 0));
  [[1.05, 1.5, 1.3], [0.8, 1.3, 2.1], [0.52, 1.0, 2.8]].forEach(([w, h, y], j) => { const m = new T.Mesh(new T.ConeGeometry(w, h, 7), mat(j === 2 ? 0xf4f9fc : 0x3f8a68)); m.position.y = y; m.castShadow = true; g.add(m); });
  g.position.set(x, 0, z); g.scale.setScalar(k); scene.add(g);
}
// snow banks, bushes and snowmen beside the road, in front of the two
const BANKS = [];
for (let i = 0; i < 18; i++) {
  const s = i % 2 ? 1 : -1, z = 2.6 + (i >> 1) * 1.25, m = new T.Mesh(new T.IcosahedronGeometry(0.36 + hash(i + 3) * 0.26, 1), mat(0xf4f9fd));
  m.position.set(s * (1.05 + hash(i) * 0.2), 0, z); m.scale.y = 0.5; m.castShadow = m.receiveShadow = true; scene.add(m);
  BANKS.push(m);
  if (i % 3 === 0) { const b = new T.Mesh(new T.IcosahedronGeometry(0.42, 1), mat(0x3f8a68)), c = new T.Mesh(new T.IcosahedronGeometry(0.34, 1), mat(0xf4f9fd)); b.position.set(s * (2.6 + hash(i + 8)), 0.3, z); c.position.set(b.position.x, 0.56, z); c.scale.y = 0.45; b.castShadow = true; scene.add(b, c); }
}
// things to look at in front of the two, for the shots with "props" (2026-12-31): a shopping bag, meat and vegetables, milk and eggs, bills, a home
const PROPS = {};
{
  const sm = (c) => mat(c, { flatShading: false });
  const put = (g, geo, m, x, y, z, rot = [0, 0, 0], s = [1, 1, 1]) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(...rot); o.scale.set(...s); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const ball = (r) => new T.SphereGeometry(r, 28, 20), cyl = (a, b, h, n = 28) => new T.CylinderGeometry(a, b, h, n);
  const sub = (g, x, y, z, ry = 0, s = 1) => { const o = new T.Group(); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); return o; };
  const milk = (g, ...p) => { const o = sub(g, ...p), roof = new T.Shape(); roof.moveTo(-0.24, 0); roof.lineTo(0.24, 0); roof.lineTo(0, 0.24); roof.closePath();
    put(o, new T.BoxGeometry(0.48, 0.8, 0.48), sm(0xffffff), 0, 0.4, 0); put(o, new T.ExtrudeGeometry(roof, { depth: 0.48, bevelEnabled: false }), sm(0xe8f3fb), 0, 0.8, -0.24);
    put(o, new T.BoxGeometry(0.05, 0.12, 0.48), sm(0xffffff), 0, 1.08, 0); put(o, new T.BoxGeometry(0.49, 0.3, 0.49), sm(0x3c8fd0), 0, 0.3, 0); put(o, cyl(0.11, 0.11, 0.02), sm(0xffffff), 0, 0.3, 0.25, [Math.PI / 2, 0, 0]); };
  const eggs = (g, ...p) => { const o = sub(g, ...p); put(o, new T.BoxGeometry(1.5, 0.2, 0.62), sm(0xb9c3cc), 0, 0.1, 0);
    for (let i = 0; i < 10; i++) put(o, ball(0.135), sm(0xfffaf0), -0.58 + (i % 5) * 0.29, 0.27, i < 5 ? 0.15 : -0.15, [0, 0, 0], [1, 1.28, 1]); };
  const cabbage = (g, ...p) => { const o = sub(g, ...p); put(o, ball(0.42), sm(0xa9d67c), 0, 0.4, 0, [0, 0, 0], [1, 0.9, 1]);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; put(o, new T.SphereGeometry(0.44, 20, 14, 0, 1.7, 0.5, 1.5), sm(i % 2 ? 0x6fb457 : 0x86c566), 0, 0.38, 0, [0.12, a, 0.1], [1.05, 0.95, 1.05]); } };
  const carrot = (g, x, y, z, rot) => { const o = sub(g, x, y, z); o.rotation.set(...rot); put(o, new T.ConeGeometry(0.15, 0.95, 20), sm(0xf5862e), 0, 0, 0, [Math.PI, 0, 0]); for (let i = 0; i < 4; i++) put(o, new T.ConeGeometry(0.04, 0.4, 8), sm(0x4f9d4a), 0.05 * Math.cos(i * 1.6), 0.62, 0.05 * Math.sin(i * 1.6), [0.25 * Math.sin(i * 1.6), 0, -0.25 * Math.cos(i * 1.6)]); };
  const onion = (g, x, y, z) => { put(g, ball(0.27), sm(0xe0a458), x, y + 0.24, z, [0, 0, 0], [1, 0.88, 1]); put(g, new T.ConeGeometry(0.07, 0.2, 10), sm(0xc98b3f), x, y + 0.54, z); };
  const meat = (g, ...p) => { const o = sub(g, ...p); put(o, new T.BoxGeometry(1.25, 0.1, 0.8), sm(0xffffff), 0, 0.05, 0); for (let i = 0; i < 4; i++) { put(o, cyl(0.3, 0.3, 0.07), sm(0xe8726e), -0.36 + i * 0.24, 0.15 + i * 0.03, 0, [0, 0, 0.18], [0.75, 1, 1.05]); put(o, cyl(0.3, 0.3, 0.06), sm(0xffe3dc), -0.42 + i * 0.24, 0.14 + i * 0.03, 0, [0, 0, 0.18], [0.75, 1, 1.1]); } };
  const oil = (g, ...p) => { const o = sub(g, ...p); put(o, cyl(0.2, 0.22, 0.75), sm(0xf4c63d), 0, 0.38, 0); put(o, cyl(0.08, 0.2, 0.2), sm(0xf4c63d), 0, 0.85, 0); put(o, cyl(0.09, 0.09, 0.12), sm(0x3f8a4f), 0, 1.0, 0); put(o, cyl(0.225, 0.225, 0.3), sm(0xfff6dc), 0, 0.4, 0); };
  let g = PROPS.bag = new T.Group();
  put(g, new T.BoxGeometry(1.25, 1.15, 0.75), sm(0xc99a63), 0, 0.58, 0, [0, 0.12, 0]); put(g, new T.BoxGeometry(1.15, 0.02, 0.65), sm(0x7d5a35), 0, 1.16, 0, [0, 0.12, 0]);
  put(g, new T.CapsuleGeometry(0.15, 0.8, 8, 16), sm(0xe2ad63), -0.35, 1.35, 0.05, [0, 0, 0.25]); oil(g, 0.36, 0.75, 0, 0, 0.95);
  carrot(g, 0.02, 1.35, 0.1, [0, 0, -0.1]); milk(g, -1.05, 0, 0.25, 0.25); cabbage(g, 1.05, 0, 0.3); eggs(g, 0.1, 0, 0.95, 0.06, 0.8);
  g = PROPS.veg = new T.Group();
  meat(g, -0.75, 0, 0.35, 0.18, 1.1); cabbage(g, 0.5, 0, -0.1, 0.4, 1.15); carrot(g, 1.0, 0.17, 0.75, [0, 0.35, 1.5]); carrot(g, 0.75, 0.17, 1.05, [0, 0.2, 1.62]); onion(g, 1.25, 0, 0.1); onion(g, -0.2, 0, -0.2);
  g = PROPS.milk = new T.Group();
  milk(g, -0.85, 0, 0, 0.3, 1.25); eggs(g, 0.35, 0, 0.55, -0.1, 1.05); oil(g, 0.95, 0, -0.25, 0, 1.15);
  g = PROPS.bills = new T.Group();
  { const b = sub(g, -1.05, 0, 0, 0, 1.15); put(b, ball(0.4), new T.MeshLambertMaterial({ color: 0xffe27a, emissive: 0xffc637, emissiveIntensity: 0.55 }), 0, 0.98, 0); put(b, cyl(0.24, 0.17, 0.26), new T.MeshLambertMaterial({ color: 0xffe27a, emissive: 0xffc637, emissiveIntensity: 0.4 }), 0, 0.56, 0); for (let i = 0; i < 3; i++) put(b, cyl(0.17, 0.17, 0.09), sm(i % 2 ? 0x8b98a5 : 0xb9c3cc), 0, 0.38 - i * 0.11, 0); put(b, cyl(0.3, 0.34, 0.1), sm(0x3b4c60), 0, 0.05, 0); }
  { const b = sub(g, 0, 0, 0.2, 0, 1.1); put(b, new T.BoxGeometry(1.0, 0.28, 0.8), sm(0x44566b), 0, 0.14, 0); put(b, cyl(0.28, 0.3, 0.12), sm(0x24303d), 0, 0.34, 0); g.flames = []; for (let i = 0; i < 9; i++) { const a = i * 0.698; g.flames.push(put(b, new T.ConeGeometry(0.085, 0.42, 12), new T.MeshBasicMaterial({ color: i % 2 ? 0x4aa8ff : 0x7cc7ff }), 0.23 * Math.cos(a), 0.58, 0.23 * Math.sin(a))); } }
  { const b = sub(g, 1.1, 0, 0, 0, 1.1), st = sm(0xaebac5); put(b, cyl(0.1, 0.1, 1.15), st, 0.15, 0.58, 0); put(b, cyl(0.1, 0.1, 0.55), st, -0.08, 1.12, 0, [0, 0, Math.PI / 2]); put(b, cyl(0.1, 0.1, 0.22), st, -0.33, 1.03, 0); put(b, new T.BoxGeometry(0.42, 0.08, 0.1), sm(0x3c8fd0), 0.12, 1.32, 0); g.drops = [0, 1, 2].map(() => put(b, ball(0.09), sm(0x4db4f0), -0.33, 0.6, 0, [0, 0, 0], [1, 1.35, 1])); }
  g = PROPS.home = new T.Group();
  put(g, new T.BoxGeometry(1.5, 1.05, 1.0), sm(0xfff3dd), 0, 0.53, 0); { const s = new T.Shape(); s.moveTo(-0.95, 0); s.lineTo(0.95, 0); s.lineTo(0, 0.75); s.closePath(); put(g, new T.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false }), sm(0x037a50), 0, 1.03, -0.6); }
  put(g, new T.BoxGeometry(0.34, 0.66, 0.04), sm(0x8a5a3a), 0, 0.33, 0.51); [-0.47, 0.47].forEach((x) => put(g, new T.BoxGeometry(0.32, 0.32, 0.04), new T.MeshLambertMaterial({ color: 0xffd97a, emissive: 0xffb93c, emissiveIntensity: 0.6 }), x, 0.62, 0.51));
  { const k = sub(g, 1.25, 0.5, 0.35), y = sm(0xffc93c); put(k, new T.TorusGeometry(0.2, 0.065, 12, 28), y, 0, 0.32, 0); put(k, cyl(0.055, 0.055, 0.62), y, 0, -0.18, 0); [-0.3, -0.42].forEach((h) => put(k, new T.BoxGeometry(0.17, 0.07, 0.07), y, 0.1, h, 0)); g.key = k; }
  // a globe with a paper plane flying around it: money going home
  g = PROPS.globe = new T.Group();
  { const b = sub(g, 0, 1.05, 0); put(b, ball(0.82), sm(0x4aa8e0), 0, 0, 0); g.ball = b;
    for (let i = 0; i < 16; i++) { const la = (hash(i + 3) - 0.45) * 2, lo = i * 0.9 + hash(i) * 0.8, k = 0.8; put(b, ball(0.2 + hash(i + 7) * 0.13), sm(i % 3 ? 0x63b567 : 0x7cc777), k * Math.cos(la) * Math.sin(lo), k * Math.sin(la), k * Math.cos(la) * Math.cos(lo), [0, lo, 0], [1, 1, 0.22]); }
    put(g, cyl(0.42, 0.5, 0.12), sm(0x3b4c60), 0, 0.06, 0); put(g, cyl(0.09, 0.09, 0.3), sm(0x8b98a5), 0, 0.22, 0);
    const p = g.plane = new T.Group(), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.42, -0.3, 0.05, -0.3, -0.04, 0, -0.3, 0, 0, 0.42, 0.04, 0, -0.3, 0.3, 0.05, -0.3, 0, 0, 0.42, -0.04, 0, -0.3, 0, -0.15, -0.3, 0, 0, 0.42, 0, -0.15, -0.3, 0.04, 0, -0.3], 3)); geo.computeVertexNormals();
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide, flatShading: true })); m.castShadow = true; p.add(m); p.scale.setScalar(1.25); g.add(p); }
  // a factory with a saw-tooth roof, two chimneys with smoke and a gear
  g = PROPS.factory = new T.Group();
  { put(g, new T.BoxGeometry(2.3, 0.95, 1.1), sm(0xe9eef3), 0, 0.48, 0); const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0.76, 0); s.lineTo(0, 0.42); s.closePath();
    [0, 1, 2].forEach((i) => { put(g, new T.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: false }), sm(0x2f86b0), -1.15 + i * 0.767, 0.95, -0.55); put(g, new T.BoxGeometry(0.42, 0.34, 0.04), new T.MeshLambertMaterial({ color: 0xffd97a, emissive: 0xffb93c, emissiveIntensity: 0.5 }), -0.77 + i * 0.767, 0.55, 0.56); });
    [0.55, 0.95].forEach((x) => { put(g, cyl(0.1, 0.13, 1.1), sm(0xe8833a), x, 1.5, -0.25); put(g, cyl(0.115, 0.115, 0.12), sm(0xffffff), x, 1.9, -0.25); });
    g.smoke = [0, 1, 2, 3, 4, 5].map((i) => put(g, ball(0.16), sm(0xffffff), i % 2 ? 0.95 : 0.55, 2.1, -0.25));
    const w = g.gear = sub(g, -1.15, 0.42, 0.95); put(w, cyl(0.32, 0.32, 0.16), sm(0xffc93c), 0, 0, 0, [Math.PI / 2, 0, 0]); for (let i = 0; i < 8; i++) put(w, new T.BoxGeometry(0.15, 0.15, 0.16), sm(0xffc93c), 0.37 * Math.cos(i * 0.785), 0.37 * Math.sin(i * 0.785), 0, [0, 0, i * 0.785]); put(w, cyl(0.12, 0.12, 0.17), sm(0x3b4c60), 0, 0, 0.005, [Math.PI / 2, 0, 0]); }
  // a piggy bank with a coin that drops in
  g = PROPS.piggy = new T.Group();
  { const pk = sm(0xff9eb5), dk = sm(0xf07f9b), b = put(g, ball(0.78), pk, 0, 0.92, 0); b.scale.set(1.2, 0.95, 0.95);
    [[-0.5, 0.35], [0.5, 0.35], [-0.5, -0.35], [0.5, -0.35]].forEach(([x, z]) => put(g, cyl(0.15, 0.15, 0.4), dk, x, 0.2, z)); put(g, cyl(0.25, 0.27, 0.22), dk, -0.92, 0.95, 0.12, [0, 0, Math.PI / 2]);
    [-0.05, 0.18].forEach((z) => put(g, ball(0.045), sm(0x9c4560), -1.03, 0.97, z + 0.05)); [0.42].forEach((z) => { put(g, ball(0.075), sm(0x1d2740), -0.66, 1.2, z + 0.08); }); [0.36, -0.36].forEach((z) => put(g, new T.ConeGeometry(0.17, 0.34, 4), dk, -0.42, 1.66, z)); put(g, new T.TorusGeometry(0.13, 0.04, 8, 20), dk, 0.98, 1.05, 0);
    put(g, new T.BoxGeometry(0.5, 0.03, 0.09), sm(0x9c4560), 0.1, 1.655, 0); g.coin = put(g, cyl(0.24, 0.24, 0.06), sm(0xffc93c), 0.1, 2.2, 0, [Math.PI / 2, 0, Math.PI / 2 * 0]); }
  // a price tag that says "fee 0 yen"
  g = PROPS.zero = new T.Group();
  { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const q = cv.getContext('2d'); q.fillStyle = '#ffd84d'; q.fillRect(0, 0, 512, 320); q.fillStyle = '#0b2447'; q.textAlign = 'center'; q.font = '900 86px Nun, sans-serif'; q.fillText('FEE', 256, 100); q.font = '900 190px Nun, sans-serif'; q.fillText('¥0?', 256, 275);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; const b = sub(g, 0, 1.0, 0); put(b, new T.BoxGeometry(2.1, 1.35, 0.14), sm(0xffd84d), 0, 0, 0); const s = new T.Mesh(new T.PlaneGeometry(2.0, 1.25), new T.MeshLambertMaterial({ map: tx })); s.position.z = 0.075; b.add(s); put(b, cyl(0.06, 0.06, 0.75), sm(0x8b98a5), 0, -0.95, -0.05); g.tag = b; }
  for (const o of Object.values(PROPS)) { o.visible = false; scene.add(o); }
}
// a small tram runs behind them
const tram = new T.Group();
[-2.15, 2.15].forEach((x) => { tram.add(box(4.1, 1.35, 1.5, 0xf7f9fb, x, 1.0, 0), box(4.14, 0.3, 1.54, 0x037a50, x, 0.5, 0), box(3.7, 0.55, 1.53, 0x24405f, x, 1.2, 0)); });
tram.add(box(0.3, 1.1, 1.3, 0x5b6b7a, 0, 0.95, 0), box(8, 0.12, 1.2, 0xffffff, 0, 1.75, 0)); tram.position.z = -5.2; scene.add(tram);

// faces
const face = (g, y, z, s = 1) => {
  const eyes = [-0.36, 0.36].map((x) => { const e = new T.Group(), a = new T.Mesh(new T.SphereGeometry(0.15 * s, 20, 14), mat(0x12263f, { flatShading: false })), b = new T.Mesh(new T.SphereGeometry(0.05 * s, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff })); a.scale.set(1, 1.2, 0.5); b.position.set(0.05 * s, 0.07 * s, 0.07 * s); e.add(a, b); e.position.set(x * s, y, z); g.add(e); return e; });
  const mouth = new T.Mesh(new T.SphereGeometry(0.17 * s, 20, 14), mat(0xb3403a, { flatShading: false })); mouth.position.set(0, y - 0.34 * s, z); mouth.scale.set(1, 0.3, 0.3); g.add(mouth);
  [-0.68, 0.68].forEach((x) => { const c = new T.Mesh(new T.CircleGeometry(0.12 * s, 20), new T.MeshBasicMaterial({ color: 0xff9d8a, transparent: true, opacity: 0.75 })); c.position.set(x * s, y - 0.22 * s, z + 0.012); g.add(c); });
  return { eyes, mouth };
};
const MODELS = {
  country() {  // a country: a globe with a face and a small flag beside it (Senegal; add the others when needed)
    const g = new T.Group(), sm = (c) => mat(c, { flatShading: false }), R = 1.12, cy = 1.2;
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(new T.SphereGeometry(R, 36, 26), sm(0x5fb8ea), 0, cy, 0); add(new T.CylinderGeometry(0.62, 0.78, 0.16, 32), sm(0x3b4c60), 0, 0.08, 0); add(new T.CylinderGeometry(0.8, 0.86, 0.12, 32), sm(0xf4fcff), 0, 2.24, 0);
    [[-0.85, 0.5, 0.5, 0.3], [0.86, 0.55, 0.42, 0.3], [-0.55, -0.72, 0.62, 0.26], [0.62, -0.62, 0.64, 0.28], [0.05, 0.86, 0.66, 0.24], [-1.05, -0.2, 0.2, 0.26], [1.06, -0.12, 0.2, 0.24]].forEach(([x, y, z, s]) => { const l = Math.hypot(x, y, z), o = add(new T.SphereGeometry(s, 20, 14), sm(0x6cbf73), x / l * R * 0.98, cy + y / l * R * 0.98, z / l * R * 0.98); o.lookAt(o.position.x * 2, cy + (o.position.y - cy) * 2, o.position.z * 2); o.scale.set(1.15, 0.85, 0.2); });
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200; const q = cv.getContext('2d'); ['#00853f', '#fdef42', '#e31b23'].forEach((c, i) => { q.fillStyle = c; q.fillRect(i * 100, 0, 100, 200); });
    q.fillStyle = '#00853f'; q.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = (i % 2 ? 0.382 : 1) * 36; q.lineTo(150 + k * Math.cos(a), 104 + k * Math.sin(a)); } q.fill();
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; add(new T.CylinderGeometry(0.035, 0.035, 1.9, 12), sm(0x8b98a5), 1.2, 0.95, 0.75);
    const fl = new T.Mesh(new T.PlaneGeometry(0.84, 0.56), new T.MeshLambertMaterial({ map: tx, side: T.DoubleSide })); fl.position.set(1.62, 1.6, 0.75); g.add(fl);
    return { g, top: 2.3, f: face(g, 1.42, 1.1, 0.92) };
  },
  office() {  // a public office: columns, a clock, a roof
    const g = new T.Group(), wall = 0xfff3dc;
    g.add(box(2.5, 1.9, 1.5, wall, 0, 0.95, 0), box(2.8, 0.22, 1.8, 0xe8833a, 0, 2.0, 0), box(2.5, 0.18, 1.5, 0xf6a964, 0, 2.2, 0), box(2.8, 0.14, 1.9, 0xd9c6a4, 0, 0.07, 0.05));
    [-1.08, 1.08].forEach((x) => g.add(box(0.2, 1.75, 0.2, 0xffffff, x, 1.02, 0.82)));
    return { g, top: 2.29, f: face(g, 1.32, 0.77) };
  },
  laptop() {
    const g = new T.Group(), shell = 0x3c5878;
    g.add(box(2.7, 0.16, 1.7, 0xc5d3df, 0, 0.08, 0.55));
    for (let a = 0; a < 3; a++) for (let b = 0; b < 9; b++) g.add(box(0.2, 0.05, 0.2, 0x4b647f, -1.04 + b * 0.26, 0.18, 0.4 + a * 0.27));
    g.add(box(2.6, 2.05, 0.95, shell, 0, 1.18, -0.55), box(2.32, 1.72, 0.04, 0xd9f4ff, 0, 1.2, -0.06), box(2.66, 0.12, 1.0, 0x5fc9e8, 0, 2.23, -0.55));
    const f = face(g, 1.36, -0.02); return { g, top: 2.29, z: -0.55, f };
  },
  hospital() {  // a hospital: rows of windows, an entrance, an "H" sign (no cross: the red cross emblem is protected)
    const g = new T.Group(), wall = 0xffffff;
    g.add(box(2.6, 2.05, 1.5, wall, 0, 1.02, 0), box(2.75, 0.2, 1.65, 0xe8833a, 0, 2.12, 0), box(2.8, 0.14, 1.9, 0xd9c6a4, 0, 0.07, 0.05), box(2.62, 0.12, 1.52, 0xf6a964, 0, 0.42, 0));
    [-0.98, 0.98].forEach((x) => [0.78, 1.72].forEach((y) => g.add(box(0.36, 0.3, 0.06, 0x8fc4e6, x, y, 0.75))));
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const q = cv.getContext('2d');
    q.fillStyle = '#e8833a'; q.fillRect(0, 0, 128, 128); q.fillStyle = '#fff'; q.fillRect(30, 24, 20, 80); q.fillRect(78, 24, 20, 80); q.fillRect(44, 54, 40, 20);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
    const sg = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), new T.MeshLambertMaterial({ map: tx })); sg.position.set(0, 1.76, 0.762); g.add(sg);
    return { g, top: 2.22, f: face(g, 1.22, 0.77) };
  },
  card() {  // a plain health-insurance card with a chip (our own design, not the real card)
    const g = new T.Group();
    g.add(box(2.9, 1.95, 0.8, 0x5fc9e8, 0, 1.0, 0), box(2.66, 1.71, 0.06, 0xf4fcff, 0, 1.0, 0.4), box(2.66, 0.3, 0.05, 0x2f86b0, 0, 1.7, 0.425));
    g.add(box(0.4, 0.3, 0.05, 0xffc93c, -1.0, 0.42, 0.43));
    [0.5, 0.34].forEach((y, i) => g.add(box(0.9 - i * 0.25, 0.07, 0.04, 0xa9cbdc, 0.72 - i * 0.12, y, 0.43)));
    return { g, top: 1.98, f: face(g, 1.12, 0.44) };
  },
  tokyo() {  // a big city: three office towers full of windows
    const g = new T.Group();
    const tower = (w, h, d, c, x, z, rows, cols) => { g.add(box(w, h, d, c, x, h / 2, z)); for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) { const y = h - 0.22 - a * 0.3; g.add(box(w / cols * 0.55, 0.16, 0.05, (a * 3 + b * 5) % 4 ? 0xffe9a8 : 0x6f8bb0, x + (b - (cols - 1) / 2) * w / cols * 0.92, y, z + d / 2)); } };
    tower(0.72, 1.5, 1.1, 0x8797b0, -1.16, -0.15, 4, 2); tower(0.72, 1.75, 1.1, 0x9aa8bd, 1.16, -0.15, 5, 2);
    g.add(box(1.72, 2.2, 1.4, 0xf0f3f8, 0, 1.1, 0), box(1.84, 0.14, 1.5, 0xe8833a, 0, 2.22, 0));
    for (let b = 0; b < 5; b++) g.add(box(0.2, 0.18, 0.05, b % 2 ? 0xffe9a8 : 0x7fb4dc, -0.6 + b * 0.3, 1.95, 0.71), box(0.2, 0.18, 0.05, b % 2 ? 0x7fb4dc : 0xffe9a8, -0.6 + b * 0.3, 0.32, 0.71));
    return { g, top: 2.29, f: face(g, 1.32, 0.72, 0.86) };
  },
  toyama() {  // a mountain with a snow cap, flat on top so that things can be piled on it
    const g = new T.Group(), part = (a, b, h, y, c) => { const m = new T.Mesh(new T.CylinderGeometry(a, b, h, 8), mat(c)); m.position.y = y; m.rotation.y = Math.PI / 8; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    part(1.12, 1.62, 1.5, 0.75, 0x5a9ac4); part(0.94, 1.14, 0.72, 1.86, 0xffffff);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, m = new T.Mesh(new T.ConeGeometry(0.4, 0.62, 4), mat(0xffffff)); m.rotation.x = Math.PI; m.position.set(Math.sin(a) * 1.0, 1.36, Math.cos(a) * 1.0); m.castShadow = true; g.add(m); }
    [-1.3, 1.36].forEach((x, i) => { const t = new T.Mesh(new T.ConeGeometry(0.28, 0.75, 7), mat(0x3f8a68)); t.position.set(x, 0.38, 0.95 - i * 0.1); t.castShadow = true; g.add(t); });
    return { g, top: 2.22, f: face(g, 0.92, 1.36) };
  },
};
const who = D.sides.map((s, i) => { const m = MODELS[s.model](); const w = new T.Group(); w.add(m.g); w.position.set(i ? X : -X, 0.16, 0); w.rotation.y = i ? -0.16 : 0.16; scene.add(w); return { ...m, w }; });

// notes: our own pattern on a canvas
const c2 = document.createElement('canvas'); c2.width = 256; c2.height = 128; const k = c2.getContext('2d');
k.fillStyle = '#dff0d2'; k.fillRect(0, 0, 256, 128); k.strokeStyle = '#3f8a5b'; k.lineWidth = 8; k.strokeRect(12, 12, 232, 104); k.fillStyle = '#3f8a5b'; k.beginPath(); k.arc(128, 64, 34, 0, 7); k.fill(); k.fillStyle = '#fffdf0'; k.font = '900 48px Nun'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('¥', 128, 67);
const tex = new T.CanvasTexture(c2); tex.colorSpace = T.SRGBColorSpace;
const top = new T.MeshLambertMaterial({ map: tex }), side = mat(0xf0efd0), side2 = mat(0xd3dfb9);
const NG = new T.BoxGeometry(1.75, NOTE_H * 0.86, 0.85);
// other piles: tatami mats (green, dark edge) and layers of snow
const c3 = document.createElement('canvas'); c3.width = 256; c3.height = 128; const k3 = c3.getContext('2d');
k3.fillStyle = '#b9cf86'; k3.fillRect(0, 0, 256, 128); k3.strokeStyle = 'rgba(90,115,50,.35)'; k3.lineWidth = 2; for (let y = 4; y < 128; y += 7) { k3.beginPath(); k3.moveTo(0, y); k3.lineTo(256, y); k3.stroke(); } k3.fillStyle = '#2f5d46'; k3.fillRect(0, 0, 256, 13); k3.fillRect(0, 115, 256, 13);
const tex3 = new T.CanvasTexture(c3); tex3.colorSpace = T.SRGBColorSpace;
const mt = new T.MeshLambertMaterial({ map: tex3 }), ms = mat(0xa9c274), me = mat(0x93b05c), sn = mat(0xffffff, { flatShading: false }), sb = mat(0xdbe9f6);
const PILES = { note: [NG, [side, side, top, top, side, side]], mat: [new T.BoxGeometry(1.75, NOTE_H * 0.8, 0.9), [ms, ms, mt, mt, me, me]], snow: [new T.CylinderGeometry(0.9, 0.94, NOTE_H * 0.9, 24), [sb, sn, sn]] };
// clocks (discs, with a big alarm clock on top) and small cars: a pile can have several parts, and pieces higher than a note (PH)
const PH = { clock: 3.6, car: 14.5, person: 7 };
PILES.clock = [new T.CylinderGeometry(0.72, 0.72, NOTE_H * 3.2, 32), [mat(0xf26b4e, { flatShading: false }), mat(0xfffdf5), mat(0xfffdf5)]];
PILES.person = [new T.CapsuleGeometry(0.17, 0.02, 8, 18).scale(1.25, 0.55, 1).translate(0, -0.03, 0), mat(0xffad5c, { flatShading: false }), [[new T.SphereGeometry(0.105, 16, 12).translate(0, 0.1, 0.03), mat(0xffe0bd, { flatShading: false })]]];
const CS = 0.72;  // size of a car
const carShape = new T.Shape([[-0.78, 0.1], [0.78, 0.1], [0.8, 0.3], [0.5, 0.36], [0.3, 0.6], [-0.42, 0.6], [-0.58, 0.36], [-0.8, 0.32]].map(([x, y]) => new T.Vector2(x, y)));
const winShape = new T.Shape([[-0.46, 0.37], [0.38, 0.37], [0.24, 0.55], [-0.37, 0.55]].map(([x, y]) => new T.Vector2(x, y)));
const ext = (sh, d) => { const g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, -0.31, -d / 2); g.scale(CS, CS, CS); return g; };
const wheels = (x) => { const g = new T.CylinderGeometry(0.13, 0.13, 0.76, 16); g.rotateX(Math.PI / 2); g.translate(x, -0.2, 0); g.scale(CS, CS, CS); return g; };
PILES.car = [ext(carShape, 0.7), mat(0xef5b4c), [[ext(winShape, 0.73), mat(0xd8f1ff)], [wheels(-0.46), mat(0x23324a)], [wheels(0.46), mat(0x23324a)]]];
const alarm = () => {
  const g = new T.Group(), face = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.26, 40), [mat(0xf26b4e, { flatShading: false }), mat(0xfffdf5, { flatShading: false }), mat(0xf26b4e)]); face.rotation.x = Math.PI / 2; face.position.y = 0.62; face.castShadow = true; g.add(face);
  [-1, 1].forEach((d) => { const b = new T.Mesh(new T.SphereGeometry(0.17, 18, 12), mat(0xffc93c, { flatShading: false })); b.position.set(d * 0.34, 1.1, 0); b.castShadow = true; const f = box(0.09, 0.26, 0.12, 0x23324a, d * 0.3, 0.13, 0); f.rotation.z = d * 0.4; g.add(b, f); });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.add(box(0.035, 0.035, 0.02, 0x23324a, Math.sin(a) * 0.41, 0.62 + Math.cos(a) * 0.41, 0.14)); }
  const hand = (l, w) => { const h = new T.Group(), m = box(w, l, 0.03, 0x0b2447, 0, l / 2 - 0.03, 0); h.add(m); h.position.set(0, 0.62, 0.16); g.add(h); return h; };
  const o = { g, min: hand(0.38, 0.045), hr: hand(0.25, 0.065) }; g.visible = false; g.scale.setScalar(0.68); scene.add(g); return o;
};
const MAXN = 400, stacks = who.map((o) => { const ms = {}; for (const [k, [ge, ma, more]] of Object.entries(PILES)) { if (!D.moves.some((x) => (x.pile || 'note') === k)) continue; const m = new T.InstancedMesh(ge, ma, MAXN); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); ms[k] = m;
    m.more = (more || []).map(([g2, m2]) => { const x = new T.InstancedMesh(g2, m2, MAXN); x.instanceMatrix = m.instanceMatrix; x.frustumCulled = false; x.castShadow = true; scene.add(x); return x; }); }
  const coin = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.09, 28), mat(0xffc93c, { flatShading: false })); coin.castShadow = true; scene.add(coin); return { ms, coin, alarm: ms.clock ? alarm() : null }; });
const Q = new T.Quaternion(), Eu = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(), M = new T.Matrix4();

// every note's life: it lands at a time and may fly away at a later one. Filled from D.moves: [{t, side, from, to, dur}]
const life = who.map(() => []), coins = who.map(() => []);
D.moves.forEach((m) => {
  const a = Math.floor(m.from / D.note), b = Math.floor(m.to / D.note), L = life[m.side];
  if (b < a) for (let i = b; i < a; i++) { const n = L.filter((x) => x.i === i).at(-1); if (n) n.off = m.t + (a - i) * 0.35 / (a - b); }
  for (let i = a; i < b; i++) L.push({ i, on: m.t + 0.12 + (i - a) / Math.max(1, b - a) * m.dur, off: 1e9, pile: m.pile || 'note' });
  if (coins[m.side].length) coins[m.side].at(-1).off = m.t;
  if (m.to % D.note) coins[m.side].push({ on: m.t + m.dur + 0.18, off: 1e9, n: b });
});
const height = (s, t) => { let n = 0; for (const x of life[s]) if (t >= x.on && t < x.off) n = Math.max(n, x.i + 1); return n; };
const NONE = new T.Matrix4().makeScale(0, 0, 0);

function draw(t) {
  t = Math.min(t, D.dur - 0.001);
  let i = D.shots.findIndex((s) => t < s.t + s.d); if (i < 0) i = D.shots.length - 1;
  const s = D.shots[i], u = (t - s.t) / s.d, q = ease(u);
  // camera: a slow push inside each shot, a cut between shots
  const V = { wide: [[0, 3.6, 21.5], [0, 3.4, 20.3], [0, 1.0, 0]], tall: [[-0.9, 3.9, 21.6], [0.9, 3.7, 21.2], [0, 1.15, 0]], near: [[0.7, 3.3, 18.0], [-0.4, 3.2, 17.3], [0, 0.78, 0]],
    s0: [[-1.0, 2.7, 13.0], [-1.5, 2.6, 12.2], [-X, 1.15, 0]], s1: [[1.0, 2.7, 13.0], [1.5, 2.6, 12.2], [X, 1.15, 0]] }[s.cam];
  cam.position.lerpVectors(new T.Vector3(...V[0]), new T.Vector3(...V[1]), q); cam.lookAt(...V[2]);
  const warm = s.sky === 'dusk' ? 1 : 0;
  sun.color.set(warm ? 0xffc08a : 0xfff1d6); hemi.color.set(warm ? 0xffe3cf : 0xffffff); hemi.groundColor.set(warm ? 0xc9b0be : 0xc3d3e2);
  scene.fog = scene.fog || new T.Fog(0xffffff, 26, 78); scene.fog.color.set(warm ? 0xffc79a : 0xcfe6f7);
  tram.position.x = -46 + ((t * 4.2 + 20) % 92);
  BANKS.forEach((m) => { m.visible = !s.props || m.position.z < 3.5; });
  for (const [k, g] of Object.entries(PROPS)) {
    if (!(g.visible = s.props === k)) continue;
    const x = t - s.t, side = s.cam === 's0' ? -1 : s.cam === 's1' ? 1 : 0, first = !i || D.shots[i - 1].props !== k, up = first && i ? out(x / 0.45) : 1;
    g.position.set(side ? side * 1.72 : s.cam === 'tall' ? 0.1 : 0.02, (1 - up) * 1.2, side ? 6 : s.cam === 'tall' ? 13 : 10.3); g.scale.setScalar((side ? (k === 'home' ? 0.56 : 0.7) : 0.62) * (0.6 + 0.4 * up)); g.rotation.y = 0.16 * Math.sin(t * 0.9);
    if (g.flames) g.flames.forEach((f, j) => { f.scale.y = 1 + 0.25 * Math.sin(t * 13 + j * 2.1); });
    if (g.drops) g.drops.forEach((f, j) => { const p = (t * 1.1 + j / 3) % 1; f.position.y = 0.86 - 0.8 * p * p; });
    if (g.ball) { g.ball.rotation.y = -t * 0.5; const a = t * 1.7; g.plane.position.set(1.18 * Math.sin(a), 1.1 + 0.32 * Math.sin(a * 0.5 + 1), 1.18 * Math.cos(a)); g.plane.rotation.set(0, a + Math.PI / 2, -0.35, 'YXZ'); }
    if (g.coin) { const p = (t * 0.7) % 1; g.coin.position.y = 2.6 - 1.05 * p * p; g.coin.visible = p < 0.95; }
    if (g.gear) { g.gear.rotation.z = t * 1.4; g.smoke.forEach((o, j) => { const p = (t * 0.35 + j / 6) % 1; o.position.y = 2.0 + p * 1.1; o.position.x = (j % 2 ? 0.95 : 0.55) + p * 0.35; o.scale.setScalar(0.5 + p * 1.1 - Math.max(0, p - 0.8) * 7); }); }
    if (g.tag) g.tag.rotation.z = 0.05 * Math.sin(t * 3);
    if (g.key) g.key.rotation.y = 0.5 * Math.sin(t * 2.2);
  }
  who.forEach((o, n) => {
    const vo = D.voices.find((q) => q.side === n && t >= q.t && t < q.t + q.mouth.length / 30), open = vo ? vo.mouth[Math.floor((t - vo.t) * 30)] || 0 : 0,
      talk = D.voices.length ? open > 0.12 : s.talk === n && t < s.t + s.d - 0.35, win = s.win === n, lose = s.win === 1 - n, x = t - s.t;
    let y = 0, sq = 1 + 0.012 * Math.sin(t * 3.1 + n);
    if (win) { y = Math.abs(Math.sin(Math.min(x, 1.25) / 0.625 * Math.PI)) * 0.5 * Math.exp(-x * 0.7); sq += 0.05 * Math.sin(x * 10) * Math.exp(-x * 2); }
    if (lose) sq -= 0.07 * out(x / 0.4);
    if (talk) sq += vo ? 0.035 * open : 0.025 * Math.sin(x * 17);
    const hit = life[n].filter((l) => t > l.on && t < l.on + 0.12).length; sq -= Math.min(0.035, hit * 0.012);
    o.g.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6); o.g.position.y = y;
    const blink = ((t + n * 1.3) % 2.7) < 0.12 ? 0.12 : 1;
    o.f.eyes.forEach((e, j) => { e.scale.set(1, lose ? 0.45 : blink, 1); e.rotation.z = lose ? (j ? -0.35 : 0.35) : 0; });
    o.f.mouth.scale.set(lose ? 0.7 : 1, talk ? (vo ? 0.3 + 0.75 * open : 0.35 + 0.55 * Math.abs(Math.sin(x * 11))) : win ? 0.75 : lose ? 0.18 : 0.28, 0.3);
    const st = stacks[n]; for (const m of Object.values(st.ms)) for (let j = 0; j < MAXN; j++) m.setMatrixAt(j, NONE);
    const base = 0.16 + o.top * sq + y, tz = o.z || 0, ry = o.w.rotation.y, bx = o.w.position.x + Math.sin(ry) * tz;
    const sway = 0.02 * Math.sin(t * 2.3 + n * 2);
    life[n].forEach((l, j) => {
      if (j >= MAXN) return; const im = st.ms[l.pile];
      const ph = PH[l.pile] || 1, yy = base + (l.i + 0.5) * NOTE_H * ph, jx = (hash(l.i * 3 + n) - 0.5) * 0.09 + sway * l.i * 0.03, jz = (hash(l.i * 5 + n) - 0.5) * 0.07, jr = (hash(l.i * 7 + n) - 0.5) * 0.12;
      const f = t - (l.on - 0.55);
      if (f < 0 || t > l.off + 1.1) return;
      if (t > l.off) { const z = t - l.off, d = n ? 1 : -1; P.set(bx + jx + d * z * (3 + hash(l.i) * 4), yy + z * 3.4 - z * z * 1.5 + hash(l.i + 9), tz + (hash(l.i + 4) - 0.2) * 4 * z); Eu.set(z * 7 * (hash(l.i + 1) - 0.5), z * 6, z * 8 * (hash(l.i + 2) - 0.5)); }
      else { const g = 1 - Math.min(1, f / 0.55), fall = g * (1.6 + g * 5.2); P.set(bx + jx + g * (hash(l.i + 20) - 0.5) * 2.6, yy + fall, tz + jz + g * (hash(l.i + 30) - 0.5) * 1.6); Eu.set(g * 5 * (hash(l.i + 1) - 0.5), ry + jr + g * 5, g * 6 * (hash(l.i + 2) - 0.5)); }
      M.compose(P, Q.setFromEuler(Eu), S.set(1, 1, 1)); im.setMatrixAt(j, M);
    });
    for (const m of Object.values(st.ms)) m.instanceMatrix.needsUpdate = true;
    const c = coins[n].find((l) => t >= l.on - 0.4 && t < l.off);
    st.coin.visible = !!c;
    if (c) { const g = 1 - Math.min(1, (t - c.on + 0.4) / 0.4); st.coin.position.set(bx, base + c.n * NOTE_H + 0.05 + g * g * 5, tz + 0.1); st.coin.rotation.set(g * 9, 0, 0); }
    if (st.alarm) {  // stands on the last clock; its hands turn while the hours are counted
      const L = life[n].filter((l) => l.pile === 'clock' && t >= l.on && t < l.off), nn = L.length, last = nn ? Math.max(...L.map((l) => l.on)) : 0, g = st.alarm;
      g.g.visible = nn > 0; if (nn) { g.g.position.set(bx, base + nn * NOTE_H * PH.clock, tz); g.g.rotation.set(0, ry * 0.5, 0.05 * Math.sin(t * 40) * Math.max(0, 1 - (t - last) / 0.5)); const a = -(t * 5 + nn * 0.7); g.min.rotation.z = a; g.hr.rotation.z = a / 12 - 1; }
    }
    // the labels follow the feet
    const e = document.getElementById(`foot${n}`);
    P.set(o.w.position.x, 0, 1.1).project(cam);
    if (e && s.labels) e.style.transform = `translate(${Math.round(Math.min(775, Math.max(305, (P.x + 1) * W / 2)))}px,0)`;
  });
  r.render(scene, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time));
window.LWT_DRAW = draw;
r.compile(scene, cam); draw(0);
})();
