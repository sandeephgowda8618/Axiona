// Six places in one long row. Each set is 22 wide: x -14 to 8, floor at y 0, back wall at z -3.2. The left part stays calm for the headline.
import * as THREE from 'three';
import { C, clamp, ease, part, pop, mix, mat, mesh, box, rounded, solid, print, words, wrapWords, speech, makeBubble, v3, bake } from './kit.js';
import { makeStudent, HIP } from './student.js';

export const WIDE = 22, SEAT = 0.78;
const LEFT = -14, WALL = -3.2, HIGH = 17, WOOD = '#D99A6C', PALEWOOD = '#F3CFA9', LEAF = '#5DB488', TAU = Math.PI * 2;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cyl = (r1, r2, h, m, x, y, z, n = 32) => mesh(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z);
const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const b = mesh(new THREE.SphereGeometry(r, 28, 20), m, x, y, z); b.scale.set(sx, sy, sz); return b; };
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };

// ---- the shell of a place: painted wall, floor, and the cut edge of the dividing wall
export function shell(floor, paint, scale = 0.7) {
  const g = new THREE.Group(), wall = print(WIDE, HIGH, (c, W, H) => paint(c, W, H, (x) => (x - LEFT) * 100, (y) => H - y * 100), scale);
  wall.material.transparent = false; wall.material.roughness = 1; wall.position.set(LEFT + WIDE / 2, HIGH / 2, WALL); g.add(wall);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, 34), new THREE.MeshStandardMaterial({ color: floor, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.set(LEFT + WIDE / 2, 0, WALL + 17); ground.receiveShadow = true; g.add(ground);
  return g;
}
const divider = () => box(0.34, HIGH, 3, 0.05, mat(C.white, { roughness: 0.8 }), LEFT, HIGH / 2, WALL + 1.45);
export const plainWall = (color, tone, motif) => (c, W, H, X, Y) => { c.fillStyle = color; c.fillRect(0, 0, W, H); c.fillStyle = c.strokeStyle = tone; motif(c, W, H, X, Y); c.fillStyle = C.white; c.fillRect(0, Y(0.3), W, 30); };
export const dots = (gap, r) => (c, W, H) => { for (let j = 0, y = 40; y < H; y += gap, j++) for (let x = j % 2 ? gap / 2 : 0; x < W; x += gap) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } };
const stripes = (gap, w) => (c, W, H) => { for (let x = 0; x < W; x += gap) c.fillRect(x, 0, w, H); };
function cloud(c, x, y, s, color = C.white) { c.fillStyle = color; c.beginPath(); for (const [a, b, r] of [[-60, 8, 34], [-18, -14, 48], [36, -4, 40], [74, 12, 28]]) { c.moveTo(x + a * s + r * s, y + b * s); c.arc(x + a * s, y + b * s, r * s, 0, TAU); } c.rect(x - 60 * s, y + 4 * s, 134 * s, 36 * s); c.fill(); }
function hill(c, W, H, base, height, k, shift, color) { c.fillStyle = color; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 12) c.lineTo(x, base - (Math.sin(x * k + shift) * 0.5 + 0.5) * height); c.lineTo(W, H); c.fill(); }
export function windowView(w, h) {
  const g = new THREE.Group(), view = print(w, h, (c, W, H) => { c.fillStyle = '#BFE4FA'; c.fillRect(0, 0, W, H); c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(W * 0.76, H * 0.24, 24, 0, TAU); c.fill(); cloud(c, W * 0.34, H * 0.3, 0.55); cloud(c, W * 0.72, H * 0.52, 0.4); hill(c, W, H, H * 0.84, 36, 0.02, 1, '#A9DBAE'); hill(c, W, H, H * 0.98, 34, 0.026, 3, '#7CC596'); }), m = mat(C.white);
  g.add(view); for (const s of [-1, 1]) g.add(box(0.16, h + 0.3, 0.2, 0.05, m, s * w / 2, 0, 0.05), box(w + 0.3, 0.16, 0.2, 0.05, m, 0, s * h / 2, 0.05)); g.add(box(0.08, h, 0.12, 0.03, m, 0, 0, 0.05), box(w + 0.6, 0.12, 0.42, 0.05, m, 0, -h / 2 - 0.1, 0.18)); return g;
}
export function plant(s = 1, pot = C.rose) {
  const g = new THREE.Group(); g.add(cyl(0.36, 0.26, 0.55, mat(pot), 0, 0.28, 0), cyl(0.4, 0.4, 0.12, mat(pot), 0, 0.54, 0));
  for (let i = 0; i < 9; i++) { const a = i * 2.4, l = ball(0.42, mat(i % 2 ? LEAF : '#86CFA4'), Math.sin(a) * 0.24, 0.98 + (i % 3) * 0.24, Math.cos(a) * 0.2, 0.26, 1, 0.12); l.rotation.set(Math.cos(a) * 0.5, a, -Math.sin(a) * 0.55); g.add(l); }
  g.scale.setScalar(s); return g;
}
export const rug = (r, color, ring, x, z, sz = 0.7) => { const g = new THREE.Group(), a = cyl(r, r, 0.04, mat(color, { roughness: 1, clearcoat: 0 }), 0, 0.02, 0, 64), b = cyl(r * 0.8, r * 0.8, 0.045, mat(ring, { roughness: 1, clearcoat: 0 }), 0, 0.025, 0, 64); a.castShadow = b.castShadow = false; g.add(a, b); g.scale.z = sz; return at(g, x, 0, z); };
const stool = (x, z, color = C.rose) => { const g = new THREE.Group(); g.add(cyl(0.42, 0.42, 0.14, mat(color), 0, SEAT - 0.07, 0), cyl(0.07, 0.07, SEAT - 0.1, mat(C.white), 0, SEAT / 2 - 0.04, 0), cyl(0.33, 0.36, 0.07, mat(C.white), 0, 0.035, 0)); return at(g, x, 0, z); };
const mug = (x, y, z, color = C.blue) => { const g = new THREE.Group(), h = mesh(new THREE.TorusGeometry(0.09, 0.026, 10, 24), mat(color), 0.17, 0.15, 0); g.add(cyl(0.15, 0.13, 0.3, mat(color), 0, 0.15, 0), cyl(0.125, 0.125, 0.01, mat('#7A4A32'), 0, 0.301, 0), h); return at(g, x, y, z, -0.5); };
const put = (g, ...still) => { const s = new THREE.Group(); s.add(...still); g.add(bake(s)); return g; };
const sitting = (s, x, z) => { s.p.set(x, SEAT - HIP + 0.1, z); s.sit = 1; };
// walks from where the student arrives up to a seat with one hop
function hopTo(s, t, from, x, z) { const u = ease(part(t, 0, 0.55)), y = SEAT - HIP + 0.1; s.p.set(mix(from.x, x, u), mix(from.y, y, u) + Math.sin(Math.PI * u) * 0.45, mix(from.z, z, u)); s.sit = part(t, 0.25, 0.3); }

