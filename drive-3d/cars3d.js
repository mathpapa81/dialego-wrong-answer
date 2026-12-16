/* ============================================================
   DIALEGO 3D DRIVE — 차량 GLB 로더
   · CC0 모델(tevy.dev)을 로컬 번들로 넣고, 우리 재질·반사·광택으로 다시 입힌다
   · 외부 요청 0건 (모든 파일은 assets/cars/clean/ 안)
   ============================================================ */
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './gltfloader.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';

const TEX_CACHE = {};

/* 허니컴 그릴 — 캔버스로 절차 생성 (외부 이미지 0건) */
function honeycombTexture() {
  if (TEX_CACHE.honey) return TEX_CACHE.honey;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, S, S);
  const R = 22, h = Math.sqrt(3) * R;
  for (let row = -1; row < S / h + 2; row++) {
    for (let col = -1; col < S / (R * 1.5) + 2; col++) {
      const cx = col * R * 1.5;
      const cy = row * h + (col % 2 ? h / 2 : 0);
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 180 * (60 * i);
        const x = cx + Math.cos(a) * (R - 3), y = cy + Math.sin(a) * (R - 3);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      const grd = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      grd.addColorStop(0, '#2a2f36');
      grd.addColorStop(0.5, '#14181d');
      grd.addColorStop(1, '#05080b');
      g.fillStyle = grd;
      g.fill();
      g.strokeStyle = 'rgba(150,170,190,.35)';
      g.lineWidth = 1.4;
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  TEX_CACHE.honey = t;
  return t;
}

/* 탄소섬유 위브 — 노멀 성분처럼 보이는 미세 사선 패턴 */
function carbonTexture() {
  if (TEX_CACHE.carbon) return TEX_CACHE.carbon;
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0d11';
  g.fillRect(0, 0, S, S);
  const cell = 16;
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const dark = ((x / cell) + (y / cell)) % 2 === 0;
      const grd = g.createLinearGradient(x, y, x + cell, y + cell);
      grd.addColorStop(0, dark ? '#1b2027' : '#101418');
      grd.addColorStop(0.5, dark ? '#242b34' : '#151a20');
      grd.addColorStop(1, dark ? '#0e1116' : '#0a0d11');
      g.fillStyle = grd;
      g.fillRect(x, y, cell, cell);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  TEX_CACHE.carbon = t;
  return t;
}

/* 자동차 도장 — 클리어코트가 살아 있는 물리 재질 */
function paintMat(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: o.metal == null ? 0.68 : o.metal,
    roughness: o.rough == null ? 0.24 : o.rough,
    clearcoat: o.cc == null ? 1.0 : o.cc,
    clearcoatRoughness: o.cr == null ? 0.035 : o.cr,
    envMapIntensity: o.env == null ? 1.05 : o.env,
    side: THREE.DoubleSide,
  });
}

