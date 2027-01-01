// The student in the school hallway beside the login form. He watches the form and reacts to it.
import * as THREE from 'three';
import { labelFont, openStage } from './stage.js';
import { bake, box, C, clamp, makeBubble, mat, mesh, solid, v3 } from './kit.js';
import { dots, plainWall, plant, rug, shell, windowView } from './sets.js';
import { makeStudent } from './student.js';

function hallway() {
  const g = shell('#F2CBA6', plainWall('#FAD0DB', '#F7C3D1', dots(110, 9))), still = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const x = -4.4 + i * 1.02, color = [C.blue, C.sun, C.rose, '#4FB286', C.lilac][i % 5], paint = mat(color);
    still.add(box(1, 3.3, 0.9, 0.05, paint, x, 1.75, -2.7), box(0.86, 3.08, 0.08, 0.04, paint, x, 1.75, -2.24), box(0.07, 0.36, 0.08, 0.03, mat(C.white), x + 0.3, 1.75, -2.16), box(1, 0.1, 0.86, 0.02, mat(C.ink), x, 0.06, -2.7));
    for (let k = 0; k < 3; k++) still.add(box(0.46, 0.05, 0.03, 0.012, mat(C.white), x, 2.95 - k * 0.14, -2.19));
  }
  for (let i = 0; i < 16; i++) { const t = new THREE.Shape(); t.moveTo(-0.24, 0); t.lineTo(0.24, 0); t.lineTo(0, -0.46); t.closePath(); still.add(mesh(solid(t, 0.03, 0.01), mat([C.rose, C.sun, C.blue, C.mint][i % 4]), -5.4 + i * 0.72, 5.75 - Math.sin(((i % 6) / 6) * Math.PI) * 0.45, -3)); }
  const pot = plant(1.15, C.blue); pot.position.set(-1.95, 0, -0.9); const view = windowView(2, 1.5); view.position.set(-1.3, 4.65, -3.1);
  still.add(pot, view, rug(2.1, '#F7A9BB', '#FBC6D2', 0.1, 0.2)); g.add(bake(still)); return g;
}

// signal: abort it to stop loading. onFailed: the graphics were lost.
// Resolves to { set(mood), react('no' | 'hop'), release() }, or null when aborted. Rejects when WebGL is missing.
// mood: { look: null or 0..1 along the text being typed, hide: cover the eyes, busy: run on the spot }
export async function createGreeter({ canvas, signal, onFailed }) {
  await labelFont(signal);
  if (signal.aborted) return null;
  const still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), { renderer, scene, camera, key, close } = openStage(canvas, 6);
  const student = makeStudent(), buddy = makeBubble(); scene.add(hallway(), student, buddy);
  key.position.set(-4, 8.5, 8); key.target.position.set(0, 1.2, 0); buddy.scale.setScalar(0.85);

  let mood = { look: null, hide: false, busy: false }, act = null, actAt = 0, life = 0, run = 0, ratio = Math.min(devicePixelRatio || 1, 2), W = 0, H = 0, slow = 0, raf = 0, last = 0, visible = true, lost = false, dirty = true;
  const eyes = [v3(-0.23, 2.03, 0.9), v3(0.23, 2.03, 0.9)], rest = [0, 0.22, 0.3];

  function fit() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H;
    const units = Math.max(W / H > 1.1 ? 3.7 : 5.6, 4.4 * H / W), far = units / (2 * Math.tan(THREE.MathUtils.degToRad(13)));
    camera.position.set(0.25, 1.9 + far * 0.08, far); camera.lookAt(0.05, W / H > 1.1 ? 1.65 : 2.05, 0); camera.updateProjectionMatrix(); dirty = true;
  }
  function draw(dt, snap) {
    life += dt; const since = life - actAt, p = { arms: [rest, rest], blink: life % 3.6 > 3.48, tilt: Math.sin(life * 1.3) * 0.03 };
    if (act && since > (act === 'no' ? 1.1 : 0.55)) act = null;
    let y = 0, face = 0.05;
    if (mood.busy && !snap) { run += dt * 13; p.run = run; p.happy = true; }
    else if (mood.hide) { p.arms = eyes; p.stretch = 1.62; p.blink = true; p.nod = 0.06; }
    else if (mood.look !== null) { p.turn = -0.62 + mood.look * 0.34; p.nod = 0.1; face = -0.22; }
    else if (life < 3.2 && !snap) { p.arms = [[2.6, 0.55 + Math.sin(life * 11) * 0.22, 0.35], rest]; p.happy = true; }
    else p.turn = -0.12;
    if (act === 'no') { p.turn = Math.sin(since * 17) * 0.42; p.nod = 0.12; p.blink = true; p.arms = [rest, rest]; p.stretch = 1; }
    if (act === 'hop') { const u = clamp(since / 0.5); y = 4 * u * (1 - u) * 0.42; p.arms = [[-0.4, 0.9, 0.3], [-0.4, 0.9, 0.3]]; p.happy = true; }
    student.position.y = y; student.rotation.y += (face - student.rotation.y) * (snap ? 1 : 1 - Math.exp(-dt * 9)); student.pose(p, snap ? 1 : 1 - Math.exp(-dt * 14));
    const beat = life % 4.2, hop = still.matches || beat > 0.6 ? 0 : Math.sin(beat / 0.6 * Math.PI) * 0.3;
    buddy.position.set(1.42, 3.4 + 0.425 + hop, -2.35); buddy.rotation.y = -0.25; buddy.pose({ squash: beat > 0.6 && beat < 1 ? 0.18 * Math.exp(-(beat - 0.6) * 9) : 0, blink: mood.hide || life % 2.9 < 0.12 ? 1 : 0, lookX: -0.7, lookY: -0.6 });
    renderer.render(scene, camera);
  }
  function loop(stamp) {
    raf = 0; if (!visible || document.hidden || lost) return;
    const ms = last ? stamp - last : 16; last = stamp;
    if (still.matches) { if (dirty) { dirty = false; draw(0, true); } }
    else { draw(Math.min(ms / 1000, 0.05), false); slow = ms > 23 && ms < 250 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 40 && ratio > 0.8) { ratio *= 0.8; slow = 0; fit(); } }
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && !lost) { last = 0; raf = requestAnimationFrame(loop); } };
  const sizes = new ResizeObserver(() => { fit(); if (W && !lost) draw(0, still.matches); }), views = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
  function release() { lost = true; cancelAnimationFrame(raf); stop.abort(); sizes.disconnect(); views.disconnect(); close(); }
  document.addEventListener('visibilitychange', wake, { signal: stop.signal });
  still.addEventListener('change', () => { dirty = true; }, { signal: stop.signal });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!lost) { lost = true; onFailed(); } }, { signal: stop.signal });

  fit(); try { await renderer.compileAsync(scene, camera); } catch { /* compiles on first draw */ }
  if (signal.aborted) { release(); return null; }
  sizes.observe(canvas); views.observe(canvas); draw(0, true); wake();
  return {
    set(next) { mood = { ...mood, ...next }; dirty = true; },
    react(name) { act = still.matches ? null : name; actAt = life; dirty = true; },
    release
  };
}
