/* ============================================================
   DIALEGO 3D DRIVE — 초1~고3 120스테이지 · 송도 3D 드라이브
   Three.js r160 로컬 번들 · 외부 요청 0 · 개인정보 0
   ============================================================ */
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './gltfloader.js';
import { GRADES, BANKS } from './questions.js?v=20261215c';

/* ---------------- helpers ---------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const LANES = [-3.5, 0, 3.5];
const ROAD_HALF = 7;
const GATE_Z0 = -150;
const GATE_Z1 = -2.2;
const CYCLE = 12;
const SPAN = 260;
const PER_STAGE = 5;

/* ---------------- renderer / scene ---------------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd3e8f8, 55, 285);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
camera.position.set(0, 5.1, 12.2);
const camTarget = new THREE.Vector3(0, 1.15, -12);
camera.lookAt(camTarget);

const hemi = new THREE.HemisphereLight(0xdcefff, 0x6b6a52, 1.05);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff2cf, 2.3);
sunLight.position.set(-45, 90, -70);
scene.add(sunLight);
const amb = new THREE.AmbientLight(0xffffff, 0.18);
scene.add(amb);
// 카메라를 따라오는 약한 채움광 — 뒤에서 차체가 검게 죽지 않게
const fillLight = new THREE.DirectionalLight(0xdfeaff, 0.55);
scene.add(fillLight);
scene.add(fillLight.target);

/* ---------------- canvas texture utils ---------------- */
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTexture(c, repX = 1, repY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",system-ui,sans-serif';

function softDotTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.55)') {
  const c = cv(128, 128), g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, mid);
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const DOT_TEX = softDotTexture();

/* ---------------- sky / stars / sun ---------------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x2a76d2) },
    uBot: { value: new THREE.Color(0xd6ecfb) },
    uGlow: { value: new THREE.Color(0xfff3da) },
    uGlowAmt: { value: 0.5 },
  },
  vertexShader: `
    varying vec3 vDir;
    void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    varying vec3 vDir; uniform vec3 uTop, uBot, uGlow; uniform float uGlowAmt;
    void main(){
      float f = pow(clamp(vDir.y, 0.0, 1.0), 0.55);
      vec3 col = mix(uBot, uTop, f);
      float band = exp(-abs(vDir.y) * 8.5);
      col = mix(col, uGlow, band * uGlowAmt);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(560, 32, 20), skyMat);
sky.frustumCulled = false;
scene.add(sky);

const sunMat = new THREE.SpriteMaterial({
  map: DOT_TEX, color: 0xfff6d2, transparent: true, opacity: 0.95,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const sunSprite = new THREE.Sprite(sunMat);
sunSprite.scale.set(90, 90, 1);
sunSprite.position.set(-140, 190, -420);
sky.add(sunSprite);

const STAR_N = 380;
const starGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(STAR_N * 3);
  for (let i = 0; i < STAR_N; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(0.02, 0.98));
    const r = 500;
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph);
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
}
const starMat = new THREE.PointsMaterial({
  color: 0xdfeaff, size: 2.1, sizeAttenuation: false,
  transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false,
});
const stars = new THREE.Points(starGeo, starMat);
stars.frustumCulled = false;
sky.add(stars);

/* ---------------- 로컬 사진 에셋 (파노라마·텍스처·GLB) ----------------
   전부 assets/ 안에 들어 있는 파일이라 런타임 외부 요청은 0건입니다. */
const ASSETS = {
  band: [null, null, null],   // 구간별 파노라마 텍스처
  env: [null, null, null],    // 파노라마에서 뽑은 환경 반사(PMREM)
  tex: {},                    // 노면·유리·기와·네온 실사 텍스처
  trees: [],                  // GLB 나무 템플릿
  glb: {},                    // 기타 GLB 템플릿
  fade: 0,
};
const texLoader = new THREE.TextureLoader();
function loadPhoto(url, cb) {
  texLoader.load(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    cb(t);
  }, undefined, () => { /* 실패해도 기존 연출로 계속 */ });
}
/* 파노라마는 카메라와 함께 움직여 밉맵이 거의 필요 없어, 메모리를 아끼려고 끕니다 */
function trimBandTexture(t) {
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.anisotropy = 1;
  return t;
}

/* 파노라마 밴드 — 카메라를 감싸는 100° 원통. 사진의 지평선이 화면 지평선과 맞도록
   원통 높이를 25° 시야에 맞춰 잡았습니다. */
const BAND_R = 420;
const BAND_ARC = (100 * Math.PI) / 180;
const BAND_H = 2 * BAND_R * Math.tan((25 * Math.PI) / 180);
function makeBandMesh() {
  const geo = new THREE.CylinderGeometry(BAND_R, BAND_R, BAND_H, 48, 1, true, Math.PI - BAND_ARC / 2, BAND_ARC);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0,
    depthWrite: false, fog: false, toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -20;
  m.frustumCulled = false;
  m.position.y = 10;   // 사진 지평선을 살짝 올려 호수·바다 띠가 보이게
  sky.add(m);
  return m;
}
const bandMeshes = [makeBandMesh(), makeBandMesh()];
function setBandTex(mesh, t) {
  if (mesh.material.map === t) return;
  mesh.material.map = t;
  mesh.material.needsUpdate = true;
}
function updateSkyBand(f) {
  const ready = ASSETS.band.some(Boolean);
  if (!ready) return;
  const i0 = clamp(Math.floor(f + 0.0001), 0, 2);
  const i1 = Math.min(i0 + 1, 2);
  const t = clamp(f - i0, 0, 1);
  const a = ASSETS.band[i0] || ASSETS.band[i1];
  const b = ASSETS.band[i1];
  if (!a) { bandMeshes[0].material.opacity = 0; bandMeshes[1].material.opacity = 0; return; }
  setBandTex(bandMeshes[0], a);
  bandMeshes[0].material.opacity = ASSETS.fade;
  if (b && b !== a && t > 0.001) {
    setBandTex(bandMeshes[1], b);
    bandMeshes[1].material.opacity = ASSETS.fade * t;
  } else {
    bandMeshes[1].material.opacity = 0;
  }
}