// Every set returns { group, start, length, update(t, s) }. s is the student's pose; s.p is local to the set, reach points too.
// 1 ---- classroom: fill in the weeks of the roadmap
function classroom() {
  const g = shell('#F2CBA6', plainWall('#FAD0DB', '#F7C3D1', dots(110, 9)));
  const bx = -0.4, by = 2.45, bz = -0.6, X = (c) => bx - 0.22 + c * 0.53, Y = (r) => by + 0.72 - r * 0.64;
  const shape = rounded(4.5, 3.6, 0.24); for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const h = new THREE.Path(); h.absarc(X(c) - bx, Y(r) - by, 0.225, 0, TAU, true); shape.holes.push(h); }
  const face = print(4.5, 3.6, (c) => { words(c, 'Your roadmap', 24, 32, 34, C.wine); c.fillStyle = C.rose; c.fillRect(24, 56, 402, 3); [1, 2, 3, 4].forEach((n, r) => words(c, `Week ${n}`, 24, 180 - (Y(r) - by) * 100, 29, C.ink, 'left', 700)); }); at(face, bx, by, bz + 0.15);
  const legs = [-1, 1].map((s) => { const l = cyl(0.07, 0.07, 2.4, mat(WOOD), bx + s * 1.5, 0.95, bz - 0.25); l.rotation.z = s * 0.12; return l; });
  const desk = (x, z) => { const d = new THREE.Group(); d.add(box(1.5, 0.12, 0.85, 0.05, mat(PALEWOOD), 0, 1, 0)); for (const a of [-1, 1]) for (const b of [-1, 1]) d.add(cyl(0.05, 0.05, 0.95, mat(C.white), a * 0.62, 0.48, b * 0.3)); return at(d, x, 0, z); };
  const flags = []; for (let i = 0; i < 15; i++) { const t = new THREE.Shape(); t.moveTo(-0.24, 0); t.lineTo(0.24, 0); t.lineTo(0, -0.46); t.closePath(); const x = -3 + i * 0.72, m = mesh(solid(t, 0.03, 0.01), mat([C.rose, C.sun, C.blue, C.mint][i % 4]), x, 6.35 - Math.sin(((i % 7) / 7) * Math.PI) * 0.5, WALL + 0.15); flags.push(m); }
  const clock = new THREE.Group(); const rim = cyl(0.5, 0.5, 0.12, mat(C.blue), 0, 0, 0, 48), dial = cyl(0.42, 0.42, 0.13, mat(C.white), 0, 0, 0.01, 48); rim.rotation.x = dial.rotation.x = Math.PI / 2; const h1 = box(0.05, 0.3, 0.03, 0.01, mat(C.ink), 0.09, 0.08, 0.1), h2 = box(0.05, 0.22, 0.03, 0.01, mat(C.ink), -0.06, 0.07, 0.1); h1.rotation.z = -0.8; h2.rotation.z = 0.7; clock.add(rim, dial, h1, h2); at(clock, -1.7, 5.05, WALL + 0.1);
  const more = new THREE.Mesh(new THREE.PlaneGeometry(14, HIGH), new THREE.MeshStandardMaterial({ color: '#FAD0DB', roughness: 1 })), ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 34), new THREE.MeshStandardMaterial({ color: '#F2CBA6', roughness: 0.95 })); more.position.set(LEFT - 7, HIGH / 2, WALL); ground.rotation.x = -Math.PI / 2; ground.position.set(LEFT - 7, 0, WALL + 17); ground.receiveShadow = true; g.add(more, ground, mesh(new THREE.BoxGeometry(14, 0.3, 0.02), mat(C.white), LEFT - 7, 0.15, WALL));      // the first room runs on to the left for very wide screens
  put(g, at(windowView(2.2, 2.6), 3.3, 3.7, WALL + 0.1), mesh(solid(shape, 0.2, 0.03), mat(C.white, { roughness: 0.5 }), bx, by, bz), box(4.42, 3.52, 0.14, 0.05, mat(C.rose), bx, by, bz - 0.21), ...legs, box(4.7, 0.14, 0.5, 0.06, mat(WOOD), bx, 0.6, bz), ...flags, clock, desk(4.6, -1.3), at(plant(1.1, C.blue), 5.6, 0, 0.2), rug(3.1, '#F7A9BB', '#FBC6D2', 0.9, 1.1));
  g.add(face);
  const globe = new THREE.Group(); globe.add(ball(0.32, mat('#6FB9EE'), 0, 0, 0)); for (const [a, b, r] of [[0.2, 0.3, 0.17], [2.2, -0.1, 0.2], [4, 0.2, 0.16]]) globe.add(ball(r, mat(LEAF), Math.sin(a) * 0.2, b * 0.6, Math.cos(a) * 0.2)); g.add(at(globe, 4.4, 1.5, -1.3));
  const blue = mat(C.blue, { roughness: 0.25, clearcoat: 0.9 }), dot = new THREE.SphereGeometry(0.212, 28, 20), done = [4, 4, 3, 1];
  const had = new THREE.Group(); done.forEach((n, r) => { for (let c = 0; c < n; c++) had.add(mesh(dot, blue, X(c), Y(r), bz + 0.03)); }); g.add(bake(had));
  const todo = [[4, 0], [4, 1], [3, 2], [4, 2]].map(([c, r]) => { const m = mesh(dot, blue, X(c), Y(r), bz + 0.03); g.add(m); return m; });
  const pencil = new THREE.Group(), wood = mesh(new THREE.ConeGeometry(0.1, 0.28, 6), mat(PALEWOOD), 0, 0.14, 0), lead = mesh(new THREE.ConeGeometry(0.036, 0.1, 10), mat(C.ink), 0, 0.05, 0); wood.rotation.x = lead.rotation.x = Math.PI;
  pencil.add(wood, lead, cyl(0.1, 0.1, 1.15, mat(C.blue), 0, 0.85, 0, 6), cyl(0.105, 0.105, 0.1, mat('#D9DCE8'), 0, 1.47, 0), cyl(0.1, 0.1, 0.13, mat(C.rose), 0, 1.58, 0)); g.add(pencil);
  const start = v3(2.75, 0, 1.0), tip = v3(0, 0, 0), dir = v3(0, 0, 0), up = v3(0, 1, 0), hand = v3(0, 0, 0), a = v3(0, 0, 0), b = v3(0, 0, 0), from = 0.5, step = 1.25;
  const spot = (i, o) => i < 0 ? o.set(2.2, 1.7, 0.9) : i > 3 ? o.set(1.9, 2.9, 1.2) : o.set(todo[i].position.x, todo[i].position.y, bz + 0.24);
  return { group: g, start, length: 6.8, update(t, s) {
    const k = clamp(Math.floor((t - from) / step), -1, 4), u = ease(part(t, from + k * step, 0.5));
    spot(k - 1, a); spot(k, b); tip.lerpVectors(a, b, k < 0 ? 1 : u); const scrib = k >= 0 && k < 4 && u === 1 ? Math.min(1, (t - from - k * step - 0.5) / 0.6) : 0;
    if (scrib > 0 && scrib < 1) { tip.x += Math.cos(t * 26) * 0.09; tip.y += Math.sin(t * 26) * 0.09; }
    tip.z += Math.sin(Math.PI * u) * 0.25;
    todo.forEach((m, i) => { const f = pop(part(t, from + i * step + 0.55, 0.55)); m.visible = f > 0; m.scale.setScalar(Math.max(0.001, f)); });
    s.p.copy(start); s.ry = -0.8; const end = t > from + 4 * step;
    hand.set(2.25, 1.5 + (tip.y - 1.5) * 0.55, 0.95); dir.copy(hand).sub(tip).normalize(); pencil.position.copy(tip); pencil.quaternion.setFromUnitVectors(up, dir);
    s.arms = [[0.3, 0.3, 0.6], tip.clone().addScaledVector(dir, 0.95)]; s.arms = [s.arms[1], end ? [2.7, 0.4, 0.2] : [0.2, 0.3, 0.5]]; s.nod = -(tip.y - 2) * 0.18; s.turn = -0.15; s.happy = end; if (end) { s.ry = -0.25; const j = (t - from - 4 * step) * 2.1 % 1; s.p.y = 4 * j * (1 - j) * 0.35; }
  } };
}

