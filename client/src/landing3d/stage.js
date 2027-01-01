// What every 3D scene of the site starts from: the label font, renderer, camera and light.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// The labels are drawn once, so wait for their font. fonts.load() finds nothing until its stylesheet has arrived, hence the retries.
export async function labelFont(signal) {
  const end = performance.now() + 2500;
  while (!signal.aborted && performance.now() < end) {
    const found = await Promise.all([650, 800].map((weight) => document.fonts.load(`${weight} 40px 'Sofia Sans Condensed'`))).catch(() => []);
    if (found.length && found.every((faces) => faces.length)) return;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

// reach: how far from the light's target shadows are drawn. Throws when WebGL is missing.
export function openStage(canvas, reach) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 90); scene.background = new THREE.Color('#FAD0DB');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.62; pm.dispose();
  const key = new THREE.DirectionalLight('#FFF4E6', 2.1); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: 2 - reach, near: 1, far: 30 }); key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.normalBias = 0.035;
  scene.add(key, key.target, new THREE.HemisphereLight('#FFFFFF', '#FFD9C2', 0.55));
  function close() {
    scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    scene.environment?.dispose(); key.dispose(); renderer.dispose(); renderer.forceContextLoss();
  }
  return { renderer, scene, camera, key, close };
}