/* 물결 노멀맵 — 128px 절차 생성 (이음매 없이 반복) */
const WATER_NORMAL = (() => {
  const S = 128, c = cv(S, S), g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const waves = [[3, 1, 0.55], [1, 4, 0.42], [6, 5, 0.24], [9, 2, 0.14], [2, 9, 0.1]];
  const h = (x, y) => {
    let v = 0;
    for (const [kx, ky, a] of waves) v += a * Math.sin(2 * Math.PI * (kx * x / S + ky * y / S));
    return v;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h(x + 1, y) - h(x - 1, y);
      const dy = h(x, y + 1) - h(x, y - 1);
      const nx = -dx * 1.6, ny = -dy * 1.6, nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const WATER_MATS = [];
let waterPhase = 0;

/* ---------------- road ---------------- */
const roadCanvas = cv(256, 512);
let roadPhoto = null;
function paintRoad() {
  const g = roadCanvas.getContext('2d');
  g.clearRect(0, 0, 256, 512);
  if (roadPhoto) {
    // 실사 아스팔트 사진을 깔고 그 위에 차선을 그린다
    g.drawImage(roadPhoto, 0, 0, 256, 512);
    g.fillStyle = 'rgba(16,18,22,0.28)';
    g.fillRect(0, 0, 256, 512);
  } else {
    g.fillStyle = '#26292f'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * 256, y = Math.random() * 512, a = Math.random() * 0.10;
      g.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.8})`;
      g.fillRect(x, y, 2, 2);
    }
  }
  // 타이어 자국
  g.fillStyle = 'rgba(0,0,0,0.16)';
  [43, 128, 213].forEach((x) => { g.fillRect(x - 20, 0, 13, 512); g.fillRect(x + 7, 0, 13, 512); });
  // 차선
  g.fillStyle = '#e9eff6';
  g.fillRect(83, 0, 6, 300);
  g.fillRect(168, 0, 6, 300);
  g.fillRect(11, 0, 5, 512);
  g.fillRect(240, 0, 5, 512);
}
function makeRoadTexture() {
  paintRoad();
  return canvasTexture(roadCanvas, 1, 1);
}
function makeLanePaintTexture() {
  const c = cv(256, 512), g = c.getContext('2d');
  g.fillStyle = '#000000'; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#ffffff';
  g.fillRect(83, 0, 6, 300);
  g.fillRect(168, 0, 6, 300);
  g.fillRect(11, 0, 5, 512);
  g.fillRect(240, 0, 5, 512);
  return canvasTexture(c, 1, 600 / CYCLE);
}
const roadTex = makeRoadTexture();
roadTex.repeat.set(1, 600 / CYCLE);
const roadPaintTex = makeLanePaintTexture();
const roadMat = new THREE.MeshStandardMaterial({
  map: roadTex, roughness: 0.86, metalness: 0.08,
  emissiveMap: roadPaintTex, emissive: 0xffffff, emissiveIntensity: 0.0,
});
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 600), roadMat);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -260);
scene.add(road);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x6f7a5c, roughness: 1, metalness: 0 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.35, -300);
scene.add(ground);

const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.42, metalness: 0.72 });
[-1, 1].forEach((s) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 600), railMat);
  rail.position.set(s * (ROAD_HALF + 0.1), 0.62, -260);
  scene.add(rail);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 600),
    new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.9 }));
  skirt.position.set(s * (ROAD_HALF + 0.18), 0.1, -260);
  scene.add(skirt);
});

const poolMat = new THREE.MeshBasicMaterial({
  map: DOT_TEX, color: 0xffe9bb, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 34), poolMat);
pool.rotation.x = -Math.PI / 2;
pool.position.set(0, 0.03, -19);
scene.add(pool);

/* 가로등 불빛이 노면에 떨어지는 빛무리 — 양쪽 한 장씩(드로우콜 2) */
const lampPoolTex = (() => {
  const c = cv(64, 256), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 256);
  const grd = g.createRadialGradient(32, 128, 2, 32, 128, 120);
  grd.addColorStop(0, 'rgba(255,232,190,0.95)');
  grd.addColorStop(0.35, 'rgba(255,206,140,0.42)');
  grd.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = grd;
  g.save(); g.translate(32, 128); g.scale(0.52, 1); g.translate(-32, -128);
  g.beginPath(); g.arc(32, 128, 120, 0, Math.PI * 2); g.fill(); g.restore();
  return canvasTexture(c, 1, 1);
})();
lampPoolTex.repeat.set(1, 20);
const lampPoolMat = new THREE.MeshBasicMaterial({
  map: lampPoolTex, transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const lampPools = [-1, 1].map((s) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 600), lampPoolMat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(s * 6.0, 0.025, -260);
  scene.add(m);
  return m;
});

/* ---------------- 물 (호수 / 바다 / 운하) ---------------- */
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x3f82b0, roughness: 0.16, metalness: 0.72, transparent: true, opacity: 0.94,
  normalMap: WATER_NORMAL, normalScale: new THREE.Vector2(0.5, 0.5),
});
waterMat.normalMap.repeat.set(8, 24);
const lake = new THREE.Mesh(new THREE.PlaneGeometry(58, 420), waterMat);
lake.rotation.x = -Math.PI / 2;
lake.position.set(58, -0.04, -160);
lake.visible = false;
scene.add(lake);

const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), waterMat.clone());
sea.rotation.x = -Math.PI / 2;
sea.position.set(0, -1.4, -300);
sea.visible = false;
scene.add(sea);
WATER_MATS.push(waterMat, sea.material);

/* ---------------- phase palette ---------------- */
const PHASES = [
  { // 낮 — 센트럴파크
    icon: '☀️', label: '낮',
    skyTop: 0x4f7eac, skyBot: 0xd8ecfb, glow: 0xfff4dc, glowAmt: 0.62,
    fog: 0x9fb6bd, fogNear: 62, fogFar: 300,
    hemiSky: 0xdcefff, hemiGround: 0x6b6a52, hemiI: 1.3,
    dir: 0xfff2cf, dirI: 2.3, ambI: 0.18,
    sunColor: 0xfff6d2, sunPos: [-55, 165, -430], sunScale: 72, sunA: 0.95,
    ground: 0xc9d7b2, water: 0x2f7fb8, lamp: 0.06, window: 0.10, neon: 0.16, star: 0, head: 0, carGlow: 0.0,
    bldColor: 0xffffff, bldEmissive: 0.0, paint: 0.0,
    exposure: 1.03,
  },
  { // 노을 — 인천대교
    icon: '🌇', label: '노을',
    skyTop: 0x7e392e, skyBot: 0xff9d63, glow: 0xffd9a0, glowAmt: 1.0,
    fog: 0xc9773a, fogNear: 48, fogFar: 250,
    hemiSky: 0xffbd8f, hemiGround: 0x40303a, hemiI: 0.85,
    dir: 0xff9a52, dirI: 2.0, ambI: 0.16,
    sunColor: 0xff8f45, sunPos: [-26, 26, -440], sunScale: 118, sunA: 1,
    ground: 0x8a5b46, water: 0xa06a5c, lamp: 0.6, window: 0.5, neon: 0.55, star: 0.10, head: 0.45, carGlow: 0.4,
    bldColor: 0xd6ab97, bldEmissive: 0.45, paint: 0.16,
    exposure: 1.0,
  },
  { // 밤 — 송도 학원가
    icon: '🌙', label: '밤',
    skyTop: 0x12161f, skyBot: 0x0d1a3a, glow: 0x2f4a8f, glowAmt: 0.42,
    fog: 0x2b3242, fogNear: 42, fogFar: 225,
    hemiSky: 0x6d8ee6, hemiGround: 0x141a28, hemiI: 0.62,
    dir: 0x9ab8ff, dirI: 0.7, ambI: 0.18,
    sunColor: 0xdfe9ff, sunPos: [58, 132, -430], sunScale: 40, sunA: 0.9,
    ground: 0x1b2331, water: 0x0a1730, lamp: 1.0, window: 1.0, neon: 1.0, star: 1.0, head: 1.0, carGlow: 1.0,
    bldColor: 0x38415a, bldEmissive: 1.6, paint: 0.5,
    exposure: 1.02,
  },
];
const COLOR_KEYS = ['skyTop', 'skyBot', 'glow', 'fog', 'hemiSky', 'hemiGround', 'dir', 'sunColor', 'ground', 'bldColor', 'water'];
PHASES.forEach((p) => {
  p.c = {};
  COLOR_KEYS.forEach((k) => { p.c[k] = new THREE.Color(p[k]); });
  p.sunV = new THREE.Vector3(...p.sunPos);
});

/* ---------------- 공용 소품 ---------------- */
function makeFacadeTextures(seed) {
  const c = cv(128, 256), g = c.getContext('2d');
  const ec = cv(128, 256), eg = ec.getContext('2d');
  const base = seed === 1 ? '#7c8798' : seed === 2 ? '#68738a' : '#8b93a4';
  g.fillStyle = base; g.fillRect(0, 0, 128, 256);
  eg.fillStyle = '#000000'; eg.fillRect(0, 0, 128, 256);
  for (let col = 0; col < 6; col++) {
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.fillRect(4 + col * 19, 0, 3, 256);
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    g.fillRect(Math.random() * 128, Math.random() * 256, 3, 3);
  }
  const cols = 6, rows = 15, ww = 12, wh = 8;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = 8 + col * 19, y = 10 + r * 16;
      const lit = Math.random();
      g.fillStyle = `rgba(24,34,50,${0.5 + Math.random() * 0.3})`;
      g.fillRect(x, y, ww, wh);
      if (lit > 0.58) {
        const warm = Math.random() > 0.45;
        const a = 0.45 + Math.random() * 0.55;
        const c0 = warm ? '255,226,170' : '176,216,255';
        eg.fillStyle = `rgba(${c0},${a})`;
        eg.fillRect(x, y, ww, wh);
        g.fillStyle = `rgba(${c0},${0.25 + a * 0.4})`;
        g.fillRect(x, y, ww, wh);
      }
    }
  }
  return { map: canvasTexture(c), emissive: canvasTexture(ec) };
}
const facadeMats = [0, 1, 2].map((seed) => {
  const t = makeFacadeTextures(seed);
  return new THREE.MeshStandardMaterial({
    map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.12,
    roughness: 0.85, metalness: 0.12, color: 0xdfe7f2,
  });
});

const neonColors = [0x41e3ff, 0xff3d8b, 0x9d6bff, 0x54ffa8, 0xffd166];
const neonMats = neonColors.map((col) => new THREE.MeshBasicMaterial({
  color: col, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending,
  toneMapped: false, fog: false, depthWrite: false, side: THREE.DoubleSide,
}));

const poleMat = new THREE.MeshStandardMaterial({ color: 0x77808c, roughness: 0.55, metalness: 0.55 });
const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0x3a3020, toneMapped: false });
const lampGlowMat = new THREE.SpriteMaterial({
  map: DOT_TEX, color: 0xffd6a0, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const darkMat = new THREE.MeshStandardMaterial({ color: 0x232a35, roughness: 0.75, metalness: 0.25 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.8, metalness: 0.1 });
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8eef4, roughness: 0.6, metalness: 0.2 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0xa9724a, roughness: 0.85, metalness: 0.05 });
const roofMat = new THREE.MeshStandardMaterial({ color: 0x2f3540, roughness: 0.7, metalness: 0.3 });
const redPillar = new THREE.MeshStandardMaterial({ color: 0x9c3b34, roughness: 0.8 });
const greenMat = new THREE.MeshStandardMaterial({ color: 0x3f7a45, roughness: 0.95 });
const glassTowerMat = new THREE.MeshStandardMaterial({
  color: 0x9fc4e8, roughness: 0.22, metalness: 0.7, emissive: 0x1b3350, emissiveIntensity: 0.4,
});
/* 실사 텍스처를 입힐 재질들 — 사진이 로드되면 map 이 붙습니다 */
const neonFacadeMat = new THREE.MeshStandardMaterial({
  color: 0x8892a6, roughness: 0.72, metalness: 0.18, emissive: 0xffffff, emissiveIntensity: 0.12,
});
const hanokWallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 });
const hanokRoofMat = new THREE.MeshStandardMaterial({ color: 0xa9b0ba, roughness: 0.78, metalness: 0.12 });
function photoMap(t, rx, ry) {
  const m = t.clone();
  m.needsUpdate = true;
  m.wrapS = m.wrapT = THREE.MirroredRepeatWrapping;
  m.repeat.set(rx, ry);
  m.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return m;
}
const cableMat = new THREE.LineBasicMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0.85 });

/* 간판 텍스처 */
function signMat(text, opts = {}) {
  const W = opts.w || 512, H = opts.h || 160;
  const c = cv(W, H), g = c.getContext('2d');
  const bg = opts.bg || 'rgba(6,14,30,0.92)';
  const fg = opts.fg || '#ffffff';
  const edge = opts.edge || '#41e3ff';
  roundRect(g, 6, 6, W - 12, H - 12, 22);
  g.fillStyle = bg; g.fill();
  if (opts.border !== false) {
    g.lineWidth = 8; g.strokeStyle = edge; g.stroke();
  }
  let size = opts.size || Math.floor(H * 0.5);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  do {
    g.font = `900 ${size}px ${FONT}`;
    size -= 3;
  } while (g.measureText(text).width > W - 60 && size > 16);
  g.fillStyle = fg;
  if (opts.glow) { g.shadowColor = opts.glow; g.shadowBlur = 26; }
  g.fillText(text, W / 2, H / 2 + 2);
  g.shadowBlur = 0;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide });
}

/* ---------------- 존(장소) 시스템 ---------------- */
const commonScrollers = [];
const TREE_SLOTS = [];
const lampGroup = new THREE.Group();
const gantryGroup = new THREE.Group();
scene.add(lampGroup, gantryGroup);

/* 가로등 — 인스턴싱(3개 메시 + 빛무리 1개 포인트로 드로우콜 4) */
const LAMPS = [];
function addLamp(side, z) {
  LAMPS.push({ side, x: side * (ROAD_HALF + 0.9), z });
}
const lampGlowPointsMat = new THREE.PointsMaterial({
  map: DOT_TEX, color: 0xffd6a0, size: 4.6, sizeAttenuation: true,
  transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
let lampPoleMesh = null, lampArmMesh = null, lampHeadMesh = null, lampGlowPts = null;
const lampGlowPos = new Float32Array(1);
function buildLamps() {
  const n = LAMPS.length;
  if (!n) return;
  lampPoleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.12, 7.4, 8), poleMat, n);
  lampArmMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.11, 0.11), poleMat, n);
  lampHeadMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.14, 0.3), lampHeadMat, n);
  [lampPoleMesh, lampArmMesh, lampHeadMesh].forEach((m) => {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lampGroup.add(m);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  lampGlowPts = new THREE.Points(geo, lampGlowPointsMat);
  lampGlowPts.frustumCulled = false;
  lampGroup.add(lampGlowPts);
}
const _lm = new THREE.Matrix4();
const _lx = new THREE.Vector3();
const _lq = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
function updateLamps() {
  if (!lampPoleMesh) return;
  for (let i = 0; i < LAMPS.length; i++) {
    const L = LAMPS[i];
    _lx.set(L.x, 3.7, L.z); _lm.compose(_lx, _lq, _one); lampPoleMesh.setMatrixAt(i, _lm);
    _lx.set(L.x - L.side * 0.9, 7.32, L.z); _lm.compose(_lx, _lq, _one); lampArmMesh.setMatrixAt(i, _lm);
    _lx.set(L.x - L.side * 1.8, 7.22, L.z); _lm.compose(_lx, _lq, _one); lampHeadMesh.setMatrixAt(i, _lm);
    const p = lampGlowPts.geometry.attributes.position.array;
    p[i * 3] = L.x - L.side * 1.8; p[i * 3 + 1] = 7.1; p[i * 3 + 2] = L.z;
  }
  lampPoleMesh.instanceMatrix.needsUpdate = true;
  lampArmMesh.instanceMatrix.needsUpdate = true;
  lampHeadMesh.instanceMatrix.needsUpdate = true;
  lampGlowPts.geometry.attributes.position.needsUpdate = true;
}

const gantrySignTex = (() => {
  const c = cv(512, 180), g = c.getContext('2d');
  g.fillStyle = '#0c2a24'; g.fillRect(0, 0, 512, 180);
  g.strokeStyle = '#7dffc0'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 164);
  g.fillStyle = '#c8ffe6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 58px ${FONT}`; g.fillText('DIALEGO', 256, 70);
  g.font = `700 26px ${FONT}`; g.fillStyle = '#7dffc0';
  g.fillText('MATH  HIGHWAY', 256, 128);
  return canvasTexture(c, 1, 1);
})();
const gantryMat = new THREE.MeshBasicMaterial({ map: gantrySignTex, toneMapped: false });
const gantryPostMat = new THREE.MeshStandardMaterial({ color: 0x59636f, roughness: 0.6, metalness: 0.5 });

function addGantry(z) {
  const g = new THREE.Group();
  [-1, 1].forEach((s) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.4, 0.22), gantryPostMat);
    post.position.set(s * (ROAD_HALF + 0.45), 3.2, 0);
    g.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 1.2, 0.26, 0.26), gantryPostMat);
  beam.position.y = 6.4; g.add(beam);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.9), gantryMat);
  sign.position.set(0, 5.2, 0.16);
  g.add(sign);
  g.position.z = z;
  gantryGroup.add(g);
  commonScrollers.push({ obj: g, z0: z });
}

let LAMP_SCROLL = 0;
for (const side of [-1, 1]) {
  for (let z = 34; z > -SPAN + 34; z -= 30) addLamp(side, z);
}
buildLamps();
for (let z = -20; z > -SPAN; z -= 104) addGantry(z);

/* 하나의 존을 만드는 공통 틀 */
function makeZone(name, label) {
  const group = new THREE.Group();
  scene.add(group);
  const items = [];
  const z = {
    name, label, group, items, visible: false,
    add(obj, zz, floorY = 0) {
      obj.position.z = zz;
      group.add(obj);
      items.push({ obj, z0: zz });
      return obj;
    },
    setVisible(v) {
      this.visible = v;
      group.visible = v;
    },
    addStatic(obj, zz) {
      obj.position.z = zz;
      group.add(obj);
      return obj;
    },
    reset() { items.forEach((it) => { it.obj.position.z = it.z0; }); },
    update(dt, speed) {
      for (const it of items) {
        it.obj.position.z += speed * dt;
        if (it.obj.position.z > 46) it.obj.position.z -= SPAN;
      }
    },
  };
  return z;
}

/* ---- 존 1: 센트럴파크 & 트라이보울 (낮) ---- */
function buildParkZone() {
  const Z = makeZone('park', '송도 센트럴파크');

  // 트라이보울 (그릇 모양)
  function tribowl(x, zz) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 0.9, 16), stoneMat);
    base.position.y = 0.45; g.add(base);
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 1.9, 3.6, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.42, metalness: 0.22, side: THREE.DoubleSide })
    );
    bowl.position.y = 2.7; g.add(bowl);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 2.0, 3.2, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8fd8ff, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    glass.position.y = 2.8; g.add(glass);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.2, 8, 24), new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.8 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 4.5; g.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.16, 8, 18), new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.8 }));
    rim2.rotation.x = Math.PI / 2; rim2.position.y = 1.0; g.add(rim2);
    g.position.set(x, 0, zz);
    return Z.addStatic(g, zz);
  }

  // 한옥 (팔작지붕 실루엣)
  function hanok(x, zz) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 8), hanokWallMat);
    body.position.y = 1.6; g.add(body);
    [-5.2, -1.8, 1.8, 5.2].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 0.5), redPillar);
      p.position.set(px, 1.7, 4.0); g.add(p);
    });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), hanokRoofMat);
    roof.scale.set(9.6, 2.6, 6.4);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.6; g.add(roof);
    const eave = new THREE.Mesh(new THREE.BoxGeometry(15, 0.35, 10.4), hanokRoofMat);
    eave.position.y = 3.4; g.add(eave);
    g.position.set(x, 0, zz);
    return Z.add(g, zz);
  }

  // 포스코타워-송도 초고층 실루엣
  function posco(x, zz, h) {
    const g = new THREE.Group();
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 5.4, h, 4), glassTowerMat);
    t1.rotation.y = Math.PI / 4; t1.position.y = h / 2; g.add(t1);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.0, h * 0.78, 4), glassTowerMat);
    t2.rotation.y = Math.PI / 4; t2.position.set(7.5, h * 0.39, 2); g.add(t2);
    const t3 = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.6, h * 0.62, 4), glassTowerMat);
    t3.rotation.y = Math.PI / 4; t3.position.set(-6.5, h * 0.31, -2); g.add(t3);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 10, 6), poleMat);
    ant.position.y = h + 4; g.add(ant);
    g.position.set(x, 0, zz);
    return Z.addStatic(g, zz);
  }

  function tree(x, zz, s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6), woodMat);
    trunk.position.y = 0.8; trunk.userData.proc = true; g.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.4, 7), greenMat);
    crown.position.y = 3.0; crown.userData.proc = true; g.add(crown);
    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.0, 7), greenMat);
    crown2.position.y = 4.4; crown2.userData.proc = true; g.add(crown2);
    g.scale.setScalar(s);
    g.position.set(x, 0, zz);
    TREE_SLOTS.push(g);
    return Z.add(g, zz);
  }

  function parkSign(text, x, zz, side) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 0.2), poleMat);
    post.position.y = 2.1; g.add(post);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.0), signMat(text, { bg: 'rgba(6,26,32,0.92)', fg: '#e9fff8', edge: '#54ffa8', glow: 'rgba(84,255,168,.7)' }));
    panel.position.y = 4.4;
    panel.rotation.y = side > 0 ? -0.5 : 0.5;
    g.add(panel);
    g.position.set(x, 0, zz);
    return Z.add(g, zz);
  }

  tribowl(23.0, -96);       // 정적 — 물가의 트라이보울
  hanok(-13.5, -66);
  hanok(-14.5, -188);
  posco(-25, -150, 82);     // 정적 스카이라인
  posco(-22, -238, 64);
  parkSign('SONGDO CENTRAL PARK', 13.5, -46, 1);
  parkSign('TRI BOWL', -13.5, -140, -1);

  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    tree(side * rand(10.5, 21), -6 - i * 14, rand(1.35, 2.15));
  }
  Z.reset();
  return Z;
}

