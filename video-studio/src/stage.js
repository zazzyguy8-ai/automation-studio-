import * as THREE from './three.module.js';

export function makeRenderer(canvas, w, h) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setSize(w, h, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

export function makeScene(sky = '#5BB8F5') {
  const s = new THREE.Scene();
  s.background = new THREE.Color(sky);
  s.add(new THREE.AmbientLight(0xffffff, 1.45));
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8fd16a, 0.5);
  s.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(6, 12, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const d = 14;
  Object.assign(key.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 0.5, far: 50 });
  key.shadow.bias = -0.0012;
  s.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-7, 5, -4); s.add(fill);
  return s;
}

export function ground(scene, color = '#63C84F', size = 120) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
    new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  scene.add(m); return m;
}
