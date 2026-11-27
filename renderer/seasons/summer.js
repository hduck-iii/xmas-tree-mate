// 여름: 수양버들 — 굵은 줄기가 갈라지고, 가지마다 잎 뭉치가 폭포처럼 층층이 늘어짐
import * as THREE from '../vendor/three.module.js';
import {
  rng, canvasTex, barkTexture, grow, tubeGeometry, pointOnNode, cardGeometry, swayMaterial, cardMesh, outwardQuat,
  Particles, smallLeafGeometry, leafMaterial, groundSoft, moundHeight, grassTufts, disposeTree,
} from './common.js';

const GROUND_R = 3.0;

function willowLeaf(g, x, y, ang, len, wid, col) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(wid, len * 0.25, wid * 0.9, len * 0.7, 0, len);
  g.bezierCurveTo(-wid * 0.9, len * 0.7, -wid, len * 0.25, 0, 0);
  g.fill();
  g.restore();
}

// 밝은 연두 (사진처럼)
const leafCols = (R) => {
  const k = R();
  if (k < 0.16) return `rgb(${172 + R() * 30 | 0},${222 + R() * 16 | 0},${62 + R() * 30 | 0})`; // 햇빛 받은 연두
  if (k < 0.36) return `rgb(${78 + R() * 24 | 0},${128 + R() * 22 | 0},${22 + R() * 16 | 0})`; // 그늘진 초록
  return `rgb(${120 + R() * 34 | 0},${184 + R() * 26 | 0},${30 + R() * 24 | 0})`;
};

// 가는 가지 한 줄 (세로로 이어 붙임)
function strandTexture(renderer) {
  return canvasTex(
    renderer,
    128,
    1024,
    (g, W, H) => {
      const R = rng(61);
      g.strokeStyle = 'rgb(140,150,70)';
      g.lineWidth = 1.6;
      g.beginPath();
      for (let y = -10; y <= H + 10; y += 16) g.lineTo(W / 2 + Math.sin((y / H) * Math.PI * 4) * 2, y);
      g.stroke();
      let side = 1;
      for (let y = -60; y < H + 60; y += 4 + R() * 3) {
        const x = W / 2 + Math.sin((y / H) * Math.PI * 4) * 2;
        const ang = side * (0.1 + R() * 0.28);
        const len = 40 + R() * 26;
        const wid = 3.5 + R() * 2.2;
        const col = leafCols(R);
        for (const dy of [0, H, -H]) willowLeaf(g, x, y + dy, -ang, len, wid, col);
        side = -side;
      }
    },
    { repeat: true }
  );
}

// 뭉치 윗부분(둥근 혹)을 덮는 잎
function humpTexture(renderer) {
  return canvasTex(renderer, 512, 512, (g, W, H) => {
    const R = rng(63);
    for (let i = 0; i < 30; i++) {
      const x0 = W * 0.15 + R() * W * 0.7, y0 = H * 0.08 + R() * H * 0.3;
      const len = H * (0.35 + R() * 0.4);
      let side = 1;
      for (let y = 0; y < len; y += 7 + R() * 4) {
        willowLeaf(g, x0 + Math.sin(y * 0.02) * 3, y0 + y, -side * (0.12 + R() * 0.25), 38 + R() * 20, 4 + R() * 2, leafCols(R));
        side = -side;
      }
    }
  });
}

function leafTexture(renderer) {
  return canvasTex(renderer, 64, 256, (g) => {
    willowLeaf(g, 32, 6, 0, 240, 22, 'rgb(150,196,58)');
  });
}

