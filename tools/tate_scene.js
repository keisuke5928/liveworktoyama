// The world of the "map" reels with "world": "tateyama" (three.js, drawn from the video's time only): the Tateyama mountains, cut open along
// 36.5735 N (Murodo - Oyama - Kurobe). Heights and pictures are real (tools/tate_data.py), stretched x2. Everything inside the cut and the old
// volcano are guesses: the video must say so. 1 unit = 1 km.
// A shot's "x": {open:[0..1, 0..1] cut closed -> open, old:[a, b] the old volcano grows, wash:[a, b] it is worn away, rise:[a, b] the granite comes up}
// fx: bus, steam, lava, rivers, width (the caldera rim and 6.5 km), depth (a km scale), glacier;  dive:[m] = the camera goes down to that height and comes up with "rise"
(() => {
const T = window.THREE, D = window.LWT_DATA, G = window.LWT_MAP.land, W = 1080, H = 1920, EX = 2, LON = 137.6177, LAT = 36.5735, rad = Math.PI / 180;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, mix = (a, b, f) => a + (b - a) * f;
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const my = (a) => Math.asinh(Math.tan(a * rad)) / rad, KX = 111.32 * Math.cos(LAT * rad), KZ = 110.95;
const X = (lon) => (lon - LON) * KX, Z = (lat) => -(lat - LAT) * KZ, Y = (m) => m / 1000 * EX;
const r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, W / H, 0.1, 300); cam.setViewOffset(W, H, 0, 40, W, H);
scene.add(new T.HemisphereLight(0xdfeaff, 0x8a7f86, 1.45), cam);
const sun = new T.DirectionalLight(0xffdcae, 3.1); sun.position.set(-8, 5.5, 5); scene.add(sun);
scene.fog = new T.Fog(0xf0bd94, 30, 60);

{ const b = atob(G.data), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); G.h = new Int16Array(a.buffer); }
const [w, s, e, n] = G.box;
const hAt = (lon, lat) => {
  const x = Math.min(G.cols - 1.001, Math.max(0, (lon - w) / (e - w) * G.cols - 0.5)), y = Math.min(G.rows - 1.001, Math.max(0, (my(n) - my(lat)) / (my(n) - my(s)) * G.rows - 0.5));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, q = (a, b) => G.h[b * G.cols + a];
  return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
};
const tex = new T.Texture(document.getElementById('tx-land')); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; let ready = 0;
const load = () => { if (!ready && tex.image.complete && tex.image.naturalWidth) { tex.needsUpdate = true; ready = 1; } };
const half = (a, b, nz) => {  // the land between two latitudes; normals come from the heights so the two halves match at the cut
  const nx = 600, v = [], uv = [], no = [], id = [], q = new T.Vector3(), dx = (e - w) / G.cols, dy = (n - s) / G.rows;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const lo = w + (e - w) * i / nx, la = a + (b - a) * j / nz; v.push(X(lo), Y(hAt(lo, la)), Z(la)); uv.push((lo - w) / (e - w), (my(la) - my(s)) / (my(n) - my(s)));
    q.set(Y(hAt(lo - dx, la) - hAt(lo + dx, la)) / (2 * dx * KX), 1, Y(hAt(lo, la + dy) - hAt(lo, la - dy)) / (2 * dy * KZ)).normalize(); no.push(q.x, q.y, q.z);
    if (i && j) { const z = j * (nx + 1) + i; id.push(z, z - nx - 1, z - nx - 2, z, z - nx - 2, z - 1); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(no, 3)); g.setIndex(id); return g;
};
const landMat = new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide });
const back = new T.Mesh(half(n, LAT, 230), landMat), front = new T.Group(); scene.add(back, front);
front.add(new T.Mesh(half(LAT, s, 370), landMat));

