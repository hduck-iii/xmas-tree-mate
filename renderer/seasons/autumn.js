// 가을: 노란 은행나무 + 은행잎 떨어지기
import * as THREE from '../vendor/three.module.js';
import {
  rng, canvasTex, barkTexture, grow, tubeGeometry, pointOnNode, cardGeometry, swayMaterial, cardMesh, outwardQuat,
  Particles, smallLeafGeometry, leafMaterial, groundSoft, moundHeight, disposeTree,
} from './common.js';

const GROUND_R = 3.2;
const GOLD = [
  [246, 200, 46],
  [242, 186, 20],
  [250, 212, 70],
  [236, 172, 18],
  [252, 222, 96],
];

// 은행잎 한 장 (부채꼴 + 가운데 갈라짐 + 방사형 잎맥)
function ginkgoLeaf(g, x, y, ang, size, col, R) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  // 잎자루
  g.strokeStyle = `rgb(${col[0] * 0.75 | 0},${col[1] * 0.68 | 0},${col[2] * 0.4 | 0})`;
  g.lineWidth = Math.max(1.5, size * 0.035);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -size * 0.55);
  g.stroke();
  g.translate(0, -size * 0.55);
  const spread = 0.95 + R() * 0.25; // 부채 반각
  const notch = 0.12 + R() * 0.12;
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, size);
  grd.addColorStop(0, `rgb(${col[0] * 0.93 | 0},${col[1] * 0.86 | 0},${col[2] * 0.6 | 0})`);
  grd.addColorStop(0.55, `rgb(${col[0]},${col[1]},${col[2]})`);
  grd.addColorStop(1, `rgb(${Math.min(255, col[0] + 8)},${Math.min(255, col[1] + 18)},${Math.min(255, col[2] + 30)})`);
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, 0);
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -Math.PI / 2 - spread + t * spread * 2;
    let r = size * (0.92 + 0.08 * Math.sin(t * Math.PI));
    r *= 1 - 0.05 * Math.sin(t * Math.PI * 9) * R(); // 물결진 가장자리
    if (Math.abs(t - 0.5) < 0.05) r *= 1 - notch; // 가운데 갈라짐
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  // 잎맥
  g.strokeStyle = 'rgba(170,120,20,0.18)';
  g.lineWidth = 0.8;
  for (let i = 1; i < 14; i++) {
    const a = -Math.PI / 2 - spread + (i / 14) * spread * 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * size * 0.9, Math.sin(a) * size * 0.9);
    g.stroke();
  }
  g.restore();
}

function clusterAtlas(renderer) {
  return canvasTex(renderer, 1024, 512, (g) => {
    const R = rng(91);
    for (let v = 0; v < 2; v++) {
      const ox = v * 512, S = 512;
      // 짧은 가지(단지)에서 잎이 모여 나옴: 뭉치 여러 개
      for (let c = 0; c < 4; c++) {
        const bx = ox + S * (0.3 + R() * 0.4), by = S * (0.45 + R() * 0.25);
        const n = 7 + ((R() * 5) | 0);
        for (let i = 0; i < n; i++) {
          const ang = (R() - 0.5) * 2.6;
          const col = GOLD[(R() * GOLD.length) | 0];
          const tint = R() < 0.12 ? [210, 200, 70] : col; // 가끔 연둣빛
          ginkgoLeaf(g, bx, by, ang, S * (0.13 + R() * 0.05), tint, R);
        }
      }
    }
  });
}

function singleLeaf(renderer) {
  return canvasTex(renderer, 128, 128, (g) => {
    const R = rng(92);
    ginkgoLeaf(g, 64, 124, 0, 70, [246, 196, 40], R);
  });
}