// 2 ---- library: collect the books for the semester
function library() {
  const g = shell('#E9BE97', plainWall('#FDEFD8', '#FAE5C6', stripes(90, 40)));
  const x0 = -2.95, w = 11, rows = 5, gap = 1.12, z = WALL + 0.55, shelf = mat(WOOD, { roughness: 0.7 }), st = [divider()];
  for (let r = 0; r <= rows; r++) st.push(box(w, 0.12, 0.95, 0.03, shelf, x0 + w / 2, 0.22 + r * gap, z)); for (let i = 0; i <= 4; i++) st.push(box(0.13, rows * gap + 0.35, 1, 0.03, shelf, x0 + i * w / 4, 0.22 + rows * gap / 2, z));
  st.push(box(w, rows * gap, 0.05, 0.02, mat('#C07F55'), x0 + w / 2, 0.22 + rows * gap / 2, WALL + 0.08));
  const spots = [], tints = [C.rose, C.blue, C.sun, C.pink, C.white, '#6DBE9A', C.lilac, C.sky, '#F08A5D']; 
  const wanted = [['OS', C.blue, C.white, 0.35, 2], ['DBMS', C.pink, C.ink, 1.45, 3], ['DSA', C.sun, C.ink, -1.5, 3]];
  for (let r = 0; r < rows; r++) for (let i = 0; i < 4; i++) { let x = x0 + i * w / 4 + 0.12; const end = x0 + (i + 1) * w / 4 - 0.12; while (x < end - 0.16) { const bw = 0.12 + rnd() * 0.13, bh = 0.62 + rnd() * 0.28; if (rnd() > 0.08 && !wanted.some((k) => k[4] === r && Math.abs(k[3] - x - bw / 2) < 0.24)) spots.push([x + bw / 2, 0.28 + r * gap + bh / 2, bw, bh]); x += bw + 0.012; } }
  const many = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), tint = new THREE.Color();
  spots.forEach(([x, y, bw, bh], i) => { many.setMatrixAt(i, M.compose(v3(x, y, z + 0.05), Q, v3(bw, bh, 0.68))); many.setColorAt(i, tint.set(tints[Math.floor(rnd() * tints.length)])); }); many.receiveShadow = true; many.frustumCulled = false; g.add(many);
  const ladder = new THREE.Group(); for (const s of [-1, 1]) ladder.add(cyl(0.05, 0.05, 5.4, mat(C.white), s * 0.36, 2.7, 0)); for (let i = 0; i < 9; i++) { const r = cyl(0.035, 0.035, 0.72, mat(C.white), 0, 0.5 + i * 0.56, 0); r.rotation.z = Math.PI / 2; ladder.add(r); } at(ladder, 3.55, 0, -1.2); ladder.rotation.x = -0.17;
  const table = new THREE.Group(); table.add(cyl(0.95, 0.95, 0.12, mat(C.white), 0, 1, 0, 48), cyl(0.09, 0.09, 0.95, mat(WOOD), 0, 0.48, 0), cyl(0.5, 0.55, 0.08, mat(WOOD), 0, 0.04, 0), cyl(0.05, 0.05, 0.6, mat(C.wine), 0.35, 1.35, -0.2), cyl(0.2, 0.42, 0.36, mat(C.sun), 0.35, 1.78, -0.2), cyl(0.2, 0.22, 0.06, mat(C.wine), 0.35, 1.08, -0.2), box(0.6, 0.12, 0.45, 0.04, mat(C.lilac), -0.3, 1.12, 0.1), box(0.55, 0.1, 0.42, 0.04, mat(C.rose), -0.27, 1.23, 0.1)); at(table, 3.6, 0, 0.7);
  put(g, ...st, ladder, table, at(plant(1.35, C.rose), -2.75, 0, -1.3), rug(2.7, C.blue, '#6C83E6', 0.35, 1.0));
  const books = wanted.map(([name, color, ink, x, r]) => { const b = new THREE.Group(), cover = mat(color); b.add(bake((() => { const s = new THREE.Group(); s.add(box(1.06, 0.05, 0.74, 0.02, cover, 0, 0.115, 0), box(1.06, 0.05, 0.74, 0.02, cover, 0, -0.115, 0), box(1.06, 0.28, 0.06, 0.025, cover, 0, 0, 0.36), box(1, 0.2, 0.66, 0.01, mat('#FFFDF6'), 0, 0, -0.02)); return s; })())); const f = print(1.0, 0.26, (c) => words(c, name, 50, 14, 24, ink, 'center', 800), 3); f.position.z = 0.395; b.add(f); b.userData.home = v3(x, 0.28 + r * gap + 0.5, z + 0.05); g.add(b); return b; });
  const start = v3(0.35, 0, 1.0), from = 0.5, step = 1.15, hold = v3(0, 0, 0), aimed = v3(0, 0, 0);
  return { group: g, start, length: 5.8, update(t, s) {
    const k = Math.floor((t - from) / step); s.p.copy(start); s.ry = 0.12; let calling = null, load = 0;
    books.forEach((b, i) => { const u = ease(part(t, from + i * step, 0.95)), q = part(t, from + i * step, 0.95); hold.set(start.x + 0.08, 0.74 + i * 0.285, start.z + 0.68); b.position.lerpVectors(b.userData.home, hold, u); b.position.y += Math.sin(Math.PI * u) * 0.9; b.position.z += Math.sin(Math.PI * u) * 0.7; b.rotation.set(0, mix(0, 0.12, u) + Math.sin(Math.PI * u) * 0.8, mix(Math.PI / 2, 0, u)); b.scale.setScalar(mix(0.8, 1, u)); if (q > 0 && q < 0.75) calling = b; if (q === 1) load++; });
    const under = [v3(start.x - 0.34, 0.72, start.z + 0.62), v3(start.x + 0.48, 0.72, start.z + 0.62)];
    s.arms = calling && load === 0 ? [[0.3, 0.3, 0.6], aimed.copy(calling.position).clone()] : under; s.nod = calling ? -0.3 : load > 2 ? -0.06 : 0; s.turn = calling ? clamp((calling.position.x - start.x) * 0.35, -0.6, 0.6) : 0;
    const l = t - from - (k + 0) * step; s.squash = load && k > 0 && k <= 3 && l < 0.35 ? 0.07 * Math.sin(l / 0.35 * Math.PI) : 0; s.happy = load === 3; s.tilt = load === 3 ? Math.sin(t * 3) * 0.08 : 0;
  } };
}

