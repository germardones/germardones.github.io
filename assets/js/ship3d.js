// Barco de bloques en 3D que se desarma con el scroll (Three.js + anime.js)
import * as THREE from './three.module.min.js';
import { mergeGeometries } from './BufferGeometryUtils.js';

const H = 1.2;            // alto de un bloque
const STUD_H = 0.18, STUD_R = 0.3;
const COLORS = { R: 0xc8432c, W: 0xf3f0e4, B: 0x2c63a8, Y: 0xf4bf3a, K: 0x2b3f3a, M: 0x8a5a2b, S: 0x5f9fd8 };
const CX = 12;            // centro del barco en x

export function initShip(sec, anime) {
  const host = sec.querySelector('.ship-gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 300);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa6bd, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(14, 30, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const mats = {};
  for (const k in COLORS) mats[k] = new THREE.MeshStandardMaterial({ color: COLORS[k], roughness: 0.36, metalness: 0 });

  const cache = {};
  function brickGeo(w, d, h = H) {
    const key = w + 'x' + d + 'x' + h;
    if (cache[key]) return cache[key];
    const parts = [];
    const box = new THREE.BoxGeometry(w - 0.04, h, d - 0.04);
    box.translate(0, h / 2, 0);
    parts.push(box);
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
      const c = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 18);
      c.translate(-w / 2 + 0.5 + i, h + STUD_H / 2, -d / 2 + 0.5 + j);
      parts.push(c);
    }
    return (cache[key] = mergeGeometries(parts));
  }

  const ship = new THREE.Group();
  scene.add(ship);
  const bricks = [];
  function add(x, y, z, w, c) {
    const m = new THREE.Mesh(brickGeo(w, 1), mats[c]);
    m.position.set(x + w / 2 - CX, y * H, z);
    m.castShadow = m.receiveShadow = true;
    ship.add(m);
    bricks.push(m);
  }
  const PAT = [4, 3, 4, 2, 3];
  function row(y, z, x0, x1, c, windows = [], phase = 0) {
    let x = x0, k = phase;
    while (x < x1) {
      if (windows.includes(x)) { add(x, y, z, 1, 'B'); x++; continue; }
      const nextWin = windows.filter(v => v > x).reduce((a, b) => Math.min(a, b), x1);
      const len = Math.max(1, Math.min(PAT[k++ % PAT.length], x1 - x, nextWin - x));
      add(x, y, z, len, c); x += len;
    }
  }
  function layer(y, x0, x1, half, c, winRows = {}, ) {
    for (let z = -half; z <= half; z++) row(y, z, x0, x1, c, winRows[z] || [], (z + half + y) % PAT.length);
  }

  // Casco
  layer(0, 6, 18, 1, 'R');
  layer(1, 4, 20, 2, 'R');
  layer(2, 3, 21, 2, 'W', { '-2': [6, 10, 14, 18], '2': [6, 10, 14, 18] });
  layer(3, 2, 22, 2, 'R');
  // Cabina, techo y chimenea
  layer(4, 14, 20, 1, 'Y', { '-1': [15, 17, 19], '1': [15, 17, 19] });
  layer(5, 14, 20, 1, 'Y');
  layer(6, 13, 21, 2, 'K');
  row(7, 0, 17, 19, 'R'); row(8, 0, 17, 19, 'R');
  // Mástil, botavara, velas y bandera
  for (let y = 4; y <= 14; y++) add(7, y, 0, 1, 'M');
  row(5, 0, 8, 13, 'M');
  for (let y = 6; y <= 12; y++) row(y, 0, 8, 8 + Math.min(13 - y, 5), 'W', [], y);
  for (let y = 7; y <= 10; y++) row(y, 0, 7 - (y - 6), 7, 'W', [], y);
  row(13, 0, 8, 10, 'R'); row(14, 0, 8, 11, 'R');

  // Mar: placas azules (se quedan cuando el barco se desarma)
  const sea = [];
  const plate = brickGeo(2, 2, 0.4);
  for (let x = -14; x < 14; x += 2) for (let z = -8; z < 8; z += 2) {
    const g = plate.clone();
    g.translate(x + 1, 1.5 * H, z + 1);
    sea.push(g);
  }
  const seaMesh = new THREE.Mesh(mergeGeometries(sea), mats.S);
  seaMesh.receiveShadow = true;
  scene.add(seaMesh);

  // Desarme: de arriba hacia abajo
  const order = bricks.slice().sort((a, b) => b.position.y - a.position.y || a.position.x - b.position.x);
  const R = (a, b) => a + Math.random() * (b - a);
  const st = anime.stagger(12);
  const tl = anime.timeline({ autoplay: false });
  tl.add({
    targets: order.map(b => b.position),
    x: p => p.x * R(1.4, 2.4) + R(-5, 5),
    z: p => p.z * 3 + R(-14, 14),
    y: [
      { value: p => p.y + R(3, 9), duration: 420, easing: 'easeOutQuad' },
      { value: () => -R(4, 12), duration: 680, easing: 'easeInQuad' },
    ],
    duration: 1100, easing: 'easeInOutSine', delay: st,
  }, 0);
  tl.add({
    targets: order.map(b => b.rotation),
    x: () => R(-5, 5), y: () => R(-5, 5), z: () => R(-5, 5),
    duration: 1100, easing: 'easeInOutSine', delay: st,
  }, 0);
  tl.add({
    targets: order.map(b => b.scale),
    x: 0.001, y: 0.001, z: 0.001,
    duration: 260, easing: 'easeInQuad', delay: anime.stagger(12, { start: 840 }),
  }, 0);

  let q = 0, w = 0, h = 0;
  function size() {
    w = host.clientWidth; h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    cam.aspect = w / h;
    // aleja la cámara lo necesario para que quepa el barco a lo ancho
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), tanH = tanV * cam.aspect;
    const dist = Math.max(17 / tanH, 14.5 / tanV) / 35.3;
    cam.position.set(-17 * dist, 15 * dist, 27 * dist);
    cam.lookAt(0, 7, 0);
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', size);
  size();

  let running = false, t0 = performance.now();
  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000;
    ship.rotation.y = -0.35 + q * 1.1;
    ship.rotation.z = Math.sin(t * 1.3) * 0.025 * (1 - q);
    ship.position.y = Math.sin(t * 1.7) * 0.18;
    seaMesh.position.x = Math.sin(t * 0.6) * 0.5;
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(es => {
    const vis = es.some(e => e.isIntersecting);
    if (vis && !running) { running = true; size(); requestAnimationFrame(frame); }
    if (!vis) running = false;
  }).observe(sec);

  return {
    N: bricks.length,
    seek(v) { q = v; tl.seek(v * tl.duration); if (!running) renderer.render(scene, cam); },
  };
}