// the cut face
const canvasTex = (cw, ch, f, rep) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; f(c.getContext('2d'), cw, ch); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); } return t; };
const granite = (base, dots) => canvasTex(1024, 1024, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) { x.globalAlpha = 0.16 + hash(i) * 0.4; x.fillStyle = dots[Math.floor(hash(i + 3) * dots.length)]; const a = hash(i + 1) * 1024, b = hash(i + 2) * 1024, k = 2 + hash(i + 4) * 7; x.beginPath(); x.moveTo(a, b - k); x.lineTo(a + k, b + k * 0.3); x.lineTo(a - k * 0.4, b + k); x.fill(); }
  x.globalAlpha = 0.2; x.strokeStyle = dots[0]; x.lineWidth = 3; for (let i = 0; i < 16; i++) { x.beginPath(); let a = hash(i + 50) * 1024, b = hash(i + 70) * 1024; x.moveTo(a, b); for (let k = 0; k < 5; k++) { a += (hash(i * 7 + k) - 0.5) * 160; b += 50; x.lineTo(a, b); } x.stroke(); }
  x.globalAlpha = 1;
}, 1 / 5);
const strata = (cols) => canvasTex(1024, 1024, (x) => { let y = -40, i = 0; while (y < 1100) { x.fillStyle = cols[i % cols.length]; x.beginPath(); for (let q = 0; q <= 1024; q += 16) x.lineTo(q, y + 12 * Math.sin(q / 1024 * Math.PI * 4 + i * 0.5) + 6 * Math.sin(q / 1024 * Math.PI * 10 + i)); x.lineTo(1024, 1100); x.lineTo(0, 1100); x.fill(); y += 30 + hash(i) * 34; i++; } }, 1 / 3);
const face = new T.Group(); scene.add(face);
const L0 = 137.37, L1 = 137.81, NN = 700, prof = Array.from({ length: NN + 1 }, (_, i) => { const lo = L0 + (L1 - L0) * i / NN; return [lo, hAt(lo, LAT)]; });
const strip = (pts, mat, z) => { const v = [], uv = [], id = []; pts.forEach(([lo, a, b], k) => { const x = X(lo); v.push(x, Y(a), z, x, Y(b), z); uv.push(x, Y(a), x, Y(b)); if (k) { const q = k * 2; id.push(q - 2, q - 1, q, q, q - 1, q + 1); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); const m = new T.Mesh(g, mat); face.add(m); return m; };
const flat = (o) => new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, ...o });
strip(prof.map(([l, h]) => [l, h, -26000]), flat({ map: granite('#8b97ab', ['#5f6b82', '#c6cfdd', '#74819a', '#e3e8ef']) }), 0);
{ const c = canvasTex(4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(18,26,56,0)'); g.addColorStop(0.42, 'rgba(18,26,56,.72)'); g.addColorStop(1, 'rgba(18,26,56,.85)'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); }), m = new T.Mesh(new T.PlaneGeometry(44, 52), flat({ map: c, transparent: true })); m.position.set(0, -26, 0.006); face.add(m); }
const V0 = 137.488, V1 = 137.611, floor = (l) => { const f = (l - V0) / (V1 - V0); return 700 + 1720 * Math.pow(f, 1.8) + 45 * Math.sin(l * 260); };  // the old valley under the volcano (guess)
const vol = prof.filter(([l, h]) => l > V0 && l < V1).map(([l, h]) => { const b = Math.min(h, floor(l)); return [l, h, b, Math.min(h, b + (h - b) * 0.5 + 30 * Math.sin(l * 400))]; });
strip(vol.map(([l, h, b, m]) => [l, Math.max(m, b), b]), flat({ map: strata(['#c9402f', '#b93526', '#d9523d', '#a92f22']) }), 0.01);
strip(vol.map(([l, h, b, m]) => [l, h, Math.max(m, b)]), flat({ map: strata(['#f2b62c', '#e6a51d', '#ffc94a', '#d99715']) }), 0.01);
const edge = (pts, c = 0xffffff, t = 0.045, z = 0.02) => strip(pts.map(([l, h]) => [l, h + t * 500 / EX * 2, h - t * 500 / EX * 2]), flat({ color: c }), z);
edge(prof.map(([l, h]) => [l, h - 18])); edge(vol.filter((p) => p[1] - p[2] > 25).map((p) => [p[0], p[2]]), 0xffffff, 0.03); 
{ const g = new T.Shape(); const c = X(137.583), top = Y(floor(137.583)); g.moveTo(c - 0.16, top); g.lineTo(c + 0.16, top); g.bezierCurveTo(c + 0.1, top - 5, c + 0.45, top - 9, c + 0.3, -50); g.lineTo(c - 0.5, -50); g.bezierCurveTo(c - 0.1, top - 9, c - 0.3, top - 5, c - 0.16, top); face.add(new T.Mesh(new T.ShapeGeometry(g, 30), flat({ color: 0xd9523d }))); face.children.at(-1).position.z = 0.008; }
// the young granite of Kurobe
const K0 = 137.668, K1 = 137.742, teal = granite('#35c9b2', ['#1d9a88', '#a8f4e6', '#27b29e', '#e9fffa']);
const kp = prof.filter(([l]) => l >= K0 && l <= K1), ks = new T.Shape(); kp.forEach(([l, h], i) => ks[i ? 'lineTo' : 'moveTo'](X(l), Y(h)));
ks.bezierCurveTo(X(K1) + 0.6, -3, X(K1) + 1.4, -9, X(K1) + 1.2, -50); ks.lineTo(X(K0) - 1.3, -50); ks.bezierCurveTo(X(K0) - 1.4, -9, X(K0) - 0.3, -3, X(kp[0][0]), Y(kp[0][1]));
const young = new T.Mesh(new T.ShapeGeometry(ks, 40), flat({ map: teal, transparent: true })); young.position.z = 0.012; face.add(young);
const youngEdge = edge(kp, 0xffffff, 0.045, 0.03), KC = X(137.703);
const blob = (() => { const g = new T.Shape(), N = 60; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, q = 1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 2.9 * q, Math.sin(a) * 1.9 * q); } return g; })();
const lump = new T.Group(); { const o = new T.Mesh(new T.ShapeGeometry(blob), flat({ color: 0xffffff })), i = new T.Mesh(o.geometry, flat({ map: teal })); o.scale.setScalar(1.045); i.position.z = 0.01; lump.add(o, i); lump.position.z = 0.03; face.add(lump); }