/* 이름 규칙으로 재질을 우리 톤으로 다시 입힌다 */
function restyleMaterials(root, cfg, out) {
  const paintRoot = /^paint/;
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = false;
    const src = o.material;
    if (!src) return;
    const name = (src.name || '').toLowerCase();
    let m = cache.get(name);
    if (!m) {
      if (paintRoot.test(name)) {
        m = paintMat(cfg.paint, cfg.paintOpt);
        out.paint.push(m);
      } else if (/glass_clear|lens_clear|lens$|lens_rear/.test(name)) {
        m = new THREE.MeshPhysicalMaterial({
          color: 0xcfdce8, metalness: 0.0, roughness: 0.05,
          transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.03,
          envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false,
        });
      } else if (/glass|screen/.test(name)) {
        m = new THREE.MeshPhysicalMaterial({
          color: name === 'screen' ? 0x0a1830 : 0x070b12,
          metalness: name === 'screen' ? 0.2 : 1.0, roughness: name === 'screen' ? 0.25 : 0.05,
          clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: name === 'screen' ? 0.8 : 2.0,
          emissive: name === 'screen' ? new THREE.Color(0x1b4a7a) : new THREE.Color(0x000000),
          emissiveIntensity: name === 'screen' ? 0.55 : 0,
          side: THREE.DoubleSide,
        });
      } else if (/^chrome|trim_gloss/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: 0xe6ecf4, metalness: 1.0, roughness: 0.12, envMapIntensity: 1.8, side: THREE.DoubleSide });
      } else if (/brushed_metal|bolt|disc_edge|hub|brake_disc/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.92, roughness: 0.34, envMapIntensity: 1.2, side: THREE.DoubleSide });
      } else if (/carbon/.test(name)) {
        m = new THREE.MeshStandardMaterial({
          color: 0x2a3038, metalness: 0.62, roughness: 0.34, envMapIntensity: 1.1,
          map: carbonTexture(), side: THREE.DoubleSide,
        });
      } else if (/mesh|grille/.test(name)) {
        m = new THREE.MeshStandardMaterial({
          color: 0xffffff, metalness: 0.72, roughness: 0.38, envMapIntensity: 0.9,
          map: honeycombTexture(), side: THREE.DoubleSide,
        });
      } else if (/^tire|rubber/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, metalness: 0.02, roughness: 0.92, side: THREE.DoubleSide });
      } else if (/rim_paint/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: cfg.rim || 0x1b1f26, metalness: 0.85, roughness: 0.22, envMapIntensity: 1.5, side: THREE.DoubleSide });
      } else if (/rim_machined/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: cfg.rimFace || 0xcfd7e2, metalness: 1.0, roughness: 0.16, envMapIntensity: 1.8, side: THREE.DoubleSide });
      } else if (/caliper/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: cfg.caliper || 0xd01a2c, metalness: 0.45, roughness: 0.32, envMapIntensity: 1.1, side: THREE.DoubleSide });
      } else if (/light_front|lamp_amber|projector|reflector|light_drl/.test(name)) {
        m = new THREE.MeshStandardMaterial({
          color: 0xe9f2ff, metalness: 0.35, roughness: 0.16, envMapIntensity: 1.6,
          emissive: new THREE.Color(cfg.headEmissive || 0xfff2d2), emissiveIntensity: 0.0, side: THREE.DoubleSide,
        });
        out.head.push(m);
      } else if (/light_rear|lamp_red|lens_red|reflector_red/.test(name)) {
        m = new THREE.MeshStandardMaterial({
          color: 0x5c0a12, metalness: 0.3, roughness: 0.22, envMapIntensity: 1.3,
          emissive: new THREE.Color(0xff2438), emissiveIntensity: 0.35, side: THREE.DoubleSide,
        });
        out.tail.push(m);
      } else if (/underbody/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: 0x080a0d, metalness: 0.2, roughness: 0.9, side: THREE.DoubleSide });
      } else if (/panel_gap|trim_matte|bays|fabric|headliner|pillar|interior|leather|suede|belt|plate/.test(name)) {
        const leather = /leather|suede|fabric|headliner|pillar/.test(name);
        m = new THREE.MeshStandardMaterial({
          color: leather ? 0x1a1b1f : 0x14171c,
          metalness: leather ? 0.05 : 0.35,
          roughness: leather ? 0.72 : 0.62,
          envMapIntensity: 0.55, side: THREE.DoubleSide,
        });
      } else if (/exhaust/.test(name)) {
        m = new THREE.MeshStandardMaterial({ color: 0xb9c3cf, metalness: 1.0, roughness: 0.18, envMapIntensity: 1.6, side: THREE.DoubleSide });
      } else {
        m = src.clone();
        if (m.color) m.color.set(m.color.getHex());
        if (m.envMapIntensity !== undefined) m.envMapIntensity = 1.0;
      }
      cache.set(name, m);
    }
    o.material = m;
  });
  return cache;
}

const SPECS = {
  roadster: {
    file: 'electric-gt', paint: 0xd6dbe4, rim: 0x232830, rimFace: 0xd8dfe8, caliper: 0xd41f30,
    len: 4.67, nozzle: [-0.62, 0.62, 0.40, 2.02], hide: ['spoiler'],
  },
  bugatti: {
    file: 'supercar', paint: 0x18367f, rim: 0x14161c, rimFace: 0xb9c4d2, caliper: 0xf2a01c,
    len: 4.6, nozzle: [-0.22, 0.22, 0.36, 2.32], hide: ['wing'], widen: 1.045, twoTone: 0x0a1730,
  },
  ghost: {
    file: 'family-sedan', paint: 0xdfe3ea, rim: 0x2a2f37, rimFace: 0xcfd8e4, caliper: 0x2b2f36,
    len: 4.91, nozzle: [-0.55, 0.55, 0.34, 2.36],
  },
  roma: {
    file: 'classic-coupe', paint: 0xb4142a, rim: 0x1a1c21, rimFace: 0xd7dee8, caliper: 0xe0b929,
    len: 4.65, nozzle: [-0.36, 0.36, 0.32, 2.10],
  },
  aventador: {
    file: 'supercar', paint: 0xf07c14, rim: 0x11141a, rimFace: 0xc9d3e0, caliper: 0xd01a2c,
    len: 4.6, nozzle: [-0.24, 0.24, 0.40, 2.30],
  },
};

