/* ============================================================
   DIALEGO 3D DRIVE — 초1~고3 120스테이지 · 송도 3D 드라이브
   Three.js r160 로컬 번들 · 외부 요청 0 · 개인정보 0
   ============================================================ */
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './gltfloader.js';
import { GRADES, BANKS } from './questions.js?v=20261215c';
import { Radio, FM_TRACKS, drawCert } from './extras.js?v=20261216a';
import { CarAssets, CAR_SPECS } from './cars3d.js?v=20261217a';

/* ---------------- helpers ---------------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const LANES = [-3.5, 0, 3.5];
const ROAD_HALF = 7;
const GATE_Z0 = -150;
const GATE_Z1 = -6.8;
const CYCLE = 12;
const SPAN = 260;
const PER_STAGE = 5;

/* ---------------- renderer / scene ---------------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
/* 해상도 상한 — 기본 2.0(최대 2배). ?q=low 는 1.0 으로 낮춰 저사양 태블릿·PC에서도 부드럽게 */
const Q_PARAM = (new URLSearchParams(location.search).get('q') || '').toLowerCase();
const PIX_MAX = Q_PARAM === 'low' ? 1.0 : Q_PARAM === 'mid' ? 1.4 : 2.0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIX_MAX));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;

const pmrem = new THREE.PMREMGenerator(renderer);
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
/* 사진마다 수면(지평선) 위치가 달라, 파노라마를 y=0 에 맞춰 올린다 */
const BAND_HORIZON = { day: 0.45, sunset: 0.25, night: 0.46 };
function makeBandMesh() {
  const geo = new THREE.CylinderGeometry(BAND_R, BAND_R, BAND_H, 48, 1, true, Math.PI - BAND_ARC / 2, BAND_ARC);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0,
    depthWrite: false, fog: false, toneMapped: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -20;
  m.frustumCulled = false;
  m.position.y = 10;   // 사진 지평선이 3D 지평선(y=0)에 오도록 setBandTex 에서 다시 맞춘다
  sky.add(m);
  return m;
}
const bandMeshes = [makeBandMesh(), makeBandMesh()];
function setBandTex(mesh, t, frac) {
  if (mesh.material.map === t) return;
  mesh.material.map = t;
  mesh.material.needsUpdate = true;
  if (frac != null) mesh.position.y = BAND_H / 2 - frac * BAND_H;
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
  setBandTex(bandMeshes[0], a, a.userData && a.userData.horizon);
  bandMeshes[0].material.opacity = ASSETS.fade;
  if (b && b !== a && t > 0.001) {
    setBandTex(bandMeshes[1], b, b.userData && b.userData.horizon);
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
const guardRails = [];
[-1, 1].forEach((s) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 600), railMat);
  rail.position.set(s * (ROAD_HALF + 0.1), 0.62, -260);
  scene.add(rail);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 600),
    new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.9 }));
  skirt.position.set(s * (ROAD_HALF + 0.18), 0.1, -260);
  scene.add(skirt);
  guardRails.push(rail, skirt);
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

/* ============================================================
   송도 마천루 — 커튼월 유리 타워
   · 유리 커튼월 텍스처 3종(쿨 블루 / 다크 그린 / 브론즈) + PMREM 환경반사
   · 셋백(setback) 단차 · 옥상 기계실/첨탑 · 코너 멀리언 핀 · 1층 로비 포디움
   · 야경: 창문 발광(emissiveMap) + 옥상 항공장애등
   ============================================================ */
