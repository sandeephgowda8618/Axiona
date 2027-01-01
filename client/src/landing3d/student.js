// The student: a small jointed character. pose() takes targets, and every joint eases towards them.
import * as THREE from 'three';
import { C, mat, mesh, box, bake, v3 } from './kit.js';

const DOWN = v3(0, -1, 0), SIZE = 1.12;
export const HIP = 0.62 * SIZE;

export function makeStudent({ skin = '#E9B08A', hair = '#3B2A2A', top = C.sun, legs = '#3D5BD9', bag = '#2F9E86', style = 'short', glasses = false } = {}) {
  const g = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const S = mat(skin, { roughness: 0.55, clearcoat: 0.1 }), H = mat(hair, { roughness: 0.6, clearcoat: 0.2 }), T = mat(top, { roughness: 0.75, clearcoat: 0 }), L = mat(legs, { roughness: 0.8, clearcoat: 0 }), W = mat(C.white), I = mat(C.ink, { roughness: 0.2 }), B = mat(bag, { roughness: 0.6 });
  const blob = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const b = mesh(new THREE.SphereGeometry(r, 28, 20), m, x, y, z); b.scale.set(sx, sy, sz); return b; };
  const limb = (r, len, m) => mesh(new THREE.CapsuleGeometry(r, len, 6, 18), m, 0, -len / 2, 0);

  // body, hood and backpack
  const chest = new THREE.Group();
  chest.add(mesh(new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.375, 0.05], [0.385, 0.2], [0.35, 0.48], [0.27, 0.72], [0.14, 0.84], [0, 0.86]].map((p) => new THREE.Vector2(...p)), 40), T));
  chest.scale.z = 0.86;
  const hood = mesh(new THREE.TorusGeometry(0.235, 0.095, 14, 36), T, 0, 0.8, -0.03); hood.rotation.x = Math.PI / 2 + 0.22;
  const still = new THREE.Group(); still.add(chest, hood, box(0.36, 0.17, 0.08, 0.04, T, 0, 0.2, 0.305));
  for (const s of [-1, 1]) { still.add(mesh(new THREE.CapsuleGeometry(0.014, 0.16, 4, 8), W, s * 0.075, 0.62, 0.285)); const strap = mesh(new THREE.TorusGeometry(0.27, 0.042, 10, 28, Math.PI), B, s * 0.21, 0.45, 0.02); strap.rotation.set(0, Math.PI / 2, 0); strap.rotation.z = 0; strap.scale.set(1.12, 1.18, 1); still.add(strap); }
  still.add(box(0.6, 0.72, 0.32, 0.13, B, 0, 0.42, -0.42), box(0.42, 0.3, 0.14, 0.06, mat(C.pale), 0, 0.27, -0.59));
  torso.add(bake(still));

  // head
  const face = new THREE.Group();
  face.add(blob(0.6, S, 0, 0, 0, 1, 0.94, 0.94)); for (const s of [-1, 1]) face.add(blob(0.12, S, s * 0.59, -0.08, 0, 0.6, 1, 0.8));
  face.add(blob(0.035, S, 0, -0.12, 0.575));
  const cut = mesh(new THREE.SphereGeometry(0.645, 44, 28, 0, Math.PI * 2, 0, 1.62), mat(hair, { roughness: 0.6, clearcoat: 0.2, side: THREE.DoubleSide }), 0, 0.03, -0.035); cut.rotation.x = -0.62; face.add(cut);
  const lock = (r, x, y, z, tilt, sx = 1, sy = 1, sz = 1) => { const b = blob(r, H, x, y, z, sx, sy, sz); b.rotation.z = tilt; face.add(b); };
  for (const s of [-1, 1]) lock(0.13, s * 0.555, 0.2, 0.1, 0, 0.42, 1.05, 0.9);      // short sideburns, ears clear
  if (style === 'short') {      // swept up to one side, with a few spikes on top
    for (const [x, y, z, r, a] of [[-0.36, 0.42, 0.33, 0.17, 0.9], [-0.17, 0.49, 0.39, 0.19, 0.75], [0.05, 0.52, 0.41, 0.2, 0.6], [0.26, 0.49, 0.36, 0.18, 0.45]]) lock(r, x, y, z, a, 0.72, 1.25, 0.72);
    for (const [x, y, z, a] of [[-0.25, 0.63, 0.08, 0.5], [0.0, 0.69, 0.06, 0.15], [0.23, 0.65, 0.03, -0.3], [-0.12, 0.66, -0.2, 0.35], [0.14, 0.65, -0.24, -0.25]]) lock(0.15, x, y, z, a, 0.62, 1.2, 0.62);
  }
  if (style === 'curly') for (const [x, y, z, r] of [[-0.38, 0.4, 0.29, 0.17], [-0.17, 0.48, 0.38, 0.18], [0.07, 0.5, 0.39, 0.18], [0.3, 0.45, 0.33, 0.17], [-0.42, 0.52, 0.02, 0.18], [-0.17, 0.66, 0.13, 0.2], [0.12, 0.67, 0.12, 0.2], [0.4, 0.54, 0.02, 0.18], [-0.24, 0.62, -0.23, 0.2], [0.05, 0.69, -0.2, 0.2], [0.29, 0.6, -0.25, 0.19]]) lock(r, x, y, z, 0);
  if (style === 'crop') {      // short sides, a flat top and a straight hairline
    for (let i = 0; i < 7; i++) { const a = (i - 3) / 3; lock(0.125, a * 0.4, 0.44 - Math.abs(a) * 0.05, 0.42 - a * a * 0.12, 0, 1, 0.8, 0.7); }
    const flat = box(0.86, 0.3, 0.78, 0.14, H, 0, 0.59, -0.06); flat.rotation.x = -0.08; face.add(flat);
  }
  for (const s of [-1, 1]) { const c = blob(0.09, mat(new THREE.Color(skin).lerp(new THREE.Color('#E8604F'), 0.3).getStyle(), { roughness: 0.8, clearcoat: 0 }), s * 0.37, -0.2, 0.435, 0.75, 0.5, 0.3); c.rotation.y = s * 0.68; face.add(c); const brow = mesh(new THREE.CapsuleGeometry(0.029, 0.1, 4, 8), H, s * 0.22, 0.165, 0.545); brow.rotation.z = Math.PI / 2 - s * 0.14; face.add(brow); if (glasses) { const r = mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 32), I, s * 0.21, -0.02, 0.575); r.rotation.y = s * 0.26; face.add(r); } }
  if (glasses) { const bridge = mesh(new THREE.CapsuleGeometry(0.016, 0.08, 4, 8), I, 0, 0, 0.61); bridge.rotation.z = Math.PI / 2; face.add(bridge); }
  head.add(bake(face));
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.add(blob(0.088, I, 0, 0, 0, 0.86, 1.22, 0.4), blob(0.028, W, 0.026, 0.045, 0.034), blob(0.014, W, -0.024, -0.035, 0.036)); e.children.forEach((m) => { m.castShadow = false; }); e.position.set(s * 0.21, -0.02, 0.53); e.rotation.y = s * 0.3; head.add(e); return e; });
  const smile = mesh(new THREE.TorusGeometry(0.08, 0.018, 10, 24, Math.PI), mat(C.wine), 0, -0.215, 0.537); smile.rotation.z = Math.PI; smile.castShadow = false;
  const laugh = mesh(new THREE.SphereGeometry(0.115, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#6B2338'), 0, -0.2, 0.515); laugh.scale.set(1, 0.95, 0.35); laugh.castShadow = false; head.add(smile, laugh);
  // graduation cap
  const capParts = new THREE.Group(), cloth = mat(C.ink, { roughness: 0.6, clearcoat: 0.1 }), lid = box(1.12, 0.065, 1.12, 0.025, cloth, 0, 0.17, 0); lid.rotation.y = Math.PI / 4;
  capParts.add(mesh(new THREE.CylinderGeometry(0.46, 0.53, 0.3, 40), cloth), lid, blob(0.05, mat(C.pink), 0, 0.21, 0), mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(0, 0.21, 0), v3(0.4, 0.22, 0.2), v3(0.66, 0.17, 0.3), v3(0.7, -0.12, 0.32)]), 24, 0.017, 8), mat(C.pink)), mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.2, 14), mat(C.pink), 0.7, -0.2, 0.32));
  const cap = bake(capParts); cap.position.set(0, 0.52, -0.08); cap.rotation.set(-0.14, 0, -0.06); head.add(cap);
  head.position.y = 1.3; torso.add(head);

  // arms and legs: a pivot, an upper part, a second pivot, a lower part
  const arms = [-1, 1].map((s) => { const a = new THREE.Group(), e = new THREE.Group(), lower = new THREE.Group(); a.position.set(s * 0.32, 0.66, 0); a.add(limb(0.115, 0.24, T), e); e.position.y = -0.26; lower.add(limb(0.112, 0.18, T), blob(0.115, S, 0, -0.3, 0)); e.add(bake(lower)); torso.add(a); return { a, e, s, q: new THREE.Quaternion() }; });
  const legParts = [-1, 1].map((s) => { const a = new THREE.Group(), k = new THREE.Group(), lower = new THREE.Group(); a.position.set(s * 0.17, 0.62, 0); a.add(limb(0.145, 0.2, L), k); k.position.y = -0.27; lower.add(limb(0.135, 0.14, L), box(0.27, 0.17, 0.43, 0.08, W, 0, -0.26, 0.07), box(0.285, 0.06, 0.45, 0.028, mat(C.blue), 0, -0.325, 0.07)); k.add(bake(lower)); body.add(a); return { a, k }; });
  torso.position.y = 0.56; body.add(torso); g.add(body); g.scale.setScalar(SIZE);

  const now = { lean: 0, turn: 0, nod: 0, tilt: 0, squash: 0, cap: 0, hip: [0, 0], knee: [0, 0], elbow: [0, 0], stretch: 1 }, q = new THREE.Quaternion(), d = v3(0, 0, 0), eu = new THREE.Euler();
  // p: { run (phase or null), sit, lean, turn, nod, tilt, squash, cap, happy, blink, arms: [right, left], stretch (longer arms, to reach the face) } — an arm is a world point to reach for, or [swing, out, bend]
  g.pose = (p, k = 1) => {
    const go = (key, v) => { now[key] += ((v ?? 0) - now[key]) * k; return now[key]; }, run = p.run ?? null;
    torso.rotation.x = go('lean', (p.lean ?? 0) + (run === null ? 0 : 0.2)); const q0 = go('squash', p.squash); body.scale.set(1 + q0 * 0.4, 1 - q0, 1 + q0 * 0.4);
    head.rotation.set(go('nod', (p.nod ?? 0) - (run === null ? 0 : 0.16)), go('turn', p.turn), go('tilt', p.tilt));
    body.position.y = run === null ? 0 : Math.abs(Math.sin(run)) * 0.13;
    legParts.forEach(({ a, k: knee }, i) => { const w = run === null ? 0 : Math.sin(run + i * Math.PI), sit = p.sit ?? 0; now.hip[i] += ((run === null ? -1.45 * sit : -w * 0.95) - now.hip[i]) * (run === null ? k : 1); now.knee[i] += ((run === null ? 1.4 * sit : 0.35 + Math.max(0, -Math.cos(run + i * Math.PI)) * 1.15) - now.knee[i]) * (run === null ? k : 1); a.rotation.x = now.hip[i]; knee.rotation.x = now.knee[i]; });
    g.updateWorldMatrix(true, false); torso.updateWorldMatrix(true, false);
    now.stretch += ((p.stretch ?? 1) - now.stretch) * k;
    arms.forEach((arm, i) => {
      arm.a.scale.y = now.stretch;
      const want = p.arms?.[i]; let bend = 0.25;
      if (run !== null) { q.setFromEuler(eu.set(Math.sin(run + i * Math.PI) * 0.95, 0, arm.s * 0.22)); bend = 1.35; }
      else if (want?.isVector3) { d.copy(want); torso.worldToLocal(d).sub(arm.a.position).normalize(); q.setFromUnitVectors(DOWN, d); bend = 0; }
      else { const [swing, out, b] = want ?? [0, 0.2, 0.25]; q.setFromEuler(eu.set(-swing, 0, arm.s * out)); bend = b; }
      arm.a.quaternion.slerp(q, run === null ? k : Math.min(1, k * 2)); now.elbow[i] += (bend - now.elbow[i]) * k; arm.e.rotation.x = -now.elbow[i];
    });
    const c = go('cap', p.cap); cap.visible = c > 0.02; cap.scale.setScalar(Math.max(0.001, c));
    laugh.visible = !!p.happy; smile.visible = !p.happy; eyes.forEach((e) => { e.scale.y = p.blink ? 0.1 : 1; });
  };
  g.pose({}); return g;
}
