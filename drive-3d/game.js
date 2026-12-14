/* ============================================================
   DIALEGO 3D DRIVE — 3차선 주야간 수학 질주 (Three.js r160, 로컬 번들)
   개인정보·외부 요청 없음. 모든 그래픽은 코드로 생성.
   ============================================================ */
import * as THREE from './three.module.min.js';
import { QUESTIONS } from './questions.js';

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
const TOTAL = QUESTIONS.length;
const CYCLE = 12;          // 도로 텍스처 한 주기(m)
const SPAN = 260;          // 도로변 오브젝트 재활용 구간(m)

/* ---------------- renderer / scene ---------------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd3e8f8, 55, 285);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1000);
camera.position.set(0, 4.25, 9.7);
const camTarget = new THREE.Vector3(0, 1.15, -12);
camera.lookAt(camTarget);

const hemi = new THREE.HemisphereLight(0xdcefff, 0x6b6a52, 1.05);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff2cf, 2.3);
sunLight.position.set(-45, 90, -70);
scene.add(sunLight);
const amb = new THREE.AmbientLight(0xffffff, 0.18);
scene.add(amb);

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
const FONT = '"Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Noto Sans KR",sans-serif';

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
const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), skyMat);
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

const STAR_N = 420;
const starGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(STAR_N * 3);
  for (let i = 0; i < STAR_N; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(rand(0.02, 0.98));   // 위쪽 반구
    const r = 470;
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

/* ---------------- road ---------------- */
function makeRoadTexture() {
  const c = cv(256, 512), g = c.getContext('2d');
  g.fillStyle = '#26292f'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256, y = Math.random() * 512, a = Math.random() * 0.10;
    g.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.8})`;
    g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = 'rgba(0,0,0,0.14)';
  [43, 128, 213].forEach((x) => { g.fillRect(x - 20, 0, 13, 512); g.fillRect(x + 7, 0, 13, 512); });
  g.fillStyle = '#e9eff6';
  g.fillRect(83, 0, 6, 300);
  g.fillRect(168, 0, 6, 300);
  g.fillRect(11, 0, 5, 512);
  g.fillRect(240, 0, 5, 512);
  return canvasTexture(c, 1, 1);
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
  map: roadTex, roughness: 0.88, metalness: 0.06,
  emissiveMap: roadPaintTex, emissive: 0xffffff, emissiveIntensity: 0.0,
});
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 600), roadMat);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0, -260);
scene.add(road);

const groundMat = new THREE.MeshStandardMaterial({ color: 0x6f7a5c, roughness: 1, metalness: 0 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.07, -300);
scene.add(ground);

const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.42, metalness: 0.72 });
[-1, 1].forEach((s) => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 600), railMat);
  rail.position.set(s * (ROAD_HALF + 0.1), 0.62, -260);
  scene.add(rail);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 600), new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.9 }));
  skirt.position.set(s * (ROAD_HALF + 0.18), 0.25, -260);
  scene.add(skirt);
});

/* headlight pool on the road */
const poolMat = new THREE.MeshBasicMaterial({
  map: DOT_TEX, color: 0xffe9bb, transparent: true, opacity: 0,
  depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
});
const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 46), poolMat);
pool.rotation.x = -Math.PI / 2;
pool.position.set(0, 0.03, -19);
scene.add(pool);

/* ---------------- phase palette ---------------- */
const PHASES = [
  { // 낮
    icon: '☀️', label: '낮',
    skyTop: 0x2a76d2, skyBot: 0xd8ecfb, glow: 0xfff4dc, glowAmt: 0.62,
    fog: 0xd3e8f8, fogNear: 62, fogFar: 300,
    hemiSky: 0xdcefff, hemiGround: 0x6b6a52, hemiI: 1.3,
    dir: 0xfff2cf, dirI: 2.3, ambI: 0.18,
    sunColor: 0xfff6d2, sunPos: [-55, 165, -430], sunScale: 72, sunA: 0.95,
    ground: 0x6f7a5c, lamp: 0.06, window: 0.10, neon: 0.16, star: 0, head: 0, carGlow: 0.0,
    bldColor: 0xffffff, bldEmissive: 0.0, paint: 0.0,
    exposure: 1.03,
  },
  { // 노을
    icon: '🌇', label: '노을',
    skyTop: 0x2b2a6b, skyBot: 0xff9d63, glow: 0xffd9a0, glowAmt: 1.0,
    fog: 0xef9d70, fogNear: 48, fogFar: 245,
    hemiSky: 0xffbd8f, hemiGround: 0x40303a, hemiI: 0.85,
    dir: 0xff9a52, dirI: 2.0, ambI: 0.16,
    sunColor: 0xff8f45, sunPos: [-26, 26, -440], sunScale: 118, sunA: 1,
    ground: 0x5a4438, lamp: 0.6, window: 0.5, neon: 0.55, star: 0.10, head: 0.45, carGlow: 0.4,
    bldColor: 0xd6ab97, bldEmissive: 0.45, paint: 0.16,
    exposure: 1.0,
  },
  { // 밤
    icon: '🌙', label: '밤',
    skyTop: 0x030616, skyBot: 0x0d1a3a, glow: 0x2f4a8f, glowAmt: 0.42,
    fog: 0x091128, fogNear: 42, fogFar: 220,
    hemiSky: 0x6d8ee6, hemiGround: 0x141a28, hemiI: 0.62,
    dir: 0x9ab8ff, dirI: 0.7, ambI: 0.18,
    sunColor: 0xdfe9ff, sunPos: [58, 132, -430], sunScale: 40, sunA: 0.9,
    ground: 0x0b1120, lamp: 1.0, window: 1.0, neon: 1.0, star: 1.0, head: 1.0, carGlow: 1.0,
    bldColor: 0x38415a, bldEmissive: 1.6, paint: 0.5,
    exposure: 1.02,
  },
];
const COLOR_KEYS = ['skyTop', 'skyBot', 'glow', 'fog', 'hemiSky', 'hemiGround', 'dir', 'sunColor', 'ground', 'bldColor'];
PHASES.forEach((p) => {
  p.c = {};
  COLOR_KEYS.forEach((k) => { p.c[k] = new THREE.Color(p[k]); });
  p.sunV = new THREE.Vector3(...p.sunPos);
});

/* ---------------- environment props ---------------- */
function makeFacadeTextures(seed) {
  const c = cv(128, 256), g = c.getContext('2d');
  const ec = cv(128, 256), eg = ec.getContext('2d');
  const base = seed === 1 ? '#7c8798' : seed === 2 ? '#68738a' : '#8b93a4';
  g.fillStyle = base; g.fillRect(0, 0, 128, 256);
  eg.fillStyle = '#000000'; eg.fillRect(0, 0, 128, 256);
  // 세로 기둥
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

const lampGroup = new THREE.Group();
const bldGroup = new THREE.Group();
const gantryGroup = new THREE.Group();
scene.add(lampGroup, bldGroup, gantryGroup);

const scrollers = [];  // { obj, kind }

function addLamp(side, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 7.4, 8), poleMat);
  pole.position.y = 3.7;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.11, 0.11), poleMat);
  arm.position.set(-side * 0.9, 7.32, 0);
  g.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.3), lampHeadMat);
  head.position.set(-side * 1.8, 7.22, 0);
  g.add(head);
  const glow = new THREE.Sprite(lampGlowMat);
  glow.scale.set(4.4, 4.4, 1);
  glow.position.set(-side * 1.8, 7.1, 0);
  g.add(glow);
  g.position.set(side * (ROAD_HALF + 0.9), 0, z);
  lampGroup.add(g);
  scrollers.push({ obj: g, kind: 'lamp' });
  return g;
}

function addBuilding(side, z) {
  const w = rand(7, 15), d = rand(8, 17), h = rand(8, 42) * (Math.random() > 0.86 ? 1.5 : 1);
  const mat = facadeMats[(Math.random() * facadeMats.length) | 0];
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const x = side * (ROAD_HALF + 9 + w / 2 + rand(0, 10));
  b.position.set(x, h / 2, z);
  bldGroup.add(b);
  scrollers.push({ obj: b, kind: 'bld' });

  if (Math.random() > 0.45) {
    const nm = pick(neonMats);
    const sh = rand(3, 12);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(rand(0.8, 2.0), sh), nm);
    sign.position.set(x - side * (w / 2 + 0.06), rand(4, Math.max(5, h - sh / 2)), z + d / 2 + 0.06);
    sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (side > 0) sign.rotation.y = Math.PI / 2;
    bldGroup.add(sign);
    scrollers.push({ obj: sign, kind: 'neon' });
  }
}

const gantrySignTex = (() => {
  const c = cv(512, 180), g = c.getContext('2d');
  g.fillStyle = '#0c2a24'; g.fillRect(0, 0, 512, 180);
  g.strokeStyle = '#7dffc0'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 164);
  g.fillStyle = '#c8ffe6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 62px ${FONT}`; g.fillText('DIALEGO', 256, 74);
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
  scrollers.push({ obj: g, kind: 'gantry' });
}