export function createSummer(renderer) {
  const R = rng(20260712);
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  // ---- 줄기: 짧고 굵게, 위에서 여러 갈래로 ----
  const tree = grow(R, {
    origin: new THREE.Vector3(0, -0.12, 0),
    dir: new THREE.Vector3(0.05, 1, 0.02),
    levels: [
      { length: 2.6, radius: 0.56, taper: 0.7, wobble: 0.1 },
      { count: [4, 5], at: [0.78, 1.0], angle: [0.5, 0.85], len: [1.15, 1.35], radius: 0.6, up: 0.06, wobble: 0.14, taper: 0.45, upBias: 0.18 },
      { count: [3, 4], at: [0.3, 1.0], angle: [0.5, 0.9], len: [0.42, 0.55], radius: 0.55, up: -0.12, wobble: 0.2, taper: 0.45 },
      { count: [2, 3], at: [0.4, 1.0], angle: [0.55, 1.0], len: [0.42, 0.55], radius: 0.5, up: -0.25, wobble: 0.22, taper: 0.4 },
    ],
  });
  const bark = barkTexture(renderer, { base: [186, 170, 140], streak: 0.28, seed: 21 });
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2.4, roughness: 0.95 });
  spin.add(new THREE.Mesh(tubeGeometry(tree.segs), barkMat));

  // ---- 잎 뭉치 자리: 가운데가 높고 아래로 퍼지는 종 모양 지붕 위에 고르게 ----
  const DOME = { y0: 3.9, top: 8.0, r: 3.45 };
  const bump = (th, ph) => 1 + 0.07 * Math.sin(3 * th + 0.8) * Math.sin(2 * ph + 0.3) + 0.05 * Math.sin(5 * th + 1.7 * ph);
  const anchors = [];
  let tries = 0;
  while (anchors.length < 80 && tries < 20000) {
    tries++;
    const th = R() * Math.PI * 2;
    const ph = Math.acos(1 - R()); // 면적 고르게
    const k = bump(th, ph) * (0.86 + R() * 0.18);
    const c = new THREE.Vector3(
      Math.sin(ph) * Math.cos(th) * DOME.r * k,
      DOME.y0 + Math.cos(ph) * (DOME.top - DOME.y0) * k,
      Math.sin(ph) * Math.sin(th) * DOME.r * k
    );
    c.userData = { ph };
    if (anchors.every((a) => a.distanceTo(c) > 0.74)) anchors.push(c);
  }
  // 위 뭉치가 아래 뭉치를 덮도록 위에서부터
  anchors.sort((a, b) => b.y - a.y);
  let topY = 0, maxRad = 0;
  for (const a of anchors) {
    topY = Math.max(topY, a.y);
    maxRad = Math.max(maxRad, Math.hypot(a.x, a.z));
  }

  // ---- 뭉치마다: 둥근 혹 + 아래로 늘어지는 가는 가지 다발 (가운데가 가장 길어 끝이 뾰족) ----
  const pos = [], nor = [], col = [], uv = [], aT = [], aPh = [], aLen = [], idx = [];
  const SEG = 12;
  let vbase = 0;
  const strandPts = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const A of anchors) {
    const out = new THREE.Vector3(A.x, 0, A.z);
    if (out.lengthSq() < 0.04) out.set(R() - 0.5, 0, R() - 0.5);
    out.normalize();
    const rh = 0.46 + R() * 0.3;
    const hN = A.y / topY;
    const outer = Math.hypot(A.x, A.z) / maxRad;
    // 바깥(옆) 뭉치는 땅 가까이까지 길게, 가운데 위쪽 뭉치는 짧게 → 줄기가 보이는 종 모양
    const yb = THREE.MathUtils.lerp(2.6, 0.75, outer) + R() * 1.2;
    const Lc = Math.max(1.4, Math.min(A.y - yb, 2.2 + 3.0 * outer)) * (0.9 + R() * 0.2);
    const flare = 0.15 + 0.5 * outer;
    const clumpPh = R() * Math.PI * 2;
    const axis = A.clone().addScaledVector(out, rh * 0.35);
    const nStr = Math.round(38 + rh * 30);
    for (let k = 0; k < nStr; k++) {
      const th = R() * Math.PI * 2;
      const rr = Math.sqrt(R()) * rh;
      const rise = rh * 0.75 * (1 - (rr / rh) ** 2) + 0.1;
      const S = new THREE.Vector3(axis.x + Math.cos(th) * rr * 0.55, A.y + rise, axis.z + Math.sin(th) * rr * 0.55);
      const radial = new THREE.Vector3(S.x - axis.x, 0, S.z - axis.z);
      const rl = radial.length();
      if (rl > 1e-4) radial.divideScalar(rl);
      else radial.copy(out);
      const Ls = Lc * (0.38 + 0.62 * (1 - rr / rh)) * (0.62 + R() * 0.6);
      const pts = [];
      for (let i = 0; i <= SEG; i++) {
        const s = i / SEG;
        // 위로 둥글게 넘어간 뒤 늘어짐 (아치)
        const arc = Math.min(1, s * 4.5);
        const bulge = (0.45 * rr + 0.12) * Math.sin(arc * Math.PI * 0.5) * (1 - s * 0.6);
        const lift = 0.22 * rh * Math.sin(arc * Math.PI) * (1 - (rr / rh) * 0.5);
        const p = new THREE.Vector3(S.x + radial.x * bulge, S.y + lift - Ls * Math.pow(s, 1.15), S.z + radial.z * bulge);
        const pull = 0.5 * s * s;
        p.x += (axis.x - p.x) * pull + out.x * flare * s * Lc * 0.22;
        p.z += (axis.z - p.z) * pull + out.z * flare * s * Lc * 0.22;
        pts.push(p);
      }
      if (k % 3 === 0) strandPts.push(pts);
      const bright = 0.86 + R() * 0.22;
      const ph = clumpPh + (R() - 0.5) * 0.7;
      for (const rot of [0, Math.PI / 2]) {
        const side = new THREE.Vector3().crossVectors(radial, up).normalize().applyAxisAngle(up, rot + (R() - 0.5) * 0.6);
        const wBase = 0.2 + R() * 0.07;
        for (let i = 0; i <= SEG; i++) {
          const s = i / SEG;
          const w = wBase * (0.7 + 0.3 * Math.sin(Math.min(1, s * 2) * Math.PI * 0.5)) * (1 - 0.72 * Math.pow(s, 1.5));
          const p = pts[i];
          const nx = p.x - axis.x, nz = p.z - axis.z;
          const nl = Math.hypot(nx, nz) || 1;
          const ny = 0.45 - s * 0.25;
          const ln = Math.hypot(nx / nl, ny, nz / nl);
          const shade = bright * (1.1 - 0.4 * s) * (0.55 + 0.48 * Math.min(1, nl / (rh * 0.8))) * (0.82 + 0.22 * hN);
          for (const sd of [-0.5, 0.5]) {
            pos.push(p.x + side.x * w * sd * 2, p.y, p.z + side.z * w * sd * 2);
            nor.push(nx / nl / ln, ny / ln, nz / nl / ln);
            col.push(shade, shade, shade);
            uv.push(sd + 0.5, (s * Ls) / 1.25 + ph * 3);
            aT.push(s);
            aPh.push(ph);
            aLen.push(Ls);
          }
        }
        for (let i = 0; i < SEG; i++) {
          const a = vbase + i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        vbase += (SEG + 1) * 2;
      }
    }
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  sGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sGeo.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  sGeo.setAttribute('aPh', new THREE.Float32BufferAttribute(aPh, 1));
  sGeo.setAttribute('aLen', new THREE.Float32BufferAttribute(aLen, 1));
  sGeo.setIndex(idx);
  const sMat = new THREE.MeshStandardMaterial({ map: strandTexture(renderer), vertexColors: true, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.72 });
  const su = { uTime: { value: 0 }, uWind: { value: 0.4 }, uGust: { value: 0 } };
  sMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, su);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; uniform float uGust;\nattribute float aT; attribute float aPh; attribute float aLen;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float k = pow(aT, 1.3) * aLen * 0.2;
  float g = 0.6 + 0.4 * sin(uTime * 0.9 + aPh) + 0.25 * sin(uTime * 2.1 + aPh * 1.7 + position.y * 0.5);
  float w = uWind * g;
  vec2 dir = normalize(vec2(1.0, 0.35));
  transformed.x += dir.x * w * k + sin(uTime * 2.8 + aPh * 2.0 + aT * 5.0) * 0.05 * k * (0.4 + uWind + uGust);
  transformed.z += dir.y * w * k + cos(uTime * 2.4 + aPh * 1.3 + aT * 4.0) * 0.05 * k * (0.4 + uWind + uGust);
  transformed.y += w * w * k * 0.12 * aT;
}`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.07;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  sMat.customProgramCacheKey = () => 'willow-strand-2';
  const strands = new THREE.Mesh(sGeo, sMat);
  strands.frustumCulled = false;
  spin.add(strands);

  // ---- 땅: 작은 잔디 섬 ----
  const groundY = moundHeight(GROUND_R);
  root.add(groundSoft(renderer, GROUND_R, ['#86b35a', '#6e9c48', '#5d8c3c', '#9cc56c', '#4f7c34', '#a9cd7a'], 9));
  spin.add(grassTufts(renderer, R, { radius: GROUND_R * 0.95, count: 150, height: [0.12, 0.26], groundY, palette: ['#6a9e40', '#82b450', '#557f34', '#98c462', '#acd07a'] }));

  // ---- 바람에 날리는 잎 ----
  const leaves = new Particles({
    capacity: 320,
    geometry: smallLeafGeometry(0.2, 4),
    material: leafMaterial(leafTexture(renderer), { glow: 0.2 }),
    groundY,
    colors: ['#ffffff', '#f2f8e0', '#e6f2c8', '#f8fbe8'],
    size: [0.06, 0.09],
    fall: 0.6,
    flutter: 0.4,
    spin: 6,
    settle: 6,
    bounds: 10,
  });
  spin.add(leaves.mesh);
  const blowLeaves = (n, sp = 1) => {
    for (let i = 0; i < n; i++) {
      const pts = strandPts[(Math.random() * strandPts.length) | 0];
      const p = pts[(Math.random() * pts.length) | 0];
      leaves.spawn(p.x, p.y, p.z, 0.8 * sp + Math.random() * sp, 0.2 * Math.random(), 0.3 * sp * (Math.random() - 0.3));
    }
  };

  // ---- 화면 맞춤 / 클릭 판정 ----
  const radii = [];
  let minY = 99;
  for (let i = 0; i < pos.length; i += 3 * 7) {
    radii.push(Math.hypot(pos[i], pos[i + 2]));
    minY = Math.min(minY, pos[i + 1]);
  }
  radii.sort((a, b) => a - b);
  const r98 = radii[Math.floor(radii.length * 0.98)];
  const crownTop = topY + 0.75;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const canopyHit = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hitMat);
  canopyHit.scale.set(r98 + 0.2, (crownTop - minY) / 2 + 0.2, r98 + 0.2);
  canopyHit.position.y = (crownTop + minY) / 2;
  const trunkHit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 2.4, 8), hitMat);
  trunkHit.position.y = 1.1;
  const baseHit = new THREE.Mesh(new THREE.CylinderGeometry(GROUND_R, GROUND_R, 0.3, 20), hitMat);
  baseHit.position.y = -0.05;
  spin.add(canopyHit, trunkHit, baseHit);

  // ---- 상태 ----
  let showStart = -1, showDur = 20, lastT = 0, impulse = 0, leafAcc = 0;
  const wind = { x: 1.2, y: 0.1, z: 0.4, swirl: 0, turb: 0.6 };
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  return {
    name: 'summer',
    lighting: { sky: 0xf6fbff, ground: 0x5d5638, hemi: 1.15, key: 0xfff6e0, keyI: 2.1, rimI: 0.55 },
    root,
    spin,
    hit: [canopyHit, trunkHit, baseHit],
    baseHit,
    frame: { top: crownTop + 0.45, bottom: -0.4, halfW: r98 + 0.55 },
    setSettings() {},
    resize() {},
    play(t, sec) {
      showStart = t;
      showDur = sec;
    },
    keys(t, n, enter, level) {
      const per = level === 'high' ? 0.11 : level === 'low' ? 0.035 : 0.07;
      impulse = Math.min(1.4, impulse + per * n);
      if (enter) {
        impulse = Math.min(1.8, impulse + 0.7);
        blowLeaves(6);
      }
    },
    nudge() {
      impulse = Math.min(1.4, impulse + 0.35);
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
        else e = smooth(s / 1.5) * smooth((showDur - s) / 3);
      }
      impulse *= Math.exp(-dt * 1.2);
      const breeze = 0.35 + 0.15 * Math.sin(t * 0.37) + 0.08 * Math.sin(t * 1.1);
      const gust = e * (1.9 + 0.7 * Math.sin(s * 1.2) + 0.35 * Math.sin(s * 3.1));
      su.uTime.value = t;
      su.uWind.value = breeze + gust + impulse;
      su.uGust.value = e;
      leafAcc += dt * (e * 18);
      const n = Math.floor(leafAcc);
      if (n > 0) {
        leafAcc -= n;
        blowLeaves(n, 1 + e);
      }
      wind.x = 1.0 + 2.2 * e;
      wind.z = 0.35 + 0.8 * e;
      wind.y = 0.15 + 0.4 * e;
      wind.turb = 0.6 + 1.2 * e;
      leaves.update(t, dt, wind);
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
