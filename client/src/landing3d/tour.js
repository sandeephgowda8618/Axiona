// The self-playing 3D tour on the landing page: one long row of places, and a student who runs from each to the next.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildSets } from './sets.js';
import { makeStudent } from './student.js';
import { clamp, ease } from './kit.js';

const RUN = 2.3, CUT = 0.8;     // seconds to run next door, or to cut to any other place

// The labels are drawn once, so wait for their font. fonts.load() finds nothing until its stylesheet has arrived, hence the retries.
async function labelFont(signal) {
  const end = performance.now() + 2500;
  while (!signal.aborted && performance.now() < end) {
    const found = await Promise.all([650, 800].map((weight) => document.fonts.load(`${weight} 40px 'Sofia Sans Condensed'`))).catch(() => []);
    if (found.length && found.every((faces) => faces.length)) return;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

// canvas, veil: elements of the page. first: the place to start in. signal: abort it to stop loading.
// on: { scene(index), progress(0..1), moving(bool), playing(bool), failed() }
// Resolves to { go(index), setPlaying(bool), release() }, or null when it was aborted. Rejects when WebGL is missing.
export async function createTour({ canvas, veil, first = 0, paused = false, signal, on }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  await labelFont(signal);
  if (signal.aborted) return null;
  const stop = new AbortController(), listen = (target, name, run) => target.addEventListener(name, run, { signal: stop.signal, passive: name === 'pointermove' });
  let now = first, before = -1, t = 0, playing = !paused && !still.matches, change = 1, dirty = true, moving = false;
  function show(n) {
    before = now; now = (n + sets.length) % sets.length; t = 0;
    change = before === now || still.matches ? 1 : 0; dirty = true; on.scene(now); on.progress(0);
  }
  function setPlaying(value) { playing = value; dirty = true; }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 90); scene.background = new THREE.Color('#FAD0DB');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.62; pm.dispose();
  const key = new THREE.DirectionalLight('#FFF4E6', 2.1); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -7, near: 1, far: 30 }); key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.normalBias = 0.035;
  scene.add(key, key.target, new THREE.HemisphereLight('#FFFFFF', '#FFD9C2', 0.55));

  const sets = buildSets(), student = makeStudent(); sets.forEach((s) => scene.add(s.group)); scene.add(student);
  const pose = { p: new THREE.Vector3(), k: 1 }, from = new THREE.Vector3(), to = new THREE.Vector3(), eye = new THREE.Vector3(), local = new THREE.Vector3();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }; let drag = 0, speed = 0, held = null, ry = 0;

  let ratio = Math.min(devicePixelRatio || 1, 2), W = 0, H = 0, far = 17;
  function fit() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H;
    const wide = W > 900 && W / H > 1.15, units = wide ? Math.max(7.7, 7.6 * H / (W * 0.6)) : Math.max(7.4 * H / (H * 0.56) * 0.92, 7.5 * H / W);
    far = units / (2 * Math.tan(THREE.MathUtils.degToRad(13)));
    camera.setViewOffset(W, H, wide ? -W * 0.19 : 0, wide ? H * 0.0 : H * 0.17, W, H); camera.updateProjectionMatrix(); dirty = true;
  }
  canvas.addEventListener('pointerdown', (e) => { held = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (held !== null) { speed = (held - e.clientX) * 0.012; drag = clamp(drag + speed, -3.2, 3.2); held = e.clientX; dirty = true; } });
  for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, () => { held = null; });
  listen(window, 'pointermove', (e) => { if (e.pointerType !== 'touch') { pointer.tx = e.clientX / innerWidth * 2 - 1; pointer.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

  let life = 1, camX = 0, left = 0;       // left: the place whose props still show while the student runs away
  function reset(k) { pose.sit = pose.lean = pose.turn = pose.nod = pose.tilt = pose.squash = pose.cap = pose.ry = 0; pose.run = null; pose.happy = false; pose.arms = null; pose.k = k; pose.blink = !still.matches && life % 3.4 < 0.12; }
  function act(s, time, k) { reset(k); s.update(time, pose, life); pose.p.x += s.x; pose.arms?.forEach((a) => { if (a.isVector3) a.x += s.x; }); }
  function draw(dt, snap = false) {
    life += dt; const s = sets[now], k = 1 - Math.exp(-dt * 5), joints = snap ? 1 : 1 - Math.exp(-dt * 15);
    pointer.x += (pointer.tx - pointer.x) * k; pointer.y += (pointer.ty - pointer.y) * k;
    if (held === null) { drag += speed; speed *= Math.exp(-dt * 6); drag = clamp(drag * Math.exp(-dt * 1.1), -3.2, 3.2); }
    const time = still.matches ? s.length - 0.5 : t, next = change < 1 && now === before + 1; let want;
    if (change < 1) change = Math.min(1, change + dt / (next ? RUN : CUT));
    if (change < 1 && next) {
      act(s, 0, joints); to.copy(pose.p); reset(joints);
      const u = change < 0.5 ? 2 * change * change : 1 - 2 * (1 - change) ** 2; student.position.lerpVectors(from, to, u); student.position.y = from.y * (1 - ease(change / 0.16)) + to.y * ease((change - 0.9) / 0.1);
      student.position.z = from.z + (2.3 - from.z) * ease(change / 0.2) + (to.z - 2.3) * ease((change - 0.75) / 0.25);
      camX = sets[before].x + (s.x - sets[before].x) * u; pose.run = student.position.x * 2.1; pose.happy = true; want = 1.12; veil.style.opacity = 0;
    } else {
      const cutting = change < 0.5 && before >= 0, shown = cutting ? sets[before] : s; if (cutting) { veil.style.opacity = ease(change * 2.4); act(shown, left, joints); } else { veil.style.opacity = change < 1 ? ease((1 - change) * 2) : 0; act(s, time, joints); }
      camX = shown.x; student.position.copy(pose.p); want = pose.ry; if (change === 1) { from.copy(pose.p); left = time; }
    }
    const running = next && change < 0.74; if (running !== moving) { moving = running; on.moving(running); }
    ry += (want - ry) * (snap ? 1 : 1 - Math.exp(-dt * 10)); student.rotation.y = ry; student.pose(pose, pose.k);
    sets.forEach((x) => { x.group.visible = Math.abs(x.x - camX - 3) < 26; });
    const sway = still.matches ? 0 : pointer.x * 0.45 + Math.sin(life * 0.4) * 0.15; eye.set(camX + sway + drag, 2.75 + far * 0.14 - (still.matches ? 0 : pointer.y * 0.25), far); camera.position.copy(eye); camera.lookAt(camX + (sway + drag) * 0.12, 2.75, 0);
    key.position.set(camX - 5, 11, 9.5); key.target.position.set(camX + 0.5, 1, -0.5);
    renderer.render(scene, camera);
  }

  let visible = true, last = 0, raf = 0, slow = 0, seen = 0, lost = false;
  function loop(stamp) {
    raf = 0; if (!visible || document.hidden || lost) return;
    const ms = last ? stamp - last : 16, dt = Math.min(ms / 1000, 0.05); last = stamp;
    if (still.matches) { if (dirty) { dirty = false; draw(0.016, true); } }
    else {
      if (playing && change >= 1 && held === null) { t += dt; const len = sets[now].length; if (t >= len) show(now + 1); }
      on.progress(Math.min(1, t / sets[now].length));
      draw(dt);
      if (++seen > 40 && ms < 250) { slow = ms > 23 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 30 && ratio > 0.8) { ratio *= 0.8; slow = seen = 0; key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; fit(); } }
    }
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };
  const sizes = new ResizeObserver(() => { fit(); if (W && !lost) draw(0); }), views = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
  sizes.observe(canvas); views.observe(canvas);
  listen(document, 'visibilitychange', wake);
  listen(still, 'change', () => { setPlaying(!still.matches); on.playing(!still.matches); });
  listen(canvas, 'webglcontextlost', (e) => { e.preventDefault(); if (!lost) { lost = true; on.failed(); } });
  function release() {
    lost = true; cancelAnimationFrame(raf); stop.abort(); sizes.disconnect(); views.disconnect();
    scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    scene.environment?.dispose(); key.dispose(); renderer.dispose(); renderer.forceContextLoss();
  }
  fit(); sets.forEach((s) => { s.group.visible = true; s.update(s.length - 0.4, { p: new THREE.Vector3(), k: 1 }, 1); });
  try { await renderer.compileAsync(scene, camera); } catch { /* compiles on first draw */ }
  if (signal.aborted) { release(); return null; }
  t = 0; draw(0, true); wake();
  return { go: show, setPlaying, release };
}