// 초기 배치
for (let side of [-1, 1]) {
  for (let z = 34; z > -SPAN + 34; z -= 30) addLamp(side, z);
  for (let z = 28; z > -SPAN + 28; z -= 28) addBuilding(side, z + rand(-4, 4));
}
for (let z = -20; z > -SPAN; z -= 104) addGantry(z);

/* ---------------- car ---------------- */
function extrudeProfile(pts, width) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05,
    bevelSegments: 2, curveSegments: 6, steps: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildCar() {
  const group = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color: 0xd8263c, metalness: 0.62, roughness: 0.24 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161d, metalness: 0.45, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1220, metalness: 0.92, roughness: 0.1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.95, roughness: 0.22 });

  // 차체 실루엣
  const bodyPts = [
    [-2.10, 0.34], [-2.15, 0.55], [-2.00, 0.65], [-1.55, 0.70], [-0.85, 0.74],
    [-0.25, 0.80], [0.65, 0.86], [1.50, 0.90], [1.98, 0.90], [2.13, 0.80],
    [2.15, 0.56], [2.04, 0.37], [1.78, 0.29], [0.0, 0.27], [-1.80, 0.29],
  ];
  const body = new THREE.Mesh(extrudeProfile(bodyPts, 1.86), paint);
  group.add(body);

  // 유리 캐빈
  const cabinPts = [
    [-0.58, 0.72], [-0.04, 1.22], [0.50, 1.27], [0.92, 1.18], [1.10, 0.84],
    [0.80, 0.80], [0.10, 0.79], [-0.34, 0.76],
  ];
  const cabin = new THREE.Mesh(extrudeProfile(cabinPts, 1.44), glass);
  group.add(cabin);

  // 트렁크 데크
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.95), paint);
  deck.position.set(0, 0.88, 1.55);
  group.add(deck);

  // 루프 라인(차체 색 띠)
  const roofBand = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.05, 0.9), paint);
  roofBand.position.set(0, 1.285, 0.32);
  group.add(roofBand);

  // 하부 스커트
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 3.5), dark);
  skirt.position.set(0, 0.3, 0.05);
  group.add(skirt);

  // 프론트 스플리터 / 리어 디퓨저
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.07, 0.5), dark);
  splitter.position.set(0, 0.3, -1.98);
  group.add(splitter);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.6 }));
  plate.position.set(0, 0.52, 2.15);
  group.add(plate);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.13, 0.34), dark);
  diffuser.position.set(0, 0.31, 2.03);
  group.add(diffuser);

  // 리어 스포일러
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.07, 0.34), dark);
  spoiler.position.set(0, 0.99, 2.02);
  group.add(spoiler);
  [-0.62, 0.62].forEach((x) => {
    const sup = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), dark);
    sup.position.set(x, 0.89, 2.02);
    group.add(sup);
  });

  // 사이드 미러
  [-1, 1].forEach((sx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.06), dark);
    arm.position.set(sx * 0.95, 0.86, -0.5);
    group.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.16), paint);
    mir.position.set(sx * 1.03, 0.88, -0.5);
    group.add(mir);
  });

  // 헤드라이트
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8e2, toneMapped: false });
  const headGlowMat = new THREE.SpriteMaterial({
    map: DOT_TEX, color: 0xfff1c8, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  [-0.52, 0.52].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.07), headMat);
    lamp.position.set(x, 0.66, -2.11);
    group.add(lamp);
    const glow = new THREE.Sprite(headGlowMat);
    glow.scale.set(2.8, 2.8, 1);
    glow.position.set(x, 0.66, -2.22);
    group.add(glow);
  });

  // 테일램프
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2b3f, toneMapped: false });
  const tailGlowMat = new THREE.SpriteMaterial({
    map: DOT_TEX, color: 0xff3346, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  [-0.55, 0.55].forEach((x) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.05), tailMat);
    t.position.set(x, 0.76, 2.16);
    group.add(t);
    const glow = new THREE.Sprite(tailGlowMat);
    glow.scale.set(2.2, 2.2, 1);
    glow.position.set(x, 0.76, 2.24);
    group.add(glow);
  });

  // 바퀴
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.28, 18);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.29, 10);
  const spokeGeo = new THREE.BoxGeometry(0.31, 0.05, 0.07);
  const wheels = [];
  [[-0.9, -1.34], [0.9, -1.34], [-0.9, 1.42], [0.9, 1.42]].forEach(([x, z]) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, dark);
    tire.rotation.z = Math.PI / 2;
    wg.add(tire);
    const rim = new THREE.Mesh(rimGeo, chrome);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(spokeGeo, chrome);
      sp.rotation.x = (i * Math.PI) / 4;
      wg.add(sp);
    }
    wg.position.set(x, 0.37, z);
    group.add(wg);
    wheels.push(wg);
  });

  // 차 밑 네온
  const underMat = new THREE.MeshBasicMaterial({
    map: DOT_TEX, color: 0x41e3ff, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.6), underMat);
  under.rotation.x = -Math.PI / 2;
  under.position.y = 0.02;
  group.add(under);

  // 그림자
  const shadowMat = new THREE.MeshBasicMaterial({
    map: DOT_TEX, color: 0x000000, transparent: true, opacity: 0.55,
    depthWrite: false, toneMapped: false, fog: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.4), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  return { group, wheels, headGlowMat, underMat, headMat };
}
const car = buildCar();
scene.add(car.group);