// the old volcano (a guess): it stood near today's Tateyama Caldera, in the front half
const VC = [X(137.563), Z(36.546)], VR = 7.5, VTOP = 2850;
const wall = canvasTex(1024, 1024, (x) => { const g = x.createRadialGradient(512, 512, 10, 512, 512, 512); g.addColorStop(0, '#a63a1e'); g.addColorStop(0.16, '#8a4a25'); g.addColorStop(0.5, '#b98232'); g.addColorStop(1, '#8a6a34'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 900; i++) { const a = hash(i) * 7, b = 30 + hash(i + 1) * 440, l = 20 + hash(i + 2) * 110; x.globalAlpha = 0.28; x.strokeStyle = hash(i + 3) > 0.5 ? '#5b3418' : '#f0c060'; x.lineWidth = 2 + hash(i + 4) * 5; x.beginPath(); x.moveTo(512 + Math.cos(a) * b, 512 + Math.sin(a) * b); x.lineTo(512 + Math.cos(a + 0.05) * (b + l), 512 + Math.sin(a + 0.05) * (b + l)); x.stroke(); } });
const lavaMap = canvasTex(1024, 1024, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.lineCap = 'round'; for (const [a0, len] of [[1.25, 330], [1.9, 250], [2.7, 300], [0.5, 240], [4.3, 260]]) for (const [lw, c] of [[20, '#7a1c00'], [11, '#ff5a10'], [5, '#ffe08a']]) { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); for (let d = 0; d <= len; d += 10) x.lineTo(512 + Math.cos(a0 + 0.09 * Math.sin(d / 34 + a0 * 5)) * d, 512 + Math.sin(a0 + 0.09 * Math.sin(d / 34 + a0 * 5)) * d); x.stroke(); } });
const holes = canvasTex(512, 512, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, '#6a6a6a'); g.addColorStop(1, '#e4e4e4'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 1500; i++) { x.globalAlpha = 0.22; x.fillStyle = hash(i) > 0.5 ? '#fff' : '#000'; x.beginPath(); x.arc(hash(i + 1) * 512, hash(i + 2) * 512, 3 + hash(i + 3) * 18, 0, 7); x.fill(); } });
holes.colorSpace = T.NoColorSpace;
const oldMat = new T.MeshLambertMaterial({ map: wall, emissive: 0xffffff, emissiveMap: lavaMap, alphaMap: holes, alphaTest: 0.01, side: T.DoubleSide });
const old = (() => {
  const v = [], uv = [], id = [], NR = 90, NA = 220;
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const d = Math.pow(j / NR, 1.3) * VR, a = i / NA * Math.PI * 2, gul = (Math.abs(Math.sin(a * 11 + Math.sin(d * 1.4))) * 0.6 + Math.abs(Math.sin(a * 23 + 1)) * 0.4) * 190 * Math.min(1, d / 1.5) * Math.exp(-d / 6), h = 850 + (VTOP - 850) * Math.exp(-Math.max(0, d - 0.28) / 3.3) - gul - (d < 0.28 ? 120 * (1 - d / 0.28) : 0); v.push(Math.cos(a) * d, Y(h), Math.sin(a) * d); uv.push(0.5 + Math.cos(a) * d / VR / 2, 0.5 - Math.sin(a) * d / VR / 2); if (i && j) { const z = j * (NA + 1) + i; id.push(z, z - NA - 2, z - NA - 1, z, z - 1, z - NA - 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); const m = new T.Mesh(g, oldMat); m.position.set(VC[0], 0, VC[1]); front.add(m); return m;
})();

// the glacier on the east side of Oyama, draped on the land
const ice = (() => { const a = [137.6205, 36.5765], b = [137.6345, 36.5695], v = [], id = [], N = 26; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const lo = mix(a[0], b[0], i / N), la = mix(a[1], b[1], j / N); v.push(X(lo), Y(hAt(lo, la) + 30), Z(la)); const m = (i - N / 2) / (N / 2), q = (j - N / 2) / (N / 2); if (i && j && Math.hypot(m, q * 1.25) < 0.86 + 0.12 * Math.sin(Math.atan2(q, m) * 5)) { const z = j * (N + 1) + i; id.push(z, z - N - 1, z - N - 2, z, z - N - 2, z - 1); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(id); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: 0x53d3ff, emissive: 0x1a86c8, emissiveIntensity: 0.55, side: T.DoubleSide })); scene.add(m); return m; })();
// the bus at Murodo (drawn much bigger than life)
const bus = new T.Group(); { const box = (a, b, c, x, y, z, col) => { const m = new T.Mesh(new T.BoxGeometry(a, b, c), new T.MeshLambertMaterial({ color: col })); m.position.set(x, y, z); bus.add(m); }; box(1.5, 0.56, 0.5, 0, 0.4, 0, 0xffffff); box(1.51, 0.14, 0.51, 0, 0.26, 0, 0x037a50); box(1.3, 0.2, 0.52, -0.02, 0.5, 0, 0x16324f); for (const q of [-0.48, 0.48]) for (const z of [-0.25, 0.25]) { const m = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.08, 20), new T.MeshLambertMaterial({ color: 0x222222 })); m.rotation.x = Math.PI / 2; m.position.set(q, 0.13, z); bus.add(m); } for (const q of [-0.4, -0.1, 0.2, 0.5]) box(0.03, 0.2, 0.53, q, 0.5, 0, 0xffffff); bus.scale.setScalar(0.8); scene.add(bus); }
const MU = [137.5965, LAT]; bus.position.set(X(MU[0]), Y(hAt(...MU)) + 0.04, -0.1);
// 6.5 km across the caldera
const ruler = new T.Group(), RIM = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, x = VC[0] + Math.cos(a) * 3.25, z = VC[1] + Math.sin(a) * 2.25; RIM.push(new T.Vector3(x, Y(hAt(LON + x / KX, LAT - z / KZ)) + 0.12, z)); }
const rim = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(RIM, true), 360, 0.055, 6, true), flat({ color: 0xffd84d, depthTest: false, transparent: true })); rim.renderOrder = 8; front.add(rim);
{ const m = (a, b, x) => { const q = new T.Mesh(new T.PlaneGeometry(a, b), flat({ color: 0xffffff, depthTest: false, transparent: true })); q.position.x = x; q.renderOrder = 9; ruler.add(q); }; m(6.5, 0.08, 0); m(0.08, 0.6, -3.25); m(0.08, 0.6, 3.25); ruler.position.set(VC[0], Y(1900), VC[1]); front.add(ruler); }
// a depth scale beside the granite (a line at every kilometre)
const scale = new T.Group(); for (let i = 0; i <= 10; i++) { const big = i % 3 === 0, m = new T.Mesh(new T.PlaneGeometry(big ? 0.9 : 0.45, 0.07), flat({ color: big ? 0xffd84d : 0xffffff })); m.position.set(X(137.655) + (big ? 0.45 : 0.22), Y(-i * 1000), 0.05); scale.add(m); } { const m = new T.Mesh(new T.PlaneGeometry(0.07, Y(10000)), flat({ color: 0xffffff })); m.position.set(X(137.655), Y(-5000), 0.05); scale.add(m); } face.add(scale);

const puffTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const inst = (k, o) => { const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: puffTex, transparent: true, depthWrite: false, fog: false, ...o }), k); m.frustumCulled = false; scene.add(m); return m; };
const smoke = inst(70, { color: 0x6b5a58, opacity: 0.55 }), sparks = inst(150, { color: 0xffa32b, blending: T.AdditiveBlending }), steam = inst(90, { color: 0xffffff, opacity: 0.3 }), water = inst(420, { color: 0x6fd0ff, opacity: 0.95, depthTest: false }), glow = inst(1, { color: 0xff7a1e, opacity: 0.9, blending: T.AdditiveBlending });
const M = new T.Matrix4(), P = new T.Vector3(), S = new T.Vector3(), NONE = new T.Matrix4().makeScale(0, 0, 0);
const fill = (m, k, f) => { for (let i = 0; i < k; i++) m.setMatrixAt(i, f(i) || NONE); m.instanceMatrix.needsUpdate = true; };
const at = (x, y, z, k) => M.compose(P.set(x, y, z), cam.quaternion, S.setScalar(k));

// half the size of a label; a label that is not on the screen yet is measured on a hidden copy
const size = (el) => { const b = el.firstElementChild; if (b.offsetWidth) return [b.offsetWidth / 2, b.offsetHeight / 2]; const c = el.cloneNode(true); c.removeAttribute('id'); c.style.visibility = 'hidden'; c.style.transform = 'none'; document.getElementById('root').append(c); const q = c.firstElementChild, o = [q.offsetWidth / 2, q.offsetHeight / 2]; c.remove(); return o; };