// 3 ---- bedroom desk: watch the lecture and pin notes to it
function bedroom() {
  const g = shell('#F0CDA9', plainWall('#C9EDDF', '#BCE5D5', dots(130, 13)));
  const dz = -0.35, desk = new THREE.Group(); desk.add(box(3.5, 0.14, 1.5, 0.06, mat(C.white), 1.55, 1.2, dz), box(0.9, 1.05, 1.25, 0.06, mat(PALEWOOD), 2.7, 0.6, dz)); for (const zz of [-0.55, 0.55]) desk.add(cyl(0.06, 0.06, 1.15, mat(PALEWOOD), 0.0, 0.58, dz + zz)); for (const y of [0.35, 0.72]) desk.add(ball(0.05, mat(C.rose), 2.7, y, dz + 0.66));
  const lamp = new THREE.Group(), neck = cyl(0.035, 0.035, 0.9, mat(C.wine), 0.12, 0.45, 0), shade = mesh(new THREE.ConeGeometry(0.27, 0.32, 32, 1, true), mat(C.rose, { side: THREE.DoubleSide }), -0.02, 0.95, 0.05); neck.rotation.z = 0.25; shade.rotation.set(0.2, 0, -0.4); lamp.add(cyl(0.2, 0.22, 0.06, mat(C.wine), 0.22, 0.03, 0), neck, shade); at(lamp, 3.05, 1.27, dz - 0.2);
  const poster = print(1.35, 1.75, (c, W, H) => { c.fillStyle = C.sun; c.fillRect(0, 0, W, H); c.fillStyle = C.rose; c.beginPath(); c.arc(W / 2, 66, 40, 0, TAU); c.fill(); words(c, 'One more', W / 2, 128, 28, C.ink, 'center', 800); words(c, 'topic', W / 2, 154, 28, C.ink, 'center', 800); }); at(poster, 3.5, 5.1, WALL + 0.04); poster.scale.setScalar(0.85);
  const cork = new THREE.Group(); cork.add(box(4.4, 1.75, 0.1, 0.04, mat(WOOD), 0.5, 5.05, WALL + 0.08), box(4.2, 1.55, 0.12, 0.03, mat('#EBC08F', { roughness: 1, clearcoat: 0 }), 0.5, 5.05, WALL + 0.1));
  const bed = new THREE.Group(); bed.add(box(3, 0.5, 1.9, 0.12, mat(PALEWOOD), 0, 0.35, 0), box(2.9, 0.4, 1.8, 0.18, mat(C.sky, { roughness: 1 }), 0, 0.72, 0), box(0.8, 0.28, 1.3, 0.13, mat(C.white, { roughness: 1 }), 1, 0.98, 0)); at(bed, 5.9, 0, -1.9);
  put(g, divider(), desk, lamp, cork, bed, at(windowView(1.7, 1.9), 4.5, 3.05, WALL + 0.1), stool(-1.15, 0.15, C.sun), mug(0.95, 1.27, dz + 0.4, C.rose), box(1, 0.05, 0.34, 0.02, mat(C.sky), 0.45, 1.29, dz + 0.42), rug(2.9, C.pink, C.pale, 0.2, 1.2), at(plant(1, C.sun), 3.75, 0, 0.55)); g.add(poster);
  // the screen
  const mon = new THREE.Group(); mon.add(bake((() => { const s = new THREE.Group(); s.add(box(2.75, 1.75, 0.14, 0.07, mat(C.ink), 0, 0, 0), cyl(0.07, 0.07, 0.5, mat(C.white), 0, -1, -0.05), cyl(0.38, 0.42, 0.06, mat(C.white), 0, -1.2, -0.05)); return s; })()));
  const pic = print(2.55, 1.55, (c, W, H) => { c.fillStyle = C.blue; c.fillRect(0, 0, W, H); words(c, 'Splitting a virtual address', 14, 24, 21, C.white); c.fillStyle = C.pink; c.fillRect(14, 48, 138, 52); c.fillStyle = C.white; c.fillRect(155, 48, 86, 52); words(c, 'Page number', 83, 67, 18, C.ink, 'center'); words(c, '20 bits', 83, 87, 15, C.ink, 'center', 600); words(c, 'Offset', 198, 67, 18, C.ink, 'center'); words(c, '12 bits', 198, 87, 15, C.ink, 'center', 600); c.fillStyle = '#8FA2F0'; c.fillRect(14, 129, 227, 8); }, 3); pic.position.z = 0.075; const bar = mesh(new THREE.BoxGeometry(1, 0.085, 0.02), mat(C.sun), 0, -0.555, 0.085); mon.add(pic, bar); at(mon, 1.65, 2.52, dz - 0.25, -0.34); g.add(mon);
  const notes = [['04:10', C.pink], ['09:32', C.white], ['12:45', C.sun]].map(([time, color], i) => { const n = new THREE.Group(); n.add(box(1.05, 0.95, 0.05, 0.02, mat(color), 0, 0, 0), ball(0.075, mat(C.wine), 0, 0.4, 0.07)); const f = print(1.05, 0.95, (c) => { words(c, time, 52, 42, 33, C.ink, 'center', 800); c.globalAlpha = 0.45; c.fillStyle = C.ink; c.fillRect(20, 62, 66, 5); c.fillRect(20, 74, 42, 5); }); f.position.z = 0.032; n.add(f); n.userData.x = -0.85 + i * 1.35; g.add(n); return n; });
  // a sleepy cat
  const cat = new THREE.Group(), fur = mat('#F4A259', { roughness: 0.8, clearcoat: 0 }), cs = new THREE.Group(); cs.add(ball(0.42, fur, 0, 0.27, 0, 1.25, 0.72, 0.85), ball(0.25, fur, -0.42, 0.34, 0.18)); for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.09, 0.17, 4), fur, -0.42 + s * 0.13, 0.57, 0.16); cs.add(e); const lid = mesh(new THREE.TorusGeometry(0.045, 0.01, 6, 14, Math.PI), mat(C.ink), -0.42 + s * 0.09, 0.35, 0.415); lid.rotation.z = Math.PI; cs.add(lid); } const tail = mesh(new THREE.TorusGeometry(0.42, 0.075, 12, 30, 2.3), fur, 0.02, 0.1, 0.06); tail.rotation.x = Math.PI / 2; cs.add(tail); cat.add(bake(cs)); at(cat, -2.15, 0.04, 1.25); g.add(cat);
  const start = v3(-1.55, 0, 1.2), key = [v3(-0.1, 1.38, dz + 0.42), v3(-0.02, 1.36, dz + 0.72)];
  return { group: g, start, length: 7.2, update(t, s) {
    hopTo(s, t, start, -1.15, 0.15); s.ry = 0.95; const u = part(t, 0.7, 5.6), L = 2.27; bar.scale.x = Math.max(0.001, u * L); bar.position.x = -L / 2 + u * L / 2;
    let noting = false; notes.forEach((n, i) => { const a = 1.3 + i * 1.6, k = ease(part(t, a, 0.9)); n.visible = k > 0; n.position.set(mix(0.1, n.userData.x, k), mix(1.6, 5.05, k), mix(0.5, WALL + 0.22, k) + Math.sin(Math.PI * k) * 0.8); n.rotation.set((1 - k) * -1.2, (1 - k) * 2, [0.05, -0.04, 0.06][i]); n.scale.setScalar(Math.max(0.001, mix(0.35, 1, k))); if (t > a - 0.45 && t < a + 0.5) noting = true; });
    const tap = (i) => { const k = key[i].clone(); if (t > 0.6) k.y += Math.max(0, Math.sin(t * 17 + i * 3)) * (noting ? 0.09 : 0.015); return k; };
    if (t > 0.45) s.arms = [tap(1), tap(0)]; s.nod = noting ? 0.16 : -0.08; s.turn = 0.12; s.lean = 0.08; s.happy = t > 5.6; cat.scale.y = 1 + Math.sin(t * 1.8) * 0.03;
  } };
}

