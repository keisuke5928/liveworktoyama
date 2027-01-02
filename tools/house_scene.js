// The world of the "map" reels with "world": "houses" (owner 2027-01-02, "make it with an American and a Toyama house"): two houses go up at the same time, one above
// the other on the screen. Our own models in three.js, drawn from the video's time only. Left to right and size are made up; the facts on the screen are in the json.
// shot.stage = [what is being built, what is finished]: 1 base, 2 frame, 3 roof, 4 walls, 5 around, 6 size (squares of 1 m2, shot.sqm = [top, bottom]), "all" = both finished, evening
(() => {
const T = window.THREE, D = window.LWT_DATA, W = 1080, H = 1920, TOP = [530, 1095], rad = Math.PI / 180;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, out = (x) => 1 - Math.pow(1 - cl(x), 3);
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping; r.autoClear = false;
const mats = {}, mat = (c, o) => (o ? new T.MeshLambertMaterial({ color: c, ...o }) : (mats[c] ||= new T.MeshLambertMaterial({ color: c })));
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
const C = { wood: 0xc08a50, dark: 0x6b4427, pale: 0xe2b877, white: 0xfbf8ef, tile: 0x39424e, grass: 0x8ecb5a, earth: 0xa8744a, stone: 0xa7aeb5, conc: 0xcfd3d6, osb: 0xd9a862, pine: 0x2c7a4b, leaf: 0x4fa650, side: 0x86aFa0, shingle: 0x7b6f68, trunk: 0x7a5433 };
// a part knows when it starts (a: 0-1 in its stage), how long it takes (w) and where it comes from
const world = (bg) => { const scene = new T.Scene(), hemi = new T.HemisphereLight(0xffffff, 0xd8cdbd, 2.1), sun = new T.DirectionalLight(0xfff0d2, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; const q = sun.shadow.camera; q.left = q.bottom = -15; q.right = q.top = 15; q.far = 80; sun.position.set(-14, 24, 16); scene.add(hemi, sun); const house = new T.Group(), land = new T.Group(); scene.add(house, land); return { scene, hemi, sun, house, land, parts: [], glow: [], bg }; };
const A = world(), B = world();
const part = (w, stage, a, dur, from, o) => { w.house.add(o); w.parts.push({ stage, a, dur, from, o, p: o.position.clone(), q: o.rotation.clone() }); return o; };
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m.isMaterial || Array.isArray(m) ? m : mat(m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const bx = (w, h, d, m, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z);
const beam = (p, q, t, m) => { const a = new T.Vector3(...p), b = new T.Vector3(...q), o = bx(t, t, a.distanceTo(b), m); o.position.copy(a).add(b).multiplyScalar(0.5); o.lookAt(b); return o; };
const group = (...a) => { const g = new T.Group(); a.flat().forEach((o) => g.add(o)); return g; };
const SKY = [0, 7, 0];

// ---- the ground, the same for both
const plot = (w) => { w.land.add(bx(24, 0.5, 20, C.grass, 0, -0.27, 0), bx(24, 1.5, 20, C.earth, 0, -1.27, 0), bx(24, 0.5, 20, 0x8a5c39, 0, -2.27, 0)); };
plot(A); plot(B);

// ---- Toyama: an Azumadachi farmhouse: posts on stones, beams, a big gable to the front with white plaster between the beams, black tiles
{
  const w = A, X = 5.5, Z = 6, E = 4.1, R = 8.4, xs = [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5], zs = [-6, -3.6, -1.2, 1.2, 3.6, 6], up = (x) => E + (R - E) * (1 - Math.abs(x) / X);
  part(w, 1, 0, 0.3, [0, -0.4, 0], bx(12.4, 0.12, 13.4, 0xcbb795, 0, 0.05, 0));
  xs.forEach((x, i) => zs.forEach((z, j) => { if ((i % 5 && j % 5) && (i + j) % 2) return; const s = mesh(new T.DodecahedronGeometry(0.46, 1), C.stone, x, 0.2, z); s.scale.y = 0.55; s.rotation.y = i * 2 + j; part(w, 1, 0.12 + 0.55 * (i + j) / 10, 0.28, SKY, s); }));
  xs.forEach((x, i) => zs.forEach((z, j) => { if ((i % 5 && j % 5) && (i + j) % 2) return; const h = (j % 5 ? E + (i % 5 ? 1 : 0) : E); part(w, 2, 0.02 + 0.28 * (i + j) / 10, 0.2, SKY, bx(0.34, h, 0.34, C.dark, x, 0.4 + h / 2 - 0.1, z)); }));
  const F = 0.3; zs.forEach((z, j) => { if (j % 5 && j % 2) return; part(w, 2, 0.34 + j * 0.02, 0.18, SKY, bx(2 * X + 0.7, 0.42, 0.34, C.wood, 0, E + F, z)); part(w, 2, 0.3 + j * 0.02, 0.18, SKY, bx(2 * X, 0.26, 0.24, C.wood, 0, 2.55, z)); });
  xs.forEach((x, i) => { part(w, 2, 0.42 + i * 0.02, 0.18, SKY, bx(0.3, 0.36, 2 * Z + 0.6, C.wood, x, E + F - 0.02, 0)); if (!(i % 5)) part(w, 2, 0.34, 0.18, SKY, bx(0.22, 0.26, 2 * Z, C.wood, x, 2.55, 0)); });
  for (const z of [Z, -Z, 0]) { // the gable: short posts and rails in a grid
    for (let i = 0; i <= 10; i++) { const x = -X + 1.1 * i, h = up(x) - E; if (h > 0.5) part(w, 2, 0.56 + i * 0.012, 0.16, SKY, bx(0.24, h, 0.26, C.dark, x, E + F + h / 2, z)); }
    for (let k = 1; k < 4; k++) { const y = k * 1.05, l = X * (1 - y / (R - E)) * 2; part(w, 2, 0.68 + k * 0.03, 0.16, SKY, bx(l, k === 1 ? 0.34 : 0.22, 0.3, C.wood, 0, E + F + y, z)); }
  }
  for (const s of [-1, 1]) { [0, 0.33, 0.66].forEach((u, i) => part(w, 2, 0.8 + i * 0.03, 0.14, SKY, bx(0.26, 0.26, 2 * Z + 1.6, C.wood, s * X * (1 - u), E + F + (R - E) * u + 0.12, 0))); } part(w, 2, 0.88, 0.12, SKY, bx(0.34, 0.4, 2 * Z + 1.6, C.wood, 0, R + F + 0.05, 0));
  // roof
  const sl = Math.atan2(R - E, X), L = Math.hypot(R - E, X) + 1.25, tiles = tex(64, 32, (c) => { const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#20262e'); g.addColorStop(0.3, '#5d6b7c'); g.addColorStop(0.55, '#3d4754'); g.addColorStop(1, '#20262e'); c.fillStyle = g; c.fillRect(0, 0, 64, 32); });
  tiles.repeat.set(1, 1); const side = (s) => { const g = new T.Group(); g.position.set(0, R + F + 0.32, 0); g.rotation.z = -s * sl; return g; };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 15; i++) { const g = side(s), z = -6.9 + i * 0.985; g.add(bx(L, 0.14, 0.14, C.pale, s * L / 2, 0, z)); part(w, 3, 0.02 + i * 0.008, 0.16, [s * 2, 6, 0], g); }
    const g0 = side(s); g0.add(bx(L, 0.07, 14, C.pale, s * L / 2, 0.11, 0)); part(w, 3, 0.2, 0.18, [s * 5, 5, 0], g0);
    const N = 14; for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const g = side(s), t2 = tiles.clone(); const geo = new T.BoxGeometry(L / N + 0.1, 0.13, 3.6); const uv = geo.attributes.uv; for (let q = 0; q < uv.count; q++) { const p = geo.attributes.position; uv.setXY(q, (p.getZ(q) + 1.8) / 3.6 * 9, 0.5); } const m = mesh(geo, mats.tile ||= new T.MeshLambertMaterial({ map: tiles }), s * (L - (i + 0.5) * L / N), 0.22, -5.3 + k * 3.53); m.rotation.z = -s * 0.07; g.add(m); part(w, 3, 0.3 + 0.5 * (i / N) + k * 0.02, 0.14, [s * 3, 7, 0], g); }
    const sn = side(s); for (let i = 0; i < 26; i++) sn.add(bx(0.16, 0.26, 0.2, 0xffd84d, s * (L - 1.15 - (i % 2) * 0.0), 0.38, -6.5 + i * 0.52)); part(w, 3, 0.88, 0.12, [0, 3, 0], sn); w.stops = (w.stops || []).concat(sn);
    for (const z of [-7.02, 7.02]) { const g = side(s); g.add(bx(L, 0.34, 0.14, C.dark, s * L / 2, 0.02, z)); part(w, 3, 0.8, 0.14, [0, 4, 0], g); }
  }
  part(w, 3, 0.84, 0.14, SKY, group(bx(0.75, 0.5, 14.3, 0x2b323b, 0, R + F + 0.68, 0), bx(0.5, 0.22, 14.4, 0x48535f, 0, R + F + 1.0, 0), ...[-7.15, 7.15].map((z) => bx(1.0, 0.95, 0.2, 0x2b323b, 0, R + F + 0.85, z))));
  // walls: plaster in the gable, boards below, sliding doors, a small roof over the door
  const tri = new T.Shape(); tri.moveTo(-X, 0); tri.lineTo(X, 0); tri.lineTo(0, R - E); tri.lineTo(-X, 0);
  for (const s of [1, -1]) { const m = mesh(new T.ExtrudeGeometry(tri, { depth: 0.1, bevelEnabled: false }), C.white, 0, E + F, s * Z - 0.05); part(w, 4, s > 0 ? 0.05 : 0.02, 0.3, [0, 0, s * 7], m); }
  const pane = (x, z, len, ry, y, h, c, a, d) => { const o = bx(len, h, 0.1, c, x, y, z); o.rotation.y = ry; part(w, 4, a, 0.22, d, o); };
  for (let i = 0; i < 5; i++) { const x = -4.4 + 2.2 * i; pane(x, 6, 2, 0, 3.35, 1.4, C.white, 0.28 + i * 0.03, [0, 0, 6]); pane(x, -6, 2, 0, 2.2, 3.7, 0x8a5c39, 0.28, [0, 0, -6]); for (const s of [-1, 1]) { const z = -4.8 + 2.4 * i; pane(s * X, z, 2.2, Math.PI / 2, 3.35, 1.4, C.white, 0.3 + i * 0.03, [s * 6, 0, 0]); pane(s * X, z, 2.2, Math.PI / 2, 1.4, 2.1, 0x8a5c39, 0.36 + i * 0.03, [s * 6, 0, 0]); } }
  const gl = new T.MeshLambertMaterial({ color: 0xf4ecd8, emissive: 0x000000 }); w.glow.push(gl);
  for (let i = 0; i < 5; i++) { const g = new T.Group(), x = -4.4 + 2.2 * i; g.position.set(x, 1.4, 6); g.add(mesh(new T.BoxGeometry(2, 2.1, 0.08), gl)); for (let k = 0; k <= 6; k++) g.add(bx(k % 3 ? 0.05 : 0.12, 2.1, 0.14, C.dark, -1 + k / 3, 0, 0)); for (const y of [-1, -0.35, 1]) g.add(bx(2, 0.09, 0.14, C.dark, 0, y, 0)); part(w, 4, 0.46 + i * 0.04, 0.2, [0, 0, 6], g); }
  const e = new T.Group(); e.position.set(0, 2.75, 6.1); const er = bx(11.6, 0.14, 1.7, mats.tile2 ||= (() => { const t = tiles.clone(); t.repeat.set(28, 1); return new T.MeshLambertMaterial({ map: t }); })(), 0, 0, 0.75); er.rotation.x = 0.3; e.add(er, ...[-5.4, -1.1, 1.1, 5.4].map((x) => bx(0.16, 2.4, 0.16, C.dark, x, -1.45, 1.35))); part(w, 4, 0.7, 0.2, [0, 5, 4], e);
  // around: a wood on the windy side (behind and to the left), a path, rice fields
  for (let i = 0; i < 26; i++) { const left = i < 11, x = left ? -8.2 - hash(i) * 2.9 : -8 + (i - 11) * 1.22 + hash(i) * 0.5, z = left ? 6.5 - i * 1.35 : -8.1 - hash(i + 4) * 1.3, h = 5 + hash(i + 8) * 2.6, g = group(mesh(new T.CylinderGeometry(0.16, 0.2, 1.2, 8), C.trunk, 0, 0.6, 0), mesh(new T.ConeGeometry(1.15, h, 10), i % 3 ? C.pine : 0x3b8f58, 0, 0.9 + h / 2, 0)); g.position.set(x, 0, z); part(w, 5, 0.04 + 0.5 * i / 26, 0.16, 'grow', g); }
  for (let i = 0; i < 5; i++) part(w, 5, 0.5 + i * 0.05, 0.14, 'grow', bx(1.5, 0.08, 0.62, C.stone, 0, 0.03, 7.9 + i * 0.5 - 0.1));
  part(w, 5, 0.5, 0.16, 'grow', bx(3.4, 0.08, 15, 0x9fdcea, 9.8, 0.0, 0)); for (let i = 0; i < 5; i++) part(w, 5, 0.6 + i * 0.03, 0.14, 'grow', bx(0.18, 0.5, 14.4, 0x9fd44f, 8.6 + i * 0.62, 0.22, 0));
  w.wind = Array.from({ length: 3 }, (_, i) => { const s = new T.Shape(); s.moveTo(0, -0.3); s.lineTo(2.2, -0.3); s.lineTo(2.2, -0.75); s.lineTo(3.4, 0); s.lineTo(2.2, 0.75); s.lineTo(2.2, 0.3); s.lineTo(0, 0.3); const o = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: T.DoubleSide, depthTest: false })); o.renderOrder = 9; w.scene.add(o); return o; });
}