function draw(t) {
  load(); t = Math.min(t, D.dur - 0.001);
  let k = D.shots.findIndex((q) => t < q.t + q.d); if (k < 0) k = D.shots.length - 1;
  const q = D.shots[k], x = t - q.t, f = ease(x / q.d), c = q.cam[0].map((a, i) => mix(a, q.cam[1][i], f)), on = (n) => q.fx.includes(n), o = q.x || {};
  // each value moves in the first part of the shot, or from a spoken line: [from, to, line, seconds]
  const val = (n, d) => { const v = o[n]; if (!v) return d; const a = v[2] ? q.st[v[2]] - q.t : 0.1; return mix(v[0], v[1], ease((x - a) / (v[3] || 1.3))); };
  const open = val('open', 1), grow = val('old', 0), wash = val('wash', 0), rise = val('rise', 1);
  const dive = o.dive ? ease((x - 0.7) / 2.2) * (1 - rise) : 0, px = X(c[0]), pz = Z(c[1]), cy = Y(mix(c[2], (o.dive || [0])[0], dive)), d = c[3], p = c[4] * rad, h = c[5] * rad;
  cam.position.set(px - Math.sin(h) * Math.cos(p) * d, cy + Math.sin(p) * d * (1 - dive), pz + Math.cos(h) * Math.cos(p) * d); cam.lookAt(px, cy, pz); cam.updateMatrixWorld();
  scene.fog.near = d + 7; scene.fog.far = d + 24;
  front.visible = open < 0.995; front.position.set(0, -open * open * 15, open * 9); face.visible = open > 0.005;
  old.visible = grow > 0.01 && wash < 0.99; old.scale.y = 0.35 + 0.65 * grow - 0.3 * wash; oldMat.alphaTest = wash > 0 ? 0.3 + 0.68 * wash : 0.01; oldMat.emissiveIntensity = on('lava') ? 1.3 + 0.25 * Math.sin(t * 7) : 0;
  const top = Y(VTOP) * old.scale.y;
  for (const m of [smoke, sparks, glow]) m.visible = on('lava');
  if (on('lava')) {
    fill(sparks, 150, (i) => { const u = (t * (0.55 + hash(i) * 0.2) + hash(i + 9)) % 1, a = hash(i + 1) * 7, v = 0.5 + hash(i + 2) * 1.5; return at(VC[0] + Math.cos(a) * v * u, top + (5.2 + hash(i + 3) * 2.6) * u - 6.6 * u * u, VC[1] + Math.sin(a) * v * u, grow * (0.1 + 0.14 * hash(i + 4)) * (1 - u * 0.5)); });
    fill(smoke, 70, (i) => { const u = (t * 0.16 + hash(i + 9)) % 1; return at(VC[0] + 1.6 * u * u + (hash(i) - 0.5) * 0.9 * u, top + 0.2 + 5.4 * u, VC[1] - 0.4 + (hash(i + 1) - 0.5) * u, grow * (0.5 + 2.1 * u) * Math.min(1, (1 - u) * 4)); });
    fill(glow, 1, () => at(VC[0], top + 0.1, VC[1], grow * (2.2 + 0.25 * Math.sin(t * 9))));
  }
  steam.visible = on('steam');
  if (on('steam')) { const a = [137.5925, 36.5815], b = Y(hAt(...a)); fill(steam, 90, (i) => { const u = (t * 0.2 + hash(i + 9)) % 1; return at(X(a[0]) + (hash(i) - 0.5) * 0.9 + 0.7 * u * u, b + 2.3 * u, Z(a[1]) + (hash(i + 1) - 0.5) * 0.5, (0.14 + 0.62 * u) * Math.min(1, (1 - u) * 3)); }); }
  water.visible = on('rivers');
  if (on('rivers')) fill(water, 420, (i) => { const a = Math.floor(hash(i) * 13) / 13 * Math.PI * 2 + 0.07 * Math.sin(i), u = (t * 0.36 + hash(i + 9)) % 1, v = 0.35 + u * 4.2, lo = LON + (VC[0] + Math.cos(a) * v) / KX, la = LAT - (VC[1] + Math.sin(a) * v) / KZ, hh = Math.max(Y(hAt(lo, la)), (Y(850) + (Y(VTOP) - Y(850)) * Math.exp(-Math.max(0, v - 0.28) / 3.3)) * old.scale.y * (1 - wash)); return at(VC[0] + Math.cos(a) * v, hh + 0.05, VC[1] + Math.sin(a) * v, 0.19 * (1 - ease((wash - 0.8) / 0.2)) * Math.min(1, (1 - u) * 5) + 0.0001); });
  ruler.visible = rim.visible = on('width'); if (on('width')) { const g = Math.max(0.001, ease((t - q.st.at(-1)) / 0.6)); ruler.scale.x = g; rim.geometry.setDrawRange(0, Math.floor(360 * g) * 36); }
  scale.visible = on('depth');
  ice.visible = on('glacier'); if (ice.visible) ice.material.emissiveIntensity = 0.6 + 0.25 * Math.sin(t * 5);
  bus.visible = on('bus'); if (bus.visible) { const g = k ? ease((x - 0.9) / 0.5) : 1; bus.position.x = X(MU[0]) - (1 - g) * 1.6; }
  // the young granite: deep down first, then at the surface
  lump.visible = rise < 0.99; lump.position.set(KC, mix(Y(-7500), Y(900), rise), 0.03);
  young.material.opacity = o.rise ? ease((rise - 0.9) / 0.1) : 1; young.visible = youngEdge.visible = rise > 0.9;
  for (const l of D.marks) {
    const el = document.getElementById(l.id), sh = D.shots[+l.id.slice(1).split('x')[0]]; if (sh !== q) continue;
    P.set(X(l.at[0]), Y(l.at[2] || 0), Z(l.at[1])).project(cam);
    const [hw, hh] = size(el), clamp = (v, a, z) => Math.round(Math.min(z, Math.max(a, v)));
    const y = (1 - P.y) * H / 2 + l.dy; el.style.opacity = l.stay || (y > 200 && y < 1420) ? 1 : 0;
    el.style.transform = `translate(${clamp((P.x + 1) * W / 2 + l.dx, 88 + hw, 975 - hw)}px,${clamp((1 - P.y) * H / 2 + l.dy, 276 + hh, 1180 - hh)}px)`;
  }
  r.render(scene, cam);
}
window.addEventListener('hf-seek', (ev) => draw(ev.detail.time));
window.LWT_DRAW = draw;
draw(0);
if (!ready) tex.image.addEventListener('load', () => draw(window.__timelines.main.time()));
})();