function makeCurtainWall(kind) {
  const S = 256, c = cv(S, S), g = c.getContext('2d');
  const e = cv(S, S), eg = e.getContext('2d');
  const PAL = [
    { base: '#6b8299', glass: ['#5f7c96', '#6d8aa2', '#54708a', '#7892a8'], mull: '#cdd9e4', span: '#3c536b', lit: [232, 240, 255], warm: 0.16 },
    { base: '#3d5862', glass: ['#33505a', '#3d5c66', '#2c464e', '#4a6b74'], mull: '#a9bcc2', span: '#22363d', lit: [206, 238, 232], warm: 0.22 },
    { base: '#8a7864', glass: ['#7d6c59', '#877662', '#6f6050', '#93816c'], mull: '#d8c6ac', span: '#584a3c', lit: [255, 222, 172], warm: 0.5 },
  ][kind % 3];
  const COLS = 8, ROWS = 8;
  const pw = S / COLS, ph = S / ROWS;
  g.fillStyle = PAL.base; g.fillRect(0, 0, S, S);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  for (let r = 0; r < ROWS; r++) {
    for (let col = 0; col < COLS; col++) {
      const x = col * pw, y = r * ph;
      const glassH = ph * 0.70, spanH = ph * 0.30;
      // 스팬드럴(층 사이 불투명 띠)
      g.fillStyle = PAL.span; g.fillRect(x, y + glassH, pw, spanH);
      // 유리 패널
      const gc = PAL.glass[(Math.random() * PAL.glass.length) | 0];
      g.fillStyle = gc; g.fillRect(x + 2, y + 2, pw - 4, glassH - 3);
      // 유리 안쪽 하늘 반사 그라데이션
      const gr = g.createLinearGradient(x, y, x + pw, y + glassH);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.02)');
      gr.addColorStop(1, 'rgba(0,0,0,0.14)');
      g.fillStyle = gr; g.fillRect(x + 2, y + 2, pw - 4, glassH - 3);
      // 창틀(멀리언)
      g.strokeStyle = PAL.mull; g.lineWidth = 1.6;
      g.strokeRect(x + 1.0, y + 1.0, pw - 2, glassH - 1);
      // 야경 창문 발광
      const lit = Math.random();
      if (lit > 0.42) {
        const a = 0.35 + Math.random() * 0.6;
        const warm = Math.random() < PAL.warm;
        const cc = warm ? [255, 214, 152] : PAL.lit;
        eg.fillStyle = `rgba(${cc[0]},${cc[1]},${cc[2]},${a * 0.85})`;
        eg.fillRect(x + 3, y + 3, pw - 6, glassH - 5);
        // 블라인드 질감
        if (Math.random() < 0.4) {
          eg.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.3})`;
          const bh = (glassH - 6) * (0.2 + Math.random() * 0.5);
          eg.fillRect(x + 3, y + 3, pw - 6, bh);
        }
      }
      // 아래층 로비는 밝게
      if (r === ROWS - 1 && Math.random() > 0.35) {
        eg.fillStyle = 'rgba(255,238,206,0.55)';
        eg.fillRect(x + 3, y + 3, pw - 6, glassH - 5);
      }
    }
  }
  const t1 = canvasTexture(c, 1, 1);
  const t2 = canvasTexture(e, 1, 1);
  return { map: t1, emissive: t2 };
}
const CURTAIN = [0, 1, 2].map((k) => makeCurtainWall(k));
const curtainMats = CURTAIN.map((t) => new THREE.MeshStandardMaterial({
  map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 0.1,
  color: 0xffffff, roughness: 0.17, metalness: 0.62, envMapIntensity: 0.95,
}));
const towerTrimMat = new THREE.MeshStandardMaterial({
  color: 0x8e9aa8, metalness: 0.9, roughness: 0.34, envMapIntensity: 0.9,
});
const towerPodiumMat = new THREE.MeshStandardMaterial({
  map: CURTAIN[0].map, emissiveMap: CURTAIN[0].emissive, emissive: 0xffffff, emissiveIntensity: 0.1,
  roughness: 0.16, metalness: 0.75, color: 0xdde8f2, envMapIntensity: 1.0,
});
const towerGlowMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a, toneMapped: false });

/* 박스 UV를 실제 크기에 맞춰 타일 수를 맞춘다(창문 크기가 건물마다 같아짐) */
const CW_TILE_W = 19.0, CW_TILE_H = 30.0;
function scaleBoxUV(geo, w, h, d) {
  const uv = geo.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const faceW = f < 2 ? d : w;
    const faceH = f < 4 ? h : d;
    const ru = Math.max(1, Math.round(faceW / CW_TILE_W));
    const rv = Math.max(1, Math.round(faceH / CW_TILE_H));
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}
function tBox(w, h, d, x, y, z, uvFit = true) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvFit) scaleBoxUV(g, w, h, d);
  g.translate(x, y, z);
  return g;
}

/* 타워 1동 — 유리동(1메시) + 트림(1메시) + 발광(1메시) */
function makeTower(o) {
  const w = o.w, d = o.d, h = o.h, kind = (o.kind || 0) % 3;
  const glass = [], trim = [], glow = [];
  // 포디움(저층부) — 로비 + 캐노피
  const podH = o.podH == null ? 7.5 : o.podH;
  glass.push(tBox(w + 5.5, podH, d + 5.5, 0, podH / 2, 0));
  trim.push(tBox(w + 7.0, 0.7, d + 7.0, 0, podH + 0.35, 0, false));
  trim.push(tBox(w + 5.9, 0.5, d + 5.9, 0, podH - 0.25, 0, false));

  // 셋백 단차
  const tiers = o.tiers || 3;
  let cw = w, cd = d, base = 0;
  const split = tiers === 3 ? [0.56, 0.28, 0.16] : tiers === 2 ? [0.68, 0.32] : [1];
  for (let i = 0; i < tiers; i++) {
    const th = h * split[i];
    glass.push(tBox(cw, th, cd, 0, base + th / 2, 0));
    // 코너 멀리언 핀 (수직 라인)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        trim.push(tBox(0.55, th, 0.55, sx * (cw / 2 - 0.1), base + th / 2, sz * (cd / 2 - 0.1), false));
      }
    }
    // 층 상단 파라펫 띠
    trim.push(tBox(cw + 0.9, 0.55, cd + 0.9, 0, base + th - 0.15, 0, false));
    base += th;
    cw *= i === 0 ? 0.84 : 0.88;
    cd *= i === 0 ? 0.84 : 0.88;
  }
  const topW = cw / 0.88, topD = cd / 0.88;
  // 옥상 기계실
  trim.push(tBox(topW * 0.5, 3.6, topD * 0.5, 0, h + 1.8, 0, false));
  // 첨탑 / 안테나
  if (o.crown !== 'none') {
    const sp = new THREE.CylinderGeometry(0.35, 1.1, o.crownH || 16, 6);
    sp.translate(0, h + 3.6 + (o.crownH || 16) / 2, 0);
    trim.push({ g: sp });
  }
  // 항공장애등
  const lampY = h + 3.6 + (o.crown === 'none' ? 0 : (o.crownH || 16));
  glow.push({ g: new THREE.SphereGeometry(0.55, 6, 5).translate(0, lampY + 0.6, 0) });

  return { glass, trim, glow };
}

/* 타워를 존에 세운다(정적/스크롤 공용) */
const TOWER_GEOS = new Map();
function placeTower(zone, o, scroll) {
  const key = [o.w, o.d, o.h, o.tiers || 3, o.kind || 0, o.crown || 'spire', o.podH || 0].join('_');
  let built = TOWER_GEOS.get(key);
  if (!built) {
    const t = makeTower(o);
    built = {
      glass: mergeGeos(t.glass),
      trim: mergeGeos(t.trim),
      glow: mergeGeos(t.glow),
    };
    TOWER_GEOS.set(key, built);
  }
  const g = new THREE.Group();
  g.add(mesh(built.glass, curtainMats[(o.kind || 0) % 3]));
  g.add(mesh(built.trim, towerTrimMat));
  g.add(mesh(built.glow, towerGlowMat));
  g.position.set(o.x || 0, 0, o.z || 0);
  g.rotation.y = o.rot || 0;
  if (scroll) zone.add(g, o.z || 0);
  else zone.addStatic(g, o.z || 0);
  return g;
}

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
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8.7, 0.22), gantryPostMat);
    post.position.set(s * (ROAD_HALF + 0.45), 4.35, 0);
    g.add(post);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 1.2, 0.26, 0.26), gantryPostMat);
  beam.position.y = 8.6; g.add(beam);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.09), gantryMat);
  sign.position.set(0, 8.0, 0.16);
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

  // 송도 스카이라인 — 커튼월 유리 타워 군집
  function skyline() {
    // 포스코타워-송도(동북아무역타워) 느낌의 최고층 타워 + 주변 초고층
    placeTower(Z, { x: -30, z: -168, w: 20, d: 20, h: 96, tiers: 3, kind: 0, crownH: 20, podH: 9 });
    // 길가 가까이 선 타워 — 주행 중에도 창호·멀리언 디테일이 보이게
    placeTower(Z, { x: -27, z: -118, w: 16, d: 17, h: 74, tiers: 3, kind: 0, crownH: 14, podH: 8 });
    placeTower(Z, { x: 30, z: -136, w: 17, d: 16, h: 66, tiers: 2, kind: 2, crownH: 12, podH: 8 });
    placeTower(Z, { x: -52, z: -214, w: 17, d: 21, h: 74, tiers: 3, kind: 1, crownH: 12 });
    placeTower(Z, { x: -12, z: -232, w: 18, d: 16, h: 66, tiers: 2, kind: 0, crownH: 10 });
    placeTower(Z, { x: -66, z: -150, w: 15, d: 15, h: 58, tiers: 2, kind: 2, crown: 'none' });
    placeTower(Z, { x: -88, z: -238, w: 19, d: 17, h: 82, tiers: 3, kind: 0, crownH: 16 });
    placeTower(Z, { x: 44, z: -206, w: 16, d: 18, h: 70, tiers: 3, kind: 2, crownH: 12 });
    placeTower(Z, { x: 62, z: -160, w: 15, d: 15, h: 54, tiers: 2, kind: 1, crown: 'none' });
    placeTower(Z, { x: 34, z: -252, w: 18, d: 18, h: 62, tiers: 2, kind: 0, crownH: 10 });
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
  skyline();                // 정적 스카이라인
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
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 8.7, 0.25), gantryPostMat);
      post.position.set(s * (ROAD_HALF + 0.6), 4.35, 0);
      g.add(post);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 1.6, 0.3, 0.3), gantryPostMat);
    beam.position.y = 8.6; g.add(beam);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.34), signMat(text, { bg: 'rgba(30,12,26,0.9)', fg: '#fff0e2', edge: '#ffb27a', glow: 'rgba(255,150,90,.7)' }));
    panel.position.set(0, 8.0, 0.2);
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
    const w = rand(12, 19), d = rand(12, 20);
    const h = rand(24, 56) * (Math.random() > 0.86 ? 1.3 : 1);
    return placeTower(Z, {
      x: side * (ROAD_HALF + 12 + w / 2 + rand(0, 8)), z: zz, w, d, h,
      tiers: Math.random() < 0.55 ? 3 : 2, kind: (Math.random() * 3) | 0,
      crown: Math.random() < 0.72 ? 'spire' : 'none', crownH: rand(8, 16),
      podH: rand(6, 9),
    }, true);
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

/* ============================================================
   차량 4종 — 실차 제원 기반 실루엣 · 디테일 · 광택 렌더링
     1) 테슬라 로드스터 2세대   2) 부가티 시론
     3) 롤스로이스 고스트       4) 페라리 로마
   · 차체  : 단면(슈퍼엘립스) 로프트 → 매끈한 유선형 표면
   · 휠아치: 로프트 삼각형 컷 + 아치 라이너 + 펜더 립
   · 광택  : MeshPhysicalMaterial(clearcoat) + PMREM envMap
   ============================================================ */
const CAR_MATS = [];          // PMREM 환경반사를 물려줄 차량 재질들
const CAR_GLOW_MATS = [];     // 야간에 밝기를 올릴 발광 재질

function carPaint(color, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, metalness: o.metal == null ? 0.55 : o.metal, roughness: o.rough == null ? 0.26 : o.rough,
    clearcoat: o.cc == null ? 1.0 : o.cc, clearcoatRoughness: o.ccRough == null ? 0.05 : o.ccRough,
    envMapIntensity: o.env == null ? 1.9 : o.env,
  });
  CAR_MATS.push(m);
  return m;
}
function carGlass(color = 0x0a0f16) {
  const m = new THREE.MeshPhysicalMaterial({
    color, metalness: 1.0, roughness: 0.045, clearcoat: 1.0, clearcoatRoughness: 0.02,
    envMapIntensity: 2.5,
  });
  CAR_MATS.push(m);
  return m;
}
function carChrome(color = 0xeef2f8, rough = 0.08) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 1.0, roughness: rough, envMapIntensity: 2.2 });
  CAR_MATS.push(m);
  return m;
}
function carDark(color = 0x14171c, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color, metalness: o.metal == null ? 0.35 : o.metal, roughness: o.rough == null ? 0.55 : o.rough,
    envMapIntensity: o.env == null ? 1.0 : o.env,
  });
  CAR_MATS.push(m);
  return m;
}
function carRubber(color = 0x0c0e11) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.04, roughness: 0.95 });
}

/* ---------------- 지오메트리 툴 ---------------- */
function mergeGeos(list) {
  let total = 0;
  const bufs = list.map((p) => {
    const src = p && p.g ? p.g : p;
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (p && p.m) g.applyMatrix4(p.m);
    total += g.attributes.position.count;
    return g;
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  let o = 0;
  for (const g of bufs) {
    const cnt = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uvs.set(g.attributes.uv.array, o * 2);
    o += cnt;
    g.dispose();
  }
  let k = 0;
  for (let i = 0; i < total; i++) {
    if (nor[i * 3] === 0 && nor[i * 3 + 1] === 0 && nor[i * 3 + 2] === 0) k++;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (k) out.computeVertexNormals();
  return out;
}
function mesh(geo, mat) { return new THREE.Mesh(geo, mat); }

/* 측면 프로파일 압출 — 스플리터·디퓨저·윙처럼 측면 실루엣이 중요한 파츠 */
function extrudeProfile(pts, width, bevel = 0.018) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 1, curveSegments: 4, steps: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/* 단면 — 슈퍼엘립스(위·아래 지수를 달리해 지붕은 둥글고 바닥은 평평하게) */
function ringSec(hw, y0, y1, nTop, nBot, segs) {
  const out = [];
  const yc = (y0 + y1) / 2, hh = Math.max(0.001, (y1 - y0) / 2);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const e = s >= 0 ? nTop : nBot;
    out.push([
      hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / e),
      yc + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / e),
    ]);
  }
  return out;
}

/* 단면 로프트 — stations: [{ z, hw, y0, y1, nTop, nBot }]
   opt.arches: [{ z, y, r }] → 휠 아치 구멍을 뚫는다(인덱스만 제거, 버텍스는 유지) */
function loftGeo(st, segs = 30, opt = {}) {
  const S = segs;
  const rings = st.map((s) => ringSec(s.hw, s.y0, s.y1,
    s.nTop == null ? 3.2 : s.nTop, s.nBot == null ? 5.0 : s.nBot, S));
  const pos = [], idx = [];
  for (let k = 0; k < st.length; k++) {
    for (let i = 0; i < S; i++) pos.push(rings[k][i][0], rings[k][i][1], st[k].z);
  }
  for (let k = 0; k < st.length - 1; k++) {
    for (let i = 0; i < S; i++) {
      const i2 = (i + 1) % S;
      const a = k * S + i, a2 = k * S + i2, b = (k + 1) * S + i, b2 = (k + 1) * S + i2;
      idx.push(a, a2, b2, a, b2, b);
    }
  }
  const capAt = (k, front) => {
    const base = idx.length;
    const v0 = pos.length / 3;
    for (let i = 0; i < S; i++) pos.push(rings[k][i][0], rings[k][i][1], st[k].z);
    const cx = pos.length / 3;
    pos.push(0, (st[k].y0 + st[k].y1) / 2, st[k].z);
    for (let i = 0; i < S; i++) {
      if (front) idx.push(cx, v0 + ((i + 1) % S), v0 + i);
      else idx.push(cx, v0 + i, v0 + ((i + 1) % S));
    }
    return base;
  };
  if (opt.capF !== false) capAt(0, true);
  if (opt.capR !== false) capAt(st.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (opt.arches && opt.arches.length) {
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) {
      let hit = false;
      for (const A of opt.arches) {
        let all = true;
        for (let v = 0; v < 3; v++) {
          const i = idx[t + v];
          const dz = pos[i * 3 + 2] - A.z, dy = pos[i * 3 + 1] - A.y;
          if (dz * dz + dy * dy > A.r * A.r) { all = false; break; }
        }
        if (all) { hit = true; break; }
      }
      if (!hit) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    geo.setIndex(keep);
  } else {
    geo.setIndex(idx);
  }
  geo.computeVertexNormals();
  return geo;
}

/* 휠 하우스(아치 안쪽 어두운 라이너) — 컷 경계의 톱니를 가려준다 */
const ARCH_LINER_MAT = new THREE.MeshStandardMaterial({
  color: 0x07080b, roughness: 0.96, metalness: 0.08, side: THREE.DoubleSide,
});
function archTrim(g, o, lipMat) {
  const c = new THREE.CylinderGeometry(o.r + 0.05, o.r + 0.05, o.hw * 1.92, 22, 1, true, 0, Math.PI);
  c.rotateZ(Math.PI / 2);
  c.translate(0, o.y, o.z);
  g.add(mesh(c, ARCH_LINER_MAT));
  if (lipMat) {
    const lips = [];
    for (const s2 of [-1, 1]) {
      const ring = new THREE.RingGeometry(o.r - 0.012, o.r + 0.075, 26, 1, 0, Math.PI);
      ring.rotateY(Math.PI / 2);
      ring.translate(s2 * (o.hw + 0.006), o.y, o.z);
      lips.push({ g: ring });
    }
    g.add(mesh(mergeGeos(lips), lipMat));
  }
}

/* ---------------- 휠 ---------------- */
function buildWheel(P, o) {
  const r = o.r, w = o.w, n = o.spokes || 10;
  const wg = new THREE.Group();
  // 타이어 — 어깨가 살짝 죽는 3단 병합
  const tParts = [];
  const mid = new THREE.CylinderGeometry(r, r, w * 0.72, 30, 1, true);
  mid.rotateZ(Math.PI / 2);
  tParts.push({ g: mid });
  for (const s of [-1, 1]) {
    const sh = new THREE.CylinderGeometry(r * 0.985, r * 0.90, w * 0.15, 30, 1, true);
    sh.rotateZ(Math.PI / 2);
    sh.translate(s * w * 0.43, 0, 0);
    tParts.push({ g: sh });
  }
  wg.add(mesh(mergeGeos(tParts), P.rubber));
  // 타이어 옆면(검정) — 림 둘레를 감싸 '검정 타이어'로 읽히게
  const sideParts = [];
  for (const sg of [-1, 1]) {
    const ring = new THREE.RingGeometry(r * 0.60, r * 0.965, 30, 1);
    ring.rotateY(sg > 0 ? Math.PI / 2 : -Math.PI / 2);
    ring.translate(sg * (w * 0.5 - 0.004), 0, 0);
    sideParts.push({ g: ring });
  }
  wg.add(mesh(mergeGeos(sideParts), P.rubber));

  // 림 — 배럴 + 립 링 + 스포크 + 센터캡
  const rParts = [];
  const barrel = new THREE.CylinderGeometry(r * 0.70, r * 0.70, w * 0.80, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  rParts.push({ g: barrel });
  const face = new THREE.CylinderGeometry(r * 0.30, r * 0.34, 0.05, 20);
  face.rotateZ(Math.PI / 2);
  face.translate(w * 0.30, 0, 0);
  rParts.push({ g: face });
  const lip = new THREE.TorusGeometry(r * 0.705, 0.022, 5, 24);
  lip.rotateY(Math.PI / 2);
  lip.translate(w * 0.36, 0, 0);
  rParts.push({ g: lip });
  const sw = o.spokeW || 0.062;
  for (let i = 0; i < n; i++) {
    const sp = new THREE.BoxGeometry(0.045, r * 0.62, sw);
    sp.translate(0, r * 0.33, 0);
    sp.rotateX((i / n) * Math.PI * 2);
    sp.translate(w * 0.30, 0, 0);
    rParts.push({ g: sp });
    if (o.twin) {
      const sp2 = new THREE.BoxGeometry(0.045, r * 0.62, sw * 0.7);
      sp2.translate(0.02, r * 0.33, sw * 0.72);
      sp2.rotateX((i / n) * Math.PI * 2);
      sp2.translate(w * 0.30, 0, 0);
      rParts.push({ g: sp2 });
      const sp3 = new THREE.BoxGeometry(0.045, r * 0.62, sw * 0.7);
      sp3.translate(0.02, r * 0.33, -sw * 0.72);
      sp3.rotateX((i / n) * Math.PI * 2);
      sp3.translate(w * 0.30, 0, 0);
      rParts.push({ g: sp3 });
    }
  }
  const back = new THREE.CylinderGeometry(r * 0.665, r * 0.665, 0.02, 22);
  back.rotateZ(Math.PI / 2);
  back.translate(w * 0.22, 0, 0);
  wg.add(mesh(back, P.dark));
  const rimMat = o.rimMat || carChrome(0xdfe6ef, 0.14);
  wg.add(mesh(mergeGeos(rParts), rimMat));

  // 브레이크 디스크 + 캘리퍼
  const disc = new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.035, 22);
  disc.rotateZ(Math.PI / 2);
  disc.translate(w * 0.06, 0, 0);
  wg.add(mesh(disc, P.discMat));
  const cal = new THREE.BoxGeometry(0.05, r * 0.30, r * 0.30);
  cal.translate(w * 0.16, r * 0.30, -r * 0.16);
  wg.add(mesh(cal, o.caliperMat || P.caliperMat));
  return wg;
}

/* ---------------- 공용 파츠 ---------------- */
const CAR_SHADOW_TEX = (() => {
  const c = cv(128, 256), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 256);
  const grd = g.createRadialGradient(64, 128, 4, 64, 128, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.86)');
  grd.addColorStop(0.52, 'rgba(0,0,0,0.52)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.translate(64, 128); g.scale(1, 2.0); g.translate(-64, -128);
  g.fillStyle = grd; g.fillRect(0, 64, 128, 128);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

function sharedCarParts() {
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xc01528, metalness: 0.4, roughness: 0.35, envMapIntensity: 1.2 });
  CAR_MATS.push(caliperMat);
  return {
    glass: carGlass(),
    chrome: carChrome(),
    dark: carDark(0x0e1116, { metal: 0.45, rough: 0.48 }),
    carbon: carDark(0x191c22, { metal: 0.55, rough: 0.30 }),
    rubber: carRubber(),
    discMat: new THREE.MeshStandardMaterial({ color: 0x35393f, metalness: 0.85, roughness: 0.42 }),
    caliperMat,
    shadowMat: new THREE.MeshBasicMaterial({
      map: CAR_SHADOW_TEX, transparent: true, opacity: 0.62, depthWrite: false,
      toneMapped: false, fog: false,
    }),
    headMat: new THREE.MeshBasicMaterial({ color: 0xfff8e2, toneMapped: false }),
    tailMat: new THREE.MeshBasicMaterial({ color: 0x7d1220, toneMapped: false }),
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

/* 접지 그림자 + 언더글로우 */
function carShadow(g, P, w, l) {
  const sh = mesh(new THREE.PlaneGeometry(w, l), P.shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(0, 0.014, 0.02);
  sh.renderOrder = 1;
  g.add(sh);
  const under = mesh(new THREE.PlaneGeometry(w * 0.86, l * 0.8), P.underMat);
  under.rotation.x = -Math.PI / 2;
  under.position.set(0, 0.022, 0);
  g.add(under);
}

/* 발광 스프라이트(헤드·테일) — 가로로 늘린 소프트 글로우 */
function addGlow(group, P, heads, tails) {
  for (const h of heads) {
    const s = new THREE.Sprite(P.headGlowMat);
    s.scale.set(h[3] || 2.2, h[4] || 1.1, 1);
    s.position.set(h[0], h[1], h[2]);
    group.add(s);
  }
  for (const t of tails) {
    const s = new THREE.Sprite(P.tailGlowMat);
    s.scale.set(t[3] || 3.0, t[4] || 0.9, 1);
    s.position.set(t[0], t[1], t[2]);
    group.add(s);
  }
}

function carResult(g, P, wheels, extra = {}) {
  return Object.assign({
    group: g, wheels,
    headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat,
    tailMat: P.tailMat, underMat: P.underMat, headMat: P.headMat,
  }, extra);
}

/* ============================================================
   브랜드 엠블럼 · 레터링 — 뒤태 / 전면
   · 외부 이미지 URL 0건 — 전부 CanvasTexture 절차 생성
   · 512~1024px 고해상도 · 밉맵 · 8x 이방성 필터
   · 크롬 밴딩 그라데이션 + 입체 베벨 + 다크 림으로 원거리 가독 확보
   · 차체 표면에서 0.010~0.020m 띄워 부착 (파묻힘 / Z-fighting 없음)
   ============================================================ */
const EMB_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const EMB_SANS = '"Helvetica Neue",Helvetica,Arial,"Liberation Sans",sans-serif';
const EMB_SERIF = '"Times New Roman",Times,Georgia,"Liberation Serif",serif';
const EMB_BLACK = '#14181e';

function embTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = EMB_ANISO;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/* 금속 크롬 밴딩 — 하이라이트/그림자가 반복되는 광택 램프 */
function chromeRamp(g, x0, y0, x1, y1, dark) {
  const grd = g.createLinearGradient(x0, y0, x1, y1);
  const st = dark
    ? [[0, '#39414a'], [0.12, '#8d99a6'], [0.28, '#e9f1f9'], [0.42, '#a9b4c1'],
       [0.56, '#525b66'], [0.70, '#ccd6e1'], [0.84, '#f4f9ff'], [1, '#6c7682']]
    : [[0, '#59636f'], [0.12, '#a9b5c2'], [0.26, '#f7fbff'], [0.40, '#ffffff'],
       [0.52, '#9ea9b5'], [0.64, '#eaf2fa'], [0.78, '#7c8692'], [0.90, '#ecf3fb'], [1, '#8e98a5']];
  st.forEach(([p, c]) => grd.addColorStop(p, c));
  return grd;
}

/* 자간 넓힌 레터링 — 글자별 배치(letterSpacing 미지원 브라우저 대응) */
function trackLetters(g, text, cx, cy, size, track, o = {}) {
  g.save();
  g.font = `${o.style || ''} ${o.weight || 700} ${size}px ${o.font || EMB_SANS}`.trim();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const ws = chars.map((ch) => g.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let x = cx - total / 2;
  const grad = o.fill || chromeRamp(g, cx, cy - size * 0.62, cx, cy + size * 0.62, o.dark);
  for (let i = 0; i < chars.length; i++) {
    const cc = x + ws[i] / 2;
    g.save();
    if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = size * 0.45; }
    if (o.rim) {
      g.lineJoin = 'round'; g.lineWidth = o.rim;
      g.strokeStyle = o.rimColor || EMB_BLACK;
      g.strokeText(chars[i], cc, cy);
    }
    g.shadowColor = 'rgba(0,0,0,0)';
    g.fillStyle = grad;
    g.fillText(chars[i], cc, cy);
    if (o.top) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, 0, g.canvas.width, cy - size * 0.10);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    x += ws[i] + track;
  }
  g.restore();
  return total;
}

/* 실루엣 → 다크 림 + 크롬 채움 (내부 이음선 없이 테두리만) */
function fillWithBim(g, pathFn, W, H, o = {}) {
  const cx = W / 2, cy = H / 2;
  g.save();
  g.lineJoin = 'round';
  pathFn(g);
  g.fillStyle = o.rimColor || EMB_BLACK;
  g.strokeStyle = o.rimColor || EMB_BLACK;
  g.lineWidth = o.rim || 0;
  if (o.rim) g.stroke();
  g.fill();
  g.restore();
  g.save();
  const s = o.inner || 0.93;
  g.translate(cx, cy); g.scale(s, s); g.translate(-cx, -cy);
  pathFn(g);
  g.fillStyle = o.fill || chromeRamp(g, 0, cy - H * 0.45, 0, cy + H * 0.45, o.dark);
  g.fill();
  g.restore();
}

/* ---------------- 테슬라 : 아치 + 테이퍼 스템 T ---------------- */
function teslaT(g, W, H) {
  const X = (v) => v * W, Y = (v) => v * H;
  g.beginPath();
  // 상단 아치 — 양 끝이 뾰족하고 가운데가 두꺼운 크레센트
  g.moveTo(X(0.016), Y(0.225));
  g.quadraticCurveTo(X(0.5), Y(-0.030), X(0.984), Y(0.225));
  g.quadraticCurveTo(X(0.5), Y(0.098), X(0.016), Y(0.225));
  g.closePath();
  // 스템 — 위가 넓고 아래로 갈수록 가늘어지는 블레이드
  g.moveTo(X(0.392), Y(0.120));
  g.quadraticCurveTo(X(0.432), Y(0.560), X(0.436), Y(0.928));
  g.quadraticCurveTo(X(0.5), Y(0.978), X(0.564), Y(0.928));
  g.quadraticCurveTo(X(0.568), Y(0.560), X(0.608), Y(0.120));
  g.closePath();
}
function trimCanvas(c, pad = 6) {
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return c;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(c.width - 1, maxX + pad); maxY = Math.min(c.height - 1, maxY + pad);
  const out = cv(maxX - minX + 1, maxY - minY + 1);
  out.getContext('2d').drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
/* T 배지 캔버스(여백 없이) — 뒤태 합성·전면 단독 모두 재사용 */
function teslaTCanvas(W = 512, H = 600) {
  const c = cv(W, H), g = c.getContext('2d');
  fillWithBim(g, (gg) => teslaT(gg, W, H), W, H, { rim: W * 0.032, inner: 0.945 });
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const vg = g.createLinearGradient(0, 0, W, 0);
  vg.addColorStop(0, 'rgba(70,80,92,0.55)');
  vg.addColorStop(0.18, 'rgba(255,255,255,0.32)');
  vg.addColorStop(0.46, 'rgba(255,255,255,0.55)');
  vg.addColorStop(0.68, 'rgba(120,132,146,0.18)');
  vg.addColorStop(1, 'rgba(60,68,78,0.50)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  const top = g.createLinearGradient(0, 0, 0, H * 0.35);
  top.addColorStop(0, 'rgba(255,255,255,0.45)');
  top.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, W, H * 0.35);
  g.restore();
  return trimCanvas(c, 8);
}
function texTeslaT() {
  return embTex(teslaTCanvas(512, 600));
}
/* 뒤태 — T 배지 위 + T E S L A 레터링 아래 (한 장으로 합성) */
function texTeslaRear(W = 1200, H = 424) {
  const c = cv(W, H), g = c.getContext('2d');
  const t = teslaTCanvas(440, 516);
  const tw = 193, th = tw * t.height / t.width;
  g.drawImage(t, W / 2 - tw / 2, 6, tw, th);
  const wd = cv(1150, 150), wg = wd.getContext('2d');
  trackLetters(wg, 'TESLA', 575, 78, 104, 44, {
    weight: 600, rim: 11, rimColor: '#171b21',
  });
  const wt = trimCanvas(wd, 4);
  const ww = W * 0.965, wh = ww * wt.height / wt.width;
  g.drawImage(wt, W / 2 - ww / 2, H - wh - 4, ww, wh);
  return embTex(trimCanvas(c, 6));
}

/* ---------------- 부가티 : EB 마카롱(빨간 타원 + 비즈 테두리) ---------------- */
function texMacaron(W = 640, H = 790) {
  const c = cv(W, H), g = c.getContext('2d');
  const cx = W / 2, cy = H / 2;
  const rx = W * 0.455, ry = H * 0.462;
  // 접지 그림자
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = W * 0.055; g.shadowOffsetY = H * 0.010;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = '#eef4fb'; g.fill();
  g.restore();
  // 은색 테두리 링
  const ring = g.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  ring.addColorStop(0, '#ffffff'); ring.addColorStop(0.22, '#c3cedb');
  ring.addColorStop(0.46, '#f7fbff'); ring.addColorStop(0.68, '#96a1ae');
  ring.addColorStop(0.86, '#e9f0f8'); ring.addColorStop(1, '#ffffff');
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = ring; g.fill();
  // 비즈 점 60개 (둘레)
  const N = 60;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const bx = cx + Math.cos(a) * rx * 0.905;
    const by = cy + Math.sin(a) * ry * 0.905;
    const rr = W * 0.0125;
    const bg = g.createRadialGradient(bx - rr * 0.4, by - rr * 0.45, rr * 0.08, bx, by, rr);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.42, '#dde6f0');
    bg.addColorStop(0.78, '#98a4b1'); bg.addColorStop(1, '#69737f');
    g.beginPath(); g.arc(bx, by, rr, 0, Math.PI * 2); g.fillStyle = bg; g.fill();
  }
  // 빨간 필드
  const irx = rx * 0.795, iry = ry * 0.812;
  const rg = g.createRadialGradient(cx - irx * 0.28, cy - iry * 0.38, irx * 0.05, cx, cy, irx * 1.30);
  rg.addColorStop(0, '#ef3f52'); rg.addColorStop(0.42, '#c8142b');
  rg.addColorStop(0.82, '#9a0d1f'); rg.addColorStop(1, '#6f0813');
  g.beginPath(); g.ellipse(cx, cy, irx, iry, 0, 0, Math.PI * 2); g.fillStyle = rg; g.fill();
  // 안쪽 얇은 은선 + 상단 하이라이트
  g.beginPath(); g.ellipse(cx, cy, irx * 0.985, iry * 0.985, 0, 0, Math.PI * 2);
  g.lineWidth = W * 0.009; g.strokeStyle = 'rgba(246,251,255,0.80)'; g.stroke();
  g.save();
  g.beginPath(); g.ellipse(cx, cy, irx, iry, 0, 0, Math.PI * 2); g.clip();
  const sheen = g.createLinearGradient(0, cy - iry, 0, cy + iry * 0.2);
  sheen.addColorStop(0, 'rgba(255,255,255,0.30)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen; g.fillRect(cx - irx, cy - iry, irx * 2, iry * 1.3);
  g.restore();
  // EB 레터 (세리프 이탤릭 · 크롬)
  g.save();
  g.font = `italic 700 ${H * 0.40}px ${EMB_SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = H * 0.022; g.strokeStyle = 'rgba(90,8,18,0.85)';
  g.strokeText('EB', cx, cy + H * 0.012);
  const eb = g.createLinearGradient(cx, cy - H * 0.19, cx, cy + H * 0.17);
  eb.addColorStop(0, '#ffffff'); eb.addColorStop(0.30, '#cfd9e5');
  eb.addColorStop(0.52, '#f8fbff'); eb.addColorStop(0.74, '#98a4b1'); eb.addColorStop(1, '#ffffff');
  g.fillStyle = eb;
  g.fillText('EB', cx, cy + H * 0.012);
  g.restore();
  return embTex(trimCanvas(c, 6));
}

/* ---------------- 부가티 : BUGATTI 워드마크 ---------------- */
function texBugattiWord(W = 1024, H = 180) {
  const c = cv(W, H), g = c.getContext('2d');
  trackLetters(g, 'BUGATTI', W / 2, H * 0.55, H * 0.74, H * 0.20, {
    weight: 600, rim: H * 0.100, rimColor: '#0e1116',
  });
  return embTex(trimCanvas(c, 4));
}

/* ---------------- 롤스로이스 : RR 모노그램 플라크 ---------------- */
function texRRPlaque(W = 620, H = 620) {
  const c = cv(W, H), g = c.getContext('2d');
  const pad = W * 0.055, r = W * 0.085;
  // 검은 판
  roundRect(g, pad, pad, W - pad * 2, H - pad * 2, r);
  const bg = g.createLinearGradient(pad, pad, W - pad, H - pad);
  bg.addColorStop(0, '#262b34'); bg.addColorStop(0.34, '#0e1116');
  bg.addColorStop(0.7, '#070910'); bg.addColorStop(1, '#151a22');
  g.fillStyle = bg; g.fill();
  // 크롬 이중 프레임
  g.save();
  roundRect(g, pad, pad, W - pad * 2, H - pad * 2, r);
  const fr = chromeRamp(g, 0, pad, 0, H - pad);
  g.lineWidth = W * 0.030; g.strokeStyle = fr; g.stroke();
  g.restore();
  g.save();
  roundRect(g, pad + W * 0.038, pad + W * 0.038, W - pad * 2 - W * 0.076, H - pad * 2 - W * 0.076, r * 0.72);
  g.lineWidth = W * 0.008;
  g.strokeStyle = 'rgba(226,235,245,0.62)';
  g.stroke();
  g.restore();
  // 상단 하이라이트
  g.save();
  roundRect(g, pad, pad, W - pad * 2, H - pad * 2, r); g.clip();
  const sh = g.createLinearGradient(0, pad, 0, H * 0.5);
  sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.restore();

  // 각인 텍스트(아래쪽 밝은 선 → 음각 느낌)
  const engrave = (txt, cx, cy, size, track) => {
    g.save();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${size}px ${EMB_SERIF}`;
    const chars = [...txt];
    const ws = chars.map((ch) => g.measureText(ch).width);
    const total = ws.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
    let x = cx - total / 2;
    for (let i = 0; i < chars.length; i++) {
      const cc = x + ws[i] / 2;
      g.fillStyle = 'rgba(255,255,255,0.30)';
      g.fillText(chars[i], cc, cy + size * 0.09);
      g.fillStyle = 'rgba(150,162,176,0.95)';
      g.fillText(chars[i], cc, cy);
      x += ws[i] + track;
    }
    g.restore();
  };
  engrave('ROLLS', W / 2, H * 0.215, H * 0.085, H * 0.020);
  engrave('ROYCE', W / 2, H * 0.795, H * 0.085, H * 0.016);

  // RR 모노그램 — 뒤 R(어둡게) + 앞 R(밝게) 겹침
  const rrFont = `700 ${H * 0.44}px ${EMB_SERIF}`;
  const drawR = (dx, ch, fill, rim) => {
    g.save();
    g.font = rrFont; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = H * 0.026; g.strokeStyle = rim;
    g.strokeText(ch, W / 2 + dx, H * 0.505);
    g.fillStyle = fill;
    g.fillText(ch, W / 2 + dx, H * 0.505);
    g.restore();
  };
  drawR(-W * 0.055, 'R', chromeRamp(g, 0, H * 0.28, 0, H * 0.72, true), 'rgba(4,6,10,0.95)');
  drawR(W * 0.055, 'R', chromeRamp(g, 0, H * 0.28, 0, H * 0.72), 'rgba(0,0,0,0.98)');
  return embTex(trimCanvas(c, 3));
}

/* ---------------- 람보르기니 : 황금 방패 + 황소 ---------------- */
function lamboShieldPath(g, W, H) {
  const X = (v) => v * W, Y = (v) => v * H;
  g.beginPath();
  g.moveTo(X(0.055), Y(0.070));
  g.lineTo(X(0.945), Y(0.070));
  g.quadraticCurveTo(X(0.950), Y(0.420), X(0.895), Y(0.545));
  g.quadraticCurveTo(X(0.790), Y(0.830), X(0.500), Y(0.975));
  g.quadraticCurveTo(X(0.210), Y(0.830), X(0.105), Y(0.545));
  g.quadraticCurveTo(X(0.050), Y(0.420), X(0.055), Y(0.070));
  g.closePath();
}
function bullSilhouette(g, W, H, fill) {
  const X = (v) => v * W, Y = (v) => v * H;
  g.save();
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineCap = 'round'; g.lineJoin = 'round';
  // 몸통 · 엉덩이 · 가슴
  const body = (cx, cy, rx, ry, rot) => {
    g.beginPath(); g.ellipse(X(cx), Y(cy), X(rx), Y(ry), rot, 0, Math.PI * 2); g.fill();
  };
  body(0.520, 0.520, 0.215, 0.135, -0.16);
  body(0.665, 0.545, 0.120, 0.130, -0.05);
  body(0.395, 0.535, 0.105, 0.125, 0.10);
  // 목 + 머리 + 주둥이
  g.beginPath();
  g.moveTo(X(0.360), Y(0.470));
  g.quadraticCurveTo(X(0.300), Y(0.400), X(0.268), Y(0.430));
  g.quadraticCurveTo(X(0.232), Y(0.455), X(0.245), Y(0.512));
  g.quadraticCurveTo(X(0.262), Y(0.585), X(0.330), Y(0.600));
  g.quadraticCurveTo(X(0.400), Y(0.600), X(0.410), Y(0.520));
  g.closePath(); g.fill();
  // 뿔 — 양옆으로 벌어진 초승달
  g.lineWidth = X(0.030);
  g.beginPath();
  g.moveTo(X(0.262), Y(0.432));
  g.quadraticCurveTo(X(0.196), Y(0.372), X(0.148), Y(0.300));
  g.stroke();
  g.beginPath();
  g.moveTo(X(0.268), Y(0.462));
  g.quadraticCurveTo(X(0.300), Y(0.360), X(0.372), Y(0.318));
  g.stroke();
  // 다리 4개
  const leg = (x0, x1, y1) => {
    g.beginPath();
    g.moveTo(X(x0 - 0.026), Y(0.590));
    g.lineTo(X(x0 + 0.026), Y(0.590));
    g.lineTo(X(x1 + 0.018), Y(y1));
    g.lineTo(X(x1 - 0.018), Y(y1));
    g.closePath(); g.fill();
  };
  leg(0.395, 0.372, 0.812);
  leg(0.455, 0.470, 0.800);
  leg(0.620, 0.600, 0.828);
  leg(0.678, 0.700, 0.812);
  // 꼬리
  g.lineWidth = X(0.022);
  g.beginPath();
  g.moveTo(X(0.762), Y(0.480));
  g.quadraticCurveTo(X(0.840), Y(0.470), X(0.836), Y(0.372));
  g.stroke();
  g.restore();
}
function texLamboShield(W = 600, H = 760) {
  const c = cv(W, H), g = c.getContext('2d');
  // 황금 테두리
  lamboShieldPath(g, W, H);
  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#fff2c0'); gold.addColorStop(0.20, '#f3cf6a');
  gold.addColorStop(0.48, '#c99a25'); gold.addColorStop(0.70, '#f6dd8e');
  gold.addColorStop(0.88, '#b8861c'); gold.addColorStop(1, '#ffe9a8');
  g.fillStyle = gold; g.fill();
  // 검은 필드
  g.save();
  g.translate(W / 2, H * 0.50); g.scale(0.845, 0.855); g.translate(-W / 2, -H * 0.50);
  lamboShieldPath(g, W, H);
  const field = g.createLinearGradient(0, 0, 0, H);
  field.addColorStop(0, '#151a22'); field.addColorStop(0.5, '#05070b'); field.addColorStop(1, '#12161d');
  g.fillStyle = field; g.fill();
  g.restore();
  // 내부 얇은 금선
  g.save();
  g.translate(W / 2, H * 0.50); g.scale(0.905, 0.910); g.translate(-W / 2, -H * 0.50);
  lamboShieldPath(g, W, H);
  g.lineWidth = W * 0.010; g.strokeStyle = 'rgba(255,232,160,0.85)'; g.stroke();
  g.restore();
  // 황소
  bullSilhouette(g, W, H, gold);
  return embTex(trimCanvas(c, 4));
}
function texLamboWord(W = 1200, H = 190) {
  const c = cv(W, H), g = c.getContext('2d');
  trackLetters(g, 'LAMBORGHINI', W / 2, H * 0.56, H * 0.60, H * 0.085, {
    weight: 700, rim: H * 0.085, rimColor: '#0b0d12',
  });
  return embTex(trimCanvas(c, 4));
}

/* ---------------- 페라리 : 도약하는 말 실루엣(스쿠데토) ---------------- */
/* 관절 스트로크(둥근 캡) + 타원으로 조립 — 작은 크기에서도 말 실루엣이 읽히게 */
function horseDraw(g, W, H) {
  const B = { x0: 0.115, x1: 0.895, y0: 0.175, y1: 0.945 };
  const X = (v) => W * (B.x0 + (v / 100) * (B.x1 - B.x0));
  const Y = (v) => H * (B.y0 + (v / 100) * (B.y1 - B.y0));
  const u = (v) => ((B.x1 - B.x0) * W / 100) * v;
  const seg = (x1, y1, x2, y2, w) => {
    g.lineWidth = u(w); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke();
  };
  const ell = (cx, cy, rx, ry, rot) => {
    g.beginPath(); g.ellipse(X(cx), Y(cy), u(rx), u(ry), rot || 0, 0, Math.PI * 2); g.fill();
  };
  const poly = (pts) => {
    g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length; i++) g.lineTo(X(pts[i][0]), Y(pts[i][1]));
    g.closePath(); g.fill();
  };
  /* 몸통 */
  ell(60, 50, 19, 12, 0.16);
  ell(45, 46, 12.5, 12, -0.22);
  ell(71, 49, 12, 11.5, 0.10);
  /* 목 — 굵게, 머리로 갈수록 가늘게 */
  seg(47, 44, 38, 30, 15);
  seg(38, 30, 32, 21, 11);
  /* 머리 — 둥근 캡 스트로크로 두상/주둥이 */
  seg(32, 20, 18, 27, 9.5);
  seg(26, 22, 20, 30, 6);          /* 아래턱 */
  /* 귀 */
  poly([[30, 15], [28.5, 10.5], [33.5, 16]]);
  /* 갈기 — 목 뒤 낮은 톱니 */
  poly([[31, 16], [37, 22], [40, 30], [45, 38], [42, 40], [37, 32], [34, 25], [30, 19]]);
  /* 앞다리 — 굽혀 든 두 다리 */
  seg(46, 52, 34, 58, 10);
  seg(34, 58, 28, 68, 6.5);
  ell(26.5, 71, 4, 3, 0.3);
  seg(51, 56, 41, 65, 9);
  seg(41, 65, 37, 76, 6.5);
  ell(35.5, 79, 4, 3, 0.3);
  /* 뒷다리 — 길게 뻗은 두 다리 */
  seg(72, 55, 78, 70, 10.5);
  seg(78, 70, 76, 85, 7);
  ell(75, 88, 4.6, 3.2, 0.2);
  seg(63, 57, 65, 71, 9.5);
  seg(65, 71, 62, 86, 7);
  ell(61, 89, 4.6, 3.2, 0.2);
  /* 꼬리 — 위로 솟는 갈기 */
  seg(76, 44, 84, 35, 9);
  seg(84, 35, 89, 24, 7);
  seg(89, 24, 93, 13, 5);
  seg(80, 40, 90, 33, 4);
}
function texScudetto(W = 560, H = 700) {
  const c = cv(W, H), g = c.getContext('2d');
  const shield = (gg, inset) => {
    const i = inset || 0;
    gg.beginPath();
    gg.moveTo(W * 0.105 + i, H * 0.055 + i);
    gg.lineTo(W * 0.895 - i, H * 0.055 + i);
    gg.bezierCurveTo(W * 0.895 - i, H * 0.430, W * 0.800 - i * 0.5, H * 0.720, W * 0.500, H * 0.972 - i);
    gg.bezierCurveTo(W * 0.200 + i * 0.5, H * 0.720, W * 0.105 + i, H * 0.430, W * 0.105 + i, H * 0.055 + i);
    gg.closePath();
  };
  shield(g, 0);
  g.fillStyle = '#15181d'; g.fill();
  shield(g, W * 0.026);
  const yg = g.createLinearGradient(0, H * 0.05, 0, H * 0.95);
  yg.addColorStop(0, '#ffe14a'); yg.addColorStop(0.35, '#f7cf12');
  yg.addColorStop(0.75, '#e8b900'); yg.addColorStop(1, '#f5ce1b');
  g.fillStyle = yg; g.fill();
  shield(g, W * 0.045);
  g.lineWidth = W * 0.009; g.strokeStyle = 'rgba(255,252,225,0.85)'; g.stroke();
  g.save();
  shield(g, W * 0.026); g.clip();
  const bandY = H * 0.075, bandH = H * 0.058;
  ['#0d8a3f', '#f4f6f2', '#cf1a2b'].forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(W * (0.09 + i * 0.2733), bandY, W * 0.2733 + 1, bandH);
  });
  g.fillStyle = 'rgba(20,24,30,0.85)';
  g.fillRect(W * 0.09, bandY + bandH, W * 0.82, H * 0.006);
  g.fillRect(W * 0.09, bandY - H * 0.006, W * 0.82, H * 0.006);
  g.restore();
  g.save();
  shield(g, W * 0.030); g.clip();
  g.fillStyle = '#0b0d11';
  g.strokeStyle = '#0b0d11';
  horseDraw(g, W, H);
  g.restore();
  return embTex(trimCanvas(c, 3));
}

/* ---------------- 페라리 : Ferrari 스크립트 레터링 ---------------- */
function texFerrariWord(W = 1024, H = 260) {
  const c = cv(W, H), g = c.getContext('2d');
  g.save();
  g.translate(W / 2, H * 0.54);
  g.rotate(-0.035);
  trackLetters(g, 'Ferrari', 0, 0, H * 0.62, H * 0.028, {
    style: 'italic', weight: 600, font: EMB_SERIF,
    rim: H * 0.070, rimColor: '#1a0a0c',
  });
  g.restore();
  return embTex(trimCanvas(c, 6));
}

/* ---------------- 부착 헬퍼 ---------------- */
function embMat(tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: o.alphaTest == null ? 0.10 : o.alphaTest,
    metalness: o.metal == null ? 0.28 : o.metal,
    roughness: o.rough == null ? 0.34 : o.rough,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: o.glow == null ? 0.26 : o.glow,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  m.name = 'emblem';
  CAR_MATS.push(m);
  return m;
}

/* 엠블럼 평면 부착 — opts: x,y,z / w,h / face('back'|'front'|'left'|'right') / tilt / roll */
function addBadge(parent, tex, w, h, o = {}) {
  const grp = new THREE.Group();
  grp.position.set(o.x || 0, o.y || 0, o.z || 0);
  const img = tex.image || { width: 1, height: 1 };
  const hh = h || (w * img.height / img.width);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), embMat(tex, o));
  const face = o.face || 'back';
  if (face === 'back') m.rotation.y = 0;
  else if (face === 'front') m.rotation.y = Math.PI;
  else if (face === 'right') m.rotation.y = Math.PI / 2;
  else if (face === 'left') m.rotation.y = -Math.PI / 2;
  m.renderOrder = 3;
  grp.add(m);
  if (o.tilt) grp.rotation.x = o.tilt;
  if (o.roll) grp.rotation.z = o.roll;
  if (o.yaw) grp.rotation.y = o.yaw;
  grp.name = o.name || 'emblem';
  parent.add(grp);
  return grp;
}

/* 뒤태·전면 공용 텍스처 (한 번만 생성) */
let EMB_TEXTURES = null;
function emblemTextures() {
  if (!EMB_TEXTURES) {
    EMB_TEXTURES = {
      teslaT: texTeslaT(),
      teslaRear: texTeslaRear(),
      macaron: texMacaron(),
      bugattiWord: texBugattiWord(),
      rr: texRRPlaque(),
      scudetto: texScudetto(),
      ferrariWord: texFerrariWord(),
      lambo: texLamboShield(),
      lamboWord: texLamboWord(),
    };
  }
  return EMB_TEXTURES;
}

/* ============================================================
   1) 테슬라 로드스터 (2세대) — 4.63m · 낮고 날렵한 쐐기형
      · 타르가 유리 루프 · 얇은 수평 LED · 풀와이드 테일램프
      · 거대한 리어 디퓨저(배기구 없음) · 소형 액티브 윙
   ============================================================ */
function buildRoadster() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const paint = carPaint(0xeef3fa, { metal: 0.24, rough: 0.24, env: 1.7 });
  const AXF = -1.42, AXR = 1.40, WR = 0.35, WW = 0.30;
  const HW = 0.98;
  const ARCH = WR + 0.032;

  const st = [
    { z: -2.34, hw: 0.46, y0: 0.28, y1: 0.44, nTop: 2.3, nBot: 3.4 },
    { z: -2.20, hw: 0.70, y0: 0.20, y1: 0.50, nTop: 2.5 },
    { z: -2.06, hw: 0.84, y0: 0.15, y1: 0.58, nTop: 2.7 },
    { z: -1.90, hw: 0.92, y0: 0.13, y1: 0.68, nTop: 2.9 },
    { z: -1.72, hw: 0.96, y0: 0.13, y1: 0.76, nTop: 3.0 },
    { z: -1.55, hw: 0.985, y0: 0.13, y1: 0.79, nTop: 3.1 },
    { z: -1.42, hw: 1.00, y0: 0.13, y1: 0.795, nTop: 3.1 },
    { z: -1.28, hw: 0.995, y0: 0.13, y1: 0.79, nTop: 3.1 },
    { z: -1.10, hw: 0.96, y0: 0.13, y1: 0.765, nTop: 3.1 },
    { z: -0.88, hw: 0.94, y0: 0.13, y1: 0.735, nTop: 3.1 },
    { z: -0.64, hw: 0.935, y0: 0.13, y1: 0.725, nTop: 3.1 },
    { z: -0.30, hw: 0.94, y0: 0.13, y1: 0.745, nTop: 3.2 },
    { z:  0.10, hw: 0.95, y0: 0.13, y1: 0.775, nTop: 3.2 },
    { z:  0.55, hw: 0.97, y0: 0.135, y1: 0.80, nTop: 3.2 },
    { z:  1.00, hw: 0.995, y0: 0.14, y1: 0.825, nTop: 3.1 },
    { z:  1.28, hw: 1.005, y0: 0.15, y1: 0.835, nTop: 3.1 },
    { z:  1.46, hw: 1.00, y0: 0.16, y1: 0.83, nTop: 3.1 },
    { z:  1.72, hw: 0.975, y0: 0.19, y1: 0.815, nTop: 3.0 },
    { z:  2.00, hw: 0.95, y0: 0.24, y1: 0.80, nTop: 2.9 },
    { z:  2.22, hw: 0.93, y0: 0.31, y1: 0.785, nTop: 2.8 },
    { z:  2.34, hw: 0.90, y0: 0.38, y1: 0.755, nTop: 2.7 },
    { z:  2.40, hw: 0.84, y0: 0.44, y1: 0.72, nTop: 2.6 },
  ];
  const body = loftGeo(st, 34, { arches: [{ z: AXF, y: WR, r: ARCH }, { z: AXR, y: WR, r: ARCH }] });
  g.add(mesh(body, paint));
  archTrim(g, { z: AXF, y: WR, r: ARCH, hw: HW }, paint);
  archTrim(g, { z: AXR, y: WR, r: ARCH, hw: HW }, paint);

  // 캐빈 — 타르가 유리 캐노피
  const cab = [
    { z: -0.70, hw: 0.79, y0: 0.70, y1: 0.735, nTop: 3.0 },
    { z: -0.52, hw: 0.78, y0: 0.70, y1: 0.825, nTop: 3.0 },
    { z: -0.30, hw: 0.765, y0: 0.715, y1: 0.945, nTop: 3.1 },
    { z: -0.05, hw: 0.75, y0: 0.73, y1: 1.045, nTop: 3.3 },
    { z:  0.25, hw: 0.735, y0: 0.75, y1: 1.10, nTop: 3.5 },
    { z:  0.60, hw: 0.725, y0: 0.77, y1: 1.105, nTop: 3.6 },
    { z:  0.92, hw: 0.715, y0: 0.785, y1: 1.045, nTop: 3.2 },
    { z:  1.18, hw: 0.705, y0: 0.80, y1: 0.93, nTop: 2.9 },
    { z:  1.38, hw: 0.69, y0: 0.81, y1: 0.845, nTop: 2.6 },
  ];
  g.add(mesh(loftGeo(cab, 30), P.glass));

  // 타르가 후프 + A필러 프레임(차체색)
  const hoop = mesh(new THREE.BoxGeometry(1.40, 0.05, 0.11), paint);
  hoop.position.set(0, 1.095, 0.66); g.add(hoop);
  for (const s of [-1, 1]) {
    const rail = mesh(new THREE.BoxGeometry(0.045, 0.03, 0.60), paint);
    rail.position.set(s * 0.722, 1.098, 0.36);
    g.add(rail);
  }

  // 사이드 실(록커) + 프론트 스플리터 + 디퓨저
  const sill = mesh(new THREE.BoxGeometry(1.86, 0.055, 1.5), P.carbon);
  sill.position.set(0, 0.155, 0.0); g.add(sill);
  const splitter = mesh(extrudeProfile([
    [-2.36, 0.20], [-2.30, 0.13], [-1.72, 0.10], [-1.66, 0.17],
  ], 1.80), P.carbon);
  g.add(splitter);

  // 리어 디퓨저 — 3개 핀 + 좌우 플랩
  const diffProfile = [
    [2.02, 0.40], [2.34, 0.36], [2.42, 0.16], [2.10, 0.13], [1.98, 0.22],
  ];
  const dif = mesh(extrudeProfile(diffProfile, 1.66), P.carbon);
  g.add(dif);
  const fins = [];
  for (const x of [-0.62, -0.21, 0.21, 0.62]) {
    const f = new THREE.BoxGeometry(0.035, 0.24, 0.40);
    f.translate(x, 0.26, 2.20);
    fins.push({ g: f });
  }
  g.add(mesh(mergeGeos(fins), P.carbon));
  for (const s of [-1, 1]) {
    const flap = mesh(new THREE.BoxGeometry(0.03, 0.22, 0.34), paint);
    flap.position.set(s * 0.90, 0.33, 2.14);
    g.add(flap);
  }

  // 테일램프 — 이중 얇은 풀와이드 LED 바 + 검은 리세스
  const recess = mesh(new THREE.BoxGeometry(1.56, 0.102, 0.03), P.dark);
  recess.position.set(0, 0.682, 2.372); g.add(recess);
  const bar1 = mesh(new THREE.BoxGeometry(1.50, 0.032, 0.02), P.tailMat);
  bar1.position.set(0, 0.702, 2.392); g.add(bar1);
  const bar2 = mesh(new THREE.BoxGeometry(1.34, 0.020, 0.02), P.tailMat);
  bar2.position.set(0, 0.656, 2.392); g.add(bar2);
  // 리어 범퍼 하단 메시
  const rearMesh = mesh(new THREE.BoxGeometry(1.42, 0.075, 0.03), P.dark);
  rearMesh.position.set(0, 0.47, 2.378); g.add(rearMesh);

  // 소형 액티브 리어 윙
  const wing = mesh(extrudeProfile([
    [1.96, 0.80], [2.12, 0.852], [2.30, 0.838], [2.30, 0.818], [2.11, 0.828],
  ], 1.42), P.carbon);
  g.add(wing);
  for (const s of [-1, 1]) {
    const strut = mesh(new THREE.BoxGeometry(0.035, 0.055, 0.16), P.carbon);
    strut.position.set(s * 0.52, 0.782, 2.10); g.add(strut);
  }

  // 헤드램프 — 얇은 수평 LED 블레이드 + 코너 인테이크
  for (const s of [-1, 1]) {
    const hl = mesh(new THREE.BoxGeometry(0.40, 0.028, 0.03), P.headMat);
    hl.position.set(s * 0.60, 0.615, -2.20);
    hl.rotation.y = s * 0.22; g.add(hl);
    const hl2 = mesh(new THREE.BoxGeometry(0.22, 0.018, 0.02), P.headMat);
    hl2.position.set(s * 0.72, 0.575, -2.16);
    hl2.rotation.y = s * 0.22; g.add(hl2);
    const intake = mesh(new THREE.BoxGeometry(0.16, 0.15, 0.03), P.dark);
    intake.position.set(s * 0.80, 0.44, -2.14);
    intake.rotation.y = s * 0.30; g.add(intake);
    // 사이드 미러
    const mir = mesh(new THREE.BoxGeometry(0.055, 0.05, 0.15), paint);
    mir.position.set(s * 0.905, 0.80, -0.56); g.add(mir);
    const stalk = mesh(new THREE.BoxGeometry(0.10, 0.022, 0.04), P.carbon);
    stalk.position.set(s * 0.855, 0.785, -0.56); g.add(stalk);
  }
  // 프론트 하단 그릴
  const fgr = mesh(new THREE.BoxGeometry(0.98, 0.10, 0.04), P.dark);
  fgr.position.set(0, 0.315, -2.285); g.add(fgr);

  const wheels = [];
  for (const z of [AXF, AXR]) {
    for (const s of [-1, 1]) {
      const wh = buildWheel(P, { r: WR, w: WW, spokes: 10, twin: true, rimMat: carChrome(0xc9d0da, 0.16) });
      wh.position.set(s * (HW - 0.105), WR, z);
      wh.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(wh); wheels.push(wh);
    }
  }

  /* 엠블럼 — 뒤: T + T E S L A / 앞: 보닛 노즈 T */
  const ET = emblemTextures();
  addBadge(g, ET.teslaRear, 0.520, null, { x: 0, y: 0.536, z: 2.414, glow: 0.30 });
  addBadge(g, ET.teslaT, 0.200, null, { x: 0, y: 0.540, z: -2.175, face: 'front', tilt: 0.90, glow: 0.32 });

  carShadow(g, P, 2.55, 5.1);
  addGlow(g, P,
    [[-0.60, 0.62, -2.24, 2.0, 0.7], [0.60, 0.62, -2.24, 2.0, 0.7]],
    [[0, 0.665, 2.46, 2.6, 0.5]]);
  return carResult(g, P, wheels, { nozzle: [-0.4, 0.4, 0.45, 2.42], len: 4.6, body: paint });
}

/* ============================================================
   2) 부가티 시론 — 4.54m · 투톤 블루/카본
      · 말굽 그릴 + 8안 쿼드 LED · C자 크롬 라인 · 센트럴 핀
      · 1.6m 풀와이드 LED 스트립 · 대형 디퓨저 + 쿼드 배기
   ============================================================ */
function buildBugatti() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const blue = carPaint(0x1b3fb4, { metal: 0.36, rough: 0.23, env: 2.0 });
  const carbon = carDark(0x14171d, { metal: 0.5, rough: 0.34 });
  const chrome = carChrome(0xf0f4fa, 0.06);
  const AXF = -1.35, AXR = 1.36, WR = 0.365, WW = 0.335;
  const HW = 1.02;
  const ARCH = WR + 0.032;

  const st = [
    { z: -2.27, hw: 0.62, y0: 0.30, y1: 0.50, nTop: 2.4, nBot: 3.6 },
    { z: -2.14, hw: 0.83, y0: 0.22, y1: 0.57, nTop: 2.6 },
    { z: -2.00, hw: 0.94, y0: 0.17, y1: 0.64, nTop: 2.8 },
    { z: -1.86, hw: 1.00, y0: 0.15, y1: 0.72, nTop: 3.0 },
    { z: -1.66, hw: 1.02, y0: 0.14, y1: 0.78, nTop: 3.0 },
    { z: -1.48, hw: 1.025, y0: 0.14, y1: 0.80, nTop: 3.0 },
    { z: -1.35, hw: 1.03, y0: 0.14, y1: 0.81, nTop: 3.0 },
    { z: -1.18, hw: 1.01, y0: 0.14, y1: 0.80, nTop: 3.0 },
    { z: -0.95, hw: 0.985, y0: 0.14, y1: 0.78, nTop: 3.0 },
    { z: -0.70, hw: 0.975, y0: 0.14, y1: 0.79, nTop: 3.1 },
    { z: -0.35, hw: 0.985, y0: 0.14, y1: 0.82, nTop: 3.1 },
    { z:  0.10, hw: 1.00, y0: 0.14, y1: 0.86, nTop: 3.1 },
    { z:  0.60, hw: 1.02, y0: 0.145, y1: 0.89, nTop: 3.0 },
    { z:  1.05, hw: 1.035, y0: 0.15, y1: 0.90, nTop: 3.0 },
    { z:  1.36, hw: 1.035, y0: 0.16, y1: 0.895, nTop: 3.0 },
    { z:  1.62, hw: 1.02, y0: 0.18, y1: 0.885, nTop: 3.0 },
    { z:  1.90, hw: 1.00, y0: 0.22, y1: 0.86, nTop: 2.9 },
    { z:  2.14, hw: 0.97, y0: 0.28, y1: 0.835, nTop: 2.8 },
    { z:  2.30, hw: 0.93, y0: 0.34, y1: 0.80, nTop: 2.7 },
  ];
  const body = loftGeo(st, 36, { arches: [{ z: AXF, y: WR, r: ARCH }, { z: AXR, y: WR, r: ARCH }] });
  g.add(mesh(body, blue));
  archTrim(g, { z: AXF, y: WR, r: ARCH, hw: HW }, blue);
  archTrim(g, { z: AXR, y: WR, r: ARCH, hw: HW }, blue);

  // 하부 카본(투톤 분할) — 사이드 스커트 + 리어 밸런스
  const skirt = mesh(new THREE.BoxGeometry(2.03, 0.16, 1.9), carbon);
  skirt.position.set(0, 0.20, 0.05); g.add(skirt);

  // 캐빈
  const cab = [
    { z: -0.62, hw: 0.84, y0: 0.78, y1: 0.815, nTop: 3.0 },
    { z: -0.44, hw: 0.83, y0: 0.78, y1: 0.90, nTop: 3.0 },
    { z: -0.22, hw: 0.815, y0: 0.80, y1: 1.02, nTop: 3.1 },
    { z:  0.04, hw: 0.80, y0: 0.82, y1: 1.12, nTop: 3.4 },
    { z:  0.34, hw: 0.785, y0: 0.845, y1: 1.185, nTop: 3.8 },
    { z:  0.66, hw: 0.775, y0: 0.865, y1: 1.19, nTop: 3.8 },
    { z:  0.96, hw: 0.765, y0: 0.88, y1: 1.13, nTop: 3.3 },
    { z:  1.20, hw: 0.75, y0: 0.89, y1: 1.00, nTop: 2.9 },
    { z:  1.38, hw: 0.73, y0: 0.90, y1: 0.93, nTop: 2.6 },
  ];
  g.add(mesh(loftGeo(cab, 32), P.glass));
  // 엔진 커버(차체색) — 캐빈 뒤쪽 유리 위를 덮어 후면이 뻥 뚫려 보이지 않게
  g.add(mesh(loftGeo([
    { z: 0.86, hw: 0.775, y0: 1.05, y1: 1.145, nTop: 3.6 },
    { z: 1.04, hw: 0.768, y0: 1.02, y1: 1.09, nTop: 3.4 },
    { z: 1.22, hw: 0.755, y0: 0.96, y1: 1.01, nTop: 3.0 },
    { z: 1.40, hw: 0.735, y0: 0.90, y1: 0.935, nTop: 2.8 },
  ], 26), blue));

  // 센트럴 핀 — 그릴에서 루프를 넘어 리어까지
  const fin = mesh(extrudeProfile([
    [-2.20, 0.66], [-1.60, 0.76], [-1.00, 0.90], [-0.40, 1.05], [0.10, 1.20],
    [0.70, 1.20], [1.20, 1.10], [1.80, 0.92], [2.16, 0.855], [2.16, 0.825],
    [1.80, 0.89], [1.20, 1.07], [0.70, 1.17], [0.10, 1.17], [-0.40, 1.02],
    [-1.00, 0.87], [-1.60, 0.73], [-2.20, 0.63],
  ], 0.035), carbon);
  g.add(fin);

  // C자 크롬 라인 (측면 시그니처) + 그 뒤 거대한 에어 인테이크
  for (const s of [-1, 1]) {
    const strip = mesh(new THREE.BoxGeometry(0.020, 0.032, 2.55), chrome);
    strip.position.set(s * 1.028, 0.545, 0.16);
    strip.rotation.x = -0.03;
    g.add(strip);
    const arc = new THREE.TorusGeometry(0.235, 0.016, 5, 22, 2.3);
    arc.rotateZ(1.15);
    arc.rotateY(Math.PI / 2);
    arc.translate(s * 1.030, 0.605, 1.10);
    g.add(mesh(arc, chrome));
  }

  // 말굽 그릴 (전면) — 크롬 아치 + 3D 메시
  const hsOuter = new THREE.TorusGeometry(0.30, 0.035, 8, 22, Math.PI);
  hsOuter.rotateX(Math.PI / 2); hsOuter.rotateY(Math.PI / 2);
  hsOuter.translate(0, 0.46, -2.235);
  g.add(mesh(hsOuter, chrome));
  const hsInner = mesh(new THREE.BoxGeometry(0.56, 0.30, 0.05), P.dark);
  hsInner.position.set(0, 0.45, -2.215); g.add(hsInner);
  const hsBars = [];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.BoxGeometry(0.028, 0.26, 0.02);
    b.translate(-0.20 + i * 0.10, 0.45, -2.242);
    hsBars.push({ g: b });
  }
  g.add(mesh(mergeGeos(hsBars), chrome));

  // 쿼드 LED 헤드램프 (한쪽 4개) + 에어 덕트
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const led = mesh(new THREE.BoxGeometry(0.075, 0.075, 0.02), P.headMat);
      led.position.set(s * (0.52 + (i % 2) * 0.10), 0.605 + Math.floor(i / 2) * 0.075, -2.20);
      led.rotation.y = s * 0.30;
      g.add(led);
    }
    const duct = mesh(new THREE.BoxGeometry(0.30, 0.26, 0.05), P.dark);
    duct.position.set(s * 0.70, 0.42, -2.17);
    duct.rotation.y = s * 0.28; g.add(duct);
    const mir = mesh(new THREE.BoxGeometry(0.05, 0.045, 0.13), carbon);
    mir.position.set(s * 0.925, 0.86, -0.62); g.add(mir);
  }
  const splitter = mesh(extrudeProfile([
    [-2.30, 0.26], [-2.26, 0.17], [-1.80, 0.14], [-1.74, 0.21],
  ], 1.86), carbon);
  g.add(splitter);

  // 리어 — 1.6m LED 스트립 + 알루미늄 바 + 대형 디퓨저 + 쿼드 배기
  const tailBand = mesh(new THREE.BoxGeometry(1.72, 0.14, 0.04), P.dark);
  tailBand.position.set(0, 0.735, 2.305); g.add(tailBand);
  const strip = mesh(new THREE.BoxGeometry(1.60, 0.028, 0.02), P.tailMat);
  strip.position.set(0, 0.755, 2.325); g.add(strip);
  const alu = mesh(new THREE.BoxGeometry(1.66, 0.018, 0.02), chrome);
  alu.position.set(0, 0.782, 2.325); g.add(alu);
  for (const s of [-1, 1]) {
    const tl = mesh(new THREE.BoxGeometry(0.10, 0.09, 0.03), P.tailMat);
    tl.position.set(s * 0.86, 0.735, 2.322); g.add(tl);
  }

  // 액티브 리어 윙 (풀와이드)
  const wing = mesh(extrudeProfile([
    [1.92, 0.895], [2.03, 0.985], [2.22, 0.962], [2.22, 0.936], [2.03, 0.952], [1.94, 0.878],
  ], 1.86), carbon);
  g.add(wing);
  for (const s of [-1, 1]) {
    const st1 = mesh(new THREE.BoxGeometry(0.05, 0.13, 0.10), carbon);
    st1.position.set(s * 0.72, 0.90, 2.07); g.add(st1);
  }
  // 디퓨저 + 쿼드 배기
  const dif = mesh(extrudeProfile([
    [2.00, 0.34], [2.26, 0.30], [2.32, 0.14], [2.06, 0.11], [1.96, 0.20],
  ], 1.62), carbon);
  g.add(dif);
  const fins = [];
  for (const x of [-0.50, -0.17, 0.17, 0.50]) {
    const f = new THREE.BoxGeometry(0.035, 0.20, 0.34);
    f.translate(x, 0.23, 2.14);
    fins.push({ g: f });
  }
  g.add(mesh(mergeGeos(fins), carbon));
  const pipes = [];
  for (const x of [-0.30, -0.10, 0.10, 0.30]) {
    const p = new THREE.CylinderGeometry(0.048, 0.048, 0.10, 12, 1, true);
    p.rotateX(Math.PI / 2);
    p.translate(x, 0.275, 2.245);
    pipes.push({ g: p });
  }
  g.add(mesh(mergeGeos(pipes), chrome));

  const wheels = [];
  for (const z of [AXF, AXR]) {
    for (const s of [-1, 1]) {
      const wh = buildWheel(P, { r: WR, w: WW, spokes: 8, spokeW: 0.085, rimMat: carDark(0x1b1e24, { metal: 0.7, rough: 0.25 }) });
      wh.position.set(s * (HW - 0.11), WR, z);
      wh.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(wh); wheels.push(wh);
    }
  }

  /* 엠블럼 — 뒤: EB 마카롱 + BUGATTI / 앞: 말굽 그릴 상단 EB 마카롱 */
  const ET = emblemTextures();
  addBadge(g, ET.macaron, 0.176, null, { x: 0, y: 0.548, z: 2.312, glow: 0.34 });
  addBadge(g, ET.bugattiWord, 0.400, null, { x: 0, y: 0.396, z: 2.312, glow: 0.30 });
  addBadge(g, ET.macaron, 0.222, null, { x: 0, y: 0.585, z: -2.252, face: 'front', tilt: 0.25, glow: 0.40 });

  carShadow(g, P, 2.7, 5.0);
  addGlow(g, P,
    [[-0.57, 0.62, -2.24, 1.4, 0.7], [0.57, 0.62, -2.24, 1.4, 0.7]],
    [[0, 0.755, 2.36, 2.9, 0.5]]);
  return carResult(g, P, wheels, { nozzle: [-0.2, 0.2, 0.30, 2.34], len: 4.6, body: blue });
}

/* ============================================================
   3) 롤스로이스 고스트 — 5.55m · 묵직한 플래그십 세단
      · 팬테온 그릴 + 환희의 여신상 · 은색 보닛·루프 투톤
      · 직사각 LED · 후면 수직 테일램프 + 크롬 트렁크 가니시
   ============================================================ */
function buildGhost() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const bodyPaint = carPaint(0x38445e, { metal: 0.30, rough: 0.24, env: 1.7 });
  const silver = carPaint(0xd8dee8, { metal: 0.78, rough: 0.16, env: 2.1 });
  const chrome = carChrome(0xf5f8fc, 0.05);
  const AXF = -1.66, AXR = 1.64, WR = 0.40, WW = 0.32;
  const HW = 0.985;
  const ARCH = WR + 0.032;

  const st = [
    { z: -2.78, hw: 0.60, y0: 0.30, y1: 0.62, nTop: 2.6, nBot: 3.6 },
    { z: -2.66, hw: 0.80, y0: 0.24, y1: 0.72, nTop: 2.9 },
    { z: -2.52, hw: 0.90, y0: 0.20, y1: 0.82, nTop: 3.2 },
    { z: -2.34, hw: 0.955, y0: 0.18, y1: 0.90, nTop: 3.4 },
    { z: -2.10, hw: 0.975, y0: 0.17, y1: 0.945, nTop: 3.5 },
    { z: -1.86, hw: 0.98, y0: 0.17, y1: 0.965, nTop: 3.5 },
    { z: -1.66, hw: 0.985, y0: 0.17, y1: 0.975, nTop: 3.5 },
    { z: -1.44, hw: 0.985, y0: 0.17, y1: 0.98, nTop: 3.5 },
    { z: -1.10, hw: 0.98, y0: 0.17, y1: 0.99, nTop: 3.5 },
    { z: -0.60, hw: 0.975, y0: 0.17, y1: 1.005, nTop: 3.5 },
    { z:  0.00, hw: 0.975, y0: 0.17, y1: 1.02, nTop: 3.5 },
    { z:  0.60, hw: 0.98, y0: 0.175, y1: 1.03, nTop: 3.5 },
    { z:  1.10, hw: 0.985, y0: 0.18, y1: 1.035, nTop: 3.4 },
    { z:  1.50, hw: 0.99, y0: 0.19, y1: 1.03, nTop: 3.4 },
    { z:  1.90, hw: 0.985, y0: 0.21, y1: 1.02, nTop: 3.3 },
    { z:  2.24, hw: 0.97, y0: 0.25, y1: 1.005, nTop: 3.2 },
    { z:  2.52, hw: 0.945, y0: 0.30, y1: 0.985, nTop: 3.1 },
    { z:  2.70, hw: 0.90, y0: 0.38, y1: 0.955, nTop: 3.0 },
    { z:  2.77, hw: 0.84, y0: 0.46, y1: 0.90, nTop: 2.9 },
  ];
  const body = loftGeo(st, 34, { arches: [{ z: AXF, y: WR, r: ARCH }, { z: AXR, y: WR, r: ARCH }] });
  g.add(mesh(body, bodyPaint));
  archTrim(g, { z: AXF, y: WR, r: ARCH, hw: HW }, bodyPaint);
  archTrim(g, { z: AXR, y: WR, r: ARCH, hw: HW }, bodyPaint);

  // 캐빈 (높은 벨트라인 · 아치형 루프)
  const cab = [
    { z: -0.92, hw: 0.855, y0: 1.00, y1: 1.035, nTop: 3.2 },
    { z: -0.72, hw: 0.85, y0: 1.00, y1: 1.16, nTop: 3.2 },
    { z: -0.44, hw: 0.84, y0: 1.01, y1: 1.35, nTop: 3.4 },
    { z: -0.10, hw: 0.83, y0: 1.02, y1: 1.47, nTop: 3.7 },
    { z:  0.30, hw: 0.825, y0: 1.03, y1: 1.525, nTop: 4.2 },
    { z:  0.70, hw: 0.82, y0: 1.04, y1: 1.525, nTop: 4.2 },
    { z:  1.08, hw: 0.81, y0: 1.05, y1: 1.44, nTop: 3.5 },
    { z:  1.44, hw: 0.80, y0: 1.055, y1: 1.24, nTop: 3.1 },
    { z:  1.72, hw: 0.785, y0: 1.06, y1: 1.10, nTop: 2.8 },
  ];
  g.add(mesh(loftGeo(cab, 30), P.glass));

  // 은색 보닛 + 루프(투톤) + A필러
  const bonnet = mesh(loftGeo([
    { z: -2.60, hw: 0.80, y0: 0.86, y1: 0.90, nTop: 3.6 },
    { z: -2.20, hw: 0.92, y0: 0.94, y1: 0.97, nTop: 3.8 },
    { z: -1.60, hw: 0.955, y0: 0.968, y1: 0.995, nTop: 4.0 },
    { z: -1.10, hw: 0.955, y0: 0.982, y1: 1.012, nTop: 4.0 },
  ], 26, { capF: true, capR: false }), silver);
  g.add(bonnet);
  const roof = mesh(loftGeo([
    { z: -0.40, hw: 0.836, y0: 1.262, y1: 1.312, nTop: 3.4 },
    { z:  0.00, hw: 0.828, y0: 1.395, y1: 1.445, nTop: 4.4 },
    { z:  0.42, hw: 0.822, y0: 1.449, y1: 1.499, nTop: 4.8 },
    { z:  0.80, hw: 0.816, y0: 1.422, y1: 1.472, nTop: 4.6 },
    { z:  1.10, hw: 0.806, y0: 1.342, y1: 1.392, nTop: 3.6 },
  ], 28), silver);
  g.add(roof);

  // 팬테온 그릴 — 크롬 프레임 + 수직 베인 9개 + 하단 LED
  const gFrame = mesh(new THREE.BoxGeometry(1.16, 0.60, 0.06), chrome);
  gFrame.position.set(0, 0.72, -2.735); g.add(gFrame);
  const gIn = mesh(new THREE.BoxGeometry(1.06, 0.50, 0.05), P.dark);
  gIn.position.set(0, 0.72, -2.755); g.add(gIn);
  const vanes = [];
  for (let i = 0; i < 9; i++) {
    const v = new THREE.BoxGeometry(0.035, 0.52, 0.05);
    v.translate(-0.44 + i * 0.11, 0.72, -2.775);
    vanes.push({ g: v });
  }
  g.add(mesh(mergeGeos(vanes), chrome));
  const grilleGlow = mesh(new THREE.BoxGeometry(1.02, 0.02, 0.05), P.headMat);
  grilleGlow.position.set(0, 0.985, -2.75); g.add(grilleGlow);

  // 환희의 여신상
  const spirit = mesh(new THREE.ConeGeometry(0.032, 0.20, 6), chrome);
  spirit.position.set(0, 1.10, -2.66); g.add(spirit);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.BoxGeometry(0.015, 0.09, 0.05);
    w.rotateZ(s * 0.5);
    w.translate(s * 0.045, 1.13, -2.66);
    wings.push({ g: w });
  }
  g.add(mesh(mergeGeos(wings), chrome));

  // 헤드램프 — 직사각형
  for (const s of [-1, 1]) {
    const hl = mesh(new THREE.BoxGeometry(0.30, 0.115, 0.03), P.headMat);
    hl.position.set(s * 0.635, 0.845, -2.70);
    hl.rotation.y = s * 0.13; g.add(hl);
    const hlFrame = mesh(new THREE.BoxGeometry(0.34, 0.145, 0.02), chrome);
    hlFrame.position.set(s * 0.635, 0.845, -2.685);
    hlFrame.rotation.y = s * 0.13; g.add(hlFrame);
    // 그릴 옆 범퍼 인테이크
    const vent = mesh(new THREE.BoxGeometry(0.13, 0.16, 0.04), P.dark);
    vent.position.set(s * 0.80, 0.55, -2.70);
    vent.rotation.y = s * 0.16; g.add(vent);
    // 사이드 미러
    const mir = mesh(new THREE.BoxGeometry(0.06, 0.07, 0.17), bodyPaint);
    mir.position.set(s * 0.94, 0.99, -0.80); g.add(mir);
  }
  // 범퍼 하단 크롬 라인
  const bow = mesh(new THREE.BoxGeometry(1.80, 0.03, 0.04), chrome);
  bow.position.set(0, 0.30, -2.72); g.add(bow);

  // 후면 — 수직 사각 테일램프 + 크롬 트렁크 가니시
  for (const s of [-1, 1]) {
    const tl = mesh(new THREE.BoxGeometry(0.150, 0.30, 0.03), P.tailMat);
    tl.position.set(s * 0.755, 0.90, 2.703);
    tl.rotation.x = 0.06; g.add(tl);
  }
  const garnish = mesh(new THREE.BoxGeometry(1.10, 0.022, 0.03), chrome);
  garnish.position.set(0, 0.905, 2.700); g.add(garnish);
  const rearBumper = mesh(new THREE.BoxGeometry(1.58, 0.035, 0.05), chrome);
  rearBumper.position.set(0, 0.56, 2.675); g.add(rearBumper);
  const pipes = [];
  for (const s of [-1, 1]) {
    const p = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12, 1, true);
    p.rotateX(Math.PI / 2);
    p.translate(s * 0.62, 0.33, 2.68);
    pipes.push({ g: p });
  }
  g.add(mesh(mergeGeos(pipes), chrome));

  // 사이드 — 한 줄로 곧게 흐르는 웨이스트 라인
  const line = mesh(new THREE.BoxGeometry(0.02, 0.015, 3.9), chrome);
  line.position.set(1.0, 0.62, 0.0);
  g.add(line);
  const line2 = line.clone(); line2.position.x = -1.0; g.add(line2);

  const wheels = [];
  for (const z of [AXF, AXR]) {
    for (const s of [-1, 1]) {
      const wh = buildWheel(P, { r: WR, w: WW, spokes: 10, spokeW: 0.06, twin: false, rimMat: carChrome(0x98a2ae, 0.30) });
      wh.position.set(s * (HW - 0.115), WR, z);
      wh.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(wh); wheels.push(wh);
    }
  }

  /* 엠블럼 — 뒤: 트렁크 가니시 위 RR 모노그램 / 앞: 팬테온 그릴 상단 RR 플라크 */
  const ET = emblemTextures();
  const rrBackPlate = mesh(new THREE.BoxGeometry(0.212, 0.212, 0.018), chrome);
  rrBackPlate.position.set(0, 0.742, 2.781); g.add(rrBackPlate);
  addBadge(g, ET.rr, 0.200, null, { x: 0, y: 0.742, z: 2.793, glow: 0.26 });
  const rrFrontPlate = mesh(new THREE.BoxGeometry(0.158, 0.158, 0.016), chrome);
  rrFrontPlate.position.set(0, 1.058, -2.786); g.add(rrFrontPlate);
  addBadge(g, ET.rr, 0.148, null, { x: 0, y: 1.058, z: -2.797, face: 'front', tilt: 0.08, glow: 0.26 });

  carShadow(g, P, 2.65, 6.0);
  addGlow(g, P,
    [[-0.635, 0.85, -2.72, 1.6, 0.8], [0.635, 0.85, -2.72, 1.6, 0.8]],
    [[0, 0.90, 2.74, 1.9, 0.72]]);
  return carResult(g, P, wheels, { nozzle: [-0.62, 0.62, 0.33, 2.70], len: 5.6, body: bodyPaint });
}

/* ============================================================
   4) 페라리 로마 — 4.66m · 롱노즈 GT 패스트백
      · 샤크노즈 + 동색 메시 그릴 · 가로 LED 띠 헤드램프
      · 쿼드 슬림 테일램프 · 덕테일 · 트윈 원형 머플러
   ============================================================ */
function buildRoma() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const red = carPaint(0xa30f22, { metal: 0.14, rough: 0.30, env: 1.15, cc: 0.55, ccRough: 0.13 });
  const carbon = carDark(0x15181d, { metal: 0.5, rough: 0.33 });
  const chrome = carChrome(0xe6ebf2, 0.10);
  const AXF = -1.35, AXR = 1.32, WR = 0.36, WW = 0.30;
  const HW = 0.985;
  const ARCH = WR + 0.032;

  const st = [
    { z: -2.33, hw: 0.50, y0: 0.26, y1: 0.44, nTop: 2.4, nBot: 3.6 },
    { z: -2.20, hw: 0.74, y0: 0.20, y1: 0.52, nTop: 2.6 },
    { z: -2.06, hw: 0.87, y0: 0.16, y1: 0.61, nTop: 2.8 },
    { z: -1.90, hw: 0.94, y0: 0.14, y1: 0.70, nTop: 3.0 },
    { z: -1.70, hw: 0.975, y0: 0.13, y1: 0.765, nTop: 3.1 },
    { z: -1.50, hw: 0.99, y0: 0.13, y1: 0.79, nTop: 3.1 },
    { z: -1.35, hw: 0.995, y0: 0.13, y1: 0.795, nTop: 3.1 },
    { z: -1.18, hw: 0.985, y0: 0.13, y1: 0.785, nTop: 3.1 },
    { z: -0.95, hw: 0.965, y0: 0.13, y1: 0.765, nTop: 3.1 },
    { z: -0.70, hw: 0.955, y0: 0.13, y1: 0.775, nTop: 3.1 },
    { z: -0.35, hw: 0.955, y0: 0.13, y1: 0.80, nTop: 3.2 },
    { z:  0.10, hw: 0.965, y0: 0.135, y1: 0.83, nTop: 3.2 },
    { z:  0.60, hw: 0.985, y0: 0.14, y1: 0.855, nTop: 3.1 },
    { z:  1.05, hw: 1.00, y0: 0.15, y1: 0.865, nTop: 3.1 },
    { z:  1.32, hw: 1.00, y0: 0.16, y1: 0.86, nTop: 3.1 },
    { z:  1.58, hw: 0.985, y0: 0.19, y1: 0.85, nTop: 3.0 },
    { z:  1.86, hw: 0.965, y0: 0.23, y1: 0.845, nTop: 3.0 },
    { z:  2.10, hw: 0.945, y0: 0.28, y1: 0.84, nTop: 2.9 },
    { z:  2.26, hw: 0.91, y0: 0.33, y1: 0.825, nTop: 2.8 },
    { z:  2.33, hw: 0.86, y0: 0.39, y1: 0.795, nTop: 2.7 },
  ];
  const body = loftGeo(st, 34, { arches: [{ z: AXF, y: WR, r: ARCH }, { z: AXR, y: WR, r: ARCH }] });
  g.add(mesh(body, red));
  archTrim(g, { z: AXF, y: WR, r: ARCH, hw: HW }, red);
  archTrim(g, { z: AXR, y: WR, r: ARCH, hw: HW }, red);

  // 캐빈 — 패스트백 (뒤로 길게 흐르는 지붕)
  const cab = [
    { z: -0.78, hw: 0.80, y0: 0.755, y1: 0.79, nTop: 3.0 },
    { z: -0.58, hw: 0.79, y0: 0.755, y1: 0.875, nTop: 3.0 },
    { z: -0.34, hw: 0.775, y0: 0.77, y1: 0.985, nTop: 3.1 },
    { z: -0.06, hw: 0.76, y0: 0.79, y1: 1.10, nTop: 3.4 },
    { z:  0.26, hw: 0.745, y0: 0.81, y1: 1.215, nTop: 3.7 },
    { z:  0.58, hw: 0.735, y0: 0.83, y1: 1.27, nTop: 3.9 },
    { z:  0.92, hw: 0.725, y0: 0.845, y1: 1.235, nTop: 3.4 },
    { z:  1.24, hw: 0.72, y0: 0.855, y1: 1.10, nTop: 3.0 },
    { z:  1.52, hw: 0.71, y0: 0.86, y1: 0.955, nTop: 2.8 },
    { z:  1.70, hw: 0.70, y0: 0.865, y1: 0.885, nTop: 2.6 },
  ];
  g.add(mesh(loftGeo(cab, 32), P.glass));
  // C필러/루프 레일 (차체색)
  for (const s of [-1, 1]) {
    const buttress = mesh(new THREE.BoxGeometry(0.06, 0.26, 0.42), red);
    buttress.position.set(s * 0.735, 1.02, 1.24);
    buttress.rotation.x = 0.30;
    g.add(buttress);
  }

  // 전면 — 샤크노즈 + 동색 메시 그릴
  const grille = mesh(new THREE.BoxGeometry(1.10, 0.30, 0.05), P.dark);
  grille.position.set(0, 0.40, -2.29); g.add(grille);
  const grilleMesh = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.BoxGeometry(1.06, 0.012, 0.012);
    b.translate(0, 0.28 + i * 0.042, -2.30);
    grilleMesh.push({ g: b });
  }
  for (let i = 0; i < 9; i++) {
    const b = new THREE.BoxGeometry(0.012, 0.26, 0.012);
    b.translate(-0.50 + i * 0.125, 0.41, -2.30);
    grilleMesh.push({ g: b });
  }
  g.add(mesh(mergeGeos(grilleMesh), red));
  const splitter = mesh(extrudeProfile([
    [-2.31, 0.24], [-2.27, 0.16], [-1.86, 0.13], [-1.80, 0.20],
  ], 1.80), carbon);
  g.add(splitter);

  // 헤드램프 — 가로 LED 띠
  for (const s of [-1, 1]) {
    const hl = mesh(new THREE.BoxGeometry(0.42, 0.045, 0.03), P.headMat);
    hl.position.set(s * 0.585, 0.615, -2.235);
    hl.rotation.y = s * 0.26; hl.rotation.z = s * 0.06;
    g.add(hl);
    const hl2 = mesh(new THREE.BoxGeometry(0.30, 0.02, 0.02), P.headMat);
    hl2.position.set(s * 0.62, 0.565, -2.215);
    hl2.rotation.y = s * 0.26; g.add(hl2);
    const mir = mesh(new THREE.BoxGeometry(0.055, 0.055, 0.15), red);
    mir.position.set(s * 0.92, 0.80, -0.62); g.add(mir);
    const vent = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.30), carbon);
    vent.position.set(s * 0.955, 0.62, 0.30); g.add(vent);
  }
  const hoodBulge = mesh(new THREE.BoxGeometry(0.62, 0.03, 0.85), red);
  hoodBulge.position.set(0, 0.775, -1.55); g.add(hoodBulge);

  // 후면 — 슬림 쿼드 테일램프 + 덕테일 + 디퓨저 + 트윈 머플러
  const tailPanel = mesh(new THREE.BoxGeometry(1.62, 0.24, 0.035), P.dark);
  tailPanel.position.set(0, 0.735, 2.315); g.add(tailPanel);
  for (const s of [-1, 1]) {
    for (const dx of [0.30, 0.56]) {
      const tl = mesh(new THREE.BoxGeometry(0.20, 0.055, 0.025), P.tailMat);
      tl.position.set(s * dx, 0.755, 2.335); g.add(tl);
      const tl2 = mesh(new THREE.BoxGeometry(0.16, 0.028, 0.02), P.tailMat);
      tl2.position.set(s * dx, 0.70, 2.335); g.add(tl2);
    }
  }
  const duck = mesh(extrudeProfile([
    [1.94, 0.855], [2.10, 0.905], [2.36, 0.885], [2.36, 0.862], [2.08, 0.878], [1.95, 0.842],
  ], 1.52), red);
  g.add(duck);
  const dif = mesh(extrudeProfile([
    [1.98, 0.36], [2.24, 0.32], [2.32, 0.15], [2.05, 0.12], [1.94, 0.22],
  ], 1.58), carbon);
  g.add(dif);
  const fins = [];
  for (const x of [-0.42, -0.14, 0.14, 0.42]) {
    const f = new THREE.BoxGeometry(0.032, 0.20, 0.30);
    f.translate(x, 0.24, 2.16);
    fins.push({ g: f });
  }
  g.add(mesh(mergeGeos(fins), carbon));
  for (const s of [-1, 1]) {
    for (const dx of [0.13, 0.30]) {
      const p = new THREE.CylinderGeometry(0.048, 0.048, 0.14, 12, 1, true);
      p.rotateX(Math.PI / 2);
      p.translate(s * dx, 0.30, 2.30);
      g.add(mesh(p, chrome));
    }
  }

  const wheels = [];
  for (const z of [AXF, AXR]) {
    for (const s of [-1, 1]) {
      const wh = buildWheel(P, { r: WR, w: WW, spokes: 5, twin: true, spokeW: 0.075, rimMat: carChrome(0xb9c0ca, 0.14) });
      wh.position.set(s * (HW - 0.105), WR, z);
      wh.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(wh); wheels.push(wh);
    }
  }

  /* 엠블럼 — 뒤: 스쿠데토 + Ferrari / 앞: 보닛 노즈 스쿠데토 + 앞펜더 소형 실드 */
  const ET = emblemTextures();
  addBadge(g, ET.scudetto, 0.198, null, { x: 0, y: 0.638, z: 2.362, glow: 0.30 });
  addBadge(g, ET.ferrariWord, 0.430, null, { x: 0, y: 0.462, z: 2.344, glow: 0.28 });
  addBadge(g, ET.scudetto, 0.162, null, { x: 0, y: 0.552, z: -2.322, face: 'front', tilt: 0.45, glow: 0.32 });
  for (const s of [-1, 1]) {
    addBadge(g, ET.scudetto, 0.082, null, {
      x: s * 0.958, y: 0.600, z: -1.735, face: s > 0 ? 'right' : 'left', glow: 0.28,
    });
  }

  carShadow(g, P, 2.6, 5.1);
  addGlow(g, P,
    [[-0.585, 0.615, -2.27, 1.9, 0.65], [0.585, 0.615, -2.27, 1.9, 0.65]],
    [[-0.43, 0.745, 2.37, 1.3, 0.42], [0.43, 0.745, 2.37, 1.3, 0.42]]);
  return carResult(g, P, wheels, { nozzle: [-0.30, 0.30, 0.30, 2.34], len: 4.6, body: red });
}

/* ============================================================
   5) 람보르기니 아벤타도르 — 4.78m · 각진 쐐기 · 스키소도어
      · Y자 LED 주·후 램프 · 헥사고날 배기 · 카본 디퓨저·리어윙
      · 엠블럼: 앞·뒤 황금 방패(황소) + 뒤 LAMBORGHINI 레터링
   ============================================================ */
function buildAventador() {
  const P = sharedCarParts();
  const g = new THREE.Group();
  const paint = carPaint(0xeb8b12, { metal: 0.28, rough: 0.21, env: 1.95, cc: 0.8, ccRough: 0.05 });
  const carbon = carDark(0x14171c, { metal: 0.52, rough: 0.31 });
  const chrome = carChrome(0xe9eff6, 0.09);
  const AXF = -1.36, AXR = 1.34, WR = 0.375, WW = 0.345;
  const HW = 1.02;
  const ARCH = WR + 0.032;

  /* 차체 — 낮게 깔린 쐐기. 앞끝은 얇은 칼날처럼 좁고, 뒤로 갈수록 넓고 낮게 */
  const st = [
    { z: -2.46, hw: 0.30, y0: 0.285, y1: 0.395, nTop: 2.2, nBot: 3.2 },
    { z: -2.38, hw: 0.58, y0: 0.215, y1: 0.455, nTop: 2.6 },
    { z: -2.28, hw: 0.78, y0: 0.180, y1: 0.520, nTop: 3.2 },
    { z: -2.16, hw: 0.895, y0: 0.155, y1: 0.588, nTop: 4.2 },
    { z: -2.02, hw: 0.960, y0: 0.140, y1: 0.645, nTop: 4.8 },
    { z: -1.88, hw: 1.000, y0: 0.132, y1: 0.688, nTop: 5.2 },
    { z: -1.70, hw: 1.018, y0: 0.128, y1: 0.718, nTop: 5.4 },
    { z: -1.36, hw: 1.026, y0: 0.128, y1: 0.740, nTop: 5.4 },
    { z: -1.08, hw: 1.004, y0: 0.130, y1: 0.742, nTop: 5.2 },
    { z: -0.78, hw: 0.980, y0: 0.132, y1: 0.752, nTop: 5.0 },
    { z: -0.44, hw: 0.970, y0: 0.138, y1: 0.782, nTop: 4.8 },
    { z: -0.06, hw: 0.982, y0: 0.140, y1: 0.818, nTop: 4.6 },
    { z:  0.40, hw: 0.998, y0: 0.145, y1: 0.846, nTop: 4.6 },
    { z:  0.84, hw: 1.014, y0: 0.150, y1: 0.852, nTop: 4.6 },
    { z:  1.18, hw: 1.022, y0: 0.155, y1: 0.850, nTop: 4.4 },
    { z:  1.34, hw: 1.022, y0: 0.158, y1: 0.848, nTop: 4.2 },
    { z:  1.72, hw: 1.010, y0: 0.178, y1: 0.842, nTop: 3.8 },
    { z:  2.04, hw: 0.996, y0: 0.216, y1: 0.834, nTop: 3.4 },
    { z:  2.26, hw: 0.968, y0: 0.262, y1: 0.820, nTop: 3.0 },
    { z:  2.40, hw: 0.930, y0: 0.310, y1: 0.796, nTop: 2.8 },
  ];
  const body = loftGeo(st, 36, { arches: [{ z: AXF, y: WR, r: ARCH }, { z: AXR, y: WR, r: ARCH }] });
  g.add(mesh(body, paint));
  archTrim(g, { z: AXF, y: WR, r: ARCH, hw: HW }, paint);
  archTrim(g, { z: AXR, y: WR, r: ARCH, hw: HW }, paint);

  /* 전면 범퍼 — 넓고 평평한 판 + 양 끝 에어 인테이크 (뭉툭한 코를 각지게 가린다) */
  const bumper = mesh(extrudeProfile([
    [-2.44, 0.44], [-2.30, 0.30], [-2.06, 0.24], [-2.00, 0.40],
  ], 1.78), paint);
  g.add(bumper);
  for (const s of [-1, 1]) {
    const duct = mesh(new THREE.BoxGeometry(0.34, 0.17, 0.10), P.dark);
    duct.position.set(s * 0.665, 0.310, -2.330);
    duct.rotation.y = -s * 0.10; g.add(duct);
    const fins = [];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.BoxGeometry(0.30, 0.016, 0.02);
      b.translate(s * 0.665, 0.255 + i * 0.048, -2.376);
      b.rotateZ(s * 0.22);
      fins.push({ g: b });
    }
    g.add(mesh(mergeGeos(fins), carbon));
  }
  /* 중앙 육각 그릴 */
  const hexGrill = new THREE.CylinderGeometry(0.20, 0.20, 0.05, 6, 1);
  hexGrill.rotateX(Math.PI / 2);
  hexGrill.scale(1.0, 0.62, 1);
  hexGrill.translate(0, 0.315, -2.375);
  g.add(mesh(hexGrill, P.dark));
  const bumperLip = mesh(extrudeProfile([
    [-2.46, 0.235], [-2.40, 0.170], [-1.98, 0.150], [-1.92, 0.215],
  ], 1.80), carbon);
  g.add(bumperLip);

  /* 헤드램프 — 각진 하우징 + Y자 DRL */
  for (const s of [-1, 1]) {
    const housing = mesh(new THREE.BoxGeometry(0.46, 0.135, 0.10), P.dark);
    housing.position.set(s * 0.715, 0.560, -2.235);
    housing.rotation.y = s * 0.28; housing.rotation.z = s * 0.06;
    g.add(housing);
    const armA = mesh(new THREE.BoxGeometry(0.245, 0.032, 0.020), P.headMat);
    armA.position.set(s * 0.640, 0.588, -2.312);
    armA.rotation.z = s * 0.42; armA.rotation.y = s * 0.28; g.add(armA);
    const armB = mesh(new THREE.BoxGeometry(0.245, 0.032, 0.020), P.headMat);
    armB.position.set(s * 0.795, 0.578, -2.296);
    armB.rotation.z = -s * 0.34; armB.rotation.y = s * 0.28; g.add(armB);
    const stem = mesh(new THREE.BoxGeometry(0.030, 0.095, 0.018), P.headMat);
    stem.position.set(s * 0.718, 0.516, -2.308); g.add(stem);
    /* 보닛 크리즈(차체색 각) */
    const crease = mesh(new THREE.BoxGeometry(0.030, 0.022, 0.92), paint);
    crease.position.set(s * 0.435, 0.700, -1.90);
    crease.rotation.x = 0.10; crease.rotation.z = s * 0.05; g.add(crease);
  }
  const noseCrest = mesh(new THREE.BoxGeometry(0.055, 0.020, 0.72), paint);
  noseCrest.position.set(0, 0.612, -2.14); noseCrest.rotation.x = 0.22; g.add(noseCrest);

  /* 캐빈 — 낮은 지붕, 앞유리는 강하게 누운 각 */
  const cab = [
    { z: -0.72, hw: 0.800, y0: 0.735, y1: 0.775, nTop: 3.4 },
    { z: -0.50, hw: 0.790, y0: 0.738, y1: 0.858, nTop: 3.4 },
    { z: -0.22, hw: 0.776, y0: 0.760, y1: 0.972, nTop: 3.6 },
    { z:  0.10, hw: 0.760, y0: 0.782, y1: 1.048, nTop: 3.8 },
    { z:  0.42, hw: 0.750, y0: 0.802, y1: 1.086, nTop: 3.8 },
    { z:  0.72, hw: 0.744, y0: 0.822, y1: 1.058, nTop: 3.5 },
    { z:  0.96, hw: 0.738, y0: 0.842, y1: 0.980, nTop: 3.1 },
    { z:  1.14, hw: 0.730, y0: 0.852, y1: 0.920, nTop: 2.8 },
  ];
  g.add(mesh(loftGeo(cab, 32), P.glass));
  g.add(mesh(loftGeo([
    { z: -0.30, hw: 0.772, y0: 0.936, y1: 0.996, nTop: 3.6 },
    { z:  0.10, hw: 0.766, y0: 1.004, y1: 1.062, nTop: 3.8 },
    { z:  0.46, hw: 0.758, y0: 1.044, y1: 1.098, nTop: 3.7 },
    { z:  0.74, hw: 0.750, y0: 1.016, y1: 1.068, nTop: 3.4 },
    { z:  0.96, hw: 0.742, y0: 0.968, y1: 1.006, nTop: 3.1 },
  ], 26), paint));

  /* 엔진 커버 · 루버 */
  g.add(mesh(loftGeo([
    { z: 0.94, hw: 0.744, y0: 0.898, y1: 0.972, nTop: 3.3 },
    { z: 1.14, hw: 0.740, y0: 0.880, y1: 0.940, nTop: 3.1 },
    { z: 1.38, hw: 0.732, y0: 0.852, y1: 0.898, nTop: 2.9 },
  ], 24), paint));
  const louvers = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.BoxGeometry(0.90, 0.018, 0.036);
    b.translate(0, 0.952 - i * 0.010, 1.02 + i * 0.045);
    b.rotateX(0.10);
    louvers.push({ g: b });
  }
  g.add(mesh(mergeGeos(louvers), carbon));

  /* 사이드 — 스키소도어 컷 라인 · 대형 인테이크 + 블레이드 · 사이드 실 */
  const skirt = mesh(new THREE.BoxGeometry(2.02, 0.115, 1.60), carbon);
  skirt.position.set(0, 0.178, 0.02); g.add(skirt);
  for (const s of [-1, 1]) {
    const duct = mesh(new THREE.BoxGeometry(0.062, 0.245, 0.60), carbon);
    duct.position.set(s * 0.984, 0.560, 0.50);
    duct.rotation.y = -s * 0.04; g.add(duct);
    const blade = mesh(extrudeProfile([
      [0.16, 0.760], [0.70, 0.878], [0.76, 0.800], [0.22, 0.690],
    ], 0.060), paint);
    blade.position.set(s * 0.966, 0, 0); g.add(blade);
    const seam = mesh(new THREE.BoxGeometry(0.014, 0.36, 0.020), carbon);
    seam.position.set(s * 0.968, 0.600, -0.52);
    seam.rotation.x = 0.16; g.add(seam);
    const seam2 = mesh(new THREE.BoxGeometry(0.014, 0.22, 0.018), carbon);
    seam2.position.set(s * 0.950, 0.690, 0.02);
    seam2.rotation.z = s * 0.20; g.add(seam2);
    /* 미러 */
    const stalk = mesh(new THREE.BoxGeometry(0.095, 0.026, 0.042), carbon);
    stalk.position.set(s * 0.990, 0.828, -0.62); g.add(stalk);
    const pod = mesh(new THREE.BoxGeometry(0.058, 0.042, 0.105), paint);
    pod.position.set(s * 1.026, 0.836, -0.655); pod.rotation.y = -s * 0.10; g.add(pod);
    /* 리어 펜더 통풍구 */
    const vent = mesh(new THREE.BoxGeometry(0.05, 0.09, 0.26), carbon);
    vent.position.set(s * 0.998, 0.700, 1.30); g.add(vent);
  }

  for (const s of [-1, 1]) {
    const belt = mesh(new THREE.BoxGeometry(0.016, 0.030, 2.10), paint);
    belt.position.set(s * 0.986, 0.742, 0.10);
    g.add(belt);
  }

  /* 후면 — 평평한 리어 페시아 + Y자 테일램프 · 육각 메쉬 · 센트럴 헥사 배기 */
  const rearPlate = mesh(new THREE.BoxGeometry(1.72, 0.42, 0.16), paint);
  rearPlate.position.set(0, 0.575, 2.420); g.add(rearPlate);
  for (const s of [-1, 1]) {
    const housing = mesh(new THREE.BoxGeometry(0.355, 0.115, 0.06), P.tailMat);
    housing.position.set(s * 0.585, 0.672, 2.508); g.add(housing);
    const a1 = mesh(new THREE.BoxGeometry(0.215, 0.036, 0.018), P.tailMat);
    a1.position.set(s * 0.532, 0.694, 2.526); a1.rotation.z = -s * 0.38; g.add(a1);
    const a2 = mesh(new THREE.BoxGeometry(0.215, 0.036, 0.018), P.tailMat);
    a2.position.set(s * 0.638, 0.694, 2.526); a2.rotation.z = s * 0.30; g.add(a2);
    const stm = mesh(new THREE.BoxGeometry(0.028, 0.078, 0.016), P.tailMat);
    stm.position.set(s * 0.586, 0.632, 2.526); g.add(stm);
  }
  /* 중앙 메쉬 패널 */
  const meshPanel = mesh(new THREE.BoxGeometry(0.94, 0.235, 0.045), P.dark);
  meshPanel.position.set(0, 0.700, 2.506); g.add(meshPanel);
  const honey = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.BoxGeometry(0.016, 0.215, 0.012);
    b.translate(-0.40 + i * 0.133, 0.700, 2.534);
    b.rotateZ(0.36);
    honey.push({ g: b });
  }
  for (let i = 0; i < 3; i++) {
    const b = new THREE.BoxGeometry(0.90, 0.014, 0.012);
    b.translate(0, 0.618 + i * 0.060, 2.534);
    honey.push({ g: b });
  }
  g.add(mesh(mergeGeos(honey), carbon));
  /* 센트럴 헥사 배기 */
  const hex = new THREE.CylinderGeometry(0.088, 0.088, 0.07, 6, 1, true);
  hex.rotateX(Math.PI / 2);
  hex.translate(0, 0.452, 2.518);
  g.add(mesh(hex, chrome));
  const hexIn = mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.04, 6, 1), P.dark);
  hexIn.rotation.x = Math.PI / 2;
  hexIn.position.set(0, 0.452, 2.504); g.add(hexIn);

  const dif = mesh(extrudeProfile([
    [2.08, 0.360], [2.30, 0.315], [2.38, 0.145], [2.10, 0.115], [2.02, 0.235],
  ], 1.70), carbon);
  g.add(dif);
  const fins = [];
  for (const x of [-0.56, -0.20, 0.20, 0.56]) {
    const f = new THREE.BoxGeometry(0.032, 0.215, 0.34);
    f.translate(x, 0.235, 2.20);
    fins.push({ g: f });
  }
  g.add(mesh(mergeGeos(fins), carbon));

  /* 고정 리어윙 */
  const wing = mesh(extrudeProfile([
    [2.14, 0.952], [2.26, 1.002], [2.44, 0.980], [2.44, 0.956], [2.26, 0.968], [2.16, 0.934],
  ], 1.80), carbon);
  g.add(wing);
  for (const s of [-1, 1]) {
    const up = mesh(new THREE.BoxGeometry(0.038, 0.150, 0.085), carbon);
    up.position.set(s * 0.760, 0.918, 2.26); g.add(up);
  }

  const wheels = [];
  for (const z of [AXF, AXR]) {
    for (const s of [-1, 1]) {
      const wh = buildWheel(P, {
        r: WR, w: WW, spokes: 5, twin: true, spokeW: 0.060,
        rimMat: carDark(0x3c434e, { metal: 0.80, rough: 0.24 }),
      });
      wh.position.set(s * (HW - 0.11), WR, z);
      wh.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(wh); wheels.push(wh);
    }
  }

  /* 엠블럼 — 뒤: LAMBORGHINI 레터링(테일 위) + 방패(엔진 커버) / 앞: 보닛 노즈 방패 */
  const ET = emblemTextures();
  addBadge(g, ET.lamboWord, 0.450, null, { x: 0, y: 0.498, z: 2.540, glow: 0.30 });
  addBadge(g, ET.lambo, 0.150, null, { x: 0, y: 0.900, z: 2.290, tilt: 0.42, glow: 0.26 });
  addBadge(g, ET.lambo, 0.180, null, { x: 0, y: 0.505, z: -2.302, face: 'front', tilt: 0.72, glow: 0.32 });

  carShadow(g, P, 2.72, 5.2);
  addGlow(g, P,
    [[-0.715, 0.560, -2.315, 1.35, 0.42], [0.715, 0.560, -2.315, 1.35, 0.42]],
    [[-0.645, 0.795, 2.542, 1.10, 0.38], [0.645, 0.795, 2.542, 1.10, 0.38]]);
  return carResult(g, P, wheels, { nozzle: [-0.24, 0.24, 0.40, 2.40], len: 4.9, body: paint });
}

const CARS = {
  roadster: { label: '테슬라 로드스터', short: '로드스터', tag: 'TESLA ROADSTER', chip: '#eef2f8', brand: 'TESLA', name: 'ROADSTER' },
  bugatti: { label: '부가티 시론', short: '부가티', tag: 'BUGATTI CHIRON', chip: '#1b3f9a', brand: 'BUGATTI', name: 'CHIRON' },
  ghost: { label: '롤스로이스 고스트', short: '고스트', tag: 'RR GHOST', chip: '#c9ced8', brand: 'ROLLS-ROYCE', name: 'GHOST' },
  roma: { label: '페라리 로마', short: '로마', tag: 'FERRARI ROMA', chip: '#c8102e', brand: 'FERRARI', name: 'ROMA' },
  aventador: { label: '람보르기니 아벤타도르', short: '아벤타도르', tag: 'LAMBORGHINI AVENTADOR', chip: '#eb8b12', brand: 'LAMBORGHINI', name: 'AVENTADOR', cost: 80 },
};

/* 차량은 CC0 GLB(로컬 번들)로 만든다 — 재질·반사는 cars3d.js 에서 우리 톤으로 재구성 */
const carModels = {};
const carAssets = new CarAssets(texLoader);
Object.keys(CARS).forEach((k) => {
  const grp = new THREE.Group();
  grp.visible = false;
  scene.add(grp);
  const P = sharedCarParts();
  carModels[k] = {
    group: grp, wheels: [], body: null, ready: false,
    nozzle: CAR_SPECS[k].nozzle, len: CAR_SPECS[k].len,
    headGlowMat: P.headGlowMat, tailGlowMat: P.tailGlowMat,
    headMat: P.headMat, tailMat: P.tailMat, underMat: P.underMat, shadowMat: P.shadowMat,
  };
});
let carKind = 'roadster';
let car = carModels[carKind];
car.group.visible = true;

/* GLB 준비 — 첫 차가 오면 무대 로딩 문구를 걷고, 나머지는 뒤에서 채운다 */
const CARS_READY = { done: 0, total: Object.keys(CARS).length };
const rlog = {};
function loadCarModel(kind) {
  const ph = carModels[kind];
  return carAssets.build(kind, {
    shadowMat: ph.shadowMat, underMat: ph.underMat,
    headGlowMat: ph.headGlowMat, tailGlowMat: ph.tailGlowMat,
    headMat: ph.headMat, tailMat: ph.tailMat,
  }).then((m) => {
    ph.group.add(m.group);
    ph.wheels = m.wheels;
    ph.body = m.body;
    ph.paintMats = m.paintMats;
    ph.ready = true;
    carAssets.carMats.forEach((mm) => { if (!CAR_MATS.includes(mm)) CAR_MATS.push(mm); });
    const env = (G && G.mode === 'title') ? STUDIO_ENV : (envIx >= 0 ? ASSETS.env[envIx] : null);
    if (env) m.paintMats.forEach((mm) => { mm.envMap = env; mm.needsUpdate = true; });
    applyPaint(kind);
    CARS_READY.done += 1;
    if (CARS_READY.done === 1) {
      const el2 = $('stageLoad');
      if (el2) el2.classList.add('off');
    }
    return m;
  }).catch((e) => { rlog.carErr = String(e); return null; });
}
loadCarModel('roadster');
['ghost', 'roma', 'bugatti', 'aventador'].forEach((k, i) => {
  setTimeout(() => loadCarModel(k), 350 * (i + 1));
});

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
  const nz = car.nozzle || [-0.42, 0.42, 0.5, 2.45];
  boostFlames.forEach((f, i) => {
    f.position.set(i === 0 ? nz[0] : nz[1], nz[2], nz[3]);
    car.group.add(f);
  });
}
selectCar(carKind);

/* ============================================================
   ⭐ 360° 쇼룸 로비 — 송도 센트럴파크 파노라마 + 네온 턴테이블
   · 로비에서는 주행 월드를 숨기고 스카이라인 앞 무대 위에서 차량을 회전
   · 스튜디오 3점 조명 + 파노라마 환경반사 + 젖은 아스팔트 바닥
   ============================================================ */
const SHOW = {
  group: new THREE.Group(),
  angle: Math.PI - 0.58, vel: 0.30, hold: 0, drag: null, t: 0,
  dist: 9.6, camY: 2.6, fov: 32, lookY: 0.72,
  ring: null, floor: null, haze: null, key: null, fillL: null, rimL: null, bounce: null,
};
SHOW.group.visible = false;
scene.add(SHOW.group);

/* ---- 쇼룸 전용 스튜디오 환경반사 ----
   노을 파노라마를 그대로 반사시키면 차체가 하얗게 날아가므로,
   소프트박스 3개 + 따뜻한 지평선 띠로 만든 스튜디오 환경을 따로 굽는다 */
const STUDIO_ENV = (() => {
  const W = 1024, H = 512, c = cv(W, H), g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#0d1420');
  base.addColorStop(0.46, '#16233a');
  base.addColorStop(0.52, '#3a2a2e');
  base.addColorStop(0.60, '#120d12');
  base.addColorStop(1, '#05070b');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  // 따뜻한 지평선 띠 (노을 반사)
  const hz = g.createLinearGradient(0, H * 0.44, 0, H * 0.60);
  hz.addColorStop(0, 'rgba(255,150,80,0)');
  hz.addColorStop(0.5, 'rgba(255,168,96,0.55)');
  hz.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = hz;
  g.fillRect(0, H * 0.44, W, H * 0.16);
  // 소프트박스 3개 — 차체에 길게 남는 하이라이트
  const boxes = [
    [W * 0.30, H * 0.20, W * 0.30, H * 0.10, 1.0],
    [W * 0.72, H * 0.26, W * 0.16, H * 0.28, 0.9],
    [W * 0.52, H * 0.10, W * 0.44, H * 0.05, 0.7],
  ];
  boxes.forEach(([x, y, w, h, a]) => {
    const grd = g.createRadialGradient(x, y, 1, x, y, Math.max(w, h) * 0.62);
    grd.addColorStop(0, `rgba(255,255,255,${a})`);
    grd.addColorStop(0.45, `rgba(226,242,255,${a * 0.55})`);
    grd.addColorStop(1, 'rgba(200,230,255,0)');
    g.fillStyle = grd;
    g.fillRect(x - w / 2, y - h / 2, w, h);
  });
  // 바닥 쪽 시안 반사 (무대 링 빛)
  const cy = g.createLinearGradient(0, H * 0.80, 0, H);
  cy.addColorStop(0, 'rgba(56,214,255,0)');
  cy.addColorStop(1, 'rgba(56,214,255,0.22)');
  g.fillStyle = cy;
  g.fillRect(0, H * 0.80, W, H * 0.20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  return rt.texture;
})();

/* ---- 무대 바닥: 젖은 듯 반사되는 다크 스톤 ---- */
const showFloorMat = new THREE.MeshStandardMaterial({
  color: 0x0d131c, roughness: 0.55, metalness: 0.10, envMapIntensity: 0.07,
});
const showFloor = new THREE.Mesh(new THREE.CircleGeometry(52, 96), showFloorMat);
showFloor.rotation.x = -Math.PI / 2;
showFloor.position.y = -0.002;
showFloor.renderOrder = 0;
SHOW.group.add(showFloor);

/* 바닥이 사방으로 사라지도록 — 원경 그라데이션 판 (파노라마 물빛과 이어짐) */
const showHazeTex = (() => {
  const S = 512, c = cv(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, S * 0.10, S / 2, S / 2, S * 0.5);
  grd.addColorStop(0, 'rgba(6,10,18,0)');
  grd.addColorStop(0.55, 'rgba(6,10,18,0.55)');
  grd.addColorStop(0.78, 'rgba(8,14,24,0.86)');
  grd.addColorStop(1, 'rgba(2,5,10,1)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const showHaze = new THREE.Mesh(new THREE.CircleGeometry(52, 72), new THREE.MeshBasicMaterial({
  map: showHazeTex, transparent: true, depthWrite: false, toneMapped: false, fog: false,
}));
showHaze.rotation.x = -Math.PI / 2;
showHaze.position.y = 0.004;
showHaze.renderOrder = 3;
SHOW.group.add(showHaze);
SHOW.haze = showHaze;

/* ---- 로비 배경: 송도 센트럴파크 노을 스카이라인 (전용 고해상도 판) ----
   · 원통 파노라마 대신 평면 한 장으로 크게 걸어 건물이 잘리지 않게 한다
   · 위쪽은 하늘 그라데이션으로, 아래쪽은 무대 바닥으로 부드럽게 사라진다  */
const showSkyFadeTex = (() => {
  const W = 8, H = 512, c = cv(W, H), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0.00, '#000000');
  grd.addColorStop(0.05, '#6e6e6e');
  grd.addColorStop(0.11, '#ffffff');
  grd.addColorStop(0.93, '#ffffff');
  grd.addColorStop(1.00, '#8a8a8a');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c);
  return t;
})();
const SHOW_SKY_W = 560, SHOW_SKY_H = 352, SHOW_SKY_Z = -486;
const showSkyMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0, alphaMap: showSkyFadeTex,
  depthWrite: false, toneMapped: false, fog: false,
});
const showSky = new THREE.Mesh(new THREE.PlaneGeometry(SHOW_SKY_W, SHOW_SKY_H), showSkyMat);
showSky.position.set(0, SHOW_SKY_H / 2 - 0.262 * SHOW_SKY_H, SHOW_SKY_Z);
showSky.renderOrder = -22;
showSky.name = 'showSky';
SHOW.group.add(showSky);
SHOW.sky = showSky;
texLoader.load('./assets/sky_sunset.jpg', (t) => {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  showSkyMat.map = t;
  showSkyMat.opacity = 1;
  showSkyMat.needsUpdate = true;
}, undefined, () => {});

/* ---- 네온 턴테이블 링 (시안) — 캔버스로 정밀하게 ---- */
function drawShowRing(c) {
  const S = c.width, g = c.getContext('2d');
  const cx = S / 2, R = S * 0.36;
  g.clearRect(0, 0, S, S);
  // 바닥에 깔리는 옅은 시안 웅덩이
  let grd = g.createRadialGradient(cx, cx, R * 0.2, cx, cx, R * 1.28);
  grd.addColorStop(0, 'rgba(65,227,255,0.10)');
  grd.addColorStop(0.62, 'rgba(65,227,255,0.05)');
  grd.addColorStop(1, 'rgba(65,227,255,0)');
  g.fillStyle = grd;
  g.beginPath(); g.arc(cx, cx, R * 1.28, 0, Math.PI * 2); g.fill();

  // 메인 링 — 안쪽은 밝게, 바깥으로 번지는 글로우
  g.save();
  g.shadowColor = 'rgba(120,240,255,0.95)';
  g.shadowBlur = 26;
  g.strokeStyle = 'rgba(196,250,255,0.95)';
  g.lineWidth = S * 0.0055;
  g.beginPath(); g.arc(cx, cx, R, 0, Math.PI * 2); g.stroke();
  g.shadowBlur = 10;
  g.strokeStyle = 'rgba(65,227,255,0.75)';
  g.lineWidth = S * 0.012;
  g.beginPath(); g.arc(cx, cx, R * 0.985, 0, Math.PI * 2); g.stroke();
  g.restore();

  // 안쪽 얇은 더블 링
  g.strokeStyle = 'rgba(180,245,255,0.36)';
  g.lineWidth = S * 0.0022;
  g.beginPath(); g.arc(cx, cx, R * 0.948, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(180,245,255,0.20)';
  g.beginPath(); g.arc(cx, cx, R * 0.905, 0, Math.PI * 2); g.stroke();

  // 눈금 — 72칸, 6칸마다 길게
  g.strokeStyle = 'rgba(150,238,255,0.55)';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r0 = R * 1.015, r1 = R * (i % 6 === 0 ? 1.085 : 1.05);
    g.lineWidth = i % 6 === 0 ? S * 0.0045 : S * 0.0026;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cx + Math.sin(a) * r1);
    g.stroke();
  }
  // 6칸마다 점
  g.fillStyle = 'rgba(190,250,255,0.85)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.arc(cx + Math.cos(a) * R * 1.105, cx + Math.sin(a) * R * 1.105, S * 0.0042, 0, Math.PI * 2);
    g.fill();
  }
}
const showRingCanvas = cv(2048, 2048);
drawShowRing(showRingCanvas);
const showRingTex = new THREE.CanvasTexture(showRingCanvas);
showRingTex.colorSpace = THREE.SRGBColorSpace;
showRingTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const showRingMat = new THREE.MeshBasicMaterial({
  map: showRingTex, transparent: true, depthWrite: false, toneMapped: false, fog: false,
});
const showRing = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 12.6), showRingMat);
showRing.rotation.x = -Math.PI / 2;
showRing.position.y = 0.006;
showRing.renderOrder = 2;
SHOW.group.add(showRing);
SHOW.ring = showRing;

/* 디버그/복구용 이름 유지 */
const showPad = showRing;
const showFloorCanvas = showRingCanvas;
const showFloorTex = showRingTex;

/* ---- 스튜디오 조명 (3점 + 시안 바운스) ---- */
const showKey = new THREE.SpotLight(0xfff2e2, 190, 0, 0.5, 0.95, 1.4);
showKey.position.set(-5.2, 9.6, 7.4);
showKey.target.position.set(0, 0.6, 0);
SHOW.group.add(showKey, showKey.target);
const showFill = new THREE.DirectionalLight(0xbfe0ff, 0.85);
showFill.position.set(7.6, 4.6, 5.2);
SHOW.group.add(showFill, showFill.target);
const showRim = new THREE.DirectionalLight(0x73e2ff, 1.7);
showRim.position.set(-3.6, 3.4, -8.6);
SHOW.group.add(showRim, showRim.target);
const showBounce = new THREE.SpotLight(0x2ad8ff, 14, 0, 0.8, 0.6, 1.6);
showBounce.position.set(0, 0.4, 2.2);
showBounce.target.position.set(0, 2.2, -1.2);
SHOW.group.add(showBounce, showBounce.target);
SHOW.key = showKey;
SHOW.fillL = showFill;
SHOW.rimL = showRim;
SHOW.bounce = showBounce;

/* 쇼룸 무대 구도 — 낮은 카메라로 차를 크게, 지평선은 차 위로
   · 폭 제약: 차 길이(회전 여유 포함) 5.3m 가 화면 폭의 92%에 오도록
   · 높이 제약: 상·하단 UI 를 뺀 자유 영역에 차(2.5m)가 들어오도록 */
function layoutShowroom() {
  const w = window.innerWidth, h = Math.max(1, window.innerHeight);
  const aspect = w / h;
  const topEl = $('lobbyTop'), botEl = $('lobbyBottom');
  const topH = topEl ? topEl.offsetHeight : 70;
  const botH = botEl ? botEl.offsetHeight : 190;
  const vfov = aspect < 0.8 ? 38 : aspect < 1.25 ? 36 : 34;
  const fv = vfov * Math.PI / 180;
  const fvH = 2 * Math.atan(Math.tan(fv / 2) * aspect);
  const freeFrac = clamp((h - topH - botH) / h, 0.30, 1);
  const dW = 5.3 / (2 * Math.tan(fvH / 2) * 0.45);
  const dH = 2.55 / (2 * Math.tan(fv / 2) * freeFrac * 0.78);
  const dist = clamp(Math.max(dW, dH), 5.5, 14);
  SHOW.fov = vfov;
  SHOW.dist = dist;
  SHOW.camY = 1.58 + dist * 0.02;
  SHOW.lookY = SHOW.camY - dist * Math.tan(4.0 * Math.PI / 180);
  SHOW.ready = true;
}

/* 주행 월드(도로·건물·가로등…) 켜기/끄기 — 로비에서는 숨긴다 */
function setWorldVisible(v) {
  const zi = zoneIndex;
  [road, pool, lampGroup, gantryGroup].concat(lampPools, guardRails).forEach((o) => { if (o) o.visible = v; });
  ZONES.forEach((z, k) => z.setVisible(v && k === zi));
  lake.visible = v && zi === 0;
  sea.visible = v && zi === 1;
  ground.visible = v && zi !== 1;
  commonScrollers.forEach((s) => { s.obj.visible = v; });
  PROP_SETS.forEach((st) => { st.mesh.visible = v; });
  if (!v && gateRoot) gateRoot.visible = false;
}

function enterLobby() {
  G.mode = 'title';
  G.gateT = 0; G.resolving = false; G.chosen = -1;
  el.hud.classList.add('hide'); el.card.classList.add('hide'); el.btns.classList.add('hide');
  el.toast.classList.remove('on'); el.centerMsg.className = '';
  el.speedlines.classList.remove('on');
  if (el.boostFx) el.boostFx.classList.remove('on');
  el.result.classList.add('hide');
  el.title.classList.remove('hide');
  setZone(1);                 // 노을 바다 구간을 로비의 하늘·조명 상태로
  setWeather(1);
  G.phaseTarget = 1; G.phaseVal = 1;
  G.speed = 0;
  setWorldVisible(false);     // 주행 월드 숨김
  SHOW.group.visible = true;
  showFloorMat.envMap = STUDIO_ENV;
  carAssets.setEnv(STUDIO_ENV);
  CAR_MATS.forEach((m) => { m.envMap = STUDIO_ENV; m.needsUpdate = true; });
  bandMeshes.forEach((b) => { b.visible = false; });   // 로비는 전용 스카이라인 판을 쓴다
  sunSprite.visible = false;
  car.group.position.set(0, 0, 0);
  car.group.rotation.set(0, SHOW.angle, 0);
  layoutShowroom();
}

function leaveShowroom() {
  SHOW.group.visible = false;
  SHOW.drag = null;
  bandMeshes.forEach((b) => { b.visible = true; });
  sunSprite.visible = true;
  if (ASSETS.env[envIx]) {
    carAssets.setEnv(ASSETS.env[envIx]);
    CAR_MATS.forEach((m) => { m.envMap = ASSETS.env[envIx]; m.needsUpdate = true; });
  }
  setWorldVisible(true);
  renderer.toneMappingExposure = cur.exposure;
  sunLight.intensity = cur.dirI;
  hemi.intensity = cur.hemiI;
}

/* 쇼룸 카메라 — 무대 위 차량이 자동으로 천천히 360° 회전 */
function showroomCamera(dt) {
  SHOW.t += dt;
  if (!SHOW.drag) {
    if (SHOW.hold > 0) {
      SHOW.hold = Math.max(0, SHOW.hold - dt);
      SHOW.angle += SHOW.vel * dt;
      SHOW.vel *= Math.exp(-dt * 1.7);
    } else {
      SHOW.vel += (0.34 - SHOW.vel) * (1 - Math.exp(-dt * 1.4));
      SHOW.angle += SHOW.vel * dt;
    }
  }
  car.group.rotation.set(0, SHOW.angle, 0);
  const sway = Math.sin(SHOW.t * 0.35) * 0.08;
  // 노을 빛에 차체가 하얗게 날아가지 않게 로비에서만 노출·직사광을 낮춘다
  if (G.mode === 'title') {
    renderer.toneMappingExposure = cur.exposure * 0.66;
    sunLight.intensity = cur.dirI * 0.16;
    hemi.intensity = cur.hemiI * 0.42;
    ambientBias();
    // 로비 하늘 — 사진 상단(짙은 보라)과 이어지도록 그라데이션을 맞춘다
    skyMat.uniforms.uTop.value.setHex(0x2b1b44);
    skyMat.uniforms.uBot.value.setHex(0xff8c48);
    skyMat.uniforms.uGlow.value.setHex(0xffc283);
    skyMat.uniforms.uGlowAmt.value = 0.40;
    scene.fog.color.setHex(0x2a1626);
    headLight.intensity = 0;          // 로비에서는 헤드라이트 빛웅덩이를 끈다
    if (el.speedlines) el.speedlines.classList.remove('on');
  }
  const k = 1 - Math.exp(-dt * 4);
  camera.position.x = lerp(camera.position.x, sway, k);
  camera.position.y = lerp(camera.position.y, SHOW.camY, k);
  camera.position.z = lerp(camera.position.z, SHOW.dist, k);
  camTarget.set(0, SHOW.lookY, 0);
  camera.lookAt(camTarget);
  if (Math.abs(camera.fov - SHOW.fov) > 0.1) {
    camera.fov = lerp(camera.fov, SHOW.fov, k);
    camera.updateProjectionMatrix();
  }
  // 바닥·링은 카메라를 따라가지 않고 제자리 (무대 회전은 차만)
  car.group.position.x = 0;
  car.group.position.z = 0;
}

/* 로비 전용 조명 미세 조정 — 노을 파노라마와 스튜디오 광을 섞는다 */
function ambientBias() {
  showKey.intensity = 175 + Math.sin(SHOW.t * 0.7) * 5;
  showFill.intensity = 0.85;
  showRim.intensity = 1.7;
  showBounce.intensity = 12;
}

/* 차량 선택 칩 썸네일 — 현재 쇼룸 장면에서 차 1대씩 작게 렌더해 캡처 */
const THUMB = { roadster: null, bugatti: null, ghost: null, roma: null, aventador: null };
const thumbQueue = Object.keys(CARS).slice();
const thumbCam = new THREE.PerspectiveCamera(26, 1.6, 0.1, 400);
const thumbCanvas = cv(320, 200);
function captureThumb(kind) {
  const m = carModels[kind];
  if (!m || !m.ready || !m.wheels.length) return false;
  const prevPos = m.group.position.clone();
  const prevRot = m.group.rotation.clone();
  Object.keys(carModels).forEach((k) => { carModels[k].group.visible = (k === kind); });
  m.group.position.set(0, 0, 0);
  m.group.rotation.set(0, Math.PI - 0.62, 0);
  m.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m.group);
  const size = box.getSize(new THREE.Vector3());
  const halfW = Math.max(size.x * 0.5, size.z * 0.5 * 0.75);
  const d = Math.max(5.4, halfW / Math.tan((26 * Math.PI / 180) / 2) / 1.6 * 0.95 + size.y * 0.3);
  thumbCam.position.set(0, box.min.y + size.y * 0.62 + d * 0.1, d);
  thumbCam.lookAt(0, box.min.y + size.y * 0.4, 0);
  thumbCam.updateProjectionMatrix();
  sky.position.copy(thumbCam.position);
  renderer.render(scene, thumbCam);
  thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 320, 200);
  THUMB[kind] = thumbCanvas.toDataURL('image/png');
  Object.keys(carModels).forEach((k) => { carModels[k].group.visible = (k === carKind); });
  m.group.position.copy(prevPos);
  m.group.rotation.copy(prevRot);
  return true;
}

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

/* ---------------- 날씨 · 시간대 연출 ----------------
   센트럴파크 맑은 낮 → 인천대교 노을 먼지 → 송도 학원가 야간 빚김(빛방울·젖은 노면) */
const WX = { mode: 'clear', rain: 0, target: 0, t: 0 };

/* 빛방울 — 화면을 스치고 내리는 3D 선분 */
const RAIN_N = 560;
const rainPos = new Float32Array(RAIN_N * 6);
const rainSeed = new Float32Array(RAIN_N * 4);   // x, y, z, 낙하속도
for (let i = 0; i < RAIN_N; i++) {
  rainSeed[i * 4] = rand(-20, 20);
  rainSeed[i * 4 + 1] = rand(0, 18);
  rainSeed[i * 4 + 2] = rand(-58, 10);
  rainSeed[i * 4 + 3] = rand(17, 27);
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0xd6ecff, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
});
const rain = new THREE.LineSegments(rainGeo, rainMat);
rain.frustumCulled = false;
rain.renderOrder = 4;
rain.visible = false;
scene.add(rain);

/* 공중 먼지·꽃가루 — 맑은 낮에는 가볍게, 노을에는 따뜻하게 */
const MOTE_N = 150;
const motePos = new Float32Array(MOTE_N * 3);
const moteSeed = new Float32Array(MOTE_N * 3);
for (let i = 0; i < MOTE_N; i++) {
  moteSeed[i * 3] = rand(-14, 14);
  moteSeed[i * 3 + 1] = rand(0.3, 6.5);
  moteSeed[i * 3 + 2] = rand(-52, 12);
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const moteMat = new THREE.PointsMaterial({
  map: DOT_TEX, size: 0.16, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  color: 0xfff2cf,
});
const motes = new THREE.Points(moteGeo, moteMat);
motes.frustumCulled = false;
scene.add(motes);

function setWeather(i) {
  WX.mode = i === 2 ? 'rain' : i === 1 ? 'dusk' : 'clear';
  WX.target = i === 2 ? 1 : 0;
  moteMat.color.setHex(i === 1 ? 0xffc38a : 0xfff2cf);
  moteMat.size = i === 1 ? 0.22 : 0.16;
}

function updateWeather(dt, speed) {
  WX.t += dt;
  WX.rain += (WX.target - WX.rain) * Math.min(1, dt * 1.1);
  const r = WX.rain;
  rain.visible = r > 0.02;
  rainMat.opacity = r * 0.55;
  if (r > 0.02) {
    const cx = camera.position.x;
    for (let i = 0; i < RAIN_N; i++) {
      let y = rainSeed[i * 4 + 1] - rainSeed[i * 4 + 3] * dt * r;
      let z = rainSeed[i * 4 + 2] + speed * dt * 0.55;
      if (y < -0.2) { y += 18; rainSeed[i * 4] = rand(-20, 20); }
      if (z > 12) z -= 70;
      rainSeed[i * 4 + 1] = y;
      rainSeed[i * 4 + 2] = z;
      const x = rainSeed[i * 4] + cx;
      const len = 0.85 + (i % 7) * 0.09;
      rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z;
      rainPos[i * 6 + 3] = x + 0.05; rainPos[i * 6 + 4] = y + len; rainPos[i * 6 + 5] = z + 0.16;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  // 젖은 노면 — 가로등 빛무리가 길게 번지고, 공기가 물먹은 느낌
  lampPoolMat.opacity = lampPoolMat.opacity * (1 + r * 0.85);
  scene.fog.near *= 1 - r * 0.18;
  scene.fog.far *= 1 - r * 0.22;

  const moteAmt = WX.mode === 'rain' ? 0.10 : WX.mode === 'dusk' ? 0.5 : 0.34;
  moteMat.opacity = moteAmt * (1 - r * 0.7);
  if (moteMat.opacity > 0.01) {
    for (let i = 0; i < MOTE_N; i++) {
      const x0 = moteSeed[i * 3];
      let y = moteSeed[i * 3 + 1] + Math.sin(WX.t * 0.7 + i) * 0.14;
      let z = moteSeed[i * 3 + 2] + speed * dt * 0.75;
      if (z > 12) z -= 64;
      moteSeed[i * 3 + 1] = Math.max(0.3, Math.min(6.6, y));
      moteSeed[i * 3 + 2] = z;
      motePos[i * 3] = x0 + camera.position.x * 0.6;
      motePos[i * 3 + 1] = y;
      motePos[i * 3 + 2] = z;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }
}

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
    new THREE.PlaneGeometry(2.7, 1.35),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide })
  );
  panel.position.y = 2.28;
  group.add(panel);

  const frameMat = new THREE.MeshBasicMaterial({ color: 0x37e2ff, toneMapped: false, fog: false });
  [-1.41, 1.41].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.05, 0.1), frameMat);
    post.position.set(x, 1.52, 0);
    group.add(post);
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.11, 0.11), frameMat);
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
  curtainMats.forEach((m) => {
    m.emissiveIntensity = 0.05 + cur.window * 1.20;
    m.envMapIntensity = 0.45 + (1 - cur.window) * 0.85;
  });
  towerPodiumMat.emissiveIntensity = 0.05 + cur.window * 1.05;
  towerTrimMat.color.copy(cur.bldColor).multiplyScalar(0.72);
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
  centerMsg: $('centerMsg'), flash: $('flash'), speedlines: $('speedlines'), boostFx: $('boostFx'),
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
  el.phaseIcon.textContent = G.phaseTarget === 2 ? '🌧️' : p.icon;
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
    const locked = isLocked(k);
    b.className = 'carChip' + (k === carKind ? ' sel' : '') + (locked ? ' locked' : '');
    b.dataset.car = k;
    const style = THUMB[k]
      ? `background-image:url(${THUMB[k]})`
      : `background:linear-gradient(180deg, ${c.chip}, rgba(8,14,26,.9))`;
    b.innerHTML = `<span class="thumb" style="${style}"></span>
      <span class="nm">${c.short || c.label}</span>
      ${locked ? `<span class="lock">🔒 ${c.cost} C</span>` : ''}`;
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
  document.querySelectorAll('.carChip').forEach((b) => {
    b.classList.toggle('sel', b.dataset.car === carKind);
  });
  const grade = GRADES.find((g) => g.id === G.gradeId);
  const stage = grade && G.stageNo ? grade.stages[G.stageNo - 1] : null;
  $('gradeHint').textContent = grade ? `${grade.label} · ${grade.desc}` : '학년을 고르세요';
  $('stageHint').textContent = stage ? `${stage.no}. ${stage.title}` : (grade ? '스테이지를 고르세요' : '학년을 먼저 고르세요');
  {
    const c = CARS[carKind];
    const cLocked = isLocked(carKind) && !!c.cost;
    const bEl = $('carBrand'), mEl = $('carModel'), hEl = $('carHint');
    if (bEl) bEl.textContent = c.brand || '';
    if (mEl) mEl.textContent = cLocked ? 'LOCKED' : (c.name || c.short || '');
    if (hEl) hEl.textContent = cLocked ? `🔒 ${c.cost} C 해금하면 열립니다` : c.tag;
  }
  // 로비 하단 주 버튼 — 잠긴 차량이면 해금, 아니면 레이스 준비
  const cta = $('lobbyCta');
  const locked = isLocked(carKind);
  if (locked && CARS[carKind].cost) {
    const cost = CARS[carKind].cost;
    cta.classList.add('unlock');
    cta.textContent = WAL.coins >= cost ? `🔓 ${cost} C · 아벤타도르 해금` : `🔒 아벤타도르 · ${WAL.coins} / ${cost} C`;
  } else {
    cta.classList.remove('unlock');
    cta.textContent = '레이스 준비';
  }
  // 레이스 준비 모달의 시작 버튼 + 선택 차량 표시
  const btn = $('startBtn');
  if (grade && stage) {
    btn.disabled = false;
    btn.textContent = `${grade.label} · STAGE ${stage.no} 시작`;
  } else {
    btn.disabled = true;
    btn.textContent = grade ? '스테이지를 고르세요' : '학년과 스테이지를 고르세요';
  }
  const rcName = $('raceCarName');
  if (rcName) rcName.textContent = CARS[carKind].label;
  const rcTag = $('raceCarTag');
  if (rcTag) rcTag.textContent = locked ? `🔒 ${CARS[carKind].cost} C · 해금 필요` : CARS[carKind].tag;
  const rcThumb = $('raceCarThumb');
  if (rcThumb) {
    if (THUMB[carKind]) { rcThumb.style.backgroundImage = `url(${THUMB[carKind]})`; rcThumb.style.backgroundColor = 'transparent'; }
    else { rcThumb.style.backgroundImage = ''; rcThumb.style.backgroundColor = CARS[carKind].chip; }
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
  applyPaint(kind);
  buildCarGrid();
  refreshSelectionUI();
  savePick();
}

/* ============================================================
   ⭐ 지갑 · 정비소 · Songdo FM
   · 코인은 주행/정비 정답으로만 적립(현금 주행 0) · 로컬 저장
   · 정비 부품 8종 · 각 5단계 · 효과는 주행에 실제 적용
   ============================================================ */
const WAL_KEY = 'dialego_drive_wallet_v1';
const WAL = {
  coins: 0,
  unlock: {},
  parts: { engine: 0, turbo: 0, brake: 0, tire: 0, wheel: 0, susp: 0, paint: 0, aero: 0 },
  paint: {},
};
const PARTS = [
  { key: 'engine', icon: '⚙️', name: '엔진', max: 5, desc: (l) => `주행 속도 +${l * 3}% · 정답 코인 +${l}` },
  { key: 'turbo', icon: '🌀', name: '터보', max: 5, desc: (l) => `부스트 지속 +${l * 8}%` },
  { key: 'brake', icon: '🛑', name: '브레이크', max: 5, desc: (l) => `풀이 시간 +${(l * 0.15).toFixed(2)}초` },
  { key: 'tire', icon: '🛞', name: '타이어', max: 5, desc: (l) => `차선 반응 +${l * 8}%` },
  { key: 'wheel', icon: '⚪', name: '휠', max: 5, desc: (l) => `완주 코인 +${l * 2}` },
  { key: 'susp', icon: '🔩', name: '서스펜션', max: 5, desc: (l) => `흔들림 -${l * 20}%` },
  { key: 'paint', icon: '🎨', name: '도색', max: 5, desc: (l) => l ? `도색 ${l}종 해금` : '새 도색 해금' },
  { key: 'aero', icon: '🪽', name: '에어로', max: 5, desc: (l) => `콤보 코인 +${l} · 부스트 +${l * 6}%` },
];
const PAINTS = [
  { name: '아란치오', hex: '#eb8b12' },
  { name: '베르데', hex: '#1c9a58' },
  { name: '나이트', hex: '#171b22' },
  { name: '비앙코', hex: '#eef3fa' },
  { name: '미드나이트', hex: '#22375f' },
  { name: '로쏘', hex: '#b3122a' },
];

function readWallet() {
  try {
    const w = JSON.parse(localStorage.getItem(WAL_KEY) || '{}') || {};
    WAL.coins = Math.max(0, parseInt(w.coins || '0', 10) || 0);
    WAL.unlock = w.unlock || {};
    WAL.parts = Object.assign({ engine: 0, turbo: 0, brake: 0, tire: 0, wheel: 0, susp: 0, paint: 0, aero: 0 }, w.parts || {});
    WAL.paint = w.paint || {};
  } catch (e) { /* 기본값 */ }
}
function saveWallet() {
  try { localStorage.setItem(WAL_KEY, JSON.stringify(WAL)); } catch (e) {}
}
function isLocked(kind) {
  const c = CARS[kind];
  if (!c || !c.cost) return false;
  return !WAL.unlock[kind];
}
function lv(k) { return WAL.parts[k] || 0; }

function updateCoinUI() {
  const txt = `${fmt(WAL.coins)} C`;
  ['coinTop', 'coinHud', 'coinGarage', 'coinFm', 'coinRace'].forEach((id) => {
    const n = $(id);
    if (n) n.textContent = txt;
  });
}
function addCoins(n) {
  if (!n) return;
  WAL.coins = Math.max(0, WAL.coins + n);
  saveWallet();
  updateCoinUI();
}
function applyPaint(kind) {
  const hex = WAL.paint[kind];
  const body = carModels[kind] && carModels[kind].body;
  if (!hex || !body) return;
  body.color.set(hex);
}

/* ---- 정비소 모달 ---- */
const GQ = { grade: 'h3', part: 'engine', q: null, picked: -1, solved: false };
const gqEl = {
  modal: $('garageModal'), parts: $('partGrid'), grades: $('gradeRow'),
  topic: null, text: $('gqText'), btns: $('gqBtns'), res: $('gqResult'), next: $('gqNext'),
  selName: $('gqPartName'), paints: $('paintRow'),
};

function partCardHTML(p) {
  const l = lv(p.key);
  const pct = (l / p.max) * 100;
  return `<button class="partCard${p.key === GQ.part ? ' sel' : ''}" data-part="${p.key}">
    <span class="pTop"><span class="pIcon">${p.icon}</span><span class="pName">${p.name}</span><span class="pLv">×${l}</span></span>
    <span class="pDesc">${p.desc(l)}</span>
    <span class="pBar"><i style="width:${pct}%"></i></span>
  </button>`;
}
function buildPartGrid() {
  gqEl.parts.innerHTML = PARTS.map(partCardHTML).join('');
  gqEl.parts.querySelectorAll('.partCard').forEach((b) => {
    b.addEventListener('click', () => {
      GQ.part = b.dataset.part;
      Sfx.tap();
      buildPartGrid();
      updateGarageSel();
    });
  });
  updateGarageSel();
}
function updateGarageSel() {
  const p = PARTS.find((x) => x.key === GQ.part) || PARTS[0];
  if (gqEl.selName) gqEl.selName.textContent = `${p.icon} ${p.name}`;
  if (gqEl.paints) {
    const n = lv('paint');
    gqEl.paints.classList.toggle('hide', n === 0);
    gqEl.paints.innerHTML = PAINTS.slice(0, n).map((c) => {
      const on = (WAL.paint[carKind] || '') === c.hex ? ' sel' : '';
      return `<button class="swatch${on}" data-hex="${c.hex}" title="${c.name}" style="background:${c.hex}"></button>`;
    }).join('');
    gqEl.paints.querySelectorAll('.swatch').forEach((b) => {
      b.addEventListener('click', () => {
        WAL.paint[carKind] = b.dataset.hex;
        saveWallet(); applyPaint(carKind); Sfx.tap();
        updateGarageSel();
      });
    });
  }
}
function buildGarageGrades() {
  gqEl.grades.innerHTML = GRADES.map((g) =>
    `<button class="gChip${g.id === GQ.grade ? ' sel' : ''}" data-g="${g.id}">${g.label}</button>`).join('');
  gqEl.grades.querySelectorAll('.gChip').forEach((b) => {
    b.addEventListener('click', () => {
      GQ.grade = b.dataset.g; Sfx.tap(); buildGarageGrades(); garageNewQuestion();
    });
  });
}
function garageNewQuestion() {
  const banks = BANKS[GQ.grade] || [];
  const bank = banks[(Math.random() * banks.length) | 0] || [];
  const q = bank[(Math.random() * bank.length) | 0];
  if (!q) return;
  GQ.q = q;
  GQ.picked = -1;
  GQ.solved = false;
  const order = shuffle([0, 1, 2]);
  const texts = order.map((i) => q.choices[i]);
  gqEl.text.innerHTML = mathHTML(q.prompt);
  gqEl.btns.innerHTML = texts.map((t, i) =>
    `<button class="gChoice" data-i="${i}"><span class="v" data-t="${i}">${mathHTML(t)}</span></button>`).join('');
  gqEl.btns.querySelectorAll('.gChoice').forEach((b) => {
    b.addEventListener('click', () => garageAnswer(Number(b.dataset.i)));
  });
  gqEl.res.className = 'gqRes hide';
  gqEl.res.innerHTML = '';
  gqEl.next.classList.add('hide');
  gqEl.btns.classList.remove('hide');
  GQ.order = order;
}
function garageAnswer(i) {
  if (!GQ.q || GQ.solved) return;
  GQ.solved = true;
  GQ.picked = i;
  const q = GQ.q;
  const right = GQ.order.indexOf(q.choices.indexOf(q.answer));
  const ok = i === right;
  gqEl.btns.querySelectorAll('.gChoice').forEach((b, k) => {
    b.disabled = true;
    if (k === right) b.classList.add('ok');
    else if (k === i) b.classList.add('bad');
  });
  const p = PARTS.find((x) => x.key === GQ.part) || PARTS[0];
  if (ok) {
    Sfx.correct();
    const before = lv(GQ.part);
    if (before < p.max) WAL.parts[GQ.part] = before + 1;
    addCoins(10);
    const up = lv(GQ.part) > before;
    gqEl.res.className = 'gqRes ok';
    gqEl.res.innerHTML = `<b>정비 성공!</b> ${p.icon} ${p.name} ${up ? `×${lv(GQ.part)} 로 강화` : '최대 단계'} · <span class="coinTag">+10 C</span>`;
    Sfx.boost();
    buildPartGrid();
    updateGarageSel();
    if (GQ.part === 'paint') applyPaint(carKind);
  } else {
    Sfx.wrong();
    gqEl.res.className = 'gqRes bad';
    gqEl.res.innerHTML = `<b>아쉬워요.</b> 정답 <i>${mathHTML(q.answer)}</i> — ${mathHTML(q.solution || '')}`;
  }
  gqEl.next.classList.remove('hide');
}
function openGarage() {
  Sfx.init(); Sfx.resume(); Sfx.tap();
  gqEl.modal.classList.remove('hide');
  buildPartGrid();
  buildGarageGrades();
  garageNewQuestion();
  updateCoinUI();
}
function closeGarage() { gqEl.modal.classList.add('hide'); }

/* ---- Songdo FM ---- */
const radio = new Radio(() => { Sfx.init(); Sfx.resume(); return Sfx.ctx; });
const fmEl = { modal: $('fmModal'), tracks: $('fmTracks'), auto: $('fmAuto'), off: $('fmOff'), now: $('fmNow') };
function buildFMTracks() {
  fmEl.tracks.innerHTML = FM_TRACKS.map((t, i) =>
    `<button class="fmTrack${(radio.mode !== 'off' && radio.track === i) ? ' sel' : ''}" data-i="${i}">
      <span class="no">${String(i + 1).padStart(2, '0')}</span><span class="nm">${t.name}</span>
    </button>`).join('');
  fmEl.tracks.querySelectorAll('.fmTrack').forEach((b) => {
    b.addEventListener('click', () => {
      radio.select(Number(b.dataset.i));
      Sfx.init(); Sfx.resume(); Sfx.tap();
      buildFMTracks();
      updateFMUI();
    });
  });
  fmEl.auto.classList.toggle('sel', radio.mode === 'auto');
  fmEl.off.classList.toggle('sel', radio.mode === 'off');
}
function updateFMUI() {
  if (!fmEl.now) return;
  fmEl.now.textContent = radio.mode === 'off' ? '음악 꺼짐' : `${String(radio.track + 1).padStart(2, '0')} · ${FM_TRACKS[radio.track].name}`;
  const hud = $('hudFm');
  if (hud) hud.classList.toggle('playing', radio.mode !== 'off');
}
function openFM() {
  Sfx.init(); Sfx.resume(); Sfx.tap();
  if (radio.mode !== 'off') radio.play();
  fmEl.modal.classList.remove('hide');
  buildFMTracks();
  updateFMUI();
  updateCoinUI();
}
function closeFM() { fmEl.modal.classList.add('hide'); }

function onStartClick() {
  Sfx.init(); Sfx.resume();
  const c = CARS[carKind];
  if (isLocked(carKind)) {
    if (WAL.coins >= c.cost) {
      WAL.coins -= c.cost;
      WAL.unlock[carKind] = 1;
      saveWallet();
      updateCoinUI();
      buildCarGrid();
      refreshSelectionUI();
      showCenter('해금!', `${c.label} · ${c.cost} C`, 'ok');
      Sfx.correct();
      Sfx.boost();
    } else {
      showCenter('코인 부족', `정답마다 코인을 모아요 · ${WAL.coins} / ${c.cost} C`, 'bad');
      Sfx.wrong();
    }
    return;
  }
  openRacePrep();
}

/* 레이스 준비 모달 — 학년 · 스테이지 선택 후 출발 */
function openRacePrep() {
  Sfx.init(); Sfx.resume(); Sfx.tap();
  buildStageGrid();
  refreshSelectionUI();
  updateCoinUI();
  $('raceModal').classList.remove('hide');
}
function closeRacePrep() { $('raceModal').classList.add('hide'); }
function onRaceStartClick() {
  if (!G.gradeId || !G.stageNo || !G.bank) return;
  Sfx.init(); Sfx.resume(); Sfx.tap();
  closeRacePrep();
  startRun();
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
    setWeather(z);
    radio.setZone(z);
    updateFMUI();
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
    const comboStop = G.combo >= 5;                       // 5연속 정답 → 터보 스테이지
    const earn = 5 + lv('engine') + (G.combo >= 3 ? lv('aero') : 0);
    addCoins(earn);
    const power = 1 + 0.12 * lv('aero');
    G.boost = (comboStop ? 1.65 : 1) * power;
    if (comboStop) { G.boostPulse = 2.4; G.shake = 0.12; }
    showCenter(comboStop ? 'BOOST!' : '정답!',
      comboStop ? `${G.combo} COMBO · +${earn} C` : (G.combo >= 2 ? `${G.combo} COMBO · +${earn} C` : `+${earn} C`), 'ok');
    flash('ok');
    G.shake = Math.max(G.shake, 0.05);
    Sfx.correct();
    Sfx.boost();
    for (let i = 0; i < 40 + (comboStop ? 26 : 0); i++) {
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
    boostPulse: 0,
  });
  car.group.position.set(0, 0, 0);
  car.group.rotation.set(0, 0, 0);
  zoneIndex = -1;
  setZone(0);
  leaveShowroom();          // 쇼룸 → 주행 월드로 복귀
  closeRacePrep();
  setWeather(0);
  radio.play();
  updateFMUI();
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

/* 완주 등급 — 정답수 + 완주 시간 기준 S/A/B/C/D */
function rankOf(correct, sec) {
  const acc = correct / PER_STAGE;
  const fast = sec <= PER_STAGE * 8.4;
  if (acc === 1) return fast ? 'S' : 'A';
  if (acc >= 0.8) return fast ? 'A' : 'B';
  if (acc >= 0.6) return 'B';
  if (acc >= 0.4) return 'C';
  return 'D';
}
const RANK_DESC = { S: '퍼펙트 주행', A: '클린 주행', B: '안정 주행', C: '완주', D: '재도전' };
const CERT_FILE = () => `dialego-drive-${G.gradeId || 'stage'}-${G.stageNo || 0}-${G.lastRank || 'A'}.png`;

function finishRun() {
  G.mode = 'over';
  gateRoot.visible = false;
  el.hud.classList.add('hide');
  el.card.classList.add('hide');
  el.btns.classList.add('hide');
  el.toast.classList.remove('on');
  el.centerMsg.className = '';
  G.boostPulse = 0;
  G.boost = 0;
  el.speedlines.classList.remove('on');
  if (el.boostFx) el.boostFx.classList.remove('on');

  const best = Math.max(readBest(), G.score);
  writeBest(best);
  const cleared = G.correct >= 4;
  if (cleared) markClear(G.gradeId, G.stageNo);
  const clearCoins = cleared ? 6 + lv('wheel') * 2 : 0;
  addCoins(clearCoins);

  $('resScore').textContent = fmt(G.score);
  $('resCorrect').textContent = String(G.correct);
  $('resCombo').textContent = String(G.maxCombo);
  $('resTime').textContent = `${Math.round(G.runTime)}초`;
  const grade = GRADES.find((g) => g.id === G.gradeId);
  const stage = grade ? grade.stages[G.stageNo - 1] : null;
  $('resHead').textContent = `${grade ? grade.label : ''} · STAGE ${G.stageNo || ''}${stage ? ' — ' + stage.title : ''}`;
  const rank = rankOf(G.correct, G.runTime);
  G.lastRank = rank;
  $('resRank').textContent = `${rank} 랭크 · ${rankDescSafe(rank)}${cleared ? '' : ' · 클리어까지 4문제'}`;
  $('resCoins').textContent = clearCoins ? `이번 주행 +${clearCoins} C` : '';
  $('nextBtn').classList.toggle('hide', !(G.stageNo < 10));

  // 완주 인증샷 카드 (학생 개인정보 없음)
  G.certData = {
    gradeLabel: grade ? grade.label : '', stageNo: G.stageNo || 1, stageTitle: stage ? stage.title : '',
    correct: G.correct, total: PER_STAGE, maxCombo: G.maxCombo, seconds: G.runTime,
    score: G.score, rank, coins: clearCoins,
  };
  drawCert($('certCanvas'), G.certData);
  const shareBtn = $('certShare');
  if (shareBtn) shareBtn.classList.remove('hide');
  el.result.classList.remove('hide');
}
function rankDescSafe(r) { return RANK_DESC[r] || '주행 기록'; }

function certBlob(cb) {
  const c = $('certCanvas');
  if (c.toBlob) c.toBlob(cb, 'image/png');
  else cb(null);
}
$('certSave').addEventListener('click', () => {
  certBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = CERT_FILE();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    Sfx.tap();
  });
});
$('certShare').addEventListener('click', () => {
  certBlob((blob) => {
    if (!blob) return;
    const file = new File([blob], CERT_FILE(), { type: 'image/png' });
    const data = {
      files: [file],
      title: 'DIALEGO 3D DRIVE 완주 인증샷',
      text: `${G.certData ? G.certData.gradeLabel : ''} STAGE ${G.stageNo || ''} · ${G.lastRank || ''} 랭크`,
    };
    if (navigator.canShare && navigator.canShare(data)) {
      navigator.share(data).catch(() => {});
    } else if (navigator.share) {
      navigator.share({ title: data.title, text: data.text }).catch(() => {});
    } else {
      // 공유 미지원 브라우저 — 저장으로 대체
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = CERT_FILE();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      $('resRank').textContent = '이 브라우저는 공유 미지원 · 이미지로 저장했어요';
    }
  });
});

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
/* 쇼룸 로비 — 드래그·터치로 차량을 직접 360° 회전 */
let showDragId = null;
canvas.addEventListener('pointerdown', (e) => {
  if (G.mode !== 'title' || !SHOW.group.visible) return;
  SHOW.drag = { lx: e.clientX, lt: performance.now() };
  SHOW.vel = 0; SHOW.hold = 0;
  showDragId = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
}, { passive: true });
window.addEventListener('pointermove', (e) => {
  if (!SHOW.drag || e.pointerId !== showDragId) return;
  const now = performance.now();
  const dx = e.clientX - SHOW.drag.lx;
  SHOW.drag.lx = e.clientX;
  const dtm = Math.max(4, now - SHOW.drag.lt) / 1000;
  SHOW.drag.lt = now;
  SHOW.angle += dx * 0.012;
  SHOW.vel = clamp(lerp(SHOW.vel, (dx * 0.012) / dtm, 0.55), -7, 7);
}, { passive: true });
function endShowDrag(e) {
  if (!SHOW.drag) return;
  if (e && e.pointerId !== showDragId) return;
  SHOW.drag = null;
  SHOW.hold = 2.0;
  try { if (e) canvas.releasePointerCapture(e.pointerId); } catch (_) {}
}
window.addEventListener('pointerup', endShowDrag, { passive: true });
window.addEventListener('pointercancel', endShowDrag, { passive: true });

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

$('startBtn').addEventListener('click', onRaceStartClick);
$('lobbyCta').addEventListener('click', onStartClick);
$('raceClose').addEventListener('click', () => { Sfx.tap(); closeRacePrep(); });
$('raceModal').addEventListener('click', (e) => { if (e.target === $('raceModal')) closeRacePrep(); });
$('retryBtn').addEventListener('click', startRun);
$('nextBtn').addEventListener('click', () => {
  if (G.stageNo < 10) {
    selectStage(G.stageNo + 1);
    startRun();
  }
});
$('homeBtn').addEventListener('click', () => {
  el.result.classList.add('hide');
  enterLobby();                 // 노을 360° 쇼룸 로비로 복귀
  buildStageGrid();
  buildCarGrid();
  refreshSelectionUI();
  updateCoinUI();
});
$('openGarage').addEventListener('click', openGarage);
$('openFm').addEventListener('click', openFM);
$('garageClose').addEventListener('click', () => { Sfx.tap(); closeGarage(); });
$('fmClose').addEventListener('click', () => { Sfx.tap(); closeFM(); });
$('hudFm').addEventListener('click', openFM);
$('fmAuto').addEventListener('click', () => {
  Sfx.init(); Sfx.resume(); Sfx.tap();
  radio.setMode('auto');
  buildFMTracks(); updateFMUI();
});
$('fmOff').addEventListener('click', () => {
  Sfx.tap();
  radio.setMode('off');
  buildFMTracks(); updateFMUI();
});
$('gqNext').addEventListener('click', () => { Sfx.tap(); garageNewQuestion(); });
$('mute').addEventListener('click', () => {
  Sfx.muted = !Sfx.muted;
  $('mute').textContent = Sfx.muted ? '🔇' : '🔊';
  radio.muted = Sfx.muted;
  radio.tick();
});

/* ---------------- resize ---------------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const r = el.card ? el.card.getBoundingClientRect() : null;
  if (r && r.height > 0) el.toast.style.bottom = `${Math.round(h - r.top + 10)}px`;
  if (G && G.mode === 'title') layoutShowroom();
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
  const k = 1 - Math.exp(-dt * (10 + 1.4 * lv('tire')));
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
  const pulse = G.boostPulse > 0 ? clamp(G.boostPulse / 2.4, 0, 1) : 0;
  boostFlameMat.opacity = clamp(G.boost * 1.35, 0, 1) * 0.95;
  const fs = (0.5 + G.boost * 0.62) * (1 + pulse * 0.35);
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

  const shake = G.shake * (1 - 0.2 * Math.min(5, lv('susp')));
  camera.position.x = lerp(camera.position.x, G.carX * 0.72 + rand(-shake, shake), 1 - Math.exp(-dt * 6));
  camera.position.y = lerp(camera.position.y, 5.1 + pulse * 0.55 + Math.sin(performance.now() * 0.004) * 0.03 + rand(-shake, shake), 1 - Math.exp(-dt * 5));
  camera.position.z = lerp(camera.position.z, 12.2 + pulse * 3.4, 1 - Math.exp(-dt * 5));
  camTarget.set(G.carX * 0.42, 1.25, -14 - pulse * 2.5);
  camera.lookAt(camTarget);
  const fov = 62 + G.boost * 9 + pulse * 6;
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
  updateWeather(dt, G.speed);
  radio.muted = Sfx.muted;
  radio.tick();
  ASSETS.fade = Math.min(1, ASSETS.fade + dt * 1.6);

  // 물결 \u00b7 가로등 빛무리 \u00b7 노면 스크롤
  waterPhase += dt;
  WATER_NORMAL.offset.set(waterPhase * 0.006, waterPhase * 0.021);
  lampPoolTex.offset.y = (lampPoolTex.offset.y - (G.speed * dt) / 30) % 1;

  const speedMul = 1 + 0.03 * lv('engine');
  const targetSpeed = (G.mode === 'run' ? (G.resolving ? 34 : 22) + G.boost * 26 - G.brake * 9 : G.mode === 'title' ? 0 : 18) * speedMul;
  G.speed = lerp(G.speed, targetSpeed, 1 - Math.exp(-dt * 3));
  G.boost = Math.max(0, G.boost - dt * (1.6 - 0.13 * Math.min(5, lv('turbo'))));
  if (G.boostPulse > 0) {
    G.boostPulse = Math.max(0, G.boostPulse - dt);
    G.boost = Math.max(G.boost, 1.25);
  }
  if (G.boostHold) G.boost = G.boostHold;
  el.speedlines.classList.toggle('on', G.boost > 0.35 || G.boostPulse > 0);
  if (el.boostFx) el.boostFx.classList.toggle('on', G.boostPulse > 0.05);

  updateGateState(dt);
  if (G.mode !== 'title') updateWorld(dt, G.speed);
  if (G.mode === 'run' || G.mode === 'over') {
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

  // 쇼룸 차량 칩 썸네일 — 로비 첫 진입 후 5프레임에 걸쳐 한 대씩 렌더·캡처 (화면에는 안 보임)
  if (SHOW.group.visible && !G.renderFrozen && thumbQueue.length && ASSETS.band[1]) {
    if (captureThumb(thumbQueue[0])) {
      thumbQueue.shift();
      buildCarGrid();
      refreshSelectionUI();
    }
  }

  fillLight.position.set(camera.position.x - 2, camera.position.y + 6, camera.position.z + 6);
  fillLight.target.position.set(car.group.position.x, 0.8, 0);
  fillLight.intensity = (0.62 + cur.head * 0.55) * (G.mode === 'title' ? 0.6 : 1);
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
  // 백그라운드·GPU 초기화 뒤 복구 — 텍스처·재질·환경반사를 다시 올린다
  const rlog = { ran: true, tex: 0, mats: 0, err: null };
  try {
    const seenT = new Set(), seenM = new Set();
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => {
        if (seenM.has(m)) return; seenM.add(m); rlog.mats++;
        Object.keys(m).forEach((k) => {
          const v = m[k];
          if (v && v.isTexture && !seenT.has(v)) { seenT.add(v); rlog.tex++; v.needsUpdate = true; }
        });
        m.needsUpdate = true;
      });
    });
    // 캔버스 텍스처 원본이 비었을 수 있어 쇼룸 무대 텍스처는 다시 그린다
    drawShowRing(showRingCanvas); showRingTex.needsUpdate = true;
    ASSETS.band.forEach((t, i) => { if (t) makeEnv(i, t); });
    envIx = -1;
    updateEnv(G.phaseVal);
  } catch (e) { rlog.err = String(e); }
  window.__restoreLog = rlog;
}, false);

/* ---------------- 사진 에셋 · GLB 로드 ----------------
   모두 저장소 내부 파일이라 런타임 외부 요청은 0건입니다. */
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
  curtainMats.forEach((m) => { m.envMap = e; m.needsUpdate = true; });
  towerPodiumMat.envMap = e; towerPodiumMat.needsUpdate = true;
  towerTrimMat.envMap = e; towerTrimMat.needsUpdate = true;
  CAR_MATS.forEach((m) => {
    if (m.envMapIntensity == null || m.envMapIntensity > 0) { m.envMap = e; m.needsUpdate = true; }
  });
  neonFacadeMat.envMap = e; neonFacadeMat.envMapIntensity = 0.4; neonFacadeMat.needsUpdate = true;
  if (typeof carAssets !== 'undefined' && carAssets) carAssets.setEnv(e);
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
      t.userData = { horizon: BAND_HORIZON[k] == null ? 0.47 : BAND_HORIZON[k] };
      ASSETS.band[i] = trimBandTexture(t);
      makeEnv(i, t);
      updateEnv(G.phaseVal);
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
readWallet();
const saved = readPick();
if (saved && CARS[saved.carKind] && !isLocked(saved.carKind)) {
  selectCar(saved.carKind);
  applyPaint(saved.carKind);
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
updateCoinUI();
updateFMUI();
applyPhase(1);
setPhaseUI();
enterLobby();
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
    /* 검수용: 현재 차량 뒤태를 -z 방향에서 레이캐스트해 표면 z를 읽는다 */
    probeRear(y = 0.5, x = 0) {
      const rc = new THREE.Raycaster(new THREE.Vector3(x, y, 8), new THREE.Vector3(0, 0, -1)); rc.camera = camera;
      const hits = rc.intersectObject(car.group, true)
        .filter((h) => h.object.isMesh && (h.object.parent.name !== 'emblem'))
        .slice(0, 4)
        .map((h) => ({
          z: +h.point.z.toFixed(3),
          mat: h.object.material.type + '/' + (h.object.material.color ? h.object.material.color.getHexString() : '-'),
        }));
      return hits;
    },
    /* 검수용: 현재 차량 엠블럼의 화면 좌표(px)와 월드 폭 */
    emblemScreen() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      const v = new THREE.Vector3();
      const out = [];
      car.group.traverse((o) => {
        if (o.isMesh && o.parent && o.parent.name === 'emblem') {
          o.getWorldPosition(v);
          const wp = v.clone();
          v.project(camera);
          out.push({
            px: Math.round((v.x * 0.5 + 0.5) * cw),
            py: Math.round((0.5 - v.y * 0.5) * ch),
            w: +o.geometry.parameters.width.toFixed(3),
            wp: [+wp.x.toFixed(2), +wp.y.toFixed(2), +wp.z.toFixed(2)],
          });
        }
      });
      return { cw, ch, pts: out };
    },
    carGroup() { return car.group; },
    scene() { return scene; },
    hide(name, v) { const o = scene.getObjectByName(name); if (o) o.visible = v; return !!o; },
    texSrc(name) { const o = scene.getObjectByName(name); return o && o.material && o.material.map && o.material.map.image ? [o.material.map.image.width, o.material.map.image.src] : null; },
    /* 검수용: 현재 차량의 엠블럼 메시 목록 */
    emblemInfo() {
      const out = [];
      car.group.traverse((o) => {
        if (o.isMesh && o.parent && o.parent.name === 'emblem') {
          const p = new THREE.Vector3();
          o.getWorldPosition(p);
          out.push({
            pos: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)],
            w: +o.geometry.parameters.width.toFixed(3),
            h: +o.geometry.parameters.height.toFixed(3),
            map: !!(o.material.map),
            mapSize: o.material.map ? [o.material.map.image.width, o.material.map.image.height] : null,
            visible: o.visible && o.parent.visible && o.parent.parent.visible,
            rot: [+o.rotation.x.toFixed(2), +o.rotation.y.toFixed(2)],
          });
        }
      });
      return out;
    },
    /* 검수용: 엠블럼 텍스처 원본(PNG dataURL) */
    emblems() {
      const e = emblemTextures();
      const out = {};
      Object.keys(e).forEach((k) => { out[k] = e[k].image.toDataURL('image/png'); });
      return out;
    },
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
    shot(kind, deg, dist, height, fov) {
      if (kind) selectCar(kind);
      G.camLock = true;
      car.group.rotation.y = 0;
      car.group.rotation.z = 0;
      car.group.position.x = 0;
      const a = (deg || 0) * Math.PI / 180;
      const r = dist || 13;
      camera.position.set(Math.sin(a) * r, height == null ? 2.6 : height, Math.cos(a) * r);
      camera.fov = fov || 34;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0.72, 0);
      el.title.classList.add('hide');
    },
    cam(px, py, pz, tx, ty, tz, fov) {
      G.camLock = true;
      camera.position.set(px, py, pz);
      camera.fov = fov || 45;
      camera.updateProjectionMatrix();
      camera.lookAt(tx, ty, tz);
      el.title.classList.add('hide');
    },
    unlock() { G.camLock = false; el.title.classList.remove('hide'); },
    /* 검수용: 차량만 남기고 배경 월드 숨기기 */
    hideWorld(v) {
      ZONES.forEach((z) => z.setVisible(!v));
      commonScrollers.forEach((s) => { s.obj.visible = !v; });
      lampGroup.visible = !v; gantryGroup.visible = !v;
      PROP_SETS.forEach((st) => { st.mesh.visible = !v; });
      lake.visible = !v; sea.visible = !v; ground.visible = !v;
      return !!v;
    },
    jumpZone(i) {
      G.phaseTarget = i;
      G.phaseVal = i;
      setZone(i);
      setPhaseUI();
    },
    boostHold(v) { G.boostHold = v || 0; G.boost = v || 0; },
    /* —— 확장: 지갑·정비소·FM·인증샷 검수용 —— */
    wallet() { return JSON.parse(JSON.stringify(WAL)); },
    coins(n) { WAL.coins = Math.max(0, n | 0); saveWallet(); updateCoinUI(); refreshSelectionUI(); return WAL.coins; },
    unlockAll() { Object.keys(CARS).forEach((k) => { WAL.unlock[k] = 1; }); saveWallet(); buildCarGrid(); refreshSelectionUI(); },
    parts(o) { Object.assign(WAL.parts, o || {}); saveWallet(); return WAL.parts; },
    partLv: lv,
    openGarage, closeGarage, openFM, closeFM,
    garageTo(part, grade) { if (part) GQ.part = part; if (grade) GQ.grade = grade; buildPartGrid(); buildGarageGrades(); garageNewQuestion(); },
    garageAnswer,
    garageRight() { return GQ.q ? GQ.order.indexOf(GQ.q.choices.indexOf(GQ.q.answer)) : -1; },
    startClick: onStartClick,
    openRace: openRacePrep,
    closeRace: closeRacePrep,
    startRace: onRaceStartClick,
    lobby: enterLobby,
    showState() {
      return {
        mode: G.mode, angle: +SHOW.angle.toFixed(3), vel: +SHOW.vel.toFixed(3), dist: +SHOW.dist.toFixed(2),
        camY: +SHOW.camY.toFixed(2), fov: +SHOW.fov.toFixed(1), lookY: +SHOW.lookY.toFixed(2),
        visible: SHOW.group.visible, cam: camera.position.toArray().map((v) => +v.toFixed(2)),
        thumbs: Object.keys(THUMB).filter((k) => THUMB[k]), roadVisible: road.visible, zone: zoneIndex,
      };
    },
    showAngle(a) { SHOW.angle = a; SHOW.vel = 0; SHOW.hold = 99999; return SHOW.angle; },
    showMembers() {
      const d = { grp: SHOW.group.visible, floor: showFloor.visible, pad: showPad.visible, floorRo: showFloor.renderOrder, padRo: showPad.renderOrder, exp: +renderer.toneMappingExposure.toFixed(2), fog: [scene.fog.near, scene.fog.far], kids: SHOW.group.children.map((c) => c.type + ':' + (c.visible ? 1 : 0)) };
      try { const i = renderer.info.render; d.calls = i.calls; d.tris = i.triangles; d.ctxLost = renderer.getContext().isContextLost(); } catch (e) {}
      return d;
    },
    proj(x, y, z) {
      camera.updateMatrixWorld();
      const v = new THREE.Vector3(x, y, z).project(camera);
      return [Math.round((v.x * 0.5 + 0.5) * window.innerWidth), Math.round((0.5 - v.y * 0.5) * window.innerHeight)];
    },
    showBand() {
      const m = bandMeshes[0];
      m.updateMatrixWorld(true);
      const p = new THREE.Vector3(); m.getWorldPosition(p);
      return { op: +m.material.opacity.toFixed(2), pos: p.toArray().map((v) => +v.toFixed(1)), map: m.material.map ? [m.material.map.image.width, m.material.map.image.height] : null, visible: m.visible, camPos: camera.position.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1) };
    },
    showAuto() { SHOW.hold = 0; return true; },
    cta() {
      return {
        text: $('lobbyCta').textContent, unlock: $('lobbyCta').classList.contains('unlock'),
        raceOpen: !$('raceModal').classList.contains('hide'),
        startText: $('startBtn').textContent, startDisabled: $('startBtn').disabled,
      };
    },
    lobbyRects() {
      const ids = ['lobbyTop', 'lobbyBottom', 'lobbyCta', 'carGrid', 'carHint', 'raceModal', 'startBtn'];
      const out = {};
      ids.forEach((id) => {
        const n = $(id);
        if (n && !n.classList.contains('hide')) {
          const r = n.getBoundingClientRect();
          out[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
        }
      });
      return out;
    },
    fmState() { return { mode: radio.mode, track: radio.track, playing: radio.playing, vol: +radio.vol.toFixed(3) }; },
    fmSelect(i) { radio.select(i); buildFMTracks(); updateFMUI(); return radio.track; },
    fmMode(m) { radio.setMode(m); buildFMTracks(); updateFMUI(); return radio.mode; },
    rank(c, t) { return rankOf(c, t); },
    finishNow(correct, sec) {
      G.correct = correct == null ? 5 : correct;
      G.maxCombo = Math.max(G.combo, G.correct);
      G.runTime = sec == null ? 46 : sec;
      G.score = G.correct * 100 + 50;
      G.stageNo = G.stageNo || 1;
      G.gradeId = G.gradeId || 'h3';
      finishRun();
      return G.lastRank;
    },
    certURL() { return $('certCanvas').toDataURL('image/png'); },
    weather(i) { setWeather(i); WX.rain = i === 2 ? 1 : 0; return WX.rain; },
    combo(n) { G.combo = n; updateHud(); },
    boostPulse(v) { G.boostPulse = v || 0; G.boost = v ? 1.3 : 0; },
    boostHold(v) { G.boostHold = v || 0; G.boost = v || 0; },
    freeze(v) { G.frozen = !!v; },
    pauseRender(v) {
      G.renderFrozen = !!v;
      if (v) { sky.position.copy(camera.position); renderer.render(scene, camera); }
    },
    /* 검수용: 렌더를 멈춘 상태에서 현재 장면을 한 장만 그린다 */
    renderOnce() {
      sky.position.copy(camera.position);
      renderer.render(scene, camera);
      return true;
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
    /* 검증용: 달리는 중의 카메라 자세로 고정(전환 중 흔들림 제거) */
    runCam() {
      camera.position.set(G.carX * 0.72, 5.1, 12.2);
      camTarget.set(G.carX * 0.42, 1.25, -14);
      camera.lookAt(camTarget);
      camera.fov = 62;
      camera.updateProjectionMatrix();
    },
    gantryAt(dist) {
      gantryGroup.children.forEach((g, i) => {
        g.position.z = i === 0 ? camera.position.z - dist : -2000;
      });
    },
    /* 검증용: 게이트 패널·상단 간판·차량의 화면 좌표(px) */
    layout() {
      camera.updateMatrixWorld();
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      const v = new THREE.Vector3();
      const scr = (x, y, z) => {
        v.set(x, y, z).project(camera);
        return [Math.round((v.x * 0.5 + 0.5) * cw), Math.round((0.5 - v.y * 0.5) * ch)];
      };
      const rect = (obj, hw, hh) => {
        const p = obj.getWorldPosition(new THREE.Vector3());
        const a = scr(p.x - hw, p.y + hh, p.z);
        const b = scr(p.x + hw, p.y - hh, p.z);
        return { x0: a[0], y0: a[1], x1: b[0], y1: b[1], wy: +p.y.toFixed(2), wz: +p.z.toFixed(2), dist: +(camera.position.z - p.z).toFixed(1) };
      };
      const planeRect = (obj) => {
        const par = obj.geometry.parameters;
        return rect(obj, par.width / 2, par.height / 2);
      };
      return {
        vw: cw, vh: ch, fov: +camera.fov.toFixed(1), camY: +camera.position.y.toFixed(2), camZ: +camera.position.z.toFixed(2),
        gates: gates.map((g) => ({
          panel: planeRect(g.panel),
          postOuter: Math.max(...g.group.children.filter((c) => c.geometry && c.geometry.parameters && c.geometry.parameters.depth).map((c) => c.position.x + c.geometry.parameters.width / 2)),
          postScreen: Math.max(...g.group.children.filter((c) => c.geometry && c.geometry.parameters && c.geometry.parameters.depth).map((c) => {
            const p = c.getWorldPosition(new THREE.Vector3());
            return Math.abs(scr(p.x, p.y, p.z)[0] - cw / 2);
          })),
        })),
        gantries: gantryGroup.children.map((g) => {
          const sign = g.children.find((c) => c.geometry && c.geometry.type === 'PlaneGeometry');
          return sign ? planeRect(sign) : null;
        }).filter(Boolean),
        car: (() => {
          const b = new THREE.Box3().setFromObject(car.group);
          const a = scr(b.min.x, b.max.y, b.min.z);
          const c = scr(b.max.x, b.min.y, b.max.z);
          return { x0: a[0], y0: a[1], x1: c[0], y1: c[1], top: +b.max.y.toFixed(2) };
        })(),
      };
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
        ver: 'e5', towers: TOWER_GEOS.size, cw: CW_TILE_W, curtain: !!curtainMats[0].map, roadOffY: +roadTex.offset.y.toFixed(3), lampOffY: +lampPoolTex.offset.y.toFixed(3), seaY: sea.position.y, groundY: ground.position.y,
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
