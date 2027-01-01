// Toy stages for the map reels (owner 2027-01-02: "make the Toyama version of this", a map that flies from company to company). Our own drawings:
// a round wooden table that stands on the map with one big thing on it that shows what the company makes. No logos, no real buildings.
// window.LWT_STAGE(THREE, kind, colour) -> { g, move(t) }; the table has radius 1. Used by tools/map_scene.js when a shot has "stage".
window.LWT_STAGE = (T, kind, main) => {
  const g = new T.Group(), top = new T.Group(); top.position.y = 0.14; g.add(top);
  const NAVY = 0x0b2447, WHITE = 0xffffff, YEL = 0xffd84d, GREY = 0xb8c4d0, DARK = 0x44546a, ORG = 0xff8a4c, WOOD = 0xe9c48f;
  const mat = (c) => new T.MeshLambertMaterial({ color: c }), put = (geo, c, x = 0, y = 0, z = 0, p = top) => { const m = new T.Mesh(geo, c.isMaterial ? c : mat(c)); m.position.set(x, y, z); p.add(m); return m; };
  const box = (w, h, d, c, x, y, z, p) => put(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, p);  // y = the bottom
  const cyl = (r, h, c, x, y, z, p, r2 = r) => put(new T.CylinderGeometry(r2, r, h, 40), c, x, y + h / 2, z, p);
  const ball = (r, c, x, y, z, p) => put(new T.SphereGeometry(r, 28, 20), c, x, y, z, p);
  const tube = (pts, r, c, p = top) => put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((a) => new T.Vector3(...a))), 40, r, 10), c, 0, 0, 0, p);
  const face = (f, w = 256, h = 256) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.MeshLambertMaterial({ map: t }); };
  const person = (x, z, c, k = 1) => { const q = new T.Group(); cyl(0.055, 0.15, c, 0, 0, 0, q, 0.035); ball(0.052, 0xffd9b8, 0, 0.2, 0, q); const h = ball(0.056, YEL, 0, 0.215, 0, q); h.scale.y = 0.72; q.position.set(x, 0, z); q.scale.setScalar(k); top.add(q); return q; };
  // the table: wood, a band in the company's colour, a soft shadow
  cyl(1, 0.14, WOOD, 0, 0, 0, g); cyl(1.03, 0.07, main, 0, 0.02, 0, g); cyl(0.93, 0.012, 0xfdf6e8, 0, 0.14, 0, g);
  const sh = new T.Mesh(new T.CircleGeometry(1.22, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x061c3c, transparent: true, opacity: 0.34, depthWrite: false })); sh.position.y = 0.004; g.add(sh);
  let move = () => {};
  if (kind === 'bridge') {  // an arch bridge over a river
    box(1.7, 0.02, 0.62, 0x5cb8ea, 0, 0.01, 0.05); for (const x of [-0.62, 0.62]) box(0.16, 0.34, 0.5, GREY, x, 0, 0.05);
    box(1.72, 0.07, 0.42, DARK, 0, 0.34, 0.05); box(1.72, 0.012, 0.02, WHITE, 0, 0.41, 0.05);
    for (const z of [-0.14, 0.24]) { const A = []; for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1; A.push([u * 0.78, 0.41 + 0.56 * (1 - u * u), z]); } tube(A, 0.045, main); for (let i = 1; i < 12; i++) { const u = i / 12 * 2 - 1, h = 0.56 * (1 - u * u); cyl(0.014, h, WHITE, u * 0.78, 0.41, z); } }
    const car = new T.Group(); box(0.2, 0.07, 0.12, YEL, 0, 0, 0, car); box(0.11, 0.06, 0.1, WHITE, -0.01, 0.07, 0, car); car.position.set(0, 0.42, 0.13); top.add(car);
    person(-0.45, 0.62, main); move = (t) => { car.position.x = -0.7 + ((t * 0.34) % 1) * 1.4; };
  } else if (kind === 'zip') {  // a big zip that opens and closes
    const back = new T.Group(); back.rotation.x = -0.42; back.position.set(0, 0.06, 0.42); top.add(back);
    const L = [], R = [], N = 13, H = 1.08; for (const d of [-1, 1]) for (let i = 0; i < N; i++) (d < 0 ? L : R).push([box(0.13, 0.05, 0.07, YEL, 0, 0, 0, back), box(0.36, H / N + 0.006, 0.045, main, 0, 0, 0, back)]);
    const s = new T.Group(); box(0.3, 0.2, 0.15, GREY, 0, 0, 0, s); box(0.1, 0.36, 0.04, WHITE, 0, -0.3, 0.09, s); box(0.05, 0.1, 0.05, NAVY, 0, -0.02, 0.09, s); back.add(s);
    move = (t) => { const c = 0.5 + 0.3 * Math.sin(t * 1.7); s.position.set(0, c * H, 0.02); [L, R].forEach((a, k) => a.forEach(([tooth, tape], i) => { const u = (i + 0.5) / N, o = Math.max(0, u - c - 0.06), x = (k ? 1 : -1) * (0.03 + o * o * 0.8 + o * 0.3); tooth.position.set(x + (k ? 0.03 : -0.03), u * H + (k ? 0.02 : -0.02), 0); tape.position.set(x + (k ? 0.24 : -0.24), u * H, 0); })); };
    person(0.68, 0.5, ORG);
  } else if (kind === 'machine') {  // a machine tool that cuts a gear
    box(1.25, 0.9, 0.62, WHITE, -0.08, 0, -0.16); box(1.27, 0.14, 0.64, main, -0.08, 0.78, -0.16); box(0.74, 0.5, 0.06, NAVY, -0.24, 0.2, 0.14); box(0.24, 0.34, 0.06, DARK, 0.4, 0.34, 0.17); box(0.18, 0.13, 0.02, 0x7fe0c0, 0.4, 0.5, 0.21);
    const gear = new T.Group(); cyl(0.2, 0.09, YEL, 0, -0.045, 0, gear); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const b = box(0.09, 0.09, 0.07, YEL, Math.cos(a) * 0.22, -0.045, Math.sin(a) * 0.22, gear); b.rotation.y = -a; } cyl(0.07, 0.1, DARK, 0, -0.05, 0, gear); gear.rotation.x = Math.PI / 2; const hold = new T.Group(); hold.add(gear); hold.position.set(-0.24, 0.43, 0.24); top.add(hold);
    const bit = cyl(0.035, 0.2, GREY, -0.24, 0.66, 0.24), sp = [0, 1, 2, 3, 4, 5].map(() => ball(0.022, ORG, 0, 0, 0)); person(0.62, 0.42, main);
    move = (t) => { hold.rotation.z = t * 2.4; bit.position.y = 0.75 + 0.03 * Math.sin(t * 9); sp.forEach((m, i) => { const f = (t * 1.6 + i / 6) % 1, a = i * 1.9; m.position.set(-0.24 + Math.cos(a) * f * 0.34, 0.66 + f * 0.26 - f * f * 0.42, 0.3 + f * 0.2); m.scale.setScalar(1.05 - f); }); };
  } else if (kind === 'crane') {  // a building going up under a tower crane
    for (let i = 0; i < 4; i++) { box(0.72, 0.045, 0.56, GREY, -0.22, i * 0.25, 0.08); if (i < 3) for (const x of [-0.53, 0.09]) for (const z of [-0.14, 0.3]) box(0.055, 0.25, 0.055, main, x, i * 0.25, z); } box(0.3, 0.2, 0.03, 0x8fd0f0, -0.36, 0.05, 0.34); box(0.3, 0.2, 0.03, 0x8fd0f0, -0.05, 0.05, 0.34);
    for (let i = 0; i < 11; i++) { const b = box(0.1, 0.012, 0.1, NAVY, 0.52, i * 0.12, -0.2); b.rotation.y = 0; } for (const x of [-0.05, 0.05]) for (const z of [-0.05, 0.05]) box(0.02, 1.3, 0.02, YEL, 0.52 + x, 0, -0.2 + z);
    const a = new T.Group(); a.position.set(0.52, 1.3, -0.2); top.add(a); box(1.2, 0.05, 0.06, YEL, -0.42, 0, 0, a); box(0.16, 0.12, 0.12, DARK, 0.2, -0.05, 0, a); box(0.14, 0.14, 0.12, WHITE, 0, -0.14, 0.08, a); const rope = box(0.014, 1, 0.014, NAVY, -0.74, 0, 0, a), load = box(0.34, 0.05, 0.06, ORG, -0.74, 0, 0, a);
    person(0.2, 0.66, main); person(-0.02, 0.0, ORG, 0.8).position.y = 0.8;
    move = (t) => { a.rotation.y = 0.3 * Math.sin(t * 1.1) + 0.12; const l = 0.26 + 0.1 * Math.sin(t * 1.7); rope.scale.y = l; rope.position.y = -l / 2; load.position.y = -l; };
  } else if (kind === 'robot') {  // a robot arm that lifts a box
    cyl(0.3, 0.12, DARK, -0.25, 0, 0); cyl(0.22, 0.18, main, -0.25, 0.12, 0); const a = new T.Group(); a.position.set(-0.25, 0.34, 0); top.add(a);
    const arm = new T.Group(); a.add(arm); ball(0.16, main, 0, 0, 0, arm); box(0.17, 0.66, 0.17, WHITE, 0, 0.02, 0, arm); const el = new T.Group(); el.position.y = 0.7; arm.add(el); ball(0.14, main, 0, 0, 0, el); const f = box(0.13, 0.6, 0.13, WHITE, 0, 0, 0, el); const w = new T.Group(); w.position.y = 0.62; el.add(w); ball(0.09, main, 0, 0, 0, w); box(0.24, 0.05, 0.1, DARK, 0, 0.05, 0, w); for (const x of [-0.1, 0.1]) box(0.035, 0.16, 0.08, DARK, x, 0.1, 0, w); box(0.17, 0.17, 0.17, YEL, 0, 0.12, 0, w);
    for (const [x, y] of [[0.42, 0], [0.64, 0], [0.53, 0.2]]) box(0.19, 0.19, 0.19, [ORG, YEL, ORG][Math.round(y * 5) + (x > 0.6 ? 1 : 0)], x, y, 0.36); const ring = put(new T.TorusGeometry(0.17, 0.05, 14, 40), GREY, -0.6, 0.22, 0.5); for (let i = 0; i < 8; i++) ball(0.034, WHITE, -0.6 + Math.cos(i * 0.785) * 0.1, 0.22 + Math.sin(i * 0.785) * 0.1, 0.5); person(0.1, 0.72, ORG);
    move = (t) => { a.rotation.y = 0.5 * Math.sin(t * 1.3) - 0.15; arm.rotation.z = -0.25 + 0.12 * Math.sin(t * 1.9); el.rotation.z = -1.25 + 0.16 * Math.sin(t * 1.9 + 1); w.rotation.z = -1.6 - 0.1 * Math.sin(t * 1.9); };
  } else if (kind === 'flask') {  // a round flask, a beaker and white powder
    const glass = (o) => new T.MeshLambertMaterial({ color: 0xe6f6ff, transparent: true, opacity: o, depthWrite: false }), l = ball(0.37, main, -0.14, 0.42, 0); l.geometry = new T.SphereGeometry(0.37, 32, 20, 0, 6.3, 1.45, 1.7); const lid = cyl(0.366, 0.01, 0x9ff0cf, -0.14, 0.46, 0);
    ball(0.41, glass(0.4), -0.14, 0.42, 0); cyl(0.11, 0.56, glass(0.5), -0.14, 0.76, 0); put(new T.TorusGeometry(0.12, 0.025, 10, 30).rotateX(Math.PI / 2), WHITE, -0.14, 1.32, 0); cyl(0.26, 0.05, DARK, -0.14, 0, 0);
    cyl(0.17, 0.3, glass(0.45), 0.5, 0, 0.3); cyl(0.15, 0.16, ORG, 0.5, 0.01, 0.3); put(new T.ConeGeometry(0.22, 0.2, 30), WHITE, 0.42, 0.1, -0.35); const b = Array.from({ length: 9 }, () => ball(0.035, WHITE, 0, 0, 0)); person(-0.62, 0.52, main);
    move = (t) => b.forEach((m, i) => { const f = (t * 0.55 + i / 9) % 1; m.position.set(-0.14 + 0.07 * Math.sin(i * 2.4 + t * 2) * (1 - f * 0.3), 0.3 + f * 1.15, 0.07 * Math.cos(i * 1.7)); m.scale.setScalar(0.6 + f * 0.7); });
  } else if (kind === 'brass') {  // shining brass bars and a tap
    const GOLD = new T.MeshPhongMaterial({ color: 0xe0a93a, specular: 0xfff2c0, shininess: 70 }), rod = (x, y) => { const m = put(new T.CylinderGeometry(0.1, 0.1, 1.15, 30).rotateX(Math.PI / 2), GOLD, x, y, -0.02); return m; }, rows = [[-0.62, -0.41, -0.2, 0.01], [-0.515, -0.305, -0.095], [-0.41, -0.2], [-0.305]], all = rows.flatMap((r, j) => r.map((x) => rod(x, 0.1 + j * 0.18)));
    for (const z of [-0.45, 0.4]) { box(1, 0.02, 0.06, NAVY, -0.3, 0, z); } cyl(0.16, 0.05, GOLD, 0.5, 0, 0.1); cyl(0.07, 0.5, GOLD, 0.5, 0, 0.1); tube([[0.5, 0.5, 0.1], [0.5, 0.72, 0.16], [0.5, 0.74, 0.36], [0.5, 0.56, 0.44]], 0.065, GOLD); const h = box(0.4, 0.05, 0.07, main, 0.5, 0.74, 0.06), d = ball(0.05, 0x5cb8ea, 0.5, 0.5, 0.45); person(0.12, 0.66, main);
    move = (t) => { h.rotation.y = 0.5 * Math.sin(t * 1.6); const f = (t * 1.1) % 1; d.position.y = 0.48 - f * f * 0.44; d.scale.setScalar(f < 0.1 ? f * 10 : 1); all.forEach((m, i) => { m.scale.setScalar(1); m.position.z = -0.02 + 0.03 * Math.sin(t * 1.5 + i); }); };
  } else if (kind === 'bank') {  // a small bank and coins that pile up
    box(1, 0.08, 0.66, GREY, -0.2, 0, -0.16); box(0.9, 0.06, 0.58, WHITE, -0.2, 0.08, -0.16); box(0.74, 0.5, 0.36, 0xf3e7cf, -0.2, 0.14, -0.22); for (const x of [-0.52, -0.31, -0.09, 0.12]) cyl(0.045, 0.5, WHITE, x, 0.14, 0.06); box(0.94, 0.08, 0.6, main, -0.2, 0.64, -0.16);
    const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.3); put(new T.ExtrudeGeometry(s, { depth: 0.56, bevelEnabled: false }), main, -0.2, 0.72, -0.44); cyl(0.09, 0.03, YEL, -0.2, 0, 0).geometry = new T.CylinderGeometry(0.09, 0.09, 0.03, 30).rotateX(Math.PI / 2); top.children.at(-1).position.set(-0.2, 0.84, 0.14); box(0.16, 0.3, 0.03, NAVY, -0.2, 0.14, -0.03);
    const c = []; for (let k = 0; k < 3; k++) for (let i = 0; i < [5, 9, 7][k]; i++) c.push([cyl(0.13, 0.05, i % 2 ? 0xf0b93a : YEL, [0.42, 0.62, 0.3][k], 0, [0.5, 0.18, 0.62][k] + (k === 2 ? 0.14 : 0)), i, k]); person(-0.66, 0.42, ORG);
    move = (t, x) => c.forEach(([m, i, k]) => { const f = Math.min(1, Math.max(0, (x - 0.9 - i * 0.13 - k * 0.1) / 0.25)); m.visible = f > 0; m.position.y = 0.03 + i * 0.054 + (1 - f) * (1 - f) * 0.9; });
  } else if (kind === 'chip') {  // a green board with tiny parts, made big
    const b = new T.Group(); b.rotation.x = 0.34; b.position.set(0, 0.24, -0.05); top.add(b); box(1.4, 0.06, 1, 0x0f8a5f, 0, 0, 0, b); cyl(0.05, 0.3, DARK, -0.5, 0, -0.42); cyl(0.05, 0.3, DARK, 0.5, 0, -0.42);
    box(0.42, 0.1, 0.42, NAVY, -0.3, 0.06, -0.12, b); box(0.2, 0.004, 0.2, 0x7fe0c0, -0.3, 0.16, -0.12, b); for (let i = 0; i < 6; i++) for (const z of [-0.37, 0.13]) box(0.035, 0.03, 0.09, GREY, -0.47 + i * 0.068, 0.06, z, b);
    for (const [x, z, c] of [[0.2, -0.3, 0xd9b48a], [0.5, -0.3, 0xd9b48a], [0.2, 0.02, main], [0.5, 0.02, 0xd9b48a], [0.35, 0.32, main], [-0.1, 0.34, 0xd9b48a]]) { box(0.13, 0.1, 0.12, c, x, 0.06, z, b); for (const d of [-0.08, 0.08]) box(0.04, 0.105, 0.125, WHITE, x + d, 0.06, z, b); }
    const q = [[[-0.05, 0], [0.1, 0], [0.1, -0.3], [0.6, -0.3]], [[-0.3, 0.16], [-0.3, 0.42], [0.35, 0.42], [0.35, 0.32]], [[-0.05, -0.12], [0.35, -0.12], [0.35, 0.02], [0.62, 0.02]]], e = []; for (const p of q) for (let i = 1; i < p.length; i++) { const [a, z] = p[i - 1], [c, d] = p[i]; box(Math.abs(c - a) + 0.02, 0.006, Math.abs(d - z) + 0.02, 0xa8f0c8, (a + c) / 2, 0.06, (z + d) / 2, b); }
    for (let i = 0; i < 3; i++) e.push(ball(0.045, YEL, 0, 0, 0, b)); person(-0.45, 0.68, main); person(0.3, 0.74, ORG);
    move = (t) => e.forEach((m, k) => { const p = q[k], f = ((t * 0.5 + k * 0.3) % 1) * (p.length - 1), i = Math.floor(f), u = f - i; m.position.set(p[i][0] + (p[i + 1][0] - p[i][0]) * u, 0.1, p[i][1] + (p[i + 1][1] - p[i][1]) * u); });
  } else if (kind === 'patch') {  // a pain-relief patch on a big arm, and its packet
    const skin = 0xf0bd94, arm = put(new T.CapsuleGeometry(0.24, 0.95, 12, 30).rotateZ(Math.PI / 2), skin, -0.05, 0.27, 0.3); put(new T.CylinderGeometry(0.245, 0.245, 0.42, 30, 1, true, -0.9, 1.8).rotateZ(Math.PI / 2).rotateX(0.35), new T.MeshLambertMaterial({ color: WHITE, side: T.DoubleSide }), -0.05, 0.275, 0.305).scale.setScalar(1.05);
    const pack = new T.Group(); pack.position.set(-0.28, 0.02, -0.34); pack.rotation.x = -0.14; top.add(pack); const art = face((x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = `#${new T.Color(main).getHexString()}`; x.fillRect(0, 0, w, 74); x.fillRect(0, h - 26, w, 26); x.fillStyle = '#e8f5ef'; x.fillRect(56, 104, 144, 96); x.strokeStyle = '#9ab'; x.lineWidth = 5; x.strokeRect(56, 104, 144, 96); x.fillStyle = '#fff'; x.fillRect(112, 16, 32, 44); x.fillRect(106, 22, 44, 32); }); box(0.86, 1.02, 0.1, WHITE, 0, 0, 0, pack); put(new T.PlaneGeometry(0.86, 1.02), art, 0, 0.51, 0.052, pack);
    const s = new T.Group(); box(0.4, 0.3, 0.02, WHITE, 0, 0, 0, s); box(0.4, 0.05, 0.024, main, 0, 0, 0, s); top.add(s); person(0.72, 0.5, main);
    move = (t) => { s.position.set(0.5, 0.52 + 0.09 * Math.sin(t * 2), -0.1); s.rotation.set(-0.1, -0.35 + 0.25 * Math.sin(t * 1.3), 0.12 * Math.sin(t * 2)); };
  }
  const k = { bridge: 0.74, zip: 0.76, machine: 0.76, crane: 0.6, robot: 0.66, flask: 0.66, brass: 0.86, bank: 0.86, patch: 0.74 }[kind] || 1;  // nothing may reach the title
  top.scale.setScalar(k);
  return { g, move };
};