// 밤에만 켜지는 헤드라이트 스포트 (1개로 비용 최소화)
const headLight = new THREE.SpotLight(0xfff0c4, 0.0, 90, 0.6, 0.65, 1.4);
headLight.position.set(0, 0.9, -1.9);
headLight.target.position.set(0, -0.6, -34);
car.group.add(headLight);
car.group.add(headLight.target);

/* ---------------- particles ---------------- */
class ParticlePool {
  constructor(count, color, size, blending = THREE.AdditiveBlending) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.max = new Float32Array(count);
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
    this.life[i] = life; this.max[i] = life;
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
const flame = new ParticlePool(240, 0xffb347, 0.32);
const burst = new ParticlePool(200, 0x5cffb0, 0.4);
const burstBad = new ParticlePool(160, 0xff6a6a, 0.38);

/* ---------------- gates ---------------- */
function makeSignTexture(text) {
  const W = 512, H = 256;
  const c = cv(W, H), g = c.getContext('2d');
  roundRect(g, 7, 7, W - 14, H - 14, 30);
  g.fillStyle = 'rgba(6,14,30,0.94)'; g.fill();
  g.lineWidth = 11; g.strokeStyle = '#41e3ff'; g.stroke();
  roundRect(g, 7, 7, W - 14, 54, 26);
  g.fillStyle = 'rgba(65,227,255,0.18)'; g.fill();

  let size = 132;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  do {
    g.font = `900 ${size}px ${FONT}`;
    size -= 4;
  } while (g.measureText(text).width > W - 70 && size > 30);
  g.fillStyle = '#ffffff';
  g.shadowColor = 'rgba(65,227,255,0.95)'; g.shadowBlur = 22;
  g.fillText(text, W / 2, H / 2 + 12);
  g.shadowBlur = 0;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}

const gateRoot = new THREE.Group();
gateRoot.position.z = GATE_Z0;
scene.add(gateRoot);

/* 게이트는 3개를 한 번만 만들어 두고, 문항마다 표지판 캔버스만 다시 그린다. */
const SIGN_W = 512, SIGN_H = 256;
function drawSign(ctx, text) {
  ctx.clearRect(0, 0, SIGN_W, SIGN_H);
  roundRect(ctx, 7, 7, SIGN_W - 14, SIGN_H - 14, 30);
  ctx.fillStyle = 'rgba(6,14,30,0.94)'; ctx.fill();
  ctx.lineWidth = 11; ctx.strokeStyle = '#41e3ff'; ctx.stroke();
  roundRect(ctx, 7, 7, SIGN_W - 14, 54, 26);
  ctx.fillStyle = 'rgba(65,227,255,0.18)'; ctx.fill();

  let size = 132;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  do {
    ctx.font = `900 ${size}px ${FONT}`;
    size -= 4;
  } while (ctx.measureText(text).width > SIGN_W - 70 && size > 30);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(65,227,255,0.95)'; ctx.shadowBlur = 22;
  ctx.fillText(text, SIGN_W / 2, SIGN_H / 2 + 12);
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

/* ---------------- audio (합성, 외부 파일 없음) ---------------- */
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
  mode: 'title',            // title | run | over
  lane: 1, targetLane: 1, carX: 0, prevCarX: 0,
  qIndex: 0, order: [], correctLane: 1, chosen: -1,
  gateT: 0, gateDur: 7.4, gateZ: GATE_Z0,
  resolving: false, resolveT: 0, nextTimer: 0,
  combo: 0, maxCombo: 0, score: 0, correct: 0, wrong: 0,
  phaseVal: 0, phaseTarget: 0,
  speed: 22, boost: 0, shake: 0,
  runTime: 0, wheelSpin: 0,
  startedAt: 0,
};

const PHASE_PH = PHASES;

/* ---------------- phase application ---------------- */
const cur = {
  skyTop: new THREE.Color(), skyBot: new THREE.Color(), glow: new THREE.Color(),
  fog: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(),
  dir: new THREE.Color(), sunColor: new THREE.Color(), ground: new THREE.Color(), bldColor: new THREE.Color(),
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
  sunMat.opacity = cur.sunA;

  starMat.opacity = cur.star;

  groundMat.color.copy(cur.ground);
  facadeMats.forEach((m) => {
    m.color.copy(cur.bldColor);
    m.emissiveIntensity = cur.bldEmissive;
  });
     roadMat.emissiveIntensity = cur.paint;
  lampHeadMat.color.setHex(0x3a3020).lerp(LAMP_ON, cur.lamp);
  lampGlowMat.opacity = cur.lamp * 0.85;

  neonMats.forEach((m) => { m.opacity = 0.12 + cur.neon * 0.78; });

  car.headGlowMat.opacity = cur.head * 0.95;
  headLight.intensity = cur.head * 1100;
  car.headMat.color.setHex(0x6f6a5e).lerp(new THREE.Color(0xfff8e2), cur.head);
  car.underMat.opacity = cur.carGlow * 0.5;
  poolMat.opacity = cur.head * 0.85;
}

/* ---------------- HUD ---------------- */
const el = {
  hud: $('hud'), card: $('problemCard'), btns: $('laneBtns'),
  phaseIcon: $('phaseIcon'), phaseLabel: $('phaseLabel'),
  qNum: $('qNum'), qCounter: $('qCounter'), score: $('score'), combo: $('comboTxt'),
  qTopic: $('qTopic'), qText: $('qText'), timeBar: $('timeBar'), timeBarWrap: $('timeBarWrap'),
  toast: $('toast'), toastAns: $('toastAns'), toastSol: $('toastSol'),
  centerMsg: $('centerMsg'), flash: $('flash'), speedlines: $('speedlines'),
  title: $('title'), result: $('result'), best: $('bestTxt'),
  laneButtons: [...document.querySelectorAll('.laneBtn')],
};
const BEST_KEY = 'dialego_drive_best_v1';

function fmt(n) { return n.toLocaleString('ko-KR'); }
function readBest() {
  try { return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}
function writeBest(v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) {} }

function updateHud() {
  el.qNum.textContent = Math.min(G.qIndex + 1, TOTAL);
  el.qCounter.textContent = `Q${Math.min(G.qIndex + 1, TOTAL)}`;
  el.score.textContent = fmt(G.score);
  el.combo.textContent = `COMBO ${G.combo}`;
  el.combo.classList.toggle('on', G.combo >= 2);
}

function setPhaseUI() {
  const p = PHASE_PH[G.phaseTarget];
  el.phaseIcon.textContent = p.icon;
  el.phaseLabel.textContent = p.label;
}

let centerTimer = 0;
function showCenter(main, sub, kind) {
  el.centerMsg.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
  el.centerMsg.className = 'on ' + (kind || '');
  centerTimer = 1.15;
}
function flash(kind) {
  el.flash.className = kind;
  el.flash.style.opacity = '1';
  setTimeout(() => { el.flash.style.opacity = '0'; }, 130);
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
  node.textContent = text;
  const W = avail || 100;
  const widthAt = (s) => { measureCtx.font = `800 ${s}px ${FONT}`; return measureCtx.measureText(text).width; };
  let size = 17;
  while (size > 9 && widthAt(size) > W * 1.95) size -= 1;
  node.style.fontSize = size + 'px';
}

function showQuestion() {
  const q = QUESTIONS[G.qIndex];
  const order = shuffle([0, 1, 2]);
  // order[lane] = choice index
  G.order = order;
  const texts = order.map((idx) => q.choices[idx]);
  G.correctLane = order.indexOf(q.choices.indexOf(q.answer));

  el.qTopic.textContent = q.topic;
  el.qText.textContent = q.prompt;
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
  G.gateDur = clamp(7.6 - G.correct * 0.18, 6.0, 7.6);
  updateHud();
}

function nextQuestion() {
  if (G.qIndex >= TOTAL) { finishRun(); return; }
  showQuestion();
}

function resolveQuestion() {
  if (G.resolving) return;
  G.resolving = true;
  G.resolveT = 0;
  const q = QUESTIONS[G.qIndex];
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
    for (let i = 0; i < 46; i++) {
      burst.spawn(LANES[G.correctLane] + rand(-1.3, 1.3), rand(0.4, 3.2), gateZ + rand(-0.4, 0.4),
        rand(-5, 5), rand(1, 7), rand(6, 18), rand(0.4, 0.9));
    }
    if (G.correct === 4) { G.phaseTarget = 1; setPhaseUI(); setTimeout(() => showCenter('🌇 노을', '해가 지고 있습니다', 'ok'), 700); }
    if (G.correct === 7) { G.phaseTarget = 2; setPhaseUI(); setTimeout(() => showCenter('🌙 밤', '네온 야경 질주', 'ok'), 700); }
    G.nextTimer = 1.35;
  } else {
    G.combo = 0;
    G.wrong += 1;
    const timedOut = G.chosen < 0;
    showCenter(timedOut ? '시간 초과' : '오답', timedOut ? '차선을 고르지 못했어요' : '다음엔 정확하게!', 'bad');
    flash('bad');
    G.shake = 0.22;
    Sfx.wrong();
    for (let i = 0; i < 30; i++) {
      burstBad.spawn(LANES[Math.max(0, G.chosen)] + rand(-0.9, 0.9), rand(0.3, 2.2), gateZ + rand(-0.4, 0.4),
        rand(-4, 4), rand(1, 5), rand(4, 12), rand(0.35, 0.8));
    }
    el.toastAns.textContent = q.answer;
    el.toastSol.textContent = q.solution;
    el.toast.classList.add('on');
    G.nextTimer = 2.9;
  }
  updateHud();
}