// ---- USA: one floor, a concrete slab, stud walls that are tipped up, trusses, boards, shingles, siding, a garage for two cars
{
  const w = B, X = 7.5, Z = 4.4, h = 2.9, gx = [3.2, 9.2], gz = [4.4, 8.4], Y0 = 0.35;
  part(w, 1, 0, 0.3, SKY, group(...[[0.85, -Z, 16.7, 0.14], [-2.15, Z, 10.7, 0.14], [6.2, 8.4, 6.1, 0.14]].map(([x, z, l, t]) => bx(l, 0.4, t, C.pale, x, 0.2, z)), ...[[-X, 0, 8.8], [9.2, 2, 12.8], [3.2, 6.4, 4]].map(([x, z, l]) => bx(0.14, 0.4, l, C.pale, x, 0.2, z))));
  const slab = group(bx(16.6, 0.34, 8.7, C.conc, 0.85, 0.18, 0), bx(5.9, 0.34, 4, C.conc, 6.2, 0.18, 6.35)); part(w, 1, 0.35, 0.5, [0, -0.45, 0], slab);
  // a wall = studs every 0.4 m (16 inches) with a plate under and two over; holes: [from, to, sill, head]
  const studs = (len, holes) => { const g = new T.Group(), s = [], H1 = h - 0.1; const add = (x, y0, y1) => s.push([x, (y0 + y1) / 2, y1 - y0]); for (let x = 0; x <= len + 0.01; x += 0.4) { const o = holes.find((q) => x > q[0] && x < q[1]); if (o) { if (o[2] > 0.1) add(x, 0, o[2]); add(x, o[3], H1); } else add(x, 0, H1); } const m = new T.InstancedMesh(new T.BoxGeometry(0.09, 1, 0.16), mat(C.pale), s.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.forEach(([x, y, l], i) => m.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(x, y, 0), new T.Quaternion(), new T.Vector3(1, l, 1)))); g.add(m, bx(len, 0.09, 0.18, C.pale, len / 2, 0.04, 0), bx(len, 0.16, 0.18, C.pale, len / 2, H1, 0)); holes.forEach((q) => { g.add(bx(q[1] - q[0], 0.16, 0.18, C.wood, (q[0] + q[1]) / 2, q[3], 0)); if (q[2] > 0.1) g.add(bx(q[1] - q[0], 0.09, 0.18, C.pale, (q[0] + q[1]) / 2, q[2], 0)); }); return g; };
  const cover = (len, holes, m, d, rep) => { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, h); s.lineTo(0, h); s.lineTo(0, 0); holes.forEach((q) => { const p = new T.Path(), y = Math.max(q[2], 0.02); p.moveTo(q[0], y); p.lineTo(q[1], y); p.lineTo(q[1], q[3]); p.lineTo(q[0], q[3]); p.lineTo(q[0], y); s.holes.push(p); }); const o = mesh(new T.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }), m, 0, 0, d); return o; };
  const win = (a, b) => [a, b, 0.95, 2.3], walls = [ // x, z, turn, length, holes (x along the wall)
    [-X, Z, 0, 10.7, [win(1.0, 3.2), [4.4, 5.5, 0, 2.25], win(6.9, 9.6)]], [X + 1.7, -Z, Math.PI, 16.7, [win(2, 4), win(7, 9), win(12, 14)]], [-X, -Z, -Math.PI / 2, 8.8, [win(1.5, 3.3), win(5.4, 7.2)]], [9.2, 8.4, Math.PI / 2, 12.8, [win(8.4, 10.4)]], [3.2, Z, -Math.PI / 2, 4, []], [3.2, 8.4, 0, 6, [[0.6, 5.4, 0, 2.3]]]];
  const place = (q, o) => { const g = new T.Group(); g.position.set(q[0], Y0, q[1]); g.rotation.y = q[2]; g.add(o); return g; };
  walls.forEach((q, i) => { const g = place(q, studs(q[3], q[4])); g.userData.tip = 1; part(w, 2, 0.04 + i * 0.13, 0.27, 'tip', g); });
  const P = 2.9, sl = Math.atan2(P, Z), E = Y0 + h, Lr = Math.hypot(P, Z) + 0.75, truss = (x) => { const g = group(beam([0, -0.44, -Z - 0.6], [0, P - 0.05, 0], 0.13, C.pale), beam([0, -0.44, Z + 0.6], [0, P - 0.05, 0], 0.13, C.pale), beam([0, 0.02, -Z], [0, 0.02, Z], 0.13, C.pale), beam([0, 0, -1.5], [0, 1.9, -1.5], 0.1, C.pale), beam([0, 0, 1.5], [0, 1.9, 1.5], 0.1, C.pale), beam([0, 0, -1.5], [0, P, 0], 0.1, C.pale), beam([0, 0, 1.5], [0, P, 0], 0.1, C.pale)); g.position.set(x, E, 0); return g; };
  const nT = 22; for (let i = 0; i < nT; i++) part(w, 3, 0.02 + i * 0.011, 0.14, [0, 3.2, 0], truss(-X + i * 16.7 / (nT - 1)));
  const gP = 1.95, gS = Math.atan2(gP, 3), gL = Math.hypot(gP, 3) + 0.6; for (let i = 0; i < 6; i++) { const g = group(beam([-3.5, -0.37, 0], [0, gP - 0.05, 0], 0.13, C.pale), beam([3.5, -0.37, 0], [0, gP - 0.05, 0], 0.13, C.pale), beam([-3, 0, 0], [3, 0, 0], 0.13, C.pale), beam([0, 0, 0], [0, gP, 0], 0.1, C.pale)); g.position.set(6.2, E, 8.4 - i * 0.9); part(w, 3, 0.18 + i * 0.015, 0.14, SKY, g); }
  const main = (s) => { const g = new T.Group(); g.position.set(0.85, E + P + 0.1, 0); g.rotation.x = s * sl; return g; }, gar = (s) => { const g = new T.Group(); g.position.set(6.2, E + gP + 0.1, 0); g.rotation.z = -s * gS; return g; };
  const sh = tex(128, 32, (c) => { for (let i = 0; i < 8; i++) { const v = 96 + Math.round(40 * hash(i + 3)); c.fillStyle = `rgb(${v + 12},${v + 2},${v - 6})`; c.fillRect(i * 16, 0, 15, 32); } const g = c.createLinearGradient(0, 0, 0, 32); g.addColorStop(0, 'rgba(30,22,20,.0)'); g.addColorStop(1, 'rgba(30,22,20,.45)'); c.fillStyle = g; c.fillRect(0, 0, 128, 32); });
  const shM = (n, o) => { const t = sh.clone(); t.repeat.set(n, 1); t.offset.x = o; return new T.MeshLambertMaterial({ map: t }); }, s1 = [0, 0.31, 0.62].map((o) => shM(1.1, o)), s2 = [0, 0.37].map((o) => shM(1.8, o));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) for (let k = 0; k < 5; k++) { const g = main(s); g.add(bx(3.42, 0.08, Lr / 2 - 0.03, k % 2 ? C.osb : 0xe3b674, -7 + k * 3.5, 0.06, s * (Lr - (i + 0.5) * Lr / 2))); part(w, 3, 0.3 + i * 0.1 + k * 0.016, 0.14, [0, 5, s * 3], g); }
    { const g = gar(s); g.add(bx(gL, 0.08, 7, C.osb, s * gL / 2, 0.06, 5.3)); part(w, 3, 0.42, 0.14, [s * 3, 5, 0], g); }
    const N = 11; for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const g = main(s), m = bx(4.46, 0.07, Lr / N + 0.1, s1[i % 3], -6.6 + k * 4.4, 0.15, s * (Lr - (i + 0.5) * Lr / N)); m.rotation.x = s * 0.06; g.add(m); part(w, 3, 0.54 + 0.33 * i / N + k * 0.012, 0.12, [0, 3, s * 2], g); }
    for (let i = 0; i < 8; i++) { const g = gar(s), m = new T.Group(), b = bx(7.2, 0.07, gL / 8 + 0.1, s2[i % 2]); b.rotation.y = Math.PI / 2; m.add(b); m.position.set(s * (gL - (i + 0.5) * gL / 8), 0.15, 5.3); m.rotation.z = -s * 0.06; g.add(m); part(w, 3, 0.6 + 0.3 * i / 8, 0.12, [s * 2, 3, 0], g); }
  }
  part(w, 3, 0.9, 0.1, SKY, group(bx(17.8, 0.12, 0.5, 0x6a5f59, 0.85, E + P + 0.28, 0), bx(0.5, 0.12, 7.2, 0x6a5f59, 6.2, E + gP + 0.28, 5.3)));
  const lap = tex(8, 128, (c) => { for (let i = 0; i < 8; i++) { const g = c.createLinearGradient(0, i * 16, 0, i * 16 + 16); g.addColorStop(0, '#ffffff'); g.addColorStop(0.8, '#e6e6e6'); g.addColorStop(1, '#8f8f8f'); c.fillStyle = g; c.fillRect(0, i * 16, 8, 16); } }); lap.repeat.set(1, 0.72);
  const sid = new T.MeshLambertMaterial({ color: 0x9cc9b8, map: lap }), tri = (x, hh, m, d) => { const s = new T.Shape(); s.moveTo(-x, 0); s.lineTo(x, 0); s.lineTo(0, hh); s.lineTo(-x, 0); return mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), m); };
  const gab = (m, d, a, c) => { const l = tri(Z, P, m, d), q = tri(Z, P, m, d), g = tri(3, gP, m, d); l.rotation.y = -Math.PI / 2; l.position.set(-X - 0.02 - c, E, 0); q.rotation.y = Math.PI / 2; q.position.set(9.2 + 0.02 + c, E, 0); g.position.set(6.2, E, 8.42 + c); part(w, 4, a, 0.2, [-5, 0, 0], l); part(w, 4, a, 0.2, [5, 0, 0], q); part(w, 4, a, 0.2, [0, 0, 5], g); };
  walls.forEach((q, i) => { const n = new T.Vector3(Math.sin(q[2]), 0, Math.cos(q[2])), fl = n.clone().multiplyScalar(5).toArray(); part(w, 4, 0.0 + i * 0.02, 0.18, fl, place(q, cover(q[3], q[4], C.osb, 0.09))); part(w, 4, 0.22 + i * 0.02, 0.18, fl, place(q, cover(q[3], q[4], 0xf1f4f7, 0.17))); part(w, 4, 0.48 + i * 0.03, 0.2, [0, -3.2, 0], place(q, cover(q[3], q[4], sid, 0.25))); });
  gab(mat(C.osb), 0.06, 0.04, 0.08); gab(sid, 0.06, 0.62, 0.2);
  const gl = new T.MeshLambertMaterial({ color: 0xbfe0ee, emissive: 0x000000 }); w.glow.push(gl);
  walls.forEach((q, i) => q[4].forEach((o) => { if (o[2] < 0.1 && i !== 0 && i !== 5) return; const g = new T.Group(), ww = o[1] - o[0], y0 = Math.max(o[2], 0.02), hh = o[3] - y0; if (o[2] > 0.1) { g.add(mesh(new T.BoxGeometry(ww, hh, 0.06), gl)); for (const x of [-ww / 2, 0, ww / 2]) g.add(bx(0.12, hh + 0.2, 0.16, 0xffffff, x, 0, 0.03)); for (const y of [-hh / 2, hh / 2]) g.add(bx(ww + 0.2, 0.13, 0.16, 0xffffff, 0, y, 0.03)); } else if (i === 0) g.add(bx(ww, hh, 0.1, 0xd9573f, 0, 0, 0), bx(0.12, 0.12, 0.2, C.pale, 0.35, 0, 0.05)); else { for (let k = 0; k < 4; k++) g.add(bx(ww, hh / 4 - 0.05, 0.1, 0xffffff, 0, -hh / 2 + (k + 0.5) * hh / 4, 0)); } g.position.set((o[0] + o[1]) / 2, y0 + hh / 2, 0.26); part(w, 4, 0.76, 0.16, new T.Vector3(Math.sin(q[2]), 0, Math.cos(q[2])).multiplyScalar(4).toArray(), place(q, g)); }));
  // around: a drive with a car, a path, round trees, a fence, a letter box
  part(w, 5, 0.04, 0.2, 'grow', bx(5.2, 0.06, 1.7, C.conc, 6.2, 0.02, 9.2)); const car = (x, c) => { const g = group(bx(1.75, 0.6, 3.9, c, 0, 0.62, 0), bx(1.5, 0.55, 2, 0xdff1f8, 0, 1.15, -0.2), ...[[-0.8, 1.2], [0.8, 1.2], [-0.8, -1.2], [0.8, -1.2]].map(([a, b]) => { const o = mesh(new T.CylinderGeometry(0.36, 0.36, 0.25, 16), 0x2b323b, a, 0.36, b); o.rotation.z = Math.PI / 2; return o; })); g.position.set(x, 0.33, 6.3); return g; };
  w.cars = [part(w, 5, 0.3, 0.3, [0, 0, 5.5], car(5, 0xe8514a)), part(w, 5, 0.42, 0.3, [0, 0, 5.5], car(7.5, 0x3f86d8))];
  for (let i = 0; i < 5; i++) { const g = group(mesh(new T.CylinderGeometry(0.16, 0.22, 1.6, 8), C.trunk, 0, 0.8, 0), mesh(new T.IcosahedronGeometry(1.35, 2), C.leaf, 0, 2.5, 0)); g.position.set([-10, -10.3, 10.6, -4.5, 2][i], 0, [3, -6.5, -7.2, -8, -8.2][i]); part(w, 5, 0.12 + i * 0.06, 0.18, 'grow', g); }
  for (let i = 0; i < 4; i++) part(w, 5, 0.5 + i * 0.05, 0.14, 'grow', bx(1.3, 0.07, 0.85, C.conc, -2.5, 0.02, 5.3 + i * 1.15)); part(w, 5, 0.7, 0.16, 'grow', group(bx(0.14, 1.1, 0.14, C.trunk, -0.2, 0.55, 9), bx(0.4, 0.34, 0.65, 0xffffff, -0.2, 1.25, 9)));
  w.door = w.parts.filter((p) => p.stage === 4 && p.a === 0.76).at(-1).o;
}