/* ---- 존 2: 인천대교 (노을) ---- */
function buildBridgeZone() {
  const Z = makeZone('bridge', '인천대교');

  function pylon(zz) {
    const g = new THREE.Group();
    const h = 34;
    [-1, 1].forEach((s) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 1.5), whiteMat);
      post.position.set(s * 9.6, h / 2, 0);
      g.add(post);
    });
    [11, 24].forEach((yy) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(20.8, 1.2, 1.3), whiteMat);
      beam.position.y = yy; g.add(beam);
    });
    // 케이블 (1차원 라인 — 저비용)
    for (const s of [-1, 1]) {
      for (const dir of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          const zOff = dir * (2 + t * 22);
          const y = h * 0.92 * (1 - t * 0.82) + 1.4;
          pts.push(new THREE.Vector3(s * (9.6 - t * 1.2), y, zOff));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        g.add(new THREE.Line(geo, cableMat));
      }
    }
    g.position.z = zz;
    return Z.add(g, zz);
  }

  function bridgeSign(text, zz) {
    const g = new THREE.Group();
    [-1, 1].forEach((s) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 7.0, 0.25), gantryPostMat);
      post.position.set(s * (ROAD_HALF + 0.6), 3.5, 0);
      g.add(post);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 1.6, 0.3, 0.3), gantryPostMat);
    beam.position.y = 7.0; g.add(beam);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.3), signMat(text, { bg: 'rgba(30,12,26,0.9)', fg: '#fff0e2', edge: '#ffb27a', glow: 'rgba(255,150,90,.7)' }));
    panel.position.set(0, 5.6, 0.2);
    g.add(panel);
    g.position.z = zz;
    return Z.add(g, zz);
  }

  pylon(-40);
  pylon(-190);
  bridgeSign('INCHEON BRIDGE', -26);
  bridgeSign('INCHEON BRIDGE', -168);

  // 먼 바다 위 다리 실루엣 (정적)
  const far = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(560, 1.6, 3.2), new THREE.MeshStandardMaterial({ color: 0x6c5c66, roughness: 0.9 }));
  deck.position.set(0, 7, -360);
  far.add(deck);
  [-150, 0, 150].forEach((x) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.6, 30, 2.6), new THREE.MeshStandardMaterial({ color: 0x6c5c66, roughness: 0.9 }));
    t.position.set(x, 18, -360);
    far.add(t);
  });
  Z.add(far, -360);
  Z.reset();
  return Z;
}

/* ---- 존 3: 송도 커낼워크 · 디알레고 학원가 (밤) ---- */
function buildCanalZone() {
  const Z = makeZone('canal', '송도 학원가');

  function building(side, zz) {
    const w = rand(8, 16), d = rand(9, 18), h = rand(10, 44) * (Math.random() > 0.86 ? 1.4 : 1);
    const g = new THREE.Group();
    const mat = Math.random() < 0.45 ? glassTowerMat : facadeMats[(Math.random() * facadeMats.length) | 0];
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(0, h / 2, 0);
    g.add(b);
    // 1~2층 상가 — 네온 쇼윈도 텍스처
    const ph = Math.min(4.6, h * 0.5);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, ph, d + 0.4), neonFacadeMat);
    podium.position.set(0, ph / 2, 0);
    g.add(podium);
    // 네온 세로 띠
    const nm = pick(neonMats);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.5, h * 0.7), nm);
    strip.position.set(side > 0 ? -w / 2 - 0.05 : w / 2 + 0.05, h * 0.4, d / 2);
    strip.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(strip);
    g.position.set(side * (ROAD_HALF + 7 + w / 2 + rand(0, 9)), 0, zz);
    return Z.add(g, zz);
  }

  function neonSign(text, side, zz, opt = {}) {
    const g = new THREE.Group();
    const bg = opt.bg || 'rgba(8,4,18,0.86)';
    const fg = opt.fg || '#eafcff';
    const edge = opt.edge || '#41e3ff';
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(opt.w || 8.4, opt.h || 2.6),
      signMat(text, { bg, fg, edge, glow: edge, size: opt.size }));
    panel.position.set(0, opt.y || 6.2, 0);
    panel.rotation.y = side > 0 ? -(Math.PI / 2 - 0.62) : (Math.PI / 2 - 0.62);
    g.add(panel);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, (opt.y || 6.2) + 1.2, 0.22), poleMat);
    pole.position.set(0, ((opt.y || 6.2) + 1.2) / 2, 0.1);
    g.add(pole);
    g.position.set(side * (ROAD_HALF + 1.4), 0, zz);
    return Z.add(g, zz);
  }

  function canalWater(side, zz) {
    const wm = new THREE.MeshStandardMaterial({
      color: 0x0e2a4a, roughness: 0.12, metalness: 0.85, transparent: true, opacity: 0.9,
      normalMap: WATER_NORMAL, normalScale: new THREE.Vector2(0.4, 0.4),
    });
    WATER_MATS.push(wm);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(26, 120), wm);
    w.rotation.x = -Math.PI / 2;
    w.position.set(side * 26, -0.04, 0);
    Z.add(w, zz);
  }

  for (let i = 0; i < 10; i++) {
    building(i % 2 ? 1 : -1, 20 - i * 26 + rand(-4, 4));
  }
  neonSign('DIALEGO MATH LAB', 1, -34, { w: 9.2, h: 2.4, y: 6.8, edge: '#41e3ff', fg: '#dffaff' });
  neonSign('SONGDO CANAL WALK', -1, -78, { w: 9.6, h: 2.2, y: 6.0, edge: '#ff3d8b', fg: '#ffe4f0', bg: 'rgba(22,4,16,0.86)' });
  neonSign('MATH LAB', 1, -132, { w: 6.4, h: 2.0, y: 5.4, edge: '#54ffa8', fg: '#e6fff2', bg: 'rgba(4,20,14,0.86)' });
  neonSign('STUDY CAFE', -1, -186, { w: 7.2, h: 2.0, y: 5.8, edge: '#ffd166', fg: '#fff7e0', bg: 'rgba(22,16,4,0.86)' });
  neonSign('SONGDO', 1, -228, { w: 5.6, h: 2.0, y: 5.0, edge: '#9d6bff', fg: '#f1e8ff', bg: 'rgba(14,6,26,0.86)' });
  canalWater(-1, -120);
  Z.reset();
  return Z;
}

const ZONES = [buildParkZone(), buildBridgeZone(), buildCanalZone()];
let zoneIndex = -1;

function setZone(i) {
  if (zoneIndex === i) return;
  zoneIndex = i;
  ZONES.forEach((z, k) => z.setVisible(k === i));
  const z = ZONES[i];
  z.reset();
  lake.visible = (i === 0);
  sea.visible = (i === 1);
  ground.visible = (i !== 1);
  $('placeLabel').textContent = '📍 ' + z.label;
}
setZone(0);

/* ---------------- 차량 4종 ---------------- */
function extrudeProfile(pts, width) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04,
    bevelSegments: 2, curveSegments: 5, steps: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function sharedCarParts() {
  return {
    dark: new THREE.MeshStandardMaterial({ color: 0x14161d, metalness: 0.45, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x16243a, metalness: 0.72, roughness: 0.16, emissive: 0x0b1626, emissiveIntensity: 0.6 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.95, roughness: 0.22 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x0e1013, roughness: 0.85, metalness: 0.1 }),
    headMat: new THREE.MeshBasicMaterial({ color: 0xfff8e2, toneMapped: false }),
    tailMat: new THREE.MeshBasicMaterial({ color: 0xff2b3f, toneMapped: false }),
    headGlowMat: new THREE.SpriteMaterial({
      map: DOT_TEX, color: 0xfff1c8, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    }),
    tailGlowMat: new THREE.SpriteMaterial({
      map: DOT_TEX, color: 0xff3346, transparent: true, opacity: 0.3,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    }),
    underMat: new THREE.MeshBasicMaterial({
      map: DOT_TEX, color: 0x41e3ff, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    }),
  };
}

function addWheels(group, P, radius, width, xs, rimColor, chrome = false) {
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 10);
  const spokeGeo = new THREE.BoxGeometry(radius * 0.85, 0.045, 0.07);
  const rimMat = chrome
    ? new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.98, roughness: 0.12 })
    : new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.85, roughness: 0.25 });
  const wheels = [];
  for (const zPos of xs) {
    for (const sx of [-1, 1]) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, P.tire);
      tire.rotation.z = Math.PI / 2; wg.add(tire);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.z = Math.PI / 2; wg.add(rim);
      for (let i = 0; i < 4; i++) {
        const sp = new THREE.Mesh(spokeGeo, rimMat);
        sp.rotation.x = (i * Math.PI) / 4; wg.add(sp);
      }
      wg.position.set(sx * 0.92, radius, zPos);
      group.add(wg);
      wheels.push(wg);
    }
  }
  return wheels;
}

function addGlowBits(group, P, opts) {
  const { headX, headY, headZ, headScale, tailX, tailY, tailZ, underW, underL } = opts;
  for (const x of headX) {
    const glow = new THREE.Sprite(P.headGlowMat);
    glow.scale.set(headScale, headScale, 1);
    glow.position.set(x, headY, headZ);
    group.add(glow);
    for (const x2 of [x]) void x2;
  }
  for (const x of (tailX || [])) {
    const glow = new THREE.Sprite(P.tailGlowMat);
    glow.scale.set(1.7, 1.7, 1);
    glow.position.set(x, tailY, tailZ);
    group.add(glow);
  }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(underW, underL), P.underMat);
  under.rotation.x = -Math.PI / 2;
  under.position.y = 0.02;
  group.add(under);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(underW * 0.95, underL * 0.96),
    new THREE.MeshBasicMaterial({ map: DOT_TEX, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, fog: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);
}

/* 1) 테슬라 로드스터 — 낮고 날렵한 전기 로드스터, 글라스 루프 */
function buildRoadster() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.32, roughness: 0.3, emissive: 0x22262c, emissiveIntensity: 0.35 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.6, roughness: 0.35 });

  const body = extrudeProfile([
    [-2.05, 0.30], [-2.12, 0.46], [-1.96, 0.57], [-1.30, 0.63], [-0.55, 0.70],
    [0.30, 0.74], [1.25, 0.78], [1.88, 0.78], [2.03, 0.62], [1.98, 0.42],
    [1.72, 0.30], [0.0, 0.26], [-1.78, 0.29],
  ], 1.78);
  g.add(new THREE.Mesh(body, paint));

  const cabin = extrudeProfile([
    [-0.98, 0.66], [-0.50, 1.00], [0.02, 1.05], [0.52, 0.99], [0.92, 0.72],
    [0.40, 0.70], [-0.42, 0.68],
  ], 1.40);
  g.add(new THREE.Mesh(cabin, P.glass));

  const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.62), paint);
  roofBand.position.set(0, 1.06, 0.18);
  g.add(roofBand);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.06, 0.44), trim);
  splitter.position.set(0, 0.28, -1.94);
  g.add(splitter);
  const duck = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.07, 0.34), paint);
  duck.position.set(0, 0.82, 1.92);
  g.add(duck);

  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.05), P.headMat);
  lightBar.position.set(0, 0.60, -2.11);
  g.add(lightBar);
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.07, 0.05), P.tailMat);
  tailBar.position.set(0, 0.72, 2.04);
  g.add(tailBar);

  [-1, 1].forEach((sx) => {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.16), trim);
    mir.position.set(sx * 1.02, 0.78, -0.55);
    g.add(mir);
  });

  const wheels = addWheels(g, P, 0.40, 0.26, [-1.30, 1.38], 0xdadfe6);
  addGlowBits(g, P, {
    headX: [-0.55, 0.55], headY: 0.60, headZ: -2.18, headScale: 2.6,
    tailX: [-0.55, 0.55], tailY: 0.72, tailZ: 2.10, underW: 3.2, underL: 5.2,
  });
  return { group: g, wheels, headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat, tailMat: P.tailMat, underMat: P.underMat, headMat: P.headMat };
}

/* 2) 부가티 — 블루+블랙 투톤, 말굽 그릴, 대형 리어윙, C라인 */
function buildBugatti() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x2a58cc, metalness: 0.34, roughness: 0.28, emissive: 0x0a1a44, emissiveIntensity: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1f26, metalness: 0.3, roughness: 0.4, emissive: 0x090b0f, emissiveIntensity: 0.4 });

  const body = extrudeProfile([
    [-2.18, 0.28], [-2.26, 0.44], [-2.10, 0.54], [-1.40, 0.60], [-0.60, 0.66],
    [0.35, 0.70], [1.35, 0.72], [2.00, 0.72], [2.14, 0.58], [2.08, 0.38],
    [1.80, 0.28], [0.0, 0.24], [-1.90, 0.27],
  ], 2.04);
  g.add(new THREE.Mesh(body, blue));

  const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.12, 4.1), black);
  lowerSkirt.position.set(0, 0.26, 0.02);
  g.add(lowerSkirt);

  const cabin = extrudeProfile([
    [-0.86, 0.64], [-0.42, 0.96], [0.10, 1.00], [0.58, 0.94], [0.88, 0.68],
    [0.36, 0.66], [-0.40, 0.64],
  ], 1.52);
  g.add(new THREE.Mesh(cabin, P.glass));

  // 말굽 그릴 (반원 아치)
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 8, 18, Math.PI), P.chrome);
  arch.position.set(0, 0.44, -2.235);
  g.add(arch);
  const archInner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.08), black);
  archInner.position.set(0, 0.46, -2.20);
  g.add(archInner);

  // C라인 (측면)
  [-1, 1].forEach((sx) => {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.9), black);
    c1.position.set(sx * 1.03, 0.62, 0.55);
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.72), black);
    c2.position.set(sx * 1.03, 0.5, 1.3);
    g.add(c2);
  });

  // 대형 리어윙
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.07, 0.34), black);
  wing.position.set(0, 1.16, 1.94);
  g.add(wing);
  [-0.78, 0.78].forEach((x) => {
    const sup = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.12), black);
    sup.position.set(x, 0.94, 1.94);
    g.add(sup);
  });

  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.72), blue);
  rearDeck.position.set(0, 0.78, 1.62);
  g.add(rearDeck);

  // 사출구 4개
  for (const x of [-0.42, -0.14, 0.14, 0.42]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), P.chrome);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(x, 0.42, 2.10);
    g.add(ex);
  }

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.05), P.headMat);
  headL.position.set(-0.66, 0.60, -2.16);
  g.add(headL);
  const headR = headL.clone();
  headR.position.x = 0.66;
  g.add(headR);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 0.06), P.tailMat);
  tail.position.set(0, 0.64, 2.17);
  g.add(tail);

  const wheels = addWheels(g, P, 0.41, 0.30, [-1.32, 1.40], 0x2c3138);
  addGlowBits(g, P, {
    headX: [-0.66, 0.66], headY: 0.60, headZ: -2.22, headScale: 2.4,
    tailX: [-0.52, 0.52], tailY: 0.60, tailZ: 2.14, underW: 3.6, underL: 5.4,
  });
  return { group: g, wheels, headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat, tailMat: P.tailMat, underMat: P.underMat, headMat: P.headMat };
}