// 4 ---- campus garden: ask Study Buddy
function garden() {
  const g = shell('#AEDC9C', (c, W, H, X, Y) => { c.fillStyle = '#CBE9FB'; c.fillRect(0, 0, W, H); c.fillStyle = '#FFE59A'; c.beginPath(); c.arc(X(3.1), Y(5.15), 58, 0, TAU); c.fill(); cloud(c, X(-11), Y(6.4), 0.9); cloud(c, X(5.8), Y(4.7), 0.8);
    hill(c, W, H, Y(0.7), 120, 0.0042, 0.6, '#C2E6C0');
    c.fillStyle = '#F6C1A6'; c.fillRect(X(-0.6), Y(3), 420, 300); c.fillStyle = C.rose; c.beginPath(); c.moveTo(X(-0.9), Y(3)); c.lineTo(X(1.5), Y(4.25)); c.lineTo(X(3.9), Y(3)); c.fill(); c.fillStyle = C.white; for (let i = 0; i < 6; i++) c.fillRect(X(-0.35) + i * 69, Y(2.85), 22, 285); c.beginPath(); c.arc(X(1.5), Y(3.5), 24, 0, TAU); c.fill(); c.fillStyle = '#7E95EC'; for (let i = 0; i < 5; i++) c.fillRect(X(-0.02) + i * 69, Y(2.4), 26, 70);
    hill(c, W, H, Y(0.25), 85, 0.0061, 2.4, '#9FD39A'); }, 1);
  const tree = (x, z, s, color) => { const t = new THREE.Group(); t.add(cyl(0.16, 0.24, 1.7, mat('#A9744F'), 0, 0.85, 0)); for (const [a, b, c, r] of [[0, 2.5, 0, 0.95], [-0.62, 2.1, 0.1, 0.66], [0.62, 2.15, 0.1, 0.7], [0.12, 3.15, -0.05, 0.62]]) t.add(ball(r, mat(color, { roughness: 0.9, clearcoat: 0 }), a, b, c)); t.scale.setScalar(s); return at(t, x, 0, z); };
  const bench = new THREE.Group(); for (let i = 0; i < 3; i++) bench.add(box(2.1, 0.09, 0.2, 0.04, mat(WOOD), 0, SEAT - 0.05, -0.22 + i * 0.23)); for (let i = 0; i < 2; i++) bench.add(box(2.1, 0.17, 0.08, 0.04, mat(WOOD), 0, SEAT + 0.32 + i * 0.25, -0.42)); for (const s of [-1, 1]) bench.add(box(0.12, SEAT, 0.6, 0.05, mat(C.wine), s * 0.85, SEAT / 2, 0), box(0.12, 0.75, 0.1, 0.04, mat(C.wine), s * 0.85, SEAT + 0.3, -0.35)); at(bench, -1.2, 0, 0);
  const st = [divider(), bench, tree(3.9, -1.7, 1.25, LEAF), tree(6.4, -1.2, 1, '#86CFA4'), tree(-3.1, -2.4, 0.72, '#86CFA4'), rug(1.9, '#F3DDB8', '#F8E8CC', 1.4, 0.9, 0.5)];
  for (let i = 0; i < 16; i++) { const x = -3.3 + rnd() * 9, z = 1.7 + rnd() * 1.6; st.push(cyl(0.018, 0.018, 0.3, mat(LEAF), x, 0.15, z, 8), ball(0.085, mat([C.rose, C.sun, C.white, C.lilac][i % 4]), x, 0.33, z, 1, 0.75, 1)); }
  put(g, ...st);
  const buddy = makeBubble(); g.add(buddy);
  const ask = speech(2.35, 1.0, C.white, (c) => wrapWords(c, 'Why does paging need a TLB?', 20, 34, 210, 33, C.ink)); g.add(ask);
  const page = new THREE.Group(); page.add(mesh(solid(rounded(1.75, 2.2, 0.1), 0.06, 0.03), mat(C.white, { roughness: 0.6 }))); const f = print(1.75, 2.2, (c, W) => { words(c, 'Unit 3, p. 18', 16, 27, 27, C.wine, 'left', 800); c.fillStyle = C.pink; c.fillRect(16, 45, W - 32, 3); c.strokeStyle = C.blue; c.lineWidth = 3; [['CPU', 64, 0], ['TLB', 110, 1], ['Memory', 156, 0]].forEach(([s, y, on]) => { c.fillStyle = on ? C.blue : '#E9EDFC'; c.beginPath(); c.roundRect(37, y, 101, 30, 5); c.fill(); c.stroke(); words(c, s, 87, y + 16, 21, on ? C.white : C.ink, 'center'); }); c.beginPath(); for (const y of [94, 140]) { c.moveTo(87, y); c.lineTo(87, y + 16); } c.stroke(); }, 3); f.position.z = 0.064; page.add(f); g.add(page);
  const puffs = [[-2.1, 5.25, 0.72], [2.4, 4.95, 0.6]].map(([x, y, s]) => { const p = new THREE.Group(), m = mat(C.white, { roughness: 1, clearcoat: 0 }); p.add(ball(0.62, m, 0, 0, 0), ball(0.45, m, -0.65, -0.12, 0), ball(0.5, m, 0.66, -0.1, 0)); const b = bake(p); b.children.forEach((q) => { q.castShadow = false; }); b.position.set(x, y, -2.4); b.scale.setScalar(s); b.userData.x = x; g.add(b); return b; });
  const start = v3(-1.7, 0, 1.3);
  return { group: g, start, length: 7.4, update(t, s, life) {
    hopTo(s, t, start, -1.2, 0.12); s.ry = 0.62; puffs.forEach((p, i) => { p.position.x = p.userData.x + Math.sin(life * 0.14 + i * 2) * 0.7; });
    const a = pop(part(t, 0.8, 0.5)); ask.visible = a > 0; ask.scale.setScalar(Math.max(0.001, a)); ask.position.set(-1.0, 3.05, 0.4);
    const u = ease(part(t, 2.7, 1)); page.visible = u > 0; page.position.set(mix(1.1, 2.65, u), mix(1.2, 1.75, u) + Math.sin(life * 1.6) * 0.03, mix(0.2, 0.9, u)); page.rotation.set(0, mix(-2.4, -0.2, u), 0); page.scale.setScalar(Math.max(0.001, u));
    const spin = ease(part(t, 2.1, 0.7)); buddy.position.set(0.85, 1.55 + Math.sin(life * 2.1) * 0.09 + Math.sin(Math.PI * spin) * 0.35, 0.35); buddy.scale.setScalar(1.3); buddy.rotation.y = -0.25 + spin * TAU; buddy.pose({ capSize: 1, blink: life % 3.1 < 0.12 ? 1 : 0, lookX: t > 2.7 ? 0.8 : -0.8, lookY: t > 2.7 ? 0 : 0.3 });
    const wave = t > 0.6 && t < 1.9; s.arms = wave ? [[0.35, 0.15, 0.9], [2.6, 0.55 + Math.sin(t * 12) * 0.22, 0.35]] : t > 3.6 ? [v3(0.4, 1.75, 0.9), [0.4, 0.15, 0.9]] : [[0.4, 0.1, 0.9], [0.4, 0.1, 0.9]]; s.turn = 0.25; s.nod = t > 3.6 ? 0.02 + Math.max(0, Math.sin(t * 5)) * 0.1 : -0.04; s.happy = wave || t > 3.6;
  } };
}