function advance() {
  G.qIndex += 1;
  if (G.qIndex >= TOTAL) { finishRun(); return; }
  el.toast.classList.remove('on');
  showQuestion();
}

function startRun() {
  Sfx.init(); Sfx.resume();
  Object.assign(G, {
    mode: 'run', lane: 1, targetLane: 1, carX: 0, prevCarX: 0,
    qIndex: 0, chosen: -1, gateT: 0, resolving: false, resolveT: 0, nextTimer: 0,
    combo: 0, maxCombo: 0, score: 0, correct: 0, wrong: 0,
    phaseVal: 0, phaseTarget: 0, boost: 0, shake: 0, runTime: 0,
  });
  car.group.position.x = 0;
  el.title.classList.add('hide');
  el.result.classList.add('hide');
  el.hud.classList.remove('hide');
  el.card.classList.remove('hide');
  el.btns.classList.remove('hide');
  el.toast.classList.remove('on');
  setPhaseUI();
  updateHud();
  G.startedAt = performance.now();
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
  $('resScore').textContent = fmt(G.score);
  $('resCorrect').textContent = String(G.correct);
  $('resCombo').textContent = String(G.maxCombo);
  $('resTime').textContent = `${Math.round(G.runTime)}초`;
  const rank = G.correct === TOTAL ? '수학 고속도로 마스터 🏁'
    : G.correct >= 8 ? '질주하는 수학자'
      : G.correct >= 6 ? '고속도로 순항 중'
        : G.correct >= 4 ? '첫 번째 기어'
          : '수학 고속도로 입문';
  $('resRank').textContent = rank;
  $('bestTxt').textContent = best > 0 ? `최고 점수 ${fmt(best)}점` : '';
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
  G.lane = i; // 목표 차선
  el.laneButtons.forEach((btn, k) => btn.classList.toggle('picked', k === i));
  Sfx.tap();
}