/* 3) 롤스로이스 고스트 — 길고 묵직한 세단, 팬테온 그릴, 투톤 보닛 */
function buildGhost() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const darkPaint = new THREE.MeshStandardMaterial({ color: 0x3d4556, metalness: 0.34, roughness: 0.3, emissive: 0x0d1018, emissiveIntensity: 0.45 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xd6dbe4, metalness: 0.72, roughness: 0.22, emissive: 0x22262c, emissiveIntensity: 0.3 });

  const body = extrudeProfile([
    [-2.62, 0.30], [-2.66, 0.58], [-2.54, 0.74], [-1.90, 0.84], [-0.90, 0.88],
    [0.40, 0.90], [1.60, 0.90], [2.42, 0.88], [2.60, 0.72], [2.56, 0.40],
    [2.28, 0.30], [0.0, 0.26], [-2.30, 0.28],
  ], 1.94);
  g.add(new THREE.Mesh(body, darkPaint));

  // 보닛(은색) / 루프(은색) — 투톤
  const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 1.9), silver);
  bonnet.position.set(0, 0.92, -1.55);
  g.add(bonnet);
  const trunkTop = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.06, 1.1), silver);
  trunkTop.position.set(0, 0.94, 1.85);
  g.add(trunkTop);

  const cabin = extrudeProfile([
    [-1.46, 0.90], [-1.20, 1.46], [0.50, 1.50], [0.80, 0.94],
    [0.0, 0.92], [-0.9, 0.91],
  ], 1.72);
  g.add(new THREE.Mesh(cabin, P.glass));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.06, 1.7), silver);
  roof.position.set(0, 1.50, -0.35);
  g.add(roof);

  // 팬테온 그릴 (수직 크롬 바)
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.66, 0.1), silver);
  grilleFrame.position.set(0, 0.66, -2.54);
  g.add(grilleFrame);
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.04), P.chrome);
    bar.position.set(-0.5 + i * 0.166, 0.66, -2.59);
    g.add(bar);
  }
  const spirit = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), silver);
  spirit.position.set(0, 1.12, -2.54);
  g.add(spirit);

  [-1, 1].forEach((sx) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.05), P.headMat);
    lamp.position.set(sx * 0.72, 0.76, -2.6);
    g.add(lamp);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), silver);
    mir.position.set(sx * 1.02, 0.98, -0.85);
    g.add(mir);
  });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.05), P.tailMat);
  tail.position.set(0, 0.86, 2.6);
  g.add(tail);

  const wheels = addWheels(g, P, 0.42, 0.28, [-1.62, 1.72], 0xd8dde4, true);
  addGlowBits(g, P, {
    headX: [-0.72, 0.72], headY: 0.76, headZ: -2.66, headScale: 2.8,
    tailX: [-0.62, 0.62], tailY: 0.86, tailZ: 2.64, underW: 3.4, underL: 6.0,
  });
  return { group: g, wheels, headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat, tailMat: P.tailMat, underMat: P.underMat, headMat: P.headMat };
}

/* 4) 페라리 로마 — 롱노즈 GT 쿠페, 쿼드 테일램프 */
function buildRoma() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd4142f, metalness: 0.32, roughness: 0.28, emissive: 0x3a0508, emissiveIntensity: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1b1f26, metalness: 0.3, roughness: 0.4, emissive: 0x090b0f, emissiveIntensity: 0.4 });

  const body = extrudeProfile([
    [-2.30, 0.28], [-2.38, 0.42], [-2.22, 0.52], [-1.60, 0.56], [-0.70, 0.60],
    [0.20, 0.64], [1.20, 0.68], [1.94, 0.70], [2.12, 0.54], [2.06, 0.36],
    [1.80, 0.28], [0.0, 0.24], [-2.02, 0.27],
  ], 1.90);
  g.add(new THREE.Mesh(body, red));

  const cabin = extrudeProfile([
    [-0.92, 0.58], [-0.34, 1.00], [0.30, 1.02], [0.92, 0.94], [1.34, 0.68],
    [0.40, 0.64], [-0.52, 0.62],
  ], 1.52);
  g.add(new THREE.Mesh(cabin, P.glass));

  // 전면 그릴
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.08), black);
  grille.position.set(0, 0.40, -2.32);
  g.add(grille);
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.03, 0.03), P.chrome);
    slat.position.set(0, 0.32 + i * 0.08, -2.36);
    g.add(slat);
  }
  // 측면 에어 벤트
  [-1, 1].forEach((sx) => {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.6), black);
    vent.position.set(sx * 0.97, 0.56, 0.1);
    g.add(vent);
  });

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 0.05), P.headMat);
  head.position.set(0, 0.55, -2.30);
  g.add(head);

  // 쿼드 테일램프
  for (const x of [-0.62, -0.28, 0.28, 0.62]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 12), P.tailMat);
    ring.position.set(x, 0.62, 2.12);
    g.add(ring);
  }
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.3), black);
  diffuser.position.set(0, 0.3, 2.08);
  g.add(diffuser);

  const wheels = addWheels(g, P, 0.39, 0.27, [-1.42, 1.48], 0xc9ccd2);
  addGlowBits(g, P, {
    headX: [-0.5, 0.5], headY: 0.55, headZ: -2.38, headScale: 2.4,
    tailX: [-0.45, 0.45], tailY: 0.62, tailZ: 2.18, underW: 3.3, underL: 5.6,
  });
  return { group: g, wheels, headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat, tailMat: P.tailMat, underMat: P.underMat, headMat: P.headMat };
}

const CARS = {
  roadster: { label: '테슬라 로드스터', tag: 'TESLA ROADSTER', chip: '#eef2f8', build: buildRoadster },
  bugatti: { label: '부가티', tag: 'BUGATTI', chip: '#1b3f9a', build: buildBugatti },
  ghost: { label: '롤스로이스 고스트', tag: 'RR GHOST', chip: '#c9ced8', build: buildGhost },
  roma: { label: '페라리 로마', tag: 'FERRARI ROMA', chip: '#c8102e', build: buildRoma },
};
const carModels = {};
Object.keys(CARS).forEach((k) => {
  const m = CARS[k].build();
  m.group.visible = false;
  scene.add(m.group);
  carModels[k] = m;
});
let carKind = 'roadster';
let car = carModels[carKind];
car.group.visible = true;

