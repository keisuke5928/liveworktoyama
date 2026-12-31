// The 3D world of the "talk" reels (three.js, drawn from the video's time only): everyday things with a face that talk to you.
// Each shot shows one set (SETS). Eyes, lids, brows and mouth follow the voice. Everything is our own design, no brand marks.
(() => {
const T = window.THREE, D = window.LWT_DATA, W = 1080, H = 1920, PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H, false); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const cam = new T.PerspectiveCamera(32, W / H, 0.1, 120);
const M = (c, rough = 0.6, metal = 0, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: rough, metalness: metal, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const cyl = (a, b, h, m, x, y, z, n = 48) => mesh(new T.CylinderGeometry(a, b, h, n), m, x, y, z);
const ball = (a, m, x, y, z) => mesh(new T.SphereGeometry(a, 40, 28), m, x, y, z);
const rbox = (w, h, d, q, m, x, y, z) => {  // a box with round edges
  const s = new T.Shape(), a = w / 2 - q, b = h / 2 - q, k = Math.max(0.001, q);
  s.absarc(a, b, k, 0, PI / 2); s.absarc(-a, b, k, PI / 2, PI); s.absarc(-a, -b, k, PI, PI * 1.5); s.absarc(a, -b, k, PI * 1.5, PI * 2);
  const v = Math.min(q, d / 2.2) * 0.7, g = new T.ExtrudeGeometry(s, { depth: d - 2 * v, bevelEnabled: true, bevelThickness: v, bevelSize: v, bevelOffset: -v, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, 0, -(d - 2 * v) / 2); return mesh(g, m, x, y, z);
};
const canvasTex = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; };
// reflections: a small room of light panels
const envOf = (top, side, floor) => { const s = new T.Scene(); s.background = new T.Color(floor); [[0, 6, 0, 9, 9, top, 3], [-7, 1, 2, 3, 7, side, 4], [7, 2, 1, 2, 8, 0xffffff, 3], [0, 2, 8, 5, 3, side, 1.6]].forEach(([x, y, z, w, h, c, k]) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }); const p = new T.PMREMGenerator(r), t = p.fromScene(s, 0.03).texture; p.dispose(); return t; };

// ---- faces: eyeballs with lids and brows, and a mouth drawn on a small canvas every frame
function face(g, { y = 0, z = 0, s = 1, gap = 0.46, skin, iris = 0x3b7fc4, brow = 0x2b2b33, mouthY = -0.72, mouthZ = 0.1, bend = 0 }) {
  const eyes = [-1, 1].map((d) => {
    const e = new T.Group(); e.position.set(d * gap * s, y, z - bend); e.scale.setScalar(s); g.add(e);
    const look = new T.Group(); e.add(look);
    look.add(ball(0.33, M(0xffffff, 0.12, 0, { clearcoat: 1 }), 0, 0, 0));
    const cap = (a, c, k, z0) => { const m = new T.Mesh(new T.SphereGeometry(k, 36, 16, 0, PI * 2, 0, a), M(c, 0.2, 0, { clearcoat: 1 })); m.rotation.x = PI / 2; m.position.z = z0; look.add(m); return m; };
    cap(0.56, 0x16202c, 0.332, 0.002); cap(0.5, iris, 0.333, 0.004); cap(0.26, 0x07090c, 0.334, 0.007);
    const hl = new T.Mesh(new T.SphereGeometry(0.045, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff })); hl.position.set(-0.09, 0.12, 0.31); e.add(hl);
    const lid = (up) => { const m = mesh(new T.SphereGeometry(0.36, 36, 18, 0, PI * 2, 0, PI / 2), skin); if (!up) m.rotation.x = PI; const w = new T.Group(); w.add(m); e.add(w); return w; };
    const up = lid(true), lo = lid(false);
    const b = mesh(new T.CapsuleGeometry(0.062, 0.46, 6, 16), M(brow, 0.8), 0, 0.5, 0.22); b.rotation.z = PI / 2; const bw = new T.Group(); bw.add(b); e.add(bw);
    return { look, up, lo, bw, d };
  });
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const q = c.getContext('2d'), tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
  const pg = new T.PlaneGeometry(1.5 * s, 0.94 * s, 24, 1); if (bend) { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -(p.getX(i) ** 2) * bend); }
  const mm = new T.Mesh(pg, new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.45, depthWrite: false })); mm.position.set(0, y + mouthY * s, z + mouthZ * s); mm.renderOrder = 3; g.add(mm);
  const mouth = (open, mood) => {  // open 0-1; mood -1 angry/sad to 1 happy
    q.clearRect(0, 0, 512, 320); const w = 118 + 26 * open + 18 * Math.abs(mood), h = 9 + 105 * open, cv = -mood * 34 * (1 - open * 0.6), y0 = 150;
    const path = () => { q.beginPath(); q.moveTo(256 - w, y0 + cv); q.bezierCurveTo(256 - w * 0.55, y0 - h * 0.75 - cv * 0.5, 256 + w * 0.55, y0 - h * 0.75 - cv * 0.5, 256 + w, y0 + cv); q.bezierCurveTo(256 + w * 0.6, y0 + h * 1.25 - cv * 0.4, 256 - w * 0.6, y0 + h * 1.25 - cv * 0.4, 256 - w, y0 + cv); q.closePath(); };
    path(); q.fillStyle = '#3a0d12'; q.fill(); q.save(); path(); q.clip();
    q.fillStyle = '#d9566a'; q.beginPath(); q.ellipse(256, y0 + h * 1.0, w * 0.62, h * 0.5 + 4, 0, 0, 7); q.fill();
    q.fillStyle = '#fffdf6'; q.beginPath(); q.roundRect(256 - w * 0.74, y0 - h * 0.75 - 24, w * 1.48, 24 + h * 0.42, 12); q.fill();
    if (open > 0.5) { q.beginPath(); q.roundRect(256 - w * 0.5, y0 + h * 0.8, w, 40, 10); q.fill(); }
    q.restore(); path(); q.lineWidth = 13; q.lineJoin = 'round'; q.strokeStyle = '#7d2530'; q.stroke(); tx.needsUpdate = true;
  };
  return { eyes, mouth };
}
const SNOW = () => M(0xf6faff, 0.85, 0, { sheen: 0.4, sheenColor: new T.Color(0xcfe2ff) });
// a soft lump of snow: a flattened ball with small bumps
const lump = (w, h, d, x, y, z, seed = 1) => { const g = new T.SphereGeometry(1, 56, 36), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), n = 1 + 0.05 * Math.sin(a * 4 + seed) * Math.cos(c * 3) + 0.035 * Math.sin(c * 5 + seed * 2); p.setXYZ(i, a * n * w, b * n * h, c * n * d); } g.computeVertexNormals(); return mesh(g, SNOW(), x, y, z); };
const flakes = (s, n, box = [5, 8, 7]) => { const m = new T.InstancedMesh(new T.SphereGeometry(0.03, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff }), n), o = new T.Object3D(); m.frustumCulled = false; s.add(m); return (t, sp = 1) => { for (let i = 0; i < n; i++) { const y = ((hash(i + 0.5) * box[1] - t * (0.9 + hash(i) * 0.8) * sp) % box[1] + box[1]) % box[1]; o.position.set((hash(i * 3) - 0.5) * box[0] + 0.25 * Math.sin(t * 1.3 + i), y - box[1] / 2, (hash(i * 7) - 0.6) * box[2]); o.scale.setScalar(0.5 + hash(i * 5) * 0.8); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; }; };
const light = (s, { key, keyPos, k = 3, hemi, ground, hk = 0.7 }) => { const l = new T.DirectionalLight(key, k); l.position.set(...keyPos); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -5, right: 5, top: 6, bottom: -5, near: 0.5, far: 30 }); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; l.shadow.radius = 5; s.add(l, new T.HemisphereLight(hemi, ground, hk)); return l; };
const spotPt = (s, c, i, x, y, z, d = 8) => { const l = new T.PointLight(c, i, d, 1.6); l.position.set(x, y, z); s.add(l); return l; };
const icicle = (x, y, z, h, a = 0.09) => { const m = mesh(new T.ConeGeometry(a, h, 14), M(0xd9f1ff, 0.05, 0, { transparent: true, opacity: 0.72, clearcoat: 1 }), x, y - h / 2, z); m.rotation.x = PI; return m; };