// 5 ---- cafe: three friends in one room
function cafe() {
  const g = shell('#E8B795', plainWall('#FFDDBB', '#FFD2A8', stripes(120, 55)));
  const cx = 0.7, cz = 0.35, st = [divider(), rug(3, '#D9587C', '#EE8BA5', cx, 0.7), cyl(1.4, 1.4, 0.12, mat(C.white), cx, 1.2, cz, 56), cyl(0.12, 0.12, 1.15, mat(C.wine), cx, 0.6, cz), cyl(0.65, 0.7, 0.08, mat(C.wine), cx, 0.05, cz, 48), stool(-1.25, 0.45, C.sun), stool(cx, -1.35, C.rose), stool(2.65, 0.45, C.blue), mug(-0.1, 1.26, 0.95, C.sun), mug(1.55, 1.26, 0.85, C.blue), mug(cx - 0.55, 1.26, -0.35, C.rose)];
  st.push(box(7.5, 1.5, 0.9, 0.08, mat(C.white), 4.6, 0.75, -2.55), box(7.7, 0.14, 1.05, 0.06, mat(WOOD), 4.6, 1.55, -2.55), box(1.1, 0.95, 0.65, 0.1, mat(C.rose), 3.6, 2.1, -2.55), cyl(0.09, 0.09, 0.2, mat(C.ink), 3.6, 1.9, -2.15), box(0.7, 0.14, 0.3, 0.05, mat(C.ink), 3.6, 2.25, -2.2));
  for (let i = 0; i < 4; i++) st.push(cyl(0.15, 0.12, 0.26, mat([C.sun, C.sky, C.pink, C.mint][i]), 1.35 + i * 0.4, 1.75, -2.55)); for (const [x, y] of [[1.35, 5.3], [3.2, 5.1]]) { const s = mesh(new THREE.SphereGeometry(0.46, 32, 16, 0, TAU, 0, Math.PI / 2), mat(C.blue, { side: THREE.DoubleSide }), x, y, -0.9); st.push(s, cyl(0.018, 0.018, 9, mat(C.ink), x, y + 4.9, -0.9, 8), ball(0.17, mat('#FFF2C4', { emissive: '#FFD977', emissiveIntensity: 0.7 }), x, y + 0.05, -0.9)); }
  st.push(at(plant(1.2, C.blue), -2.9, 0, -1.9), at(plant(1, C.sun), 4.2, 0, 0.3)); put(g, ...st);
  const menu = print(2.7, 1.85, (c, W, H) => { c.fillStyle = C.wine; c.beginPath(); c.roundRect(0, 0, W, H, 12); c.fill(); words(c, 'Study cafe', W / 2, 34, 38, C.white, 'center', 800); ['Tea', 'Coffee', 'Hot chocolate'].forEach((s, i) => words(c, s, 28, 78 + i * 38, 26, C.pale, 'left', 600)); c.strokeStyle = C.pale; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(228, 78 + i * 38, 9, 0, TAU); c.stroke(); } }); at(menu, -0.95, 4.9, WALL + 0.05); g.add(menu);
  const tent = new THREE.Group(), sheet = box(1.55, 0.62, 0.04, 0.02, mat(C.pink), 0, 0, 0), label = print(1.55, 0.62, (c) => { words(c, 'Room ID', 77, 16, 15, C.wine, 'center', 650); words(c, 'STUDY-AI-7834', 77, 40, 26, C.ink, 'center', 800); }, 3); label.position.z = 0.025; tent.add(sheet, label); at(tent, cx, 1.55, 1.2); tent.rotation.x = -0.25; g.add(tent);
  const friends = [makeStudent({ skin: '#8D5A3C', hair: '#241A1C', top: '#5B7BE8', legs: '#49516F', bag: C.sun, style: 'crop', glasses: true }), makeStudent({ skin: '#F6CBAA', hair: '#7A4128', top: '#4FB286', legs: '#49516F', bag: C.sky, style: 'curly' })]; friends.forEach((f) => g.add(f)); at(friends[0], cx, SEAT - HIP + 0.1, -1.35, -0.05); at(friends[1], 2.65, SEAT - HIP + 0.1, 0.45, -0.75);
  const says = [speech(1.15, 0.72, C.white, (c) => { for (const x of [31, 57, 83]) { c.beginPath(); c.arc(x, 36, 8, 0, 7); c.fillStyle = C.ink; c.fill(); } }), speech(1.15, 0.72, C.white, (c) => words(c, '?', 57, 39, 58, C.wine, 'center', 800)), speech(1.15, 0.72, C.white, (c) => { c.strokeStyle = C.blue; c.lineWidth = 11; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(37, 38); c.lineTo(52, 52); c.lineTo(80, 22); c.stroke(); })]; says.forEach((s) => g.add(s));
  const start = v3(-1.7, 0, 1.6), beat = [[0.9, 0], [2.6, 1], [4.2, 2]], heads = [[-1.35, 3.0, 0.5], [cx - 0.1, 3.4, -1.2], [2.1, 3.0, 0.5]], rest = [[0.75, 0.05, 0.75], [0.75, 0.05, 0.75]], up = [[2.5, 0.5, 0.4], [0.75, 0.05, 0.75]];
  return { group: g, start, length: 7, update(t, s, life) {
    hopTo(s, t, start, -1.25, 0.45); s.ry = 0.7; const who = beat.findLast(([a]) => t >= a)?.[1] ?? -1, all = t > 5.3;
    friends.forEach((f, i) => f.pose({ sit: 1, arms: who === i + 1 || all ? up : rest, happy: who === i + 1 || all, blink: (life + 1.3 + i) % 3.3 < 0.12, turn: i === 0 ? (who === 0 ? -0.45 : who === 2 ? 0.45 : 0) : who === 1 ? 0.15 : -0.1, nod: Math.sin(life * 1.7 + i * 2) * 0.03, tilt: Math.sin(life * 1.1 + i) * 0.04 }, s.k));
    s.arms = who === 0 || all ? [[0.75, 0.05, 0.75], [2.5, 0.5, 0.4]] : rest; s.happy = who === 0 || all; s.turn = who === 2 ? 0.25 : 0;
    says.forEach((q, i) => { const a = beat[i][0], u = pop(part(t, a, 0.4)) * (1 - ease(part(t, a + (i === 2 ? 9 : 1.55), 0.2))); q.visible = u > 0.01; q.scale.setScalar(Math.max(0.001, u)); q.position.set(...heads[i]); });
  } };
}