/* 배기 부스트 불꽃 — 차량 뒤 두 곳에서 타는 스프라이트 */
const FLAME_TEX = (() => {
  const c = cv(64, 64), g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,240,1)');
  grd.addColorStop(0.28, 'rgba(255,226,140,0.95)');
  grd.addColorStop(0.6, 'rgba(255,140,50,0.5)');
  grd.addColorStop(1, 'rgba(255,90,30,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const boostFlameMat = new THREE.SpriteMaterial({
  map: FLAME_TEX, color: 0xffe6b0, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const boostFlames = [-0.42, 0.42].map((x) => {
  const s = new THREE.Sprite(boostFlameMat);
  s.position.set(x, 0.5, 2.45);
  s.scale.set(0.9, 1.2, 1);
  return s;
});

const headLight = new THREE.SpotLight(0xfff0c4, 0.0, 90, 0.6, 0.65, 1.4);
headLight.position.set(0, 0.9, -1.9);
headLight.target.position.set(0, -0.6, -34);

function selectCar(kind) {
  if (!carModels[kind]) return;
  car.group.remove(headLight);
  car.group.remove(headLight.target);
  car = carModels[kind];
  Object.keys(carModels).forEach((k) => { carModels[k].group.visible = (k === kind); });
  carKind = kind;
  car.group.add(headLight, headLight.target);
  boostFlames.forEach((f) => car.group.add(f));
}
selectCar(carKind);

/* ---------------- particles ---------------- */
class ParticlePool {
  constructor(count, color, size, blending = THREE.AdditiveBlending) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    for (let i = 0; i < count; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color, size, map: DOT_TEX, transparent: true, opacity: 0.95,
      depthWrite: false, blending, sizeAttenuation: true, toneMapped: false, fog: false,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
  }
  spawn(x, y, z, vx, vy, vz, life) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
  }
  update(dt) {
    const p = this.pos, v = this.vel;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { p[i * 3 + 1] = -999; continue; }
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
      v[i * 3 + 1] -= 2.2 * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
const flame = new ParticlePool(160, 0xffb347, 0.2);
const burst = new ParticlePool(180, 0x5cffb0, 0.4);
const burstBad = new ParticlePool(140, 0xff6a6a, 0.38);
const smoke = new ParticlePool(120, 0xc6ccd6, 0.46, THREE.NormalBlending);

/* 부스트 속도선 — 화면을 스치고 지나가는 3D 선분(드로우콜 1) */
const STREAK_N = 64;
const streakPos = new Float32Array(STREAK_N * 6);
const streakSeed = new Float32Array(STREAK_N * 3);
for (let i = 0; i < STREAK_N; i++) {
  streakSeed[i * 3] = rand(-7, 7);
  streakSeed[i * 3 + 1] = rand(0.4, 6.5);
  streakSeed[i * 3 + 2] = rand(-70, 10);
}
const streakGeoB = new THREE.BufferGeometry();
streakGeoB.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
const streakMat = new THREE.LineBasicMaterial({
  color: 0xdff4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, toneMapped: false, fog: false,
});
const streaks = new THREE.LineSegments(streakGeoB, streakMat);
streaks.frustumCulled = false;
streaks.renderOrder = 3;
scene.add(streaks);
function updateStreaks(dt, speed) {
  const op = clamp(G.boost * 1.5, 0, 1);
  streakMat.opacity = op * 0.6;
  if (op < 0.02) return;
  const len = 2.4 + speed * 0.16;
  for (let i = 0; i < STREAK_N; i++) {
    streakSeed[i * 3 + 2] += speed * 3.4 * dt;
    if (streakSeed[i * 3 + 2] > 12) {
      streakSeed[i * 3] = rand(-7, 7);
      streakSeed[i * 3 + 1] = rand(0.4, 6.5);
      streakSeed[i * 3 + 2] = rand(-78, -30);
    }
    const x = streakSeed[i * 3], y = streakSeed[i * 3 + 1], z = streakSeed[i * 3 + 2];
    streakPos[i * 6] = x; streakPos[i * 6 + 1] = y; streakPos[i * 6 + 2] = z;
    streakPos[i * 6 + 3] = x; streakPos[i * 6 + 4] = y; streakPos[i * 6 + 5] = z + len;
  }
  streakGeoB.attributes.position.needsUpdate = true;
}

/* ---------------- 수식 렌더러 (분수 · 극한 기호) ----------------
   외부 라이브러리·네트워크 없이 문자열만 파싱해서
     lim(x→2) ...        → lim 아래첨자
     (x² − 4)/(x − 2)    → 세로 분수꼴
     5/2, −1/3, √3/2, 9/x, 45/2cm², n(n+1)/2
   를 문제 카드·보기 버튼·해설(HTML)과 게이트 표지판(Canvas) 양쪽에서 그립니다. */
const MATH_ATOM = /[0-9A-Za-z²³⁴⁵⁶⁷⁸⁹⁰¹√]/;   // 분수 좌우 피연산자로 쓸 수 있는 글자
const MATH_SUP = /[²³⁴⁵⁶⁷⁸⁹⁰¹]/;                // 위첨자(이미 유니코드로 들어 있음)
const MATH_SIGN_BEFORE = /[=([{,→:]/;            // −1/3 의 음수 부호를 분수 앞으로 올릴 때 허용하는 앞 글자

function escHTML(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* 여는 괄호의 짝이 되는 닫는 괄호 위치 */
function matchParen(s, open) {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') d++;
    else if (s[i] === ')') { d--; if (d === 0) return i; }
  }
  return -1;
}

/* '/' 앞쪽 문자열에서 분자 시작 위치를 찾고, 뒤쪽에서 분모를 떼어냅니다. */
function grabFraction(left, s, i) {
  const L = left.replace(/\s+$/, '');
  if (!L) return null;
  const end = L.length;
  let start = end;
  if (L[end - 1] === ')') {
    let d = 0, p = -1;
    for (let k = end - 1; k >= 0; k--) {
      if (L[k] === ')') d++;
      else if (L[k] === '(') { d--; if (d === 0) { p = k; break; } }
    }
    if (p < 0) return null;
    start = p;
  }
  while (start > 0 && MATH_ATOM.test(L[start - 1])) start--;   // n(n+1) 처럼 괄호 앞 문자도 분자
  if (start >= end) return null;
  const num = L.slice(start);
  if (/[가-힣]/.test(num)) return null;                        // '1가지' 같은 한글 표현은 분수 아님

  let j = i + 1;
  while (s[j] === ' ') j++;
  let den = '', next = j;
  if (s[j] === '(') {
    const close = matchParen(s, j);
    if (close < 0) return null;
    den = s.slice(j + 1, close);
    next = close + 1;
  } else if (/[0-9]/.test(s[j] || '')) {
    let k = j;
    while (k < s.length && (/[0-9]/.test(s[k]) || MATH_SUP.test(s[k]))) k++;
    den = s.slice(j, k); next = k;
  } else if (/[A-Za-z]/.test(s[j] || '')) {
    let k = j + 1;
    while (k < s.length && MATH_SUP.test(s[k])) k++;
    den = s.slice(j, k); next = k;
  } else return null;
  if (!den) return null;

  let sign = '';
  let sgnStart = start;
  if (L[start - 1] === '−' || L[start - 1] === '-') {
    let k = start - 2;
    while (k >= 0 && L[k] === ' ') k--;
    if (k < 0 || MATH_SIGN_BEFORE.test(L[k])) { sign = '−'; sgnStart = start - 1; }
  }
  return {
    left: L.slice(0, sgnStart),
    next,
    tok: { t: 'frac', sign, num: mathTokens(num), den: mathTokens(den) },
  };
}

/* 문자열 → 수식 토큰 배열 */
function mathTokens(src) {
  const s = String(src == null ? '' : src);
  const toks = [];
  let buf = '';
  const flush = () => { if (buf) { toks.push({ t: 'txt', s: buf }); buf = ''; } };
  let i = 0;
  while (i < s.length) {
    const c = s[i];

    if (c === 'l' && s.slice(i, i + 3) === 'lim' && !/[A-Za-z]/.test(s[i + 3] || '') && !/[A-Za-z]/.test(s[i - 1] || '')) {
      let j = i + 3;
      while (s[j] === ' ') j++;
      if (s[j] === '(') {
        const close = matchParen(s, j);
        if (close > j) {
          flush();
          toks.push({ t: 'lim', arg: mathTokens(s.slice(j + 1, close)) });
          i = close + 1;
          continue;
        }
      }
    }

    if (c === '^' && s[i + 1] === '(') {
      const close = matchParen(s, i + 1);
      if (close > i) {
        flush();
        toks.push({ t: 'sup', arg: mathTokens(s.slice(i + 2, close)) });
        i = close + 1;
        continue;
      }
    }

    if (c === '/') {
      const fr = grabFraction(buf, s, i);
      if (fr) {
        buf = fr.left;
        flush();
        toks.push(fr.tok);
        i = fr.next;
        continue;
      }
    }

    buf += c;
    i += 1;
  }
  flush();
  return toks;
}

/* 한 글자 변수(x, n, k)는 이탤릭으로 */
function mathTextHTML(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/[a-z]/.test(c) && !/[A-Za-z]/.test(s[i - 1] || '') && !/[A-Za-z]/.test(s[i + 1] || '')) out += '<i>' + c + '</i>';
    else out += escHTML(c);
  }
  return out;
}

function mathToksHTML(toks) {
  let out = '';
  for (const tk of toks) {
    if (tk.t === 'txt') out += mathTextHTML(tk.s);
    else if (tk.t === 'frac') {
      out += '<span class="fr">' + (tk.sign ? '<span class="frs">−</span>' : '') +
        '<span class="frac"><span class="num">' + mathToksHTML(tk.num) +
        '</span><span class="den">' + mathToksHTML(tk.den) + '</span></span></span>';
    } else if (tk.t === 'lim') {
      out += '<span class="lim"><span class="lim-o">lim</span><span class="lim-a">' + mathToksHTML(tk.arg) + '</span></span>';
    } else if (tk.t === 'sup') {
      out += '<sup class="exp">' + mathToksHTML(tk.arg) + '</sup>';
    }
  }
  return out;
}

function mathHTML(str) { return mathToksHTML(mathTokens(str)); }

/* ----- 게이트 표지판(Canvas)용 레이아웃 ----- */
function cFont(size, italic) {
  return `${italic ? 'italic ' : ''}900 ${Math.max(6, Math.round(size))}px ${FONT}`;
}

function lineLayout(ctx, toks, size) {
  const parts = [];
  let x = 0;
  let up = size * 0.82, down = size * 0.28;
  for (const tk of toks) {
    if (tk.t === 'txt') {
      ctx.font = cFont(size, false);
      const w = ctx.measureText(tk.s).width;
      parts.push({ x, w, paint(c, ox, by) { c.font = cFont(size, false); c.fillText(tk.s, ox, by); } });
      x += w;
      up = Math.max(up, size * 0.84); down = Math.max(down, size * 0.3);
    } else if (tk.t === 'sup') {
      const inner = lineLayout(ctx, tk.arg, size * 0.62);
      const rise = size * 0.44;
      parts.push({ x, w: inner.w, paint(c, ox, by) { inner.paint(c, ox, by - rise); } });
      up = Math.max(up, inner.up + rise); down = Math.max(down, size * 0.3);
      x += inner.w;
    } else if (tk.t === 'lim') {
      const core = lineLayout(ctx, [{ t: 'txt', s: 'lim' }], size * 0.94);
      const arg = lineLayout(ctx, tk.arg, size * 0.54);
      const w = Math.max(core.w, arg.w);
      const gap = size * 0.05;
      parts.push({
        x, w,
        paint(c, ox, by) {
          core.paint(c, ox + (w - core.w) / 2, by);
          arg.paint(c, ox + (w - arg.w) / 2, by + core.down + gap + arg.up);
        },
      });
      up = Math.max(up, core.up);
      down = Math.max(down, core.down + gap + arg.up + arg.down);
      x += w + size * 0.12;
    } else if (tk.t === 'frac') {
      const sub = size * 0.6;
      const num = lineLayout(ctx, tk.num, sub);
      const den = lineLayout(ctx, tk.den, sub);
      const padX = sub * 0.2;
      const barW = Math.max(num.w, den.w) + padX * 2;
      const gap = Math.max(2, sub * 0.2);
      const signW = tk.sign ? sub * 0.7 : 0;
      const axis = size * 0.3;
      parts.push({
        x, w: barW + signW,
        paint(c, ox, by) {
          const barY = by - axis;
          const cx = ox + signW + barW / 2;
          const th = Math.max(2, sub * 0.14);
          c.fillRect(ox + signW, barY - th / 2, barW, th);
          if (tk.sign) c.fillRect(ox + signW * 0.04, barY - Math.max(1, sub * 0.05), signW * 0.5, Math.max(2, sub * 0.1));
          num.paint(c, cx - num.w / 2, barY - gap - num.down);
          den.paint(c, cx - den.w / 2, barY + gap + den.up);
        },
      });
      up = Math.max(up, axis + gap + num.up + num.down);
      down = Math.max(down, gap + den.up + den.down - axis);
      x += barW + signW + size * 0.06;
    }
  }
  return { w: x, up, down, paint(c, ox, by) { for (const p of parts) p.paint(c, ox + p.x, by); } };
}

/* ---------------- gates (차선 표지판) ---------------- */
const gateRoot = new THREE.Group();
gateRoot.position.z = GATE_Z0;
scene.add(gateRoot);

const SIGN_W = 512, SIGN_H = 256;
function drawSign(ctx, text) {
  ctx.clearRect(0, 0, SIGN_W, SIGN_H);
  roundRect(ctx, 7, 7, SIGN_W - 14, SIGN_H - 14, 30);
  ctx.fillStyle = 'rgba(6,14,30,0.94)'; ctx.fill();
  ctx.lineWidth = 11; ctx.strokeStyle = '#41e3ff'; ctx.stroke();
  roundRect(ctx, 7, 7, SIGN_W - 14, 54, 26);
  ctx.fillStyle = 'rgba(65,227,255,0.18)'; ctx.fill();

  // 보기 값도 세로 분수꼴로: 5/2 → 위 5, 가로줄, 아래 2
  const toks = mathTokens(text);
  let size = 116;
  let line = lineLayout(ctx, toks, size);
  while (line.w > SIGN_W - 64 && size > 20) {
    size -= 3;
    line = lineLayout(ctx, toks, size);
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(65,227,255,0.95)'; ctx.shadowBlur = 22;
  const cy = SIGN_H / 2 + 14;
  line.paint(ctx, (SIGN_W - line.w) / 2, cy + (line.up - line.down) / 2);
  ctx.shadowBlur = 0;
}

const gates = [];
for (let lane = 0; lane < 3; lane++) {
  const group = new THREE.Group();
  const cvs = cv(SIGN_W, SIGN_H);
  const ctx = cvs.getContext('2d');
  drawSign(ctx, '0');
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 1.5),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide })
  );
  panel.position.y = 2.28;
  group.add(panel);

  const frameMat = new THREE.MeshBasicMaterial({ color: 0x37e2ff, toneMapped: false, fog: false });
  [-1.58, 1.58].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.05, 0.1), frameMat);
    post.position.set(x, 1.52, 0);
    group.add(post);
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.11, 0.11), frameMat);
  top.position.y = 3.04;
  group.add(top);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x37e2ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide,
    depthWrite: false, toneMapped: false, fog: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.02, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  group.position.x = LANES[lane];
  gateRoot.add(group);
  gates.push({ group, panel, frameMat, ring, ringMat, lane, tex, ctx });
}
gateRoot.visible = false;

function setGateTexts(texts) {
  gateRoot.visible = true;
  gates.forEach((g, i) => {
    drawSign(g.ctx, texts[i]);
    g.tex.needsUpdate = true;
    g.frameMat.color.setHex(0x37e2ff);
    g.ringMat.color.setHex(0x37e2ff);
    g.ringMat.opacity = 0.45;
    g.group.scale.setScalar(1);
    g.group.visible = true;
  });
}
function markGate(lane, kind) {
  const col = kind === 'ok' ? 0x3ffb9a : 0xff5d5d;
  if (lane < 0 || lane > 2) return;
  gates[lane].frameMat.color.setHex(col);
  gates[lane].ringMat.color.setHex(col);
}

/* ---------------- audio ---------------- */
const Sfx = {
  ctx: null, muted: false,
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch (e) { this.ctx = null; }
  },
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  tone(freq, dur, type = 'sine', gain = 0.09, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 무시 */ }
  },
  noise(dur = 0.3, gain = 0.06, freq = 900) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp).connect(g).connect(this.ctx.destination);
      src.start(t0);
    } catch (e) { /* 무시 */ }
  },
  tap() { this.tone(560, 0.05, 'square', 0.045); },
  correct() {
    this.tone(660, 0.1, 'triangle', 0.08);
    this.tone(880, 0.11, 'triangle', 0.075, null, 0.075);
    this.tone(1320, 0.14, 'triangle', 0.06, null, 0.15);
    this.noise(0.34, 0.05, 1500);
  },
  wrong() {
    this.tone(170, 0.26, 'sawtooth', 0.09, 80);
    this.noise(0.28, 0.07, 320);
  },
  boost() { this.noise(0.45, 0.075, 1200); },
};

/* ---------------- game state ---------------- */
const G = {
  mode: 'title',
  gradeId: null, stageNo: null, bank: null,
  lane: 1, targetLane: 1, carX: 0, prevCarX: 0,
  qIndex: 0, correctLane: 1, chosen: -1, order: [],
  gateT: 0, gateDur: 7.4, gateZ: GATE_Z0,
  resolving: false, resolveT: 0, nextTimer: 0,
  combo: 0, maxCombo: 0, score: 0, correct: 0, wrong: 0,
  phaseVal: 0, phaseTarget: 0,
  speed: 22, boost: 0, shake: 0, brake: 0,
  runTime: 0, wheelSpin: 0,
  showT: 0,
};
const PHASE_PH = PHASES;

/* ---------------- phase application ---------------- */
const cur = {
  skyTop: new THREE.Color(), skyBot: new THREE.Color(), glow: new THREE.Color(),
  fog: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(),
  dir: new THREE.Color(), sunColor: new THREE.Color(), ground: new THREE.Color(), bldColor: new THREE.Color(),
  water: new THREE.Color(),
  glowAmt: 0, fogNear: 0, fogFar: 0, hemiI: 0, dirI: 0, ambI: 0,
  sunScale: 0, sunA: 0, lamp: 0, window: 0, neon: 0, star: 0, head: 0, carGlow: 0,
  exposure: 1, sunV: new THREE.Vector3(),
};
const LAMP_ON = new THREE.Color(0xfff0c8);
const NUM_KEYS = ['glowAmt', 'fogNear', 'fogFar', 'hemiI', 'dirI', 'ambI', 'sunScale', 'sunA',
  'lamp', 'window', 'neon', 'star', 'head', 'carGlow', 'bldEmissive', 'paint', 'exposure'];

function applyPhase(f) {
  const i0 = clamp(Math.floor(f), 0, PHASE_PH.length - 1);
  const i1 = Math.min(i0 + 1, PHASE_PH.length - 1);
  const t = clamp(f - i0, 0, 1);
  const a = PHASE_PH[i0], b = PHASE_PH[i1];
  COLOR_KEYS.forEach((k) => { cur[k].copy(a.c[k]).lerp(b.c[k], t); });
  NUM_KEYS.forEach((k) => { cur[k] = lerp(a[k], b[k], t); });
  cur.sunV.copy(a.sunV).lerp(b.sunV, t);

  skyMat.uniforms.uTop.value.copy(cur.skyTop);
  skyMat.uniforms.uBot.value.copy(cur.skyBot);
  skyMat.uniforms.uGlow.value.copy(cur.glow);
  skyMat.uniforms.uGlowAmt.value = cur.glowAmt;

  scene.fog.color.copy(cur.fog);
  scene.fog.near = cur.fogNear;
  scene.fog.far = cur.fogFar;

  hemi.color.copy(cur.hemiSky);
  hemi.groundColor.copy(cur.hemiGround);
  hemi.intensity = cur.hemiI;
  sunLight.color.copy(cur.dir);
  sunLight.intensity = cur.dirI;
  amb.intensity = cur.ambI;
  renderer.toneMappingExposure = cur.exposure;

  sunSprite.position.copy(cur.sunV);
  sunSprite.scale.setScalar(cur.sunScale);
  sunMat.color.copy(cur.sunColor);
  sunMat.opacity = cur.sunA * (ASSETS.band[0] ? 0.0 : 1);

  starMat.opacity = cur.star * (ASSETS.band[2] ? 0.35 : 1);

  groundMat.color.copy(cur.ground);
  facadeMats.forEach((m) => {
    m.color.copy(cur.bldColor);
    m.emissiveIntensity = cur.bldEmissive;
  });
  neonFacadeMat.color.copy(cur.bldColor).multiplyScalar(1.05);
  neonFacadeMat.emissiveIntensity = 0.08 + cur.neon * 1.5;
  PROP_MAT.color.copy(cur.bldColor);
  hanokWallMat.color.copy(cur.bldColor);
  hanokRoofMat.color.copy(cur.bldColor).multiplyScalar(0.78);
  glassTowerMat.emissiveIntensity = 0.15 + cur.window * 0.7;
  roadMat.emissiveIntensity = cur.paint;
  lampHeadMat.color.setHex(0x3a3020).lerp(LAMP_ON, cur.lamp);
  lampGlowPointsMat.opacity = cur.lamp * 0.9;
  lampPoolMat.opacity = cur.lamp * 0.5;
  neonMats.forEach((m) => { m.opacity = 0.12 + cur.neon * 0.78; });

  waterMat.color.copy(cur.water);
  sea.material.color.copy(cur.water).multiplyScalar(1.02);

  car.headGlowMat.opacity = cur.head * 0.95;
  headLight.intensity = cur.head * 1100;
  car.headMat.color.setHex(0x6f6a5e).lerp(new THREE.Color(0xfff8e2), cur.head);
  car.underMat.opacity = cur.carGlow * 0.18;
  poolMat.opacity = cur.head * 0.5;
}