const SETS = {
  pipe() {  // a bare water pipe on the outside wall, at night
    const s = new T.Scene(), g = new T.Group(), skin = M(0x9fb4c2, 0.28, 0.75); s.background = new T.Color(0x0d1d38); s.fog = new T.Fog(0x0d1d38, 11, 26); s.environment = envOf(0x7da7e8, 0xbcd7ff, 0x0a1426); s.environmentIntensity = 0.75;
    light(s, { key: 0xcfe0ff, keyPos: [-3.5, 5, 7], k: 2.6, hemi: 0x9dbbf0, ground: 0x22304c, hk: 0.9 }); spotPt(s, 0xffb869, 26, 3.1, 1.7, 1.2, 9);
    const wall = canvasTex(512, 512, (q) => { q.fillStyle = '#5b6b7d'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) { const y = i * 64, a = q.createLinearGradient(0, y, 0, y + 64); a.addColorStop(0, 'rgba(255,255,255,.16)'); a.addColorStop(0.8, 'rgba(0,0,0,.02)'); a.addColorStop(1, 'rgba(0,0,0,.5)'); q.fillStyle = a; q.fillRect(0, y, 512, 64); } }, [2, 2]);
    s.add(mesh(new T.PlaneGeometry(14, 12), M(0xffffff, 0.85, 0, { map: wall }), 0, 0, -1.7));
    s.add(rbox(1.3, 1.7, 0.16, 0.05, M(0xe9eef4, 0.6), 2.35, 1.7, -1.6)); const win = mesh(new T.PlaneGeometry(1.06, 1.46), new T.MeshBasicMaterial({ color: 0xffc36e }), 2.35, 1.7, -1.5); s.add(win, rbox(0.06, 1.46, 0.05, 0.01, M(0xe9eef4), 2.35, 1.7, -1.48));
    g.add(cyl(0.86, 0.86, 5.2, skin, 0, -1.1, 0), cyl(1.0, 1.0, 0.34, M(0x8398a8, 0.3, 0.8), 0, 1.08, 0), cyl(1.0, 1.0, 0.34, M(0x8398a8, 0.3, 0.8), 0, -1.72, 0));
    const el = mesh(new T.TorusGeometry(0.86, 0.86, 32, 40, PI / 2), skin, 0, 1.45, -0.86); el.rotation.y = -PI / 2; g.add(el);
    [[-0.8, 0.45], [-0.45, 0.8], [0.1, 0.5], [0.5, 0.72], [0.85, 0.4]].forEach(([x, h]) => g.add(icicle(x, -1.86, Math.sqrt(1 - x * x) * 0.92, h)));
    g.add(lump(0.95, 0.24, 0.8, 0, 1.36, 0.12, 2)); s.add(g);
    [[-1.9, 1.7, 1], [1.9, 1.9, 3], [0, 2.2, 5]].forEach(([x, w, q]) => s.add(lump(w, 0.75, 1.3, x, -2.75, 0.6, q)));
    const f = face(g, { y: 0.1, z: 0.76, s: 1.02, gap: 0.42, skin: M(0x9fb4c2, 0.35, 0.6), iris: 0x57c4ff, bend: 0.12 }), sn = flakes(s, 240);
    return { s, g, f, sad: 0.4, look: [0, 0.3], tick: (t, x) => { sn(t, 1.4); g.position.x = 0.028 * Math.sin(t * 62) * (0.5 + 0.5 * Math.sin(t * 5)); } };
  },
  tap() {  // a frozen kitchen tap; a kettle with boiling water comes near
    const s = new T.Scene(), g = new T.Group(), chrome = M(0xd8e2ea, 0.12, 1); s.background = new T.Color(0xbfd3de); s.environment = envOf(0xffffff, 0xd4eaff, 0x6f8492); s.environmentIntensity = 0.95;
    light(s, { key: 0xfff3e0, keyPos: [-4, 6, 6], k: 2.4, hemi: 0xe9f5ff, ground: 0x8a9aa4, hk: 0.7 });
    const tile = canvasTex(256, 256, (q) => { q.fillStyle = '#d5dde1'; q.fillRect(0, 0, 256, 256); [0, 1].forEach((a) => [0, 1].forEach((b) => { q.fillStyle = (a + b) % 2 ? '#eef5f7' : '#e4eff2'; q.beginPath(); q.roundRect(a * 128 + 5, b * 128 + 5, 118, 118, 8); q.fill(); })); }, [7, 6]);
    s.add(mesh(new T.PlaneGeometry(14, 12), M(0xffffff, 0.25, 0, { map: tile, clearcoat: 0.4 }), 0, 0.5, -2.2), rbox(12, 0.5, 5, 0.1, M(0x9d7b58, 0.55), 0, -2.75, 0.4), rbox(3.6, 0.12, 3, 0.05, M(0xc9d3da, 0.25, 0.9), 0, -2.46, 0.6));
    g.add(cyl(1.0, 1.12, 2.7, chrome, 0, -0.75, 0), cyl(1.3, 1.36, 0.22, chrome, 0, -2.22, 0), ball(1.0, chrome, 0, 0.6, 0));
    const h1 = rbox(0.42, 0.3, 1.7, 0.12, chrome, 0, 1.68, 0.35); h1.rotation.x = -0.22; g.add(h1, cyl(0.32, 0.36, 0.3, chrome, 0, 1.52, 0));
    const sp = mesh(new T.TorusGeometry(0.62, 0.23, 24, 40, PI), chrome, 1.52, -0.1, 0.1); g.add(sp, cyl(0.24, 0.24, 0.5, chrome, 2.14, -0.32, 0.1), cyl(0.3, 0.3, 0.16, M(0x9fb0bb, 0.3, 1), 2.14, -0.58, 0.1));
    g.add(icicle(2.14, -0.62, 0.1, 1.15, 0.2), icicle(1.98, -0.6, 0.2, 0.5, 0.07), icicle(2.27, -0.6, 0.18, 0.62, 0.08)); s.add(g);
    [-0.8, -0.3, 0.4, 0.85].forEach((x, i) => g.add(icicle(x, -0.02 - 0.05 * i, 0.98 - Math.abs(x) * 0.5, 0.001, 0.001)));
    const f = face(g, { y: 0.42, z: 0.86, s: 1.02, gap: 0.42, skin: M(0xc3d0d9, 0.25, 0.85), iris: 0x3a9a7c, mouthZ: 0.34, bend: 0.16 });
    const k = new T.Group(), red = M(0xd23b30, 0.25, 0, { clearcoat: 1 }); k.add(ball(0.78, red, 0, 0, 0), cyl(0.42, 0.5, 0.14, M(0x2b2b33, 0.5), 0, 0.72, 0), ball(0.12, M(0x2b2b33, 0.4), 0, 0.86, 0)); const sv = cyl(0.11, 0.2, 0.95, red, 0.92, 0.2, 0); sv.rotation.z = -0.95; const hd = mesh(new T.TorusGeometry(0.62, 0.08, 14, 40, PI), M(0x2b2b33, 0.5), 0, 0.5, 0); k.add(sv, hd); k.scale.setScalar(0.95); s.add(k);
    const st = Array.from({ length: 14 }, () => { const m = new T.Mesh(new T.SphereGeometry(0.16, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })); s.add(m); return m; });
    return { s, g, f, sad: -0.4, look: [0.25, 0.35], tick: (t, x) => { const a = ease(x / 0.5) - ease((x - 2.3) / 0.45); k.position.set(-4.2 + 2.05 * a, 1.25 + 0.08 * Math.sin(t * 5), 1.35); k.rotation.z = -0.42 * a; const px = k.position.x + 1.3, py = k.position.y + 0.1; st.forEach((m, i) => { const u = (t * 0.9 + i / 14) % 1; m.position.set(px + 0.18 * Math.sin(i * 3 + t * 3) * u + u * 0.2, py + u * 1.3, 1.35); m.scale.setScalar(0.35 + u * 1.3); m.material.opacity = 0.42 * (1 - u) * a; }); } };
  },
  heater() {  // a kerosene heater in a tatami room; the window slides open
    const s = new T.Scene(), g = new T.Group(), body = M(0xf2ead9, 0.4, 0, { clearcoat: 0.5 }), dark = M(0x34353b, 0.45, 0.4); s.background = new T.Color(0x2a1d16); s.environment = envOf(0xffd9ad, 0xffc58a, 0x2c1c12); s.environmentIntensity = 0.6;
    light(s, { key: 0xffdcb0, keyPos: [-3, 5, 6], k: 2.0, hemi: 0xffe2bf, ground: 0x4a3322, hk: 0.8 });
    const glow = spotPt(s, 0xff7a2a, 30, 0, -1.2, 1.8, 7);
    s.add(mesh(new T.PlaneGeometry(16, 12), M(0xd9c7a4, 0.95), 0, 1, -2.6));
    const ta = canvasTex(256, 512, (q) => { q.fillStyle = '#b3b271'; q.fillRect(0, 0, 256, 512); q.strokeStyle = 'rgba(90,95,40,.35)'; for (let y = 0; y < 512; y += 5) { q.beginPath(); q.moveTo(0, y); q.lineTo(256, y); q.stroke(); } q.fillStyle = '#2d4a35'; q.fillRect(0, 0, 16, 512); q.fillRect(240, 0, 16, 512); }, [4, 1.4]);
    const fl = mesh(new T.PlaneGeometry(16, 9), M(0xffffff, 0.85, 0, { map: ta }), 0, -2.5, 1); fl.rotation.x = -PI / 2; s.add(fl);
    const wood = M(0x6b4528, 0.6), night = new T.MeshBasicMaterial({ color: 0x23406b }); s.add(mesh(new T.PlaneGeometry(3.2, 2.5), night, 1.7, 1.35, -2.55)); [[1.7, 2.65, 3.5, 0.18], [1.7, 0.05, 3.5, 0.18], [0.02, 1.35, 0.18, 2.6], [3.4, 1.35, 0.18, 2.6]].forEach(([x, y, w, h]) => s.add(rbox(w, h, 0.22, 0.03, wood, x, y, -2.45)));
    const pane = new T.Group(); pane.add(mesh(new T.PlaneGeometry(1.5, 2.4), M(0xaed0ea, 0.08, 0, { transparent: true, opacity: 0.35 }), 0, 0, 0), rbox(0.12, 2.4, 0.1, 0.02, wood, -0.75, 0, 0), rbox(0.12, 2.4, 0.1, 0.02, wood, 0.75, 0, 0)); pane.position.set(0.9, 1.35, -2.36); s.add(pane);
    g.add(rbox(2.7, 3.7, 1.35, 0.2, body, 0, -0.45, 0), rbox(2.95, 0.16, 1.55, 0.06, dark, 0, 1.46, 0), rbox(3.0, 0.22, 1.65, 0.08, dark, 0, -2.36, 0), rbox(2.2, 1.28, 0.2, 0.1, dark, 0, -1.42, 0.62));
    const fire = new T.MeshBasicMaterial({ color: 0xff8a3c, toneMapped: false }); [-0.62, 0, 0.62].forEach((x) => { const c = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 1.0, 24), fire); c.position.set(x, -1.42, 0.72); g.add(c); });
    for (let i = 0; i < 6; i++) g.add(rbox(2.24, 0.035, 0.05, 0.012, M(0xd8dde2, 0.2, 1), 0, -1.94 + i * 0.21, 0.98)); s.add(g);
    const f = face(g, { y: 0.72, z: 0.68, s: 1.12, gap: 0.5, skin: M(0xf2ead9, 0.45), iris: 0xc8562a, mouthY: -0.76 });
    const co = Array.from({ length: 26 }, () => { const m = new T.Mesh(new T.SphereGeometry(0.42, 16, 12), new T.MeshBasicMaterial({ color: 0xb9a7c9, transparent: true, opacity: 0.1, depthWrite: false })); s.add(m); return m; });
    return { s, g, f, sad: -0.7, look: [0, 0.85], tick: (t, x, sh) => { const cue = sh.cue2 ?? 99, a = ease((x - cue) / 0.6); pane.position.x = 0.9 + 1.55 * a; fire.color.setHSL(0.055 + 0.01 * Math.sin(t * 17), 1, 0.55 + 0.05 * Math.sin(t * 23)); glow.intensity = 30 + 5 * Math.sin(t * 19); co.forEach((m, i) => { const u = (t * 0.16 + hash(i)) % 1; m.position.set((hash(i * 3) - 0.5) * 4.6 + a * u * 2, -1.6 + u * 4.2, -1.6 + hash(i * 5) * 1.2); m.scale.setScalar(0.7 + u); m.material.opacity = 0.3 * Math.sin(u * PI) * (1 - 0.9 * a); }); } };
  },
  car() {  // the back of a small car in the snow; the exhaust pipe is buried
    const s = new T.Scene(), g = new T.Group(), paint = M(0x0f8a62, 0.25, 0.1, { clearcoat: 1, clearcoatRoughness: 0.1 }), blk = M(0x1c2026, 0.5); s.background = new T.Color(0xbcd9f2); s.fog = new T.Fog(0xcfe4f6, 12, 34); s.environment = envOf(0xffffff, 0xd8ecff, 0x9fb6c9); s.environmentIntensity = 0.45;
    light(s, { key: 0xfff0d8, keyPos: [-5, 6, 6], k: 2.6, hemi: 0xdcecff, ground: 0x93a6b8, hk: 0.45 });
    const gr = mesh(new T.PlaneGeometry(60, 40), SNOW(), 0, -2.35, -8); gr.rotation.x = -PI / 2; s.add(gr);
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 4.2, h = 5 + hash(i) * 4, m = mesh(new T.ConeGeometry(3.4, h, 7), M(i % 2 ? 0xe9f3fb : 0xd7e6f3, 0.9, 0, { flatShading: true }), x, -2.6 + h / 2, -22 - hash(i + 3) * 4); m.castShadow = false; s.add(m); }
    g.add(rbox(3.0, 1.75, 2.6, 0.34, paint, 0, -0.95, -0.6), rbox(2.7, 1.75, 2.3, 0.4, paint, 0, 0.55, -0.75), rbox(2.22, 1.1, 0.12, 0.2, M(0x20303c, 0.08, 0, { clearcoat: 1 }), 0, 0.62, 0.4), rbox(3.08, 0.36, 0.5, 0.14, M(0x2a3138, 0.5), 0, -1.68, 0.62));
    [-1.22, 1.22].forEach((x) => { g.add(rbox(0.32, 0.72, 0.16, 0.1, M(0xe04536, 0.2, 0, { clearcoat: 1, emissive: 0x7a0f08, emissiveIntensity: 0.6 }), x, -0.62, 0.7)); const w = cyl(0.5, 0.5, 0.4, blk, x, -1.9, 0.1); w.rotation.z = PI / 2; g.add(w); });
    g.add(lump(1.42, 0.34, 1.25, 0, 1.5, -0.7, 4)); const ex = cyl(0.13, 0.13, 0.7, M(0xaab4bc, 0.2, 1), 0.85, -1.98, 0.95); ex.rotation.x = PI / 2; g.add(ex); s.add(g);
    const pile = lump(1.15, 0.72, 0.75, 0.9, -2.1, 1.35, 7), p2 = lump(1.3, 0.5, 0.8, -1.0, -2.3, 1.25, 9); s.add(pile, p2);
    const sh = new T.Group(); sh.add(rbox(1.0, 1.1, 0.08, 0.12, M(0xf0a52a, 0.4, 0, { clearcoat: 0.5 }), 0, 0, 0), cyl(0.055, 0.055, 2.6, M(0x8a5a34, 0.6), 0, 1.75, 0)); s.add(sh);
    const f = face(g, { y: 0.62, z: 0.46, s: 1.05, gap: 0.5, skin: paint, iris: 0x7a4b22, mouthY: -1.34, mouthZ: 0.3 }), sn = flakes(s, 200);
    return { s, g, f, sad: -0.2, look: [0, 0.75], tick: (t, x, q) => { sn(t); const a = q.cue2 !== undefined ? clamp((x - q.cue2) / 1.5) : 0, w = Math.sin(clamp(a * 2, 0, 2) * PI); pile.scale.setScalar(1 - 0.8 * ease(a)); pile.position.y = -2.1 - 0.35 * ease(a); sh.position.set(2.6 - 1.35 * ease(a * 3), -1.2 - 0.5 * Math.abs(w), 1.9); sh.rotation.set(-0.25, -0.4, -0.35 + 0.35 * w); sh.visible = a > 0; } };
  },
  raicho() {  // Raicho, the prefectural bird of Toyama in its white winter feathers: our fixed character, with a calendar of days
    const s = new T.Scene(), g = new T.Group(), fe = M(0xfbfcff, 0.9, 0, { sheen: 0.6, sheenColor: new T.Color(0xcfe0ff) }), dk = M(0x23262e, 0.55); s.background = new T.Color(0x8fc4ea); s.fog = new T.Fog(0xb9dcf3, 13, 36); s.environment = envOf(0xffffff, 0xd8ecff, 0x9fb6c9); s.environmentIntensity = 0.4;
    light(s, { key: 0xfff0d8, keyPos: [-4, 6, 7], k: 2.3, hemi: 0xdcecff, ground: 0x93a6b8, hk: 0.55 });
    const gr = mesh(new T.PlaneGeometry(60, 40), SNOW(), 0, -1.4, -8); gr.rotation.x = -PI / 2; s.add(gr);
    for (let i = 0; i < 9; i++) { const h = 6 + hash(i + 2) * 5, m = mesh(new T.ConeGeometry(4, h, 6), M(i % 2 ? 0xeaf3fb : 0xc9dcee, 0.9, 0, { flatShading: true }), (i - 4) * 4, -2.8 + h / 2, -20 - hash(i + 3) * 5); m.castShadow = false; s.add(m); }
    const bird = new T.Group(), bd = ball(1.35, fe, 0, -1.05, 0); bd.scale.set(1.02, 0.98, 0.95); bird.add(bd, ball(1.02, fe, 0, 0.42, 0.12));
    const wing = [-1, 1].map((d) => { const w = new T.Group(), m = ball(0.62, fe, 0, -0.55, 0); m.scale.set(0.34, 1.25, 0.8); w.add(m); w.position.set(d * 1.3, -0.45, 0.1); bird.add(w); return w; });
    [-0.62, 0.62].forEach((x) => { const a = ball(0.33, fe, x, -2.3, 0.45); a.scale.set(1, 0.7, 1.35); bird.add(a); });
    [-0.35, 0, 0.35].forEach((x) => { const a = ball(0.3, dk, x, -1.5, -1.35); a.scale.set(0.5, 0.35, 1.3); bird.add(a); });
    bird.scale.setScalar(0.6); bird.position.y = 0.02; g.add(bird); s.add(g, lump(1.9, 0.35, 0.9, 0, -1.5, 1.7, 4));
    const f = face(bird, { y: 0.62, z: 0.93, s: 0.86, gap: 0.45, skin: fe, iris: 0x4a2f1c, brow: 0xd8342a, mouthY: -0.74, mouthZ: 0.2, bend: 0.12 });
    const bk = mesh(new T.ConeGeometry(0.2, 0.46, 24), dk, 0, 0.36, 1.26); bk.rotation.x = PI / 2 + 0.55; bk.scale.x = 1.25; bird.add(bk);
    [-1, 1].forEach((d) => { const a = ball(0.17, dk, d * 0.24, 0.5, 1.0); a.scale.set(1.25, 0.6, 0.5); a.rotation.z = d * 0.35; bird.add(a); });  // the black line to the beak
    // the calendar: April and May, days fill up from the start to the payday (54 days later)
    const c = document.createElement('canvas'); c.width = 1100; c.height = 560; const q = c.getContext('2d'), tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    const cal = new T.Group(); cal.add(rbox(4.0, 2.1, 0.1, 0.08, M(0xffffff, 0.6), 0, 0, 0)); const pg = new T.Mesh(new T.PlaneGeometry(3.86, 1.965), new T.MeshBasicMaterial({ map: tx, toneMapped: false })); pg.position.z = 0.07; cal.add(pg); cal.scale.setScalar(0.55); cal.position.set(0, -0.72, 1.95); cal.rotation.x = -0.06; s.add(cal);
    const N = [['April', 30, 4], ['May', 31, 6]];  // 2027: 1 April is a Thursday, 1 May a Saturday
    const paint = (n, close, pay) => {
      q.fillStyle = '#fff'; q.fillRect(0, 0, 1100, 560); q.textAlign = 'center'; q.textBaseline = 'middle';
      N.forEach(([nm, len, wd], k) => {
        const x0 = 30 + k * 540; q.fillStyle = '#00255f'; q.beginPath(); q.roundRect(x0, 18, 500, 66, 14); q.fill(); q.fillStyle = '#fff'; q.font = '900 44px Nun'; q.fillText(nm, x0 + 250, 53);
        for (let d = 1; d <= len; d++) {
          const i = d - 1 + wd, x = x0 + 36 + (i % 7) * 71, y = 126 + Math.floor(i / 7) * 74, z = k * 30 + d, st = z === 1, cl = z === 30 && close, pd = z === 55 && pay;
          q.fillStyle = st ? '#037a50' : pd ? '#e5721b' : cl ? '#00255f' : z <= n ? '#ffd84d' : '#eef2f6'; q.beginPath(); q.roundRect(x - 32, y - 32, 64, 64, 12); q.fill();
          q.fillStyle = st || pd || cl ? '#fff' : '#22344c'; q.font = '900 34px Nun'; q.fillText(d, x, y + 2);
        }
      }); tx.needsUpdate = true;
    };
    return { s, g, f, sad: 0, look: [0, 0], steady: 1, tick: (t, x, sh) => {
      const L = sh.lines.map((l) => l - sh.t), end = !!sh.end, n = end ? 55 : x < L[1] ? 1 + 54 * ease(x / 1.7) : x < L[2] ? 1 + 29 * ease((x - L[1] - 1.2) / 1.6) : 30 + 25 * ease((x - L[2]) / 1.1);
      cal.visible = !end;
      paint(Math.floor(n + 0.001), end || x >= L[1] + 2.4 || (x < L[1] && n >= 30), n >= 54.99);
      wing.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.3 + 0.3 * Math.exp(-(t % 2.9) * 3) * Math.abs(Math.sin(t * 16))); });
    } };
  },
};
const sets = {}; D.shots.forEach((q) => { sets[q.set] = sets[q.set] || SETS[q.set](); });