// 좌/우 터치 → 한 차선씩 이동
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
$('homeBtn').addEventListener('click', () => {
  el.result.classList.add('hide');
  el.title.classList.remove('hide');
  G.mode = 'title';
  $('bestTxt').textContent = readBest() > 0 ? `최고 점수 ${fmt(readBest())}점` : '';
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
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
resize();

/* ---------------- world update ---------------- */
function updateWorld(dt, speed) {
  roadTex.offset.y -= (speed * dt) / CYCLE;
  for (const s of scrollers) {
    s.obj.position.z += speed * dt;
    if (s.obj.position.z > 34) s.obj.position.z -= SPAN;
  }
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

  G.wheelSpin += (speed * dt) / 0.37;
  car.wheels.forEach((w) => { w.rotation.x = G.wheelSpin; });

  // 니트로 불꽃
  const boosting = G.boost > 0.15;
  const rate = boosting ? 6 : 1;
  for (let i = 0; i < rate; i++) {
    const side = Math.random() > 0.5 ? 1 : -1;
    flame.spawn(
      G.carX + side * rand(0.35, 0.55), rand(0.62, 0.82), 2.02 + rand(0, 0.12),
      rand(-0.6, 0.6), rand(-0.2, 0.7), rand(6, 16) + (boosting ? 12 : 0),
      boosting ? rand(0.28, 0.5) : rand(0.12, 0.22)
    );
  }

  // 카메라
  const shake = G.shake;
  camera.position.x = lerp(camera.position.x, G.carX * 0.72 + rand(-shake, shake), 1 - Math.exp(-dt * 6));
  camera.position.y = lerp(camera.position.y, 4.25 + Math.sin(performance.now() * 0.004) * 0.03 + rand(-shake, shake), 1 - Math.exp(-dt * 5));
  camTarget.set(G.carX * 0.42, 1.05, -12);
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

/* ---------------- main loop ---------------- */
let last = performance.now();
let elapsed = 0;
let fpsAvg = 0;

function frame(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  if (raw > 0) fpsAvg = fpsAvg ? fpsAvg * 0.9 + (1 / raw) * 0.1 : 1 / raw;
  elapsed += dt;

  if (G.mode === 'run' && !G.resolving) G.runTime += dt;

  // 시간대 보간
  G.phaseVal += (G.phaseTarget - G.phaseVal) * Math.min(1, dt * 1.15);
  applyPhase(G.phaseVal);

  // 속도
  const targetSpeed = G.mode === 'run' ? (G.resolving ? 34 : 22) + G.boost * 26 : 24;
  G.speed = lerp(G.speed, targetSpeed, 1 - Math.exp(-dt * 3));
  G.boost = Math.max(0, G.boost - dt * 1.6);
  el.speedlines.classList.toggle('on', G.boost > 0.35);

  updateGateState(dt);
  updateWorld(dt, G.speed);
  updateCar(dt, G.speed);
  flame.update(dt);
  burst.update(dt);
  burstBad.update(dt);

  if (centerTimer > 0) {
    centerTimer -= dt;
    if (centerTimer <= 0) el.centerMsg.className = '';
  }

  // 시간 바
  if (G.mode === 'run' && !G.resolving) {
    const left = 1 - G.gateT;
    el.timeBar.style.width = (left * 100).toFixed(1) + '%';
    el.timeBarWrap.classList.toggle('warn', left < 0.34);
  }

  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // 복귀 시 큰 dt 로 튀지 않도록
    last = performance.now();
  } else {
    last = performance.now();
  }
});

/* ---------------- start ---------------- */
applyPhase(0);
setPhaseUI();
el.best.textContent = readBest() > 0 ? `최고 점수 ${fmt(readBest())}점` : '';
requestAnimationFrame(frame);

/* ---------------- debug (테스트용, ?debug=1) ---------------- */
if (location.search.includes('debug')) {
  window.__drive = {
    start: startRun,
    choose: chooseLane,
    // 테스트 전용: 특정 문항·시간대로 즉시 이동 (배포 화면에는 영향 없음)
    jump(qi, phase) {
      startRun();
      G.qIndex = clamp(qi, 0, TOTAL - 1);
      G.correct = phase >= 2 ? 7 : phase >= 1 ? 4 : 0;
      G.phaseTarget = phase;
      G.phaseVal = phase;
      setPhaseUI();
      showQuestion();
    },
    get state() {
      return {
        mode: G.mode, qIndex: G.qIndex, correctLane: G.correctLane, chosen: G.chosen,
        correct: G.correct, wrong: G.wrong, combo: G.combo, maxCombo: G.maxCombo,
        score: G.score, phaseTarget: G.phaseTarget, phaseVal: +G.phaseVal.toFixed(3),
        gateZ: +G.gateZ.toFixed(2), resolving: G.resolving, lane: G.targetLane,
        gateCount: gates.length, question: QUESTIONS[G.qIndex] ? QUESTIONS[G.qIndex].prompt : null,
        fps: fpsAvg, drawCalls: renderer.info.render.calls, tris: renderer.info.render.triangles,
      };
    },
  };
}