// ---- squares of 1 m2 for the size
for (const w of [A, B]) { const c = w === A ? 0xffd84d : 0xff8a4c; w.sq = new T.InstancedMesh(new T.BoxGeometry(0.92, 0.16, 0.92), mat(c), 260); w.sq.castShadow = w.sq.receiveShadow = true; w.sq.frustumCulled = false; w.scene.add(w.sq); }

const cams = [A, B].map(() => new T.PerspectiveCamera(30, 1, 0.5, 300)), M = new T.Matrix4(), V = new T.Vector3(), Q = new T.Quaternion(), ONE = new T.Vector3(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
const DAY = [['#8fd0f2', '#dff3fb'], ['#ffdca0', '#fff3d9']], DUSK = [['#33407e', '#b76c93'], ['#6a3f78', '#ee8a5a']], skies = [0, 1].map((i) => document.getElementById(`sky${i}`));
function build(w, stage, p, t) { // p: 0-1 in this stage
  for (const q of w.parts) {
    const o = q.o; if (q.stage > stage) { o.visible = false; continue; } const u = q.stage < stage ? 1 : cl((p - q.a) / q.dur); o.visible = u > 0.001; if (!o.visible) continue; const e = out(u); o.position.copy(q.p); o.scale.setScalar(1);
    if (q.from === 'grow') o.scale.setScalar(Math.max(0.001, u < 1 ? 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) : 1)); else if (q.from === 'tip') { o.rotation.set(0, q.q.y, 0); o.rotateX((1 - ease(u)) * -Math.PI / 2 * 0.98); } else { o.position.x += q.from[0] * (1 - e); o.position.y += q.from[1] * (1 - e); o.position.z += q.from[2] * (1 - e); }
  }
}
function draw(t) {
  t = Math.min(t, D.dur - 0.001); let k = D.shots.findIndex((s) => t < s.t + s.d); if (k < 0) k = D.shots.length - 1;
  const s = D.shots[k], x = t - s.t, all = s.stage === 'all', n = all ? 5 : s.stage, size = n === 6; r.setScissorTest(false); r.clear();
  [A, B].forEach((w, i) => {
    const at = s.st[i] !== undefined && !all ? s.st[i] - s.t : 0, room = (s.d - at) - 0.45, p = all ? 1 : cl((x - at) / Math.max(1, Math.min(room, 3.4))); build(w, size ? 5 : n, size ? 1 : p, t); w.house.visible = !size; if (w.door) w.door.visible = w.door.visible && !(n >= 5 && !size); if (w.stops) w.stops.forEach((o) => { o.visible = o.visible && n === 3; });
    const N = size ? s.sqm[i] : 0, g = Math.floor(N * ease(p * 1.3)); w.sq.visible = size; if (size) { for (let j = 0; j < 260; j++) w.sq.setMatrixAt(j, j < g ? M.compose(V.set(j % 15 - 7, 0.1 + 0.6 * (1 - cl((g - j) / 8)), 6.5 - Math.floor(j / 15)), Q.identity(), ONE.set(1, 1, 1)) : ZERO); w.sq.instanceMatrix.needsUpdate = true; const e = document.getElementById(`sq${i}`); if (e) e.textContent = `${g} m²`; }
    if (w.wind) w.wind.forEach((o, j) => { const u = (t * 0.55 + j / 3) % 1; o.visible = n === 5 && !all && p > 0.35; o.position.set(-15 + u * 3.4, 2.2 + j * 1.7, 6 - j * 2.2); o.rotation.set(0, 0.25, 0); o.material.opacity = 0.9 * Math.sin(u * Math.PI); });
    w.hemi.intensity = all ? 1.05 : 2.1; w.sun.intensity = all ? 0.9 : 2.5; w.sun.color.set(all ? 0xffb48a : 0xfff0d2); w.glow.forEach((m) => m.emissive.set(all ? 0xd99a3a : 0)); const [a, b] = (all ? DUSK : DAY)[i]; if (skies[i]) skies[i].style.background = `linear-gradient(180deg,${a},${b})`;
    const c = cams[i], y0 = TOP[i], y1 = i ? H : TOP[1], hh = y1 - y0, head = ((i ? 24 : 32) + (size ? 0 : 5 * Math.sin(t * 0.34 + 0.4))) * rad * (i ? -1 : 1) * 1.0, pit = (size ? 44 : 24) * rad, d = i ? (size ? 62 : 60) : (size ? 52 : 47); c.aspect = W / hh; const look = V.set(i ? 0 : -0.6, i ? 1.1 : 2.6, 0); if (size) look.set(0, 0, 0);
    c.position.set(look.x + Math.sin(head) * Math.cos(pit) * d, look.y + Math.sin(pit) * d, look.z + Math.cos(head) * Math.cos(pit) * d); c.setViewOffset(W, hh, 0, i ? 75 : -42, W, hh); c.lookAt(look); c.updateProjectionMatrix();
    r.setViewport(0, H - y1, W, hh); r.setScissor(0, H - y1, W, hh); r.setScissorTest(true); r.render(w.scene, c);
  });
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time)); window.LWT_DRAW = draw; draw(0);
})();