export function createAutumn(renderer) {
  const R = rng(20261020);
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  // ---- 줄기(곧게 솟은 원줄기) + 층층 가지 ----
  const H = 8.6;
  const leader = grow(R, {
    origin: new THREE.Vector3(0, -0.1, 0),
    dir: new THREE.Vector3(0.02, 1, 0.01),
    levels: [{ length: H, radius: 0.36, taper: 0.12, wobble: 0.04 }],
  });
  const segs = [...leader.segs];
  const nodes = [];
  const tips = [];
  const lead = leader.nodes[0];
  let az = R() * Math.PI * 2;
  for (let h = 2.4; h < H - 0.6; h += 0.36 + R() * 0.12) {
    const t = (h - 2.4) / (H - 3.0);
    const env = Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * t)), 0.75); // 타원형 수관
    const len = 0.45 + 1.75 * env * (1 - 0.3 * t);
    const per = t < 0.75 ? 2 : 1;
    for (let k = 0; k < per; k++) {
      az += 2.39996 + (R() - 0.5) * 0.4;
      const elev = 0.78 + t * 0.35 + (R() - 0.5) * 0.15; // 위로 비스듬히
      const dir = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
      const o = pointOnNode(lead, h / H);
      const b = grow(R, {
        origin: o,
        dir,
        levels: [
          { length: len, radius: 0.12 * (1 - 0.6 * t) + 0.03, taper: 0.4, wobble: 0.14, up: 0.04 },
          { count: [2, 3], at: [0.3, 1.0], angle: [0.3, 0.6], len: [0.45, 0.6], radius: 0.6, up: 0.04, wobble: 0.2, taper: 0.4 },
          { count: [1, 2], at: [0.4, 1.0], angle: [0.3, 0.65], len: [0.45, 0.6], radius: 0.6, up: 0.02, wobble: 0.22, taper: 0.4 },
        ],
      });
      segs.push(...b.segs);
      nodes.push(...b.nodes);
      tips.push(...b.tips);
    }
  }
  const bark = barkTexture(renderer, { base: [112, 98, 86], streak: 0.55, seed: 31 });
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2, roughness: 0.95 });
  spin.add(new THREE.Mesh(tubeGeometry(segs), barkMat));

  // ---- 잎 카드: 가지를 따라 + 수관 뭉치 ----
  const center = new THREE.Vector3(0, 5.2, 0);
  const cards = [];
  const leafPts = [];
  const add = (p, size) => {
    cards.push({ p, q: outwardQuat(R, p.clone().sub(center), 1.7), len: size, w: size, light: 1 });
    leafPts.push(p);
  };
  for (const n of nodes) {
    const per = n.level === 0 ? 1 : 2;
    const steps = Math.max(1, Math.round(n.len / 0.22));
    for (let i = 0; i <= steps; i++) {
      const p = pointOnNode(n, 0.2 + (i / steps) * 0.8);
      for (let k = 0; k < per; k++) add(p.clone().add(new THREE.Vector3(R() - 0.5, R() - 0.4, R() - 0.5).multiplyScalar(0.45)), 0.5 + R() * 0.26);
    }
  }
  for (const tp of tips) {
    for (let k = 0; k < 9; k++) add(tp.p.clone().add(new THREE.Vector3(R() - 0.5, R() - 0.3, R() - 0.5).multiplyScalar(0.8)), 0.5 + R() * 0.28);
  }
  // 수관 겉면 뭉치 (타원형)
  {
    const crownBot = 2.6, crownTop = H + 0.35;
    const cy = (crownBot + crownTop) / 2, ry = (crownTop - crownBot) / 2;
    let rx = 0;
    for (const tp of tips) rx = Math.max(rx, Math.hypot(tp.p.x, tp.p.z));
    rx *= 0.95;
    for (let c = 0; c < 58; c++) {
      const yN = -0.85 + R() * 1.75;
      const ringR = rx * Math.sqrt(Math.max(0.05, 1 - yN * yN)) * (0.85 + R() * 0.2);
      const th = R() * Math.PI * 2;
      const cc = new THREE.Vector3(Math.cos(th) * ringR, cy + yN * ry, Math.sin(th) * ringR);
      const cr = 0.45 + R() * 0.4;
      const outDir = new THREE.Vector3(cc.x, (cc.y - cy) * 0.5, cc.z).normalize();
      const n = Math.round(12 + cr * 16);
      for (let k = 0; k < n; k++) {
        const off = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(Math.cbrt(R()) * cr);
        off.addScaledVector(outDir, cr * 0.3);
        add(cc.clone().add(off), 0.5 + R() * 0.26);
      }
    }
    center.set(0, cy, 0);
  }
  // 그늘
  let maxR = 0, maxY = 0, minY = 99;
  for (const c of cards) {
    maxR = Math.max(maxR, Math.hypot(c.p.x, c.p.z) + c.len * 0.5);
    maxY = Math.max(maxY, c.p.y + c.len * 0.5);
    minY = Math.min(minY, c.p.y);
  }
  for (const c of cards) {
    const hN = (c.p.y - minY) / (maxY - minY);
    const rN = Math.hypot(c.p.x, c.p.z) / maxR;
    c.light = THREE.MathUtils.clamp(0.64 + 0.22 * hN + 0.28 * rN, 0.6, 1.1) * (0.94 + R() * 0.12);
  }
  const leafMat = swayMaterial(clusterAtlas(renderer), { atlas: 2, roughness: 0.6, alphaTest: 0.45, swayBase: 2.5, swayRange: H - 2.5, swayAmp: 0.07, transmit: 0.16, radial: center, radialMix: 0.6 });
  spin.add(cardMesh(cardGeometry({ planes: [0, 1.05, -1.05], center: true, bend: 0.1 }), leafMat, cards, R, { atlas: 2 }));

  // ---- 땅: 은행잎이 수북이 ----
  const groundY = moundHeight(GROUND_R);
  root.add(groundSoft(renderer, GROUND_R, ['#c9a23a', '#8a7a4a', '#d9b544', '#b8912e', '#e6c24e', '#7d6a3c'], 13));
  const leafTex = singleLeaf(renderer);
  const leafGeo = smallLeafGeometry(0.18, 1);
  const fallenMat = leafMaterial(leafTex, { glow: 0.12 });
  {
    const fallen = [];
    for (let i = 0; i < 1300; i++) {
      const a = R() * Math.PI * 2;
      const rr = GROUND_R * 0.95 * Math.pow(R(), 0.65);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.5, 'YXZ'));
      const s = 0.16 + R() * 0.08;
      const k = 0.8 + R() * 0.3;
      fallen.push({ p: new THREE.Vector3(x, (groundY(x, z) ?? 0) + 0.01 + R() * 0.04, z), q, len: s, w: s, light: k, tint: [1, 0.95 + R() * 0.05, 0.85 + R() * 0.15] });
    }
    spin.add(cardMesh(leafGeo.clone(), fallenMat, fallen, R));
  }

  // ---- 떨어지는 은행잎 ----
  const leaves = new Particles({
    capacity: 900,
    geometry: leafGeo,
    material: leafMaterial(leafTex, { glow: 0.25 }),
    groundY,
    colors: ['#ffffff', '#fff4cf', '#ffe9a6', '#f7e2b5'],
    size: [0.18, 0.26],
    fall: 0.6,
    flutter: 0.55,
    spin: 5,
    settle: 12,
    bounds: 10,
  });
  spin.add(leaves.mesh);
  const drop = (n, push = 0.2) => {
    for (let i = 0; i < n; i++) {
      const p = leafPts[(Math.random() * leafPts.length) | 0];
      const out = new THREE.Vector3(p.x, 0, p.z).normalize();
      leaves.spawn(p.x, p.y - 0.1, p.z, out.x * push * Math.random(), -0.1, out.z * push * Math.random());
    }
  };

  // ---- 클릭 판정 ----
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const canopyHit = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hitMat);
  canopyHit.scale.set(maxR, (maxY - minY) / 2 + 0.2, maxR);
  canopyHit.position.y = (maxY + minY) / 2;
  const trunkHit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3, 8), hitMat);
  trunkHit.position.y = 1.4;
  const baseHit = new THREE.Mesh(new THREE.CylinderGeometry(GROUND_R, GROUND_R, 0.4, 20), hitMat);
  baseHit.position.y = -0.05;
  spin.add(canopyHit, trunkHit, baseHit);

  // ---- 상태 ----
  let showStart = -1, showDur = 20, lastT = 0, acc = 0, shake = 0;
  const wind = { x: 0.2, y: 0, z: 0.05, swirl: 0, turb: 0.3 };
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const u = leafMat.userData.u;

  return {
    name: 'autumn',
    lighting: { sky: 0xfff6e6, ground: 0x6a5232, hemi: 1.05, key: 0xffe6c4, keyI: 2.0, rimI: 0.5 },
    root,
    spin,
    hit: [canopyHit, trunkHit, baseHit],
    baseHit,
    frame: { top: maxY + 0.35, bottom: -0.4, halfW: Math.max(maxR + 0.2, GROUND_R * 0.95) },
    setSettings() {},
    resize() {},
    play(t, sec) {
      showStart = t;
      showDur = sec;
    },
    keys(t, n, enter, level) {
      const per = level === 'high' ? 4 : level === 'low' ? 1 : 2;
      drop(Math.min(40, n * per), 0.4);
      if (enter) {
        drop(26, 0.9);
        shake = Math.min(1.5, shake + 0.8);
      }
    },
    nudge() {
      drop(6, 0.3);
    },
    testKeys(t, n, enter, level) {
      this.keys(t, n, enter, level);
    },
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - lastT)) || 0.016;
      lastT = t;
      let e = 0, s = 0;
      if (showStart >= 0) {
        s = t - showStart;
        if (s > showDur + 3) showStart = -1;
        else e = smooth(s / 1.2) * smooth((showDur - s) / 2.5);
      }
      shake *= Math.exp(-dt * 1.5);
      acc += dt * (1.6 + 120 * e);
      const n = Math.floor(acc);
      if (n > 0) {
        acc -= n;
        drop(n, 0.2 + e * 0.8);
      }
      wind.x = 0.2 + 0.9 * e * (0.7 + 0.3 * Math.sin(s * 0.8));
      wind.z = 0.05 + 0.4 * e * Math.sin(s * 0.5);
      wind.swirl = 0.25 * e;
      wind.turb = 0.3 + 0.8 * e;
      leaves.update(t, dt, wind);
      u.uTime.value = t;
      u.uWind.value = 0.3 + 1.6 * e + shake;
    },
    get active() {
      return showStart >= 0;
    },
    get lively() {
      return true;
    },
    dispose() {
      disposeTree(root);
    },
  };
}