function draw(t) {
  t = Math.min(t, D.dur - 0.001);
  let i = D.shots.findIndex((q) => t < q.t + q.d); if (i < 0) i = D.shots.length - 1;
  const q = D.shots[i], o = sets[q.set], x = t - q.t;
  const vo = D.voices.find((v) => v.shot === i && t >= v.t && t < v.t + v.mouth.length / 30);
  const m = (a) => (vo ? vo.mouth[clamp(Math.floor((a - vo.t) * 30), 0, vo.mouth.length - 1)] || 0 : 0), open = clamp((m(t) * 2 + m(t - 0.034) + m(t + 0.034)) / 3.4, i === 0 ? 0.85 * Math.exp(-t * 5) : 0);
  let L = 0; q.lines.forEach((l, n) => { if (t >= l) L = n; }); const y = t - q.lines[L], mood = q.moods[L] ?? o.sad;
  // each line starts with a jump and a cut of the camera
  const hop = Math.max(0, Math.sin(clamp(y / 0.32) * PI)) * 0.16, sq = 1 + 0.03 * open - 0.05 * Math.exp(-y * 7) + 0.008 * Math.sin(t * 3);
  o.g.scale.set(1 + (1 - sq) * 0.5, sq, 1 + (1 - sq) * 0.5); o.g.position.y = hop; o.g.rotation.set(0.05 * open, 0.07 * Math.sin(t * 1.7 + i), 0.035 * Math.sin(t * 2.6 + i) + 0.02 * open * Math.sin(t * 21));
  const bl = (t + i * 0.7) % 2.3 < 0.1 && x > 0.4 ? 1 : 0, wide = Math.exp(-y * 2.2), an = Math.max(0, -mood), sad = Math.max(0, mood);
  o.f.eyes.forEach((e) => {
    e.look.rotation.set(-0.05 + 0.05 * Math.sin(t * 1.1), 0.1 * Math.sin(t * 0.9 + 1), 0);
    const up = bl ? 1.45 : 0.42 + 0.3 * an - 0.34 * wide + 0.12 * sad; e.up.rotation.set(up - 0.95, 0, e.d * (-0.34 * an + 0.24 * sad)); e.lo.rotation.set(bl ? -0.1 : 0.72 - 0.2 * an, 0, 0);
    e.bw.position.set(0, 0.06 + 0.12 * wide - 0.14 * an + 0.03 * open, 0); e.bw.rotation.z = e.d * (0.34 * an - 0.34 * sad);
  });
  o.f.mouth(open, q.end ? 0.8 : -0.35 - 0.3 * Math.abs(mood)); o.tick(t, x, q);
  const near = q.end || o.steady ? 0 : L % 2, z = (near ? 9.2 : 10.7) - 0.35 * ease(y / 2.5), a = (i % 2 ? 1 : -1) * (0.5 - 0.25 * ease(x / q.d)) * (near ? -0.7 : 1) * (o.steady ? 0.3 : 1), shake = 0.05 * Math.exp(-y * 9);
  cam.position.set(o.look[0] + a + shake * Math.sin(t * 90), o.look[1] + 0.5 + shake * Math.cos(t * 77), z); cam.lookAt(o.look[0], o.look[1] - (near ? 0.3 : 0.45), 0);
  r.render(o.s, cam);
}
window.addEventListener('hf-seek', (e) => draw(e.detail.time)); window.LWT_DRAW = draw;
Object.values(sets).forEach((o) => r.compile(o.s, cam)); draw(0);
})();
