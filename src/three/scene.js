import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';

export const GROUND = 2400; // terrain extends far past the playable city

// Rolling hills OUTSIDE the flat city plateau. Shared by the terrain mesh
// and the forest so trees sit on the slopes. Flat near the city and along
// the shore (z → sea), swelling into wooded hills toward the horizon.
export function hillHeight(x, z) {
  const d = Math.hypot(x, z * 1.08);
  const ring = THREE.MathUtils.smoothstep(d, 300, 620);
  // hills die out well before the coastline so the sea stays an open backdrop
  const shore = 1 - THREE.MathUtils.smoothstep(z, -60, 105);
  const m = ring * shore;
  if (m <= 0.001) return 0;
  const n =
    Math.sin(x * 0.011) * Math.cos(z * 0.013) * 0.45
    + Math.sin(x * 0.023 + 1.7) * Math.cos(z * 0.019 + 0.6) * 0.25
    + Math.sin(x * 0.0052 - 0.4) * Math.cos(z * 0.0071 + 2.1) * 0.62;
  return Math.max(0, n * 0.5 + 0.5) * 48 * m;
}

export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd8dec9);
  scene.fog = new THREE.Fog(0xd8dec9, 360, 920);

  // Camera lives on the NORTH side looking south, so the sea and port
  // sit in the background at the top of the screen.
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 3000);
  camera.position.set(420, 380, -520); // intro start, far out

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  // Image-based lighting: the single biggest "rendered, not drawn" upgrade.
  // One-time PMREM bake of a neutral studio env — soft sky bounce on every
  // surface, at almost zero per-frame cost.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  pmrem.dispose();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 8);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 40;
  controls.maxDistance = 520;
  controls.maxPolarAngle = 1.32;
  controls.minPolarAngle = 0.25;
  controls.enablePan = true;
  controls.panSpeed = 0.7;
  controls.zoomToCursor = true; // zoom lands where the cursor points, not the city center
  // navigation stays within the city; the world just doesn't visually stop
  controls.addEventListener('change', () => {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -175, 175);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -175, 178);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, 60);
  });

  // ——— golden-hour light rig ———
  const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x77875c, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9a0, 2.9);
  sun.position.set(-230, 170, -140); // low warm sun → long soft shadows
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.camera.far = 900;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xa8bede, 0.3);
  fill.position.set(220, 140, 180);
  scene.add(fill);

  // ——— terrain: one seamless relief mesh — flat city plateau,
  //     wooded hills rolling toward the horizon ———
  const groundTex = makeGroundTexture();
  const groundGeo = new THREE.PlaneGeometry(GROUND, GROUND, 110, 110);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, hillHeight(pos.getX(i), pos.getZ(i)));
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0 }),
  );
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  scene.add(ground);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  // cinematic entry once the intro overlay is dismissed
  function flyIn() {
    gsap.to(camera.position, { x: 165, y: 152, z: -225, duration: 2.6, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: 0, y: 0, z: 8, duration: 2.6, ease: 'power3.inOut' });
  }

  function flyTo(pos2, target, dur = 1.6) {
    gsap.to(camera.position, { x: pos2[0], y: pos2[1], z: pos2[2], duration: dur, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: target[0], y: target[1], z: target[2], duration: dur, ease: 'power3.inOut' });
  }

  return { scene, camera, renderer, controls, flyIn, flyTo, sun, hemi };
}

function makeGroundTexture() {
  const S = 1536;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const cx = S / 2, cy = S / 2;

  // base meadow green — deeper and richer than before
  g.fillStyle = '#71914f';
  g.fillRect(0, 0, S, S);

  // organic tonal patches everywhere
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 26 + Math.random() * 130;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const tones = ['rgba(140,170,94,0.36)', 'rgba(92,122,62,0.38)', 'rgba(114,140,72,0.32)', 'rgba(80,108,56,0.3)'];
    grad.addColorStop(0, tones[i % 4]);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  // darker forest-floor blotches away from the center (under the tree belt)
  for (let i = 0; i < 190; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = S * (0.17 + Math.random() * 0.37);
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    const r = 34 + Math.random() * 120;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(44,66,36,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  // faint contour rings near the city for the model-board feel
  g.strokeStyle = 'rgba(58, 82, 40, 0.2)';
  g.lineWidth = 2;
  const rings = [[cx - 160, cy - 90, 6], [cx + 190, cy + 130, 7], [cx + 60, cy - 210, 5], [cx - 230, cy + 170, 6]];
  for (const [rx, ry, n] of rings) {
    for (let i = 1; i <= n; i++) {
      g.beginPath();
      const r = i * 22;
      for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.12) {
        const wob = Math.sin(a * 3 + i) * 5 + Math.cos(a * 5 - i * 2) * 3;
        const px = rx + Math.cos(a) * (r + wob);
        const py = ry + Math.sin(a) * (r + wob) * 0.82;
        a === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
      }
      g.stroke();
    }
  }

  // soft spotlight on the city, deep-forest vignette toward the edges
  const light = g.createRadialGradient(cx, cy, 0, cx, cy, S * 0.24);
  light.addColorStop(0, 'rgba(222,232,168,0.3)');
  light.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, S, S);

  const dark = g.createRadialGradient(cx, cy, S * 0.19, cx, cy, S * 0.62);
  dark.addColorStop(0, 'rgba(0,0,0,0)');
  dark.addColorStop(0.55, 'rgba(30,46,26,0.36)');
  dark.addColorStop(1, 'rgba(18,30,18,0.62)');
  g.fillStyle = dark;
  g.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