/* ---------------- HUD ---------------- */
const el = {
  hud: $('hud'), card: $('problemCard'), btns: $('laneBtns'),
  placeLabel: $('placeLabel'), phaseIcon: $('phaseIcon'),
  qNum: $('qNum'), qCounter: $('qCounter'), score: $('score'), combo: $('comboTxt'),
  qTopic: $('qTopic'), qText: $('qText'), timeBar: $('timeBar'), timeBarWrap: $('timeBarWrap'),
  toast: $('toast'), toastAns: $('toastAns'), toastSol: $('toastSol'),
  centerMsg: $('centerMsg'), flash: $('flash'), speedlines: $('speedlines'),
  title: $('title'), result: $('result'), best: $('bestTxt'),
  laneButtons: [...document.querySelectorAll('.laneBtn')],
};
const BEST_KEY = 'dialego_drive_best_v2';
const CLEAR_KEY = 'dialego_drive_clear_v1';
const PICK_KEY = 'dialego_drive_pick_v1';

/* 수식 때문에 문제 카드 높이가 바뀔 때마다 해설 토스트 위치를 다시 맞춘다 */
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => { if (el.card.offsetHeight > 0) syncToastOffset(); }).observe(el.card);
}

function fmt(n) { return n.toLocaleString('ko-KR'); }
function readBest() { try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; } }
function writeBest(v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) {} }
function readClear() {
  try { return JSON.parse(localStorage.getItem(CLEAR_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function markClear(gid, no) {
  const c = readClear();
  c[gid + '-' + no] = 1;
  try { localStorage.setItem(CLEAR_KEY, JSON.stringify(c)); } catch (e) {}
}
function isClear(gid, no) {
  return !!readClear()[gid + '-' + no];
}
function readPick() {
  try { return JSON.parse(localStorage.getItem(PICK_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function savePick() {
  try { localStorage.setItem(PICK_KEY, JSON.stringify({ gradeId: G.gradeId, stageNo: G.stageNo, carKind })); } catch (e) {}
}

function updateHud() {
  el.qNum.textContent = Math.min(G.qIndex + 1, PER_STAGE);
  el.qCounter.textContent = `Q${Math.min(G.qIndex + 1, PER_STAGE)}`;
  el.score.textContent = fmt(G.score);
  el.combo.textContent = `COMBO ${G.combo}`;
  el.combo.classList.toggle('on', G.combo >= 2);
}

function setPhaseUI() {
  const p = PHASE_PH[G.phaseTarget];
  el.phaseIcon.textContent = p.icon;
}

let centerTimer = 0;
/* 세로 분수 때문에 문제 카드가 커져도 해설 토스트가 카드를 가리지 않도록 카드 위로 올린다 */
function syncToastOffset() {
  const r = el.card.getBoundingClientRect();
  if (r.height > 0) el.toast.style.bottom = `${Math.round(window.innerHeight - r.top + 10)}px`;
}
function showCenter(main, sub, kind) {
  el.centerMsg.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
  el.centerMsg.className = 'on ' + (kind || '');
  centerTimer = 1.2;
}
function flash(kind) {
  el.flash.className = kind;
  el.flash.style.opacity = '1';
  setTimeout(() => { el.flash.style.opacity = '0'; }, 130);
}

/* ---------------- 시작 화면 UI ---------------- */
function buildGradeGrid() {
  const grid = $('gradeGrid');
  grid.innerHTML = '';
  GRADES.forEach((g) => {
    const b = document.createElement('button');
    b.className = 'gradeBtn';
    b.dataset.grade = g.id;
    b.textContent = g.label;
    b.addEventListener('click', () => selectGrade(g.id));
    grid.appendChild(b);
  });
}

function buildStageGrid() {
  const grid = $('stageGrid');
  grid.innerHTML = '';
  const grade = GRADES.find((g) => g.id === G.gradeId);
  for (let i = 1; i <= 10; i++) {
    const b = document.createElement('button');
    b.className = 'stageBtn';
    b.dataset.stage = String(i);
    b.innerHTML = `S${i}` + (G.gradeId && isClear(G.gradeId, i) ? '<span class="tick">✓</span>' : '');
    b.disabled = !grade;
    if (grade) b.classList.add('ready');
    b.addEventListener('click', () => { if (G.gradeId) selectStage(i); });
    grid.appendChild(b);
  }
}

function buildCarGrid() {
  const grid = $('carGrid');
  grid.innerHTML = '';
  Object.entries(CARS).forEach(([k, c]) => {
    const b = document.createElement('button');
    b.className = 'carBtn' + (k === carKind ? ' sel' : '');
    b.dataset.car = k;
    b.innerHTML = `<span class="chip" style="background:${c.chip}"></span>
      <span><span class="nm">${c.label}</span><br><span class="sub2">${c.tag}</span></span>`;
    b.addEventListener('click', () => selectCarUI(k));
    grid.appendChild(b);
  });
}

function refreshSelectionUI() {
  document.querySelectorAll('.gradeBtn').forEach((b) => {
    b.classList.toggle('sel', b.dataset.grade === G.gradeId);
  });
  document.querySelectorAll('.stageBtn').forEach((b) => {
    b.classList.toggle('sel', Number(b.dataset.stage) === G.stageNo);
  });
  document.querySelectorAll('.carBtn').forEach((b) => {
    b.classList.toggle('sel', b.dataset.car === carKind);
  });
  const grade = GRADES.find((g) => g.id === G.gradeId);
  const stage = grade && G.stageNo ? grade.stages[G.stageNo - 1] : null;
  $('gradeHint').textContent = grade ? `${grade.label} · ${grade.desc}` : '학년을 고르세요';
  $('stageHint').textContent = stage ? `${stage.no}. ${stage.title}` : (grade ? '스테이지를 고르세요' : '학년을 먼저 고르세요');
  $('carHint').textContent = CARS[carKind].tag;
  const btn = $('startBtn');
  if (grade && stage) {
    btn.disabled = false;
    btn.textContent = `${grade.label} · STAGE ${stage.no} 시작`;
  } else {
    btn.disabled = true;
    btn.textContent = '학년과 스테이지를 고르세요';
  }
  const best = readBest();
  el.best.textContent = best > 0 ? `최고 점수 ${fmt(best)}점` : '';
}

function selectGrade(gid) {
  Sfx.init(); Sfx.resume(); Sfx.tap();
  G.gradeId = gid;
  G.stageNo = null;
  G.bank = null;
  buildStageGrid();
  refreshSelectionUI();
}
function selectStage(no) {
  Sfx.tap();
  G.stageNo = no;
  G.bank = (BANKS[G.gradeId] || [])[no - 1] || null;
  refreshSelectionUI();
}
function selectCarUI(kind) {
  Sfx.tap();
  selectCar(kind);
  buildCarGrid();
  refreshSelectionUI();
  savePick();
}

/* ---------------- question flow ---------------- */
function shuffle(a) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const measureCtx = document.createElement('canvas').getContext('2d');
function fitLabel(node, text, avail) {
  node.innerHTML = mathHTML(text);
  const W = avail || 100;
  const plain = String(text);
  const widthAt = (s) => { measureCtx.font = `800 ${s}px ${FONT}`; return measureCtx.measureText(plain).width; };
  let size = 17;
  while (size > 8 && widthAt(size) > W * 1.95) size -= 1;
  node.style.fontSize = size + 'px';
}

function zoneForQuestion(qi) {
  return qi < 2 ? 0 : qi < 4 ? 1 : 2;
}

function showQuestion() {
  const q = G.bank[G.qIndex];
  const order = shuffle([0, 1, 2]);
  G.order = order;
  const texts = order.map((idx) => q.choices[idx]);
  G.correctLane = order.indexOf(q.choices.indexOf(q.answer));

  const z = zoneForQuestion(G.qIndex);
  if (z !== G.phaseTarget) {
    const first = G.qIndex === 0;
    setZone(z);
    G.phaseTarget = z;
    setPhaseUI();
    if (!first) {
      const names = ['🌇 인천대교', '🌙 송도 학원가'];
      showCenter(names[z - 1] || '📍 송도', ['노을빛 바다 위 다리', '네온 학원가 질주'][z - 1] || '', 'ok');
    }
  }

  el.qTopic.textContent = q.topic || '';
  el.qText.innerHTML = mathHTML(q.prompt);
  requestAnimationFrame(syncToastOffset);
  el.laneButtons.forEach((b, i) => {
    b.classList.remove('ok', 'bad', 'picked');
    b.disabled = false;
    const val = b.querySelector('.lane-val');
    fitLabel(val, texts[i], b.clientWidth - 14);
  });
  el.timeBar.style.width = '100%';
  el.timeBarWrap.classList.remove('warn');
  el.toast.classList.remove('on');

  setGateTexts(texts);
  G.gateT = 0;
  G.chosen = -1;
  G.resolving = false;
  G.resolveT = 0;
  G.gateDur = clamp(7.6 - G.correct * 0.2, 5.8, 7.6);
  updateHud();
}

function resolveQuestion() {
  if (G.resolving) return;
  G.resolving = true;
  G.resolveT = 0;
  const q = G.bank[G.qIndex];
  const ok = G.chosen === G.correctLane;

  el.laneButtons.forEach((b, i) => {
    b.disabled = true;
    b.classList.remove('picked');
    if (i === G.correctLane) b.classList.add('ok');
    else if (i === G.chosen) b.classList.add('bad');
  });

  const gateZ = G.gateZ;
  markGate(G.correctLane, 'ok');
  if (G.chosen >= 0 && G.chosen !== G.correctLane) markGate(G.chosen, 'bad');
  if (ok) {
    G.combo += 1;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    G.score += 100 + (G.combo - 1) * 25;
    G.correct += 1;
    showCenter('정답!', G.combo >= 2 ? `${G.combo} COMBO  +${100 + (G.combo - 1) * 25}` : `+${100 + (G.combo - 1) * 25}`, 'ok');
    flash('ok');
    G.boost = 1;
    G.shake = 0.05;
    Sfx.correct();
    Sfx.boost();
    for (let i = 0; i < 40; i++) {
      burst.spawn(LANES[G.correctLane] + rand(-1.3, 1.3), rand(0.4, 3.2), gateZ + rand(-0.4, 0.4),
        rand(-5, 5), rand(1, 7), rand(6, 18), rand(0.4, 0.9));
    }
    G.nextTimer = 1.35;
  } else {
    G.combo = 0;
    G.wrong += 1;
    const timedOut = G.chosen < 0;
    showCenter(timedOut ? '시간 초과' : '오답', timedOut ? '차선을 고르지 못했어요' : '다음엔 정확하게!', 'bad');
    flash('bad');
    G.shake = 0.22;
    G.brake = 1;
    Sfx.wrong();
    for (let i = 0; i < 26; i++) {
      burstBad.spawn(LANES[Math.max(0, G.chosen)] + rand(-0.9, 0.9), rand(0.3, 2.2), gateZ + rand(-0.4, 0.4),
        rand(-4, 4), rand(1, 5), rand(4, 12), rand(0.35, 0.8));
    }
    el.toastAns.innerHTML = mathHTML(q.answer);
    el.toastSol.innerHTML = mathHTML(q.solution);
    syncToastOffset();
    el.toast.classList.add('on');
    G.nextTimer = 2.9;
  }
  updateHud();
}

function advance() {
  G.qIndex += 1;
  if (G.qIndex >= PER_STAGE) { finishRun(); return; }
  el.toast.classList.remove('on');
  showQuestion();
}

function startRun() {
  if (!G.gradeId || !G.stageNo || !G.bank) return;
  Sfx.init(); Sfx.resume();
  Object.assign(G, {
    mode: 'run', lane: 1, targetLane: 1, carX: 0, prevCarX: 0,
    qIndex: 0, chosen: -1, gateT: 0, resolving: false, resolveT: 0, nextTimer: 0,
    combo: 0, maxCombo: 0, score: 0, correct: 0, wrong: 0,
    phaseVal: 0, phaseTarget: 0, boost: 0, shake: 0, brake: 0, runTime: 0,
  });
  car.group.position.x = 0;
  car.group.rotation.y = 0;
  zoneIndex = -1;
  setZone(0);
  el.title.classList.add('hide');
  el.result.classList.add('hide');
  el.hud.classList.remove('hide');
  el.card.classList.remove('hide');
  el.btns.classList.remove('hide');
  el.toast.classList.remove('on');
  setPhaseUI();
  updateHud();
  savePick();
  showQuestion();
}

function finishRun() {
  G.mode = 'over';
  gateRoot.visible = false;
  el.hud.classList.add('hide');
  el.card.classList.add('hide');
  el.btns.classList.add('hide');
  el.toast.classList.remove('on');
  el.centerMsg.className = '';

  const best = Math.max(readBest(), G.score);
  writeBest(best);
  const cleared = G.correct >= 4;
  if (cleared) markClear(G.gradeId, G.stageNo);

  $('resScore').textContent = fmt(G.score);
  $('resCorrect').textContent = String(G.correct);
  $('resCombo').textContent = String(G.maxCombo);
  $('resTime').textContent = `${Math.round(G.runTime)}초`;
  const grade = GRADES.find((g) => g.id === G.gradeId);
  const stage = grade ? grade.stages[G.stageNo - 1] : null;
  $('resHead').textContent = `${grade ? grade.label : ''} · STAGE ${G.stageNo || ''}${stage ? ' — ' + stage.title : ''}`;
  const rank = G.correct === PER_STAGE ? '완벽 클리어 🏁'
    : cleared ? '스테이지 클리어 ✓'
      : G.correct >= 2 ? '조금 더 달려볼까요'
        : '다시 도전!';
  $('resRank').textContent = rank;
  $('nextBtn').classList.toggle('hide', !(G.stageNo < 10));
  el.result.classList.remove('hide');
}

/* ---------------- input ---------------- */
el.laneButtons.forEach((b, i) => {
  b.addEventListener('click', () => chooseLane(i));
});
function chooseLane(i) {
  if (G.mode !== 'run' || G.resolving || G.chosen >= 0) return;
  G.chosen = i;
  G.targetLane = i;
  G.lane = i;
  el.laneButtons.forEach((btn, k) => btn.classList.toggle('picked', k === i));
  Sfx.tap();
}

let pointerStart = null;
canvas.addEventListener('pointerdown', (e) => {
  pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
}, { passive: true });
canvas.addEventListener('pointerup', (e) => {
  if (!pointerStart) return;
  const dx = e.clientX - pointerStart.x;
  const dt = performance.now() - pointerStart.t;
  pointerStart = null;
  if (G.mode !== 'run' || G.resolving || G.chosen >= 0) return;
  let dir = 0;
  if (Math.abs(dx) > 24) dir = dx < 0 ? -1 : 1;
  else if (dt < 320) dir = e.clientX < window.innerWidth / 2 ? -1 : 1;
  else return;
  const next = clamp(G.targetLane + dir, 0, 2);
  if (next !== G.targetLane) {
    G.targetLane = next;
    G.lane = next;
    el.laneButtons.forEach((btn, k) => btn.classList.toggle('picked', k === next));
    Sfx.tap();
  }
});
window.addEventListener('keydown', (e) => {
  if (G.mode !== 'run' || G.resolving) return;
  if (e.key === 'ArrowLeft' || e.key === 'a') {
    G.targetLane = clamp(G.targetLane - 1, 0, 2); G.lane = G.targetLane;
    el.laneButtons.forEach((b, k) => b.classList.toggle('picked', k === G.targetLane));
  }
  if (e.key === 'ArrowRight' || e.key === 'd') {
    G.targetLane = clamp(G.targetLane + 1, 0, 2); G.lane = G.targetLane;
    el.laneButtons.forEach((b, k) => b.classList.toggle('picked', k === G.targetLane));
  }
  if (e.key === '1' || e.key === '2' || e.key === '3') chooseLane(parseInt(e.key, 10) - 1);
});

$('startBtn').addEventListener('click', startRun);
$('retryBtn').addEventListener('click', startRun);
$('nextBtn').addEventListener('click', () => {
  if (G.stageNo < 10) {
    selectStage(G.stageNo + 1);
    startRun();
  }
});
$('homeBtn').addEventListener('click', () => {
  el.result.classList.add('hide');
  el.title.classList.remove('hide');
  G.mode = 'title';
  gateRoot.visible = false;
  car.group.position.x = 0;
  buildStageGrid();
  refreshSelectionUI();
});
$('mute').addEventListener('click', () => {
  Sfx.muted = !Sfx.muted;
  $('mute').textContent = Sfx.muted ? '🔇' : '🔊';
});

/* ---------------- resize ---------------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const r = el.card ? el.card.getBoundingClientRect() : null;
  if (r && r.height > 0) el.toast.style.bottom = `${Math.round(h - r.top + 10)}px`;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
resize();

/* ---------------- world update ---------------- */
function updateWorld(dt, speed) {
  roadTex.offset.y = (roadTex.offset.y - (speed * dt) / CYCLE) % 1;
  for (const s of commonScrollers) {
    s.obj.position.z += speed * dt;
    if (s.obj.position.z > 46) s.obj.position.z -= SPAN;
  }
  for (const L of LAMPS) {
    L.z += speed * dt;
    if (L.z > 46) L.z -= SPAN;
  }
  updateLamps();
  updateProps();
  const z = ZONES[zoneIndex];
  if (z) z.update(dt, speed);
  // 먼 다리 실루엣은 고정
}

function updateCar(dt, speed) {
  const target = LANES[G.targetLane];
  const k = 1 - Math.exp(-dt * 10);
  G.prevCarX = G.carX;
  G.carX += (target - G.carX) * k;
  const vx = (G.carX - G.prevCarX) / Math.max(dt, 0.0001);
  car.group.position.x = G.carX;
  car.group.rotation.z = clamp(-vx * 0.008, -0.12, 0.12);
  car.group.rotation.y = clamp(vx * 0.006, -0.1, 0.1);
  car.group.position.y = Math.sin(performance.now() * 0.006) * 0.012;

  G.wheelSpin += (speed * dt) / 0.38;
  car.wheels.forEach((w) => { w.rotation.x = G.wheelSpin; });

  const boosting = G.boost > 0.15;
  const rate = boosting ? 5 : 0.35;
  let n = Math.floor(rate) + (Math.random() < (rate % 1) ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    flame.spawn(
      G.carX + side * rand(0.35, 0.55), rand(0.62, 0.78), 2.42 + rand(0, 0.12),
      rand(-0.6, 0.6), rand(-0.2, 0.7), rand(6, 16) + (boosting ? 12 : 0),
      boosting ? rand(0.28, 0.5) : rand(0.12, 0.22)
    );
  }

  // — 배기 불꽃/속도선/브레이크등 —
  boostFlameMat.opacity = clamp(G.boost * 1.35, 0, 1) * 0.95;
  const fs = 0.5 + G.boost * 0.62;
  boostFlames.forEach((f) => { f.scale.set(fs * 0.9, fs * 1.3, 1); });
  updateStreaks(dt, speed);

  G.brake = Math.max(0, G.brake - dt * 0.85);
  const bk = G.brake > 0.001 ? clamp(G.brake * 1.6, 0, 1) : 0;
  car.tailGlowMat.opacity = 0.12 + cur.head * 0.24 + bk * 0.8;
  car.tailMat.color.setHex(0x7d1220).lerp(new THREE.Color(0xff3040), Math.max(cur.head * 0.55, bk));
  if (bk > 0.25) {
    for (let i = 0; i < 2; i++) {
      smoke.spawn(G.carX + rand(-0.85, 0.85), rand(0.15, 0.4), rand(1.9, 2.4),
        rand(-1.2, 1.2), rand(0.3, 1.4), rand(3, 9), rand(0.3, 0.6));
    }
  }

  const shake = G.shake;
  camera.position.x = lerp(camera.position.x, G.carX * 0.72 + rand(-shake, shake), 1 - Math.exp(-dt * 6));
  camera.position.y = lerp(camera.position.y, 5.1 + Math.sin(performance.now() * 0.004) * 0.03 + rand(-shake, shake), 1 - Math.exp(-dt * 5));
  camera.position.z = lerp(camera.position.z, 12.2, 1 - Math.exp(-dt * 5));
  camTarget.set(G.carX * 0.42, 1.25, -14);
  camera.lookAt(camTarget);
  const fov = 62 + G.boost * 9;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-dt * 6));
    camera.updateProjectionMatrix();
  }
  pool.position.x = G.carX * 0.85;
  G.shake = Math.max(0, G.shake - dt * 0.9);
}

function updateGateState(dt) {
  if (G.mode !== 'run') { gateRoot.visible = false; return; }
  if (G.resolving) {
    G.resolveT += dt;
    gateRoot.position.z += G.speed * dt * 0.4;
    gateRoot.visible = G.resolveT < 0.55;
    G.nextTimer -= dt;
    if (G.nextTimer <= 0) advance();
    return;
  }
  gateRoot.visible = true;
  G.gateT = Math.min(1, G.gateT + dt / G.gateDur * (G.chosen >= 0 ? 3.2 : 1));
  const p = G.gateT;
  G.gateZ = GATE_Z0 + (GATE_Z1 - GATE_Z0) * p;
  gateRoot.position.z = G.gateZ;
  const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.025;
  gates.forEach((gt) => { gt.group.scale.setScalar(gt.lane === G.targetLane ? pulse : 1); });
  if (G.gateT >= 1) { G.gateZ = GATE_Z1; resolveQuestion(); }
}

/* 쇼룸(타이틀) 카메라 */
function showroomCamera(dt) {
  G.showT += dt;
  const a = G.showT * 0.22;
  const r = 11.4;
  const tx = Math.sin(a) * r * 0.6;
  const tz = Math.cos(a) * r;
  camera.position.x = lerp(camera.position.x, tx, 1 - Math.exp(-dt * 3));
  camera.position.y = lerp(camera.position.y, 2.9, 1 - Math.exp(-dt * 3));
  camera.position.z = lerp(camera.position.z, tz, 1 - Math.exp(-dt * 3));
  camTarget.set(0, 0.7, 0);
  camera.lookAt(camTarget);
  if (Math.abs(camera.fov - 40) > 0.1) {
    camera.fov = lerp(camera.fov, 40, 1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
  }
  car.group.position.x = 0;
  car.group.position.z = 0;
  car.group.rotation.z = 0;
  car.group.rotation.y = Math.sin(G.showT * 0.35) * 0.35;
}

/* ---------------- main loop ---------------- */
let last = performance.now();
let fpsAvg = 0;

function frame(now) {
  const raw = (now - last) / 1000;
  const dt = G.frozen ? 0 : Math.min(0.05, raw);
  last = now;
  if (raw > 0) fpsAvg = fpsAvg ? fpsAvg * 0.9 + (1 / raw) * 0.1 : 1 / raw;

  if (G.mode === 'run' && !G.resolving) G.runTime += dt;

  G.phaseVal += (G.phaseTarget - G.phaseVal) * Math.min(1, dt * 1.35);
  applyPhase(G.phaseVal);
  updateSkyBand(G.phaseVal);
  updateEnv(G.phaseVal);
  ASSETS.fade = Math.min(1, ASSETS.fade + dt * 1.6);

  // 물결 \u00b7 가로등 빛무리 \u00b7 노면 스크롤
  waterPhase += dt;
  WATER_NORMAL.offset.set(waterPhase * 0.006, waterPhase * 0.021);
  lampPoolTex.offset.y = (lampPoolTex.offset.y - (G.speed * dt) / 30) % 1;

  const targetSpeed = G.mode === 'run' ? (G.resolving ? 34 : 22) + G.boost * 26 - G.brake * 9 : 18;
  G.speed = lerp(G.speed, targetSpeed, 1 - Math.exp(-dt * 3));
  G.boost = Math.max(0, G.boost - dt * 1.6);
  if (G.boostHold) G.boost = G.boostHold;
  el.speedlines.classList.toggle('on', G.boost > 0.35);

  updateGateState(dt);
  updateWorld(dt, G.speed);
  if (G.mode === 'run') {
    updateCar(dt, G.speed);
  } else {
    G.wheelSpin += (G.speed * dt) / 0.4;
    car.wheels.forEach((w) => { w.rotation.x = G.wheelSpin; });
    if (!G.camLock) showroomCamera(dt);
  }
  flame.update(dt);
  burst.update(dt);
  burstBad.update(dt);
  smoke.update(dt);

  if (centerTimer > 0) {
    centerTimer -= dt;
    if (centerTimer <= 0) el.centerMsg.className = '';
  }

  if (G.mode === 'run' && !G.resolving) {
    const left = 1 - G.gateT;
    el.timeBar.style.width = (left * 100).toFixed(1) + '%';
    el.timeBarWrap.classList.toggle('warn', left < 0.34);
  }

  fillLight.position.set(camera.position.x - 2, camera.position.y + 6, camera.position.z + 6);
  fillLight.target.position.set(car.group.position.x, 0.8, 0);
  fillLight.intensity = 0.85 + cur.head * 0.4;
  sky.position.copy(camera.position);
  if (!G.renderFrozen) renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => { last = performance.now(); });

/* 캔버스 컨텍스트를 잃어도(백그라운드·메모리 압박) 복구되게 */
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
canvas.addEventListener('webglcontextrestored', () => {
  last = performance.now();
  renderer.resetState();
}, false);

/* ---------------- 사진 에셋 · GLB 로드 ----------------
   모두 저장소 내부 파일이라 런타임 외부 요청은 0건입니다. */
const pmrem = new THREE.PMREMGenerator(renderer);
let envIx = -1;
function makeEnv(i, t) {
  try {
    const src = t.clone();
    src.mapping = THREE.EquirectangularReflectionMapping;
    src.needsUpdate = true;
    ASSETS.env[i] = pmrem.fromEquirectangular(src).texture;
    src.dispose();
  } catch (e) { /* 환경반사 실패는 무시 */ }
}
function updateEnv(f) {
  const i = clamp(Math.round(f), 0, 2);
  const e = ASSETS.env[i];
  if (i === envIx || !e) return;
  envIx = i;
  WATER_MATS.forEach((m) => { m.envMap = e; m.envMapIntensity = 1.0; m.needsUpdate = true; });
  glassTowerMat.envMap = e; glassTowerMat.envMapIntensity = 0.85; glassTowerMat.needsUpdate = true;
  neonFacadeMat.envMap = e; neonFacadeMat.envMapIntensity = 0.4; neonFacadeMat.needsUpdate = true;
}

/* 잎은 조금 더 진한 초록으로 (저폴리 기본색이 노란빛이라 톤을 맞춘다) */
function tintMat(m) {
  const base = (m && m.color) || { r: 1, g: 1, b: 1 };
  if (m && /leaf|leaves|foliage/i.test(m.name || '')) {
    return { r: base.r * 0.62, g: base.g * 0.78, b: base.b * 0.52 };
  }
  return { r: base.r, g: base.g, b: base.b };
}

/* ---- GLB → 정점색으로 구운 단일 지오메트리 (재질 수만큼 드로우콜이 늘지 않게) ---- */
function bakeModel(root) {
  root.updateMatrixWorld(true);
  const pos = [], nor = [], col = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const src = o.geometry;
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3).fill(1);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = src.groups && src.groups.length ? src.groups : null;
    if (mats.length > 1 && groups) {
      for (const grp of groups) {
        const m = mats[grp.materialIndex] || mats[0];
        const cc = tintMat(m);
        for (let i = grp.start; i < grp.start + grp.count && i < n; i++) {
          c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b;
        }
      }
    } else {
      const cc = tintMat(mats[0]);
      for (let i = 0; i < n; i++) { c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
    }
    const p = g.attributes.position.array;
    const nn = g.attributes.normal ? g.attributes.normal.array : null;
    for (let i = 0; i < n; i++) {
      pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      if (nn) nor.push(nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
      else nor.push(0, 1, 0);
    }
    for (let i = 0; i < n * 3; i++) col.push(c[i]);
    g.dispose();
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

/* ---- 인스턴스 소품: GLB 한 종류 = 드로우콜 1 ---- */
const PROP_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
function makePropSet(root, count, parent) {
  const geo = bakeModel(root);
  const mesh = new THREE.InstancedMesh(geo, PROP_MAT, Math.max(1, count));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  (parent || scene).add(mesh);
  return { mesh, slots: [] };
}
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v3 = new THREE.Vector3();
const _sv = new THREE.Vector3();
const YAXIS = new THREE.Vector3(0, 1, 0);
function propAdd(set, obj, rotY, scale, zz, zone) {
  obj.position.z = zz;
  zone.group.add(obj);
  zone.items.push({ obj, z0: zz });
  set.slots.push({ obj, rotY, scale });
  set.mesh.count = set.slots.length;
}
function updateProps() {
  for (const set of PROP_SETS) {
    set.slots.forEach((s, i) => {
      _q.setFromAxisAngle(YAXIS, s.rotY);
      _v3.copy(s.obj.position);
      _sv.setScalar(s.scale);
      _m4.compose(_v3, _q, _sv);
      set.mesh.setMatrixAt(i, _m4);
    });
    set.mesh.instanceMatrix.needsUpdate = true;
  }
}
const PROP_SETS = [];
const TREE_SETS = [];

function buildTreeProps(templates) {
  const list = templates.filter(Boolean);
  if (!list.length) return;
  // 슬롯을 나무 종류별로 나눠 인스턴싱
  const geos = list.map((t) => bakeModel(t));
  const buckets = geos.map(() => []);
  TREE_SLOTS.forEach((g, i) => {
    [...g.children].forEach((c) => { if (c.userData.proc) g.remove(c); });
    buckets[i % geos.length].push(g);
  });
  geos.forEach((geo, k) => {
    const slots = buckets[k];
    if (!slots.length) return;
    const mesh = new THREE.InstancedMesh(geo, PROP_MAT, slots.length);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    (ZONES[0] ? ZONES[0].group : scene).add(mesh);
    const set = { mesh, slots: slots.map((g) => ({ obj: g, rotY: Math.random() * Math.PI * 2, scale: g.scale.x })) };
    PROP_SETS.push(set);
    TREE_SETS.push(set);
  });
  updateProps();
}

function scatterProps() {
  const bush = ASSETS.glb.bush;
  if (bush && ZONES[0] && !ASSETS.propBush) {
    const set = makePropSet(bush, 12, ZONES[0].group);
    ASSETS.propBush = set;
    PROP_SETS.push(set);
    for (let i = 0; i < 12; i++) {
      const z = -10 - i * 20 + rand(-4, 4);
      const dummy = new THREE.Object3D();
      dummy.position.set((i % 2 ? 1 : -1) * rand(9.6, 15.5), 0, 0);
      propAdd(set, dummy, rand(0, Math.PI * 2), rand(0.85, 1.5), z, ZONES[0]);
    }
  }
  const sig = ASSETS.glb.traffic;
  if (sig && ZONES[2] && !ASSETS.propTraffic) {
    const set = makePropSet(sig, 6, ZONES[2].group);
    ASSETS.propTraffic = set;
    PROP_SETS.push(set);
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 3; i++) {
        const z = -18 - i * 78 + rand(-6, 6);
        const dummy = new THREE.Object3D();
        dummy.position.set(s * (ROAD_HALF + 1.5), 0, 0);
        propAdd(set, dummy, s > 0 ? -Math.PI / 2 : Math.PI / 2, 7.4, z, ZONES[2]);
      }
    });
  }
  updateProps();
}
function loadAssets() {
  // 1) 파노라마 3종
  ['day', 'sunset', 'night'].forEach((k, i) => {
    loadPhoto(`./assets/sky_${k}.jpg`, (t) => {
      ASSETS.band[i] = trimBandTexture(t);
      makeEnv(i, t);
      if (i === 0) updateEnv(0);
    });
  });
  // 2) 노면·건물 실사 텍스처
  loadPhoto('./assets/tex_asphalt.jpg', (t) => {
    roadPhoto = t.image;
    paintRoad();
    roadTex.needsUpdate = true;
  });
  loadPhoto('./assets/tex_glass.jpg', (t) => {
    glassTowerMat.map = photoMap(t, 3, 5);
    glassTowerMat.color.setHex(0xbcd2e8);
    glassTowerMat.needsUpdate = true;
  });
  loadPhoto('./assets/tex_neon.jpg', (t) => {
    const m = photoMap(t, 1.5, 0.55);
    neonFacadeMat.map = m;
    neonFacadeMat.emissiveMap = m;
    neonFacadeMat.color.setHex(0xffffff);
    neonFacadeMat.needsUpdate = true;
  });
  loadPhoto('./assets/tex_hanok_wood.jpg', (t) => {
    hanokWallMat.map = photoMap(t, 2, 1);
    hanokWallMat.needsUpdate = true;
  });
  loadPhoto('./assets/tex_hanok_roof.jpg', (t) => {
    hanokRoofMat.map = photoMap(t, 3, 2);
    hanokRoofMat.needsUpdate = true;
  });
  loadPhoto('./assets/tex_grass.jpg', (t) => {
    groundMat.map = photoMap(t, 60, 60);
    groundMat.color.setHex(0xffffff);
    groundMat.needsUpdate = true;
  });
  // 3) CC0 GLB (Quaternius · Poly Pizza) — 저장소에 로컬 번들
  const trees = [];
  ['tree1', 'tree2', 'tree4'].forEach((k, i) => {
    new GLTFLoader().load(`./assets/models/${k}.glb`, (g) => {
      trees[i] = g.scene;
      ASSETS.trees = trees.filter(Boolean);
      buildTreeProps(trees);
    }, undefined, () => {});
  });
  new GLTFLoader().load('./assets/models/bush1.glb', (g) => {
    ASSETS.glb.bush = g.scene;
    scatterProps();
  }, undefined, () => {});
  new GLTFLoader().load('./assets/models/trafficlight.glb', (g) => {
    ASSETS.glb.traffic = g.scene;
    scatterProps();
  }, undefined, () => {});
}

/* ---------------- 시작 ---------------- */
const saved = readPick();
if (saved && CARS[saved.carKind]) {
  selectCar(saved.carKind);
}
buildGradeGrid();
buildStageGrid();
buildCarGrid();
if (saved && GRADES.some((g) => g.id === saved.gradeId)) {
  G.gradeId = saved.gradeId;
  buildStageGrid();
  if (saved.stageNo >= 1 && saved.stageNo <= 10) selectStage(saved.stageNo);
}
refreshSelectionUI();
applyPhase(0);
setPhaseUI();
requestAnimationFrame(frame);
loadAssets();

/* ---------------- debug (테스트용, ?debug=1) ---------------- */
if (location.search.includes('debug')) {
  window.__drive = {
    start: startRun,
    choose: chooseLane,
    math: mathHTML,
    mathTokens,
    signCanvas(text) {
      const c = cv(SIGN_W, SIGN_H);
      drawSign(c.getContext('2d'), String(text));
      return c.toDataURL('image/png');
    },
    grade: selectGrade,
    stage: selectStage,
    car: selectCarUI,
    view(kind, deg) {
      selectCar(kind);
      G.camLock = true;
      car.group.rotation.y = 0;
      const a = (deg || 0) * Math.PI / 180;
      const r = 15;
      camera.position.set(Math.sin(a) * r, 3.2, Math.cos(a) * r);
      camera.fov = 42;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0.75, 0);
      el.title.classList.add('hide');
    },
    unlock() { G.camLock = false; el.title.classList.remove('hide'); },
    jumpZone(i) {
      G.phaseTarget = i;
      G.phaseVal = i;
      setZone(i);
      setPhaseUI();
    },
    boostHold(v) { G.boostHold = v || 0; G.boost = v || 0; },
    freeze(v) { G.frozen = !!v; },
    pauseRender(v) {
      G.renderFrozen = !!v;
      if (v) { sky.position.copy(camera.position); renderer.render(scene, camera); }
    },
    setPhase(v, target) { G.phaseVal = v; G.phaseTarget = (target === undefined ? v : target); },
    samplePixels(points) {
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      const out = [];
      for (const [px, py] of points) {
        const buf = new Uint8Array(4);
        gl.readPixels(Math.round(px), Math.round(gl.drawingBufferHeight - py), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        out.push([...buf]);
      }
      return out;
    },
    pick(nx, ny) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
      return rc.intersectObjects(scene.children, true).slice(0, 5).map((h) => {
        const o = h.object;
        return {
          obj: o.name || o.type, d: +h.distance.toFixed(1),
          pos: [+o.position.x.toFixed(1), +o.position.y.toFixed(1), +o.position.z.toFixed(1)],
          mat: o.material && (o.material.type + '/' + (o.material.color ? o.material.color.getHexString() : '-')),
          hasMap: !!(o.material && o.material.map),
          parent: o.parent && (o.parent.name || o.parent.type),
        };
      });
    },
    /* 검증용: 게이트를 원하는 거리에 세우고 간판이 화면을 가리지 않게 정지 */
    poseShot(z = -72) {
      G.frozen = true;
      const zz = z === undefined ? -72 : z;
      G.gateT = clamp((zz - GATE_Z0) / (GATE_Z1 - GATE_Z0), 0, 1);
      G.gateZ = zz;
      gateRoot.position.z = zz;
      gateRoot.visible = true;
      gantryGroup.children.forEach((g) => {
        if (g.position.z > -44 && g.position.z < 50) g.position.z -= 104;
      });
      const zz2 = ZONES[zoneIndex];
      if (zz2) zz2.items.forEach((it) => {
        const p = it.obj.position.z;
        if (p > -46 && p < 22) it.obj.position.z -= 70;
      });
    },
    brakeHold(v) { G.brake = v || 0; },
    dbg() {
      const px = (c) => {
        try {
          return Array.from(c.getContext('2d').getImageData(0, 0, 1, 1).data);
        } catch (e) { return String(e); }
      };
      return {
        road: px(roadCanvas),
        lane: px(roadPaintTex.image),
        signs: gates.map((g) => px(g.tex.image)),
        signTex: gates.map((g) => g.tex.version),
        roadVersion: roadTex.version,
        mem: renderer.info.memory,
        bandReady: ASSETS.band.map((b) => b ? b.version : 0),
        ver: 'e4', roadOffY: +roadTex.offset.y.toFixed(3), lampOffY: +lampPoolTex.offset.y.toFixed(3), seaY: sea.position.y, groundY: ground.position.y,
        ctxLost: renderer.getContext().isContextLost(), info: renderer.info.render,
        road: { vis: road.visible, parent: road.parent && road.parent.type, inScene: road.parent === scene,
                matVis: roadMat.visible, hasMap: !!roadMat.map, mapImg: roadMat.map && roadMat.map.image ? (roadMat.map.image.width + 'x' + roadMat.map.image.height) : '-',
                mapVer: roadMat.map ? roadMat.map.version : -1, emi: +roadMat.emissiveIntensity.toFixed(2),
                color: roadMat.color.getHexString(), pos: road.position.toArray(), rot: +road.rotation.x.toFixed(2) },
        envIx, bandOp: bandMeshes.map((m) => +m.material.opacity.toFixed(2)),
        zoneItems: (ZONES[zoneIndex] ? ZONES[zoneIndex].items : []).map((i) => Math.round(i.obj.position.z)),
        flame: { opacity: boostFlameMat.opacity, parent: boostFlames[0].parent ? boostFlames[0].parent.type : null,
                 same: boostFlames[0].parent === car.group, pos: boostFlames[0].position.toArray(),
                 scale: boostFlames[0].scale.toArray(), vis: boostFlames[0].visible,
                 boost: G.boost, streakOp: streakMat.opacity },
      };
    },
    get state() {
      const q = G.bank ? G.bank[G.qIndex] : null;
      return {
        mode: G.mode, grade: G.gradeId, stage: G.stageNo, qIndex: G.qIndex,
        correctLane: G.correctLane, chosen: G.chosen, correct: G.correct, wrong: G.wrong,
        combo: G.combo, maxCombo: G.maxCombo, score: G.score,
        phaseTarget: G.phaseTarget, phaseVal: +G.phaseVal.toFixed(3),
        zone: ZONES[zoneIndex] ? ZONES[zoneIndex].name : null,
        place: el.placeLabel.textContent,
        car: carKind, gateZ: +G.gateZ.toFixed(2), resolving: G.resolving,
        lane: G.targetLane, gateCount: gates.length,
        gantries: gantryGroup.children.map((g) => Math.round(g.position.z)),
        question: q ? q.prompt : null, answer: q ? q.answer : null,
        fps: +fpsAvg.toFixed(1), drawCalls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        assets: {
          band: ASSETS.band.map((b) => !!b),
          tex: Object.keys(ASSETS.tex).length,
          trees: ASSETS.trees.length,
          treeSlots: TREE_SLOTS.length,
          bush: !!ASSETS.glb.bush, traffic: !!ASSETS.glb.traffic,
          env: ASSETS.env.map((e) => !!e),
        },
      };
    },
  };
}
