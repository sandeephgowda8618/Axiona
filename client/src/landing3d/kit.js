// Shared pieces: colours, easing, soft-edged shapes, printed labels, the Study Buddy bubble and speech cards.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = { ink: '#1B1E2F', blue: '#2340C4', pink: '#F2A9BB', rose: '#D9587C', wine: '#A02C54', pale: '#FBE3E9', white: '#FFFFFF', sky: '#A9B8F5', sun: '#FFC83D', lilac: '#B9A2F2', mint: '#CDEFE2' };
const COND = "'Sofia Sans Condensed','Arial Narrow',sans-serif";

// ---- small helpers
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const part = (t, start, length) => clamp((t - start) / length);
export const pop = (u) => { u = clamp(u); if (u === 0 || u === 1) return u; return 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; };   // overshoots a little
export const drop = (u) => { u = clamp(u); if (u < 0.7) return (u / 0.7) ** 2; const v = (u - 0.85) / 0.15; return 1 - 0.07 * (1 - v * v); };   // falls, then one small bounce
export const mix = (a, b, u) => a + (b - a) * u;

const plain = new Map();      // one material per plain colour, so still parts can be joined
export const mat = (color, more) => { if (more) return make(color, more); if (!plain.has(color)) plain.set(color, make(color, {})); return plain.get(color); };
const make = (color, more) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, ...more });
export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  return m;
}
export const box = (w, h, d, r, material, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, x, y, z);

export function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export const solid = (shape, depth, bevel = 0.05) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 28 });
  g.translate(0, 0, -depth / 2); return g;
};

// A flat print: draw(ctx, w, h) works in units of 1/100 of a world unit.
export function print(w, h, draw, scale = 2) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * 100 * scale); c.height = Math.round(h * 100 * scale);
  const g = c.getContext('2d'); g.scale(scale, scale); draw(g, w * 100, h * 100);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true; return m;
}
export function words(g, text, x, y, size, color, align = 'left', weight = 750) {
  g.font = `${weight} ${size}px ${COND}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y);
}
export function wrapWords(g, text, x, y, width, size, color, line = 1.08) {
  g.font = `750 ${size}px ${COND}`; let row = '';
  for (const w of text.split(' ')) { if (row && g.measureText(row + ' ' + w).width > width) { words(g, row, x, y, size, color); y += size * line; row = w; } else row = row ? row + ' ' + w : w; }
  words(g, row, x, y, size, color); return y;
}

// ---- the bubble
export function makeBubble(color = C.sun) {
  const g = new THREE.Group(), body = new THREE.Group(), face = new THREE.Group(), cap = new THREE.Group();
  body.add(mesh(new THREE.SphereGeometry(0.5, 48, 36), mat(color, { roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.18 })));
  const white = mat(C.white, { roughness: 0.3 }), ink = mat(C.ink, { roughness: 0.15, clearcoat: 1 });
  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    const w = mesh(new THREE.SphereGeometry(0.125, 24, 18), white); w.scale.set(0.85, 1.12, 0.45);
    const p = mesh(new THREE.SphereGeometry(0.068, 20, 14), ink, 0, 0, 0.045); p.scale.z = 0.4;
    const s = mesh(new THREE.SphereGeometry(0.02, 10, 8), white, 0.022, 0.03, 0.07);
    w.castShadow = p.castShadow = s.castShadow = false;
    eye.add(w, p, s); eye.position.set(side * 0.16, 0.07, 0.447); eye.rotation.y = side * 0.3; face.add(eye);
    return { eye, look: [p, s] };
  });
  const smile = mesh(new THREE.TorusGeometry(0.075, 0.017, 10, 24, Math.PI), ink, 0, -0.11, 0.485); smile.rotation.z = Math.PI; smile.castShadow = false;
  const blush = mat('#FF8FA3', { roughness: 0.6, clearcoat: 0 });
  for (const side of [-1, 1]) { const c = mesh(new THREE.SphereGeometry(0.07, 20, 14), blush, side * 0.285, -0.075, 0.4); c.scale.set(1, 0.68, 0.3); c.rotation.y = side * 0.62; c.castShadow = false; face.add(c); }
  face.add(smile); body.add(face); g.add(body);
  // graduation cap
  const cloth = mat(C.ink, { roughness: 0.6, clearcoat: 0.1 });
  const band = mesh(new THREE.CylinderGeometry(0.3, 0.335, 0.2, 40), cloth, 0, 0.44, 0);
  const top = box(0.86, 0.055, 0.86, 0.02, cloth, 0, 0.57, 0); top.rotation.y = Math.PI / 4;
  const knot = mesh(new THREE.SphereGeometry(0.045, 16, 12), mat(C.pink), 0, 0.61, 0);
  const cord = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.61, 0], [0.28, 0.62, 0.12], [0.52, 0.58, 0.2], [0.55, 0.34, 0.22]].map((p) => new THREE.Vector3(...p))), 24, 0.014, 8), mat(C.pink));
  const tassel = mesh(new THREE.CylinderGeometry(0.022, 0.05, 0.16, 14), mat(C.pink), 0.55, 0.27, 0.22);
  cap.add(band, top, knot, cord, tassel); cap.rotation.set(-0.1, 0, -0.08); body.add(cap);
  // s: { squash, blink, capSize, lookX, lookY }
  g.pose = ({ squash = 0, blink = 0, capSize = 0, lookX = 0, lookY = 0 }) => {
    body.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    body.position.y = -squash * 0.5;
    cap.scale.setScalar(Math.max(0.001, capSize)); cap.visible = capSize > 0.01;
    for (const { eye, look } of eyes) { eye.scale.y = 1 - blink * 0.9; look.forEach((m, i) => { m.position.x = lookX * 0.035 + (i ? 0.022 : 0); m.position.y = lookY * 0.035 + (i ? 0.03 : 0); }); }
  };
  g.pose({}); return g;
}

export function speech(w, h, color, draw) {      // a thick speech card with a tail; its origin is the tip of the tail
  const g = new THREE.Group(), s = rounded(w, h, Math.min(0.24, h / 2.4));
  const card = mesh(solid(s, 0.14, 0.04), mat(color), w * 0.24, h / 2 + 0.3, 0);
  const tail = new THREE.Shape(); tail.moveTo(-0.17, 0.36); tail.lineTo(0.2, 0.36); tail.lineTo(-0.02, 0.0); tail.closePath();
  const face = print(w, h, draw); face.position.set(w * 0.24, h / 2 + 0.3, 0.115);
  g.add(card, mesh(solid(tail, 0.13, 0.03), mat(color)), face); return g;
}

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Joins the still parts of a group into one mesh per material: far fewer draws.
export function bake(group) {
  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert(), sets = new Map(), out = new THREE.Group();
  group.traverse((m) => {
    if (!m.isMesh) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(back.clone().multiply(m.matrixWorld));
    const key = m.material.uuid + m.castShadow; if (!sets.has(key)) sets.set(key, { m, list: [] }); sets.get(key).list.push(g);
  });
  for (const { m, list } of sets.values()) { const j = new THREE.Mesh(mergeGeometries(list), m.material); j.castShadow = m.castShadow; j.receiveShadow = m.receiveShadow; out.add(j); }
  out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale); return out;
}