/* 차 밑을 밝히는 소프트 풀 — 어두운 무대에서 차가 떠 보이지 않게 */
const POOL_TEX = (() => {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.35, 'rgba(210,248,255,0.55)');
  grd.addColorStop(0.72, 'rgba(150,230,255,0.16)');
  grd.addColorStop(1, 'rgba(120,220,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const SHADOW_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 256);
  const grd = g.createRadialGradient(64, 128, 4, 64, 128, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.9)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.translate(64, 128); g.scale(1, 2.0); g.translate(-64, -128);
  g.fillStyle = grd; g.fillRect(0, 64, 128, 128);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

export class CarAssets {
  constructor(texLoader) {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.texLoader = texLoader;
    this.base = {};
    this.carMats = [];   // 환경반사(PMREM) 를 물려줄 재질
  }

  loadFile(name) {
    if (!this.base[name]) {
      this.base[name] = new Promise((res, rej) => {
        this.loader.load(new URL(`./assets/cars/clean/${name}.glb`, import.meta.url).href,
          (g) => res(g.scene), undefined, (e) => rej(e));
      });
    }
    return this.base[name];
  }

  /* 한 대 완성 — parts는 game.js의 공용 파츠(그림자·글로우 재질) */
  async build(kind, parts) {
    const cfg = SPECS[kind];
    const src = await this.loadFile(cfg.file);
    const root = src.clone(true);
    const out = { paint: [], head: [], tail: [] };
    // 인스턴스별 재질 (도색을 차마다 바꾸므로 복제)
    root.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    const mats = restyleMaterials(root, cfg, out);
    mats.forEach((m) => this.carMats.push(m));

    if (cfg.widen) root.scale.x = cfg.widen;
    const group = new THREE.Group();
    const body = new THREE.Group();      // 모델을 180° 돌려 앞을 -Z 로
    body.add(root);
    body.rotation.y = Math.PI;
    group.add(body);

    // 뒷날개 숨김 (부가티 — 날개 없이 매끈한 실루엣)
    (cfg.hide || []).forEach((n) => {
      const o = root.getObjectByName(n);
      if (o) o.visible = false;
    });

    // 두 가지 색 도장 (부가티) — 지붕/엔진커버를 어둡게
    if (cfg.twoTone) {
      const cover = root.getObjectByName('deck_cover');
      if (cover) cover.traverse((o) => {
        if (o.isMesh && /paint/.test((o.material.name || '').toLowerCase())) {
          o.material = paintMat(cfg.twoTone, { metal: 0.4, rough: 0.3 });
          this.carMats.push(o.material);
        }
      });
    }

    // 바퀴 — 구르도록 x축 회전
    const wheels = [];
    ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].forEach((n) => {
      const w = root.getObjectByName(n);
      if (w) wheels.push(w);
    });

    // 접지 그림자 + 언더글로우
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.1 * (cfg.widen || 1), cfg.len * 1.06), parts.shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.06;
    sh.renderOrder = 4;
    parts.shadowMat.polygonOffset = true;
    parts.shadowMat.polygonOffsetFactor = -2;
    group.add(sh);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(1.7, cfg.len * 0.72), parts.underMat);
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.045;
    group.add(under);
    // 차 밑 소프트 풀 (가산 혼합) — 무대 바닥과 접지감을 만든다
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.5, cfg.len * 1.35), new THREE.MeshBasicMaterial({
      map: POOL_TEX, color: 0x9fe8ff, transparent: true, opacity: 0.30,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.05;
    pool.renderOrder = 3;
    group.add(pool);

    // 헤드·테일 글로우
    const half = cfg.len / 2;
    for (const s of [-1, 1]) {
      const h = new THREE.Sprite(parts.headGlowMat);
      h.scale.set(1.5, 0.7, 1);
      h.position.set(s * 0.66 * (cfg.widen || 1), 0.62, -half + 0.12);
      group.add(h);
      const t = new THREE.Sprite(parts.tailGlowMat);
      t.scale.set(1.9, 0.8, 1);
      t.position.set(s * 0.62 * (cfg.widen || 1), 0.86, half - 0.05);
      group.add(t);
    }

    return {
      group, wheels, body: out.paint[0] || null,
      paintMats: out.paint, headMats: out.head, tailMats: out.tail,
      headGlowMat: parts.headGlowMat, tailGlowMat: parts.tailGlowMat,
      headMat: parts.headMat, tailMat: parts.tailMat, underMat: parts.underMat,
      nozzle: cfg.nozzle, len: cfg.len, kind,
    };
  }

  setEnv(env) {
    this.carMats.forEach((m) => {
      m.envMap = env;
      m.needsUpdate = true;
    });
  }
}

export { SPECS as CAR_SPECS };