// 6 ---- hilltop: climb the roadmap
function hilltop() {
  const g = shell('#B5DFA6', (c, W, H, X, Y) => { c.fillStyle = '#FFE8BF'; c.fillRect(0, 0, W, H); c.fillStyle = '#FFC96B'; c.beginPath(); c.arc(X(0.8), Y(4.2), 170, 0, TAU); c.fill(); const peak = (x, h, w, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(X(x - w), Y(0)); c.lineTo(X(x), Y(h)); c.lineTo(X(x + w), Y(0)); c.fill(); c.fillStyle = C.white; c.beginPath(); c.moveTo(X(x - w * 0.2), Y(h * 0.8)); c.lineTo(X(x), Y(h)); c.lineTo(X(x + w * 0.2), Y(h * 0.8)); c.lineTo(X(x + w * 0.07), Y(h * 0.75)); c.lineTo(X(x - w * 0.05), Y(h * 0.82)); c.fill(); };
    peak(3.4, 4.6, 3.6, '#C9B6F0'); peak(-1.6, 3.4, 2.9, '#D8C9F5'); peak(6.6, 3.6, 3, '#B9A2F2'); cloud(c, X(-1.7), Y(5.8), 0.85, '#FFF8EA'); cloud(c, X(5.2), Y(5.9), 0.8, '#FFF8EA'); cloud(c, X(-12), Y(6.6), 0.8, '#FFF8EA'); hill(c, W, H, Y(0.2), 95, 0.0052, 1.7, '#9FD39A'); }, 1);
  const steps = [0.45, 0.8, 1.15, 1.5, 1.85, 2.2], X = (i) => -2.6 + i * 0.95, T = (i) => steps[i], bars = [], z = 0;
  steps.forEach((_, i) => { const b = new THREE.Group(), H = T(i); b.add(box(0.9, H, 1.25, 0.1, mat([C.rose, C.pink][i % 2]), 0, H / 2, 0)); const n = print(0.86, 0.36, (c) => words(c, `Week ${i + 1}`, 43, 19, 24, i % 2 ? C.ink : C.white, 'center', 800)); n.position.set(0, H - 0.23, 0.632); b.add(n); b.position.set(X(i), 0, z); g.add(b); bars.push(b); });
  const st = [divider(), cyl(0.045, 0.045, 3.1, mat(C.white), 2.95, 1.55, -0.35), ball(0.1, mat(C.sun), 2.95, 3.15, -0.35)]; for (let i = 0; i < 14; i++) { const x = -3.2 + rnd() * 9, zz = 1.5 + rnd() * 1.6; st.push(cyl(0.018, 0.018, 0.28, mat(LEAF), x, 0.14, zz, 8), ball(0.08, mat([C.white, C.rose, C.sun][i % 3]), x, 0.31, zz, 1, 0.75, 1)); } for (const [x, s] of [[4.6, 0.8], [5.7, 1.1], [-3.15, 0.6]]) { const tr = new THREE.Group(); tr.add(cyl(0.12, 0.15, 0.6, mat('#A9744F'), 0, 0.3, 0)); for (let i = 0; i < 3; i++) tr.add(mesh(new THREE.ConeGeometry(0.85 - i * 0.2, 1.1, 28), mat(i % 2 ? '#74C39A' : LEAF, { roughness: 0.9, clearcoat: 0 }), 0, 1 + i * 0.62, 0)); tr.scale.setScalar(s); st.push(at(tr, x, 0, -1.6)); } put(g, ...st);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.7, 16, 4), new THREE.MeshStandardMaterial({ color: C.blue, side: THREE.DoubleSide, roughness: 0.8 })); cloth.geometry.translate(0.575, 0, 0); cloth.position.set(2.98, 2.72, -0.35); cloth.castShadow = true; const flat = cloth.geometry.attributes.position.clone(); g.add(cloth);
  const sign = speech(1.75, 0.88, C.white, (c) => { words(c, 'Week 6', 87, 33, 39, C.ink, 'center', 800); words(c, 'finished', 87, 64, 21, C.wine, 'center', 650); }); g.add(sign);
  const N = 70, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.15, 0.015), new THREE.MeshStandardMaterial({ roughness: 0.6 }), N), tint = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = v3(0, 0, 0), one = v3(1, 1, 1), way = []; for (let i = 0; i < N; i++) { way.push([rnd() * TAU, 1.2 + rnd() * 2.3, 3 + rnd() * 2.6, rnd() * 9]); bits.setColorAt(i, tint.set([C.rose, C.blue, C.sun, C.lilac, '#6DBE9A'][i % 5])); } bits.frustumCulled = false; g.add(bits);
  const start = v3(-3.5, 0, 0.9), from = 0.45, step = 0.68;
  return { group: g, start, length: 7, update(t, s, life) {
    bars.forEach((b, i) => { const l = t - (from + i * step + step * 0.85); b.scale.y = Math.max(0.02, pop(part(t, -0.6 + i * 0.07, 0.5)) * (l > 0 ? 1 - 0.09 * Math.exp(-l * 6) * Math.cos(l * 18) : 1)); });
    const k = clamp(Math.floor((t - from) / step), -1, 5), u = k < 0 ? 0 : part(t, from + k * step + 0.1, step - 0.18), e = ease(u), A = k <= 0 ? start : v3(X(k - 1), T(k - 1), z + 0.1), B = k < 0 ? start : v3(X(k), T(k), z + 0.1);
    s.p.lerpVectors(A, B, e); s.p.y += Math.sin(Math.PI * e) * 0.75; const air = u > 0 && u < 1, top = k === 5 && u === 1, c = t - from - 6 * step;
    s.ry = top ? 0.05 : 0.95; s.arms = air ? [[-0.5, 0.9, 0.3], [-0.5, 0.9, 0.3]] : top ? [[2.7, 0.45, 0.15], [2.7, 0.45, 0.15]] : [[0, 0.35, 0.5], [0, 0.35, 0.5]]; s.squash = !air && !top && k >= 0 && u === 0 ? 0.13 : 0; s.happy = air || top; s.cap = pop(part(c, 0.1, 0.4)); if (top) { const j = c * 1.7 % 1; if (c > 0.3) s.p.y += 4 * j * (1 - j) * 0.28; }
    const q = pop(part(c, 0.35, 0.4)); sign.visible = q > 0; sign.scale.setScalar(Math.max(0.001, q)); sign.position.set(-0.15, 4.4, 0.35);
    const pos = cloth.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const x = flat.getX(i); pos.setZ(i, Math.sin(x * 4.5 - life * 5) * 0.11 * x); } pos.needsUpdate = true; cloth.geometry.computeVertexNormals();
    bits.visible = c > 0.1; if (c > 0.1) { const f = c - 0.1; way.forEach(([a, r, v, w], i) => { P.set(X(5) + Math.cos(a) * r * f * 0.9, Math.max(0.05, T(5) + 2 + v * f - 3.6 * f * f), Math.sin(a) * r * f * 0.45 + 0.3); Q.setFromEuler(E.set(w + f * 5, w * 2 + f * 4, w)); bits.setMatrixAt(i, M.compose(P, Q, one)); }); bits.instanceMatrix.needsUpdate = true; }
  } };
}

export const buildSets = () => [classroom, library, bedroom, garden, cafe, hilltop].map((f, i) => { const s = f(); s.x = i * WIDE; s.group.position.x = s.x; return s; });
