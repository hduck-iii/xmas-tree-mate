// 3D 전나무 + 마이크로 전구 생성
import * as THREE from './vendor/three.module.js';
import { rng, makeSprigTexture, makeFoliageTexture, makeShadowTexture } from './textures.js';
import { buildGifts } from './gifts.js';

export const TREE = { H: 10, YB: 1.2, R0: 2.85, BASE_Y: -1.55 };

export function radiusAt(y) {
  const { H, YB, R0 } = TREE;
  const t = THREE.MathUtils.clamp((y - YB) / (H - YB), 0, 1);
  return R0 * Math.pow(1 - t, 1.02) * (0.9 + 0.1 * (1 - t)) + 0.04;
}

// 가지 카드 1장: 가지 축(x)을 공유하는 평면 3장 (가운데 수평 + 좌우로 기운 2장)
function makeCardGeometry() {
  const pos = [], nor = [], uv = [], idx = [];
  const segX = 4;
  const tilts = [0, 0.62, -0.62];
  let base = 0;
  for (const tilt of tilts) {
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= segX; i++) {
        const x = i / segX;
        const a = j - 0.5; // 폭 방향 -0.5~0.5
        // 평면을 x축 기준으로 tilt만큼 회전
        let y = -a * st, z = a * ct;
        // 처짐: 끝으로 갈수록, 가장자리로 갈수록 아래로
        y -= 0.07 * x * x + 0.1 * z * z;
        pos.push(x, y, z);
        nor.push(0, ct, st);
        uv.push(x, j);
      }
    }
    for (let i = 0; i < segX; i++) {
      const a = base + i, b = base + i + 1, c = base + i + segX + 1, d = base + i + segX + 2;
      idx.push(a, c, b, b, c, d);
    }
    base += (segX + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function buildTree(renderer) {
  const { H, YB, R0, BASE_Y } = TREE;
  const R = rng(20261224);
  const group = new THREE.Group();

  // ---------- 가지 카드 배치 ----------
  const cards = []; // {pos, heading, pitch, roll, len, width, tint}
  const addCard = (p, heading, pitch, roll, len, depth) => {
    // 카드 끝이 실루엣에 얼마나 가까운지 (전구는 바깥쪽에 많이)
    const tx = p.x + Math.cos(heading) * Math.cos(pitch) * len;
    const tz = p.z + Math.sin(heading) * Math.cos(pitch) * len;
    const ty = p.y + Math.sin(pitch) * len;
    const outer = Math.min(1.2, Math.hypot(tx, tz) / Math.max(0.25, radiusAt(ty)));
    cards.push({ p: p.clone(), heading, pitch, roll, len, w: len * (0.6 + R() * 0.14), depth, outer });
  };

  const branchPath = (origin, heading, pitch0, L, droop) => {
    // s: 수평 거리 → 3D 점과 기울기
    const dir = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading));
    return (s) => {
      const k = s / L;
      const y = s * Math.tan(pitch0) - droop * k * k;
      const slope = Math.tan(pitch0) - (2 * droop * k) / L;
      return {
        p: new THREE.Vector3(origin.x + dir.x * s, origin.y + y, origin.z + dir.z * s),
        pitch: Math.atan(slope),
      };
    };
  };

  const branches = [];
  const makeBranch = (y, heading, L, main) => {
    const t = THREE.MathUtils.clamp((y - YB) / (H - YB), 0, 1);
    const pitch0 = THREE.MathUtils.lerp(-0.12, 0.55, Math.pow(t, 1.3)) + (R() - 0.5) * 0.12;
    const droop = L * (0.07 + 0.15 * (1 - t)) * (0.8 + R() * 0.4);
    const origin = new THREE.Vector3(Math.cos(heading) * 0.12, y, Math.sin(heading) * 0.12);
    const path = branchPath(origin, heading, pitch0, L, droop);
    branches.push({ path, L, heading, main });
    const sStart = L * (main ? 0.12 : 0.18);
    let side = R() < 0.5 ? 1 : -1;
    const step = THREE.MathUtils.clamp(0.1 + L * 0.025, 0.1, 0.16);
    for (let s = sStart; s < L - 0.06; s += step * (0.85 + R() * 0.3)) {
      const q = path(s);
      const k = s / L;
      const lenSub = (0.46 + 0.42 * (1 - k)) * THREE.MathUtils.clamp(L / 1.5, 0.3, 1.1) * (0.85 + R() * 0.3);
      for (const sd of [side, -side]) {
        const lat = sd * (0.5 + R() * 0.5);
        addCard(q.p, heading + lat, q.pitch * 0.6 + 0.12 + (R() - 0.5) * 0.25, (R() - 0.5) * 0.6 - sd * 0.25, lenSub, k);
      }
      if (R() < 0.8) addCard(q.p, heading + (R() - 0.5) * 0.5, q.pitch + 0.28, (R() - 0.5) * 0.5, lenSub * 0.82, k);
      if (R() < 0.45) addCard(q.p, heading + (R() - 0.5) * 0.8, q.pitch - 0.32, (R() - 0.5) * 0.5, lenSub * 0.75, k);
      side = -side;
    }
    // 가지 끝 (밖으로 삐죽)
    const end = path(L - 0.04);
    addCard(end.p, heading + (R() - 0.5) * 0.15, end.pitch + 0.05, (R() - 0.5) * 0.3, (0.6 + R() * 0.25) * THREE.MathUtils.clamp(L / 1.2, 0.35, 1), 1);
  };

  // 층층 가지(윤생): 아래는 넓고 위로 갈수록 짧게
  let y = YB;
  let whorl = 0;
  while (y < H - 0.5) {
    const r = radiusAt(y);
    const n = Math.max(5, Math.round(5 + r * 2.8));
    const off = whorl * 2.39996;
    for (let i = 0; i < n; i++) {
      const h = off + (i / n) * Math.PI * 2 + (R() - 0.5) * 0.35;
      makeBranch(y + (R() - 0.5) * 0.06, h, r * (0.92 + R() * 0.16), true);
    }
    // 층 사이 채움 가지 (두 겹)
    for (const [dy, rot] of [[0.1, 0.55], [0.2, 1.3]]) {
      const yy = y + dy;
      const nf = Math.max(3, Math.round(3 + r * 2.4));
      for (let i = 0; i < nf; i++) {
        const h = off + rot + (i / nf) * Math.PI * 2 + (R() - 0.5) * 0.6;
        makeBranch(yy, h, radiusAt(yy) * (0.6 + R() * 0.3), false);
      }
    }
    y += 0.3 + R() * 0.05;
    whorl++;
  }
  // 겉면 채움: 실루엣 바로 안쪽을 잔가지로 덮어서 풍성하게
  const SHELL = 3200;
  for (let i = 0; i < SHELL; ) {
    const yy = YB + R() * (H - 0.35 - YB);
    const r = radiusAt(yy);
    if (R() * TREE.R0 > r + 0.35) continue; // 아래쪽(넓은 곳)에 더 많이
    const th = R() * Math.PI * 2;
    const rr = r * (0.62 + R() * 0.3);
    const t = (yy - YB) / (H - YB);
    const p = new THREE.Vector3(Math.cos(th) * rr, yy, Math.sin(th) * rr);
    const len = (0.42 + R() * 0.32) * THREE.MathUtils.clamp(r / 1.4, 0.22, 1.0);
    addCard(p, th + (R() - 0.5) * 1.0, THREE.MathUtils.lerp(-0.1, 0.55, t) + (R() - 0.5) * 0.5, (R() - 0.5) * 0.8, len, 1);
    i++;
  }
  // 꼭대기 리더 (뾰족한 끝순)
  for (let i = 0; i < 9; i++) {
    const yy = H - 1.1 + i * 0.1;
    addCard(new THREE.Vector3(0, yy, 0), R() * Math.PI * 2, 0.95 + R() * 0.35, R(), (0.45 + R() * 0.2) * (1 - i * 0.06), 1);
  }
  addCard(new THREE.Vector3(0, H - 0.95, 0), 0, Math.PI / 2 - 0.02, 0, 1.05, 1);
  addCard(new THREE.Vector3(0, H - 0.9, 0), Math.PI / 2, Math.PI / 2 - 0.05, 0, 0.95, 1);

  // ---------- 카드 InstancedMesh ----------
  const sprig = makeSprigTexture(renderer);
  const cardGeo = makeCardGeometry();
  const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(cards.length), 1);
  glowAttr.setUsage(THREE.DynamicDrawUsage);
  cardGeo.setAttribute('aGlow', glowAttr);

  const cardMat = new THREE.MeshStandardMaterial({
    map: sprig,
    alphaTest: 0.5,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
  });
  const glowUniforms = {
    uGlowColor: { value: new THREE.Color(1.0, 0.74, 0.45) },
    uGlowLevel: { value: 0.5 },
  };
  cardMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlowColor = glowUniforms.uGlowColor;
    shader.uniforms.uGlowLevel = glowUniforms.uGlowLevel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGlowColor;\nuniform float uGlowLevel;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uGlowColor * (uGlowLevel * 0.28 + vGlow * 1.25);');
  };

  const cardMesh = new THREE.InstancedMesh(cardGeo, cardMat, cards.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
  const col = new THREE.Color();
  const cardMatrices = [];
  cards.forEach((cd, i) => {
    e.set(cd.roll, -cd.heading, cd.pitch, 'YZX');
    q.setFromEuler(e);
    sc.set(cd.len, cd.w, cd.w);
    m4.compose(cd.p, q, sc);
    cardMesh.setMatrixAt(i, m4);
    cardMatrices.push(m4.clone());
    // 안쪽(줄기 가까이)은 어둡게, 끝은 밝게 + 약간의 색 흔들림
    const outer = Math.min(1, cd.outer);
    const l = 0.58 + 0.42 * outer + (R() - 0.5) * 0.12;
    col.setRGB(l * (0.96 + R() * 0.06), l * (0.98 + R() * 0.05), l * (0.92 + R() * 0.06));
    cardMesh.setColorAt(i, col);
  });
  cardMesh.instanceMatrix.needsUpdate = true;
  cardMesh.instanceColor.needsUpdate = true;
  cardMesh.frustumCulled = false;
  group.add(cardMesh);

  // ---------- 줄기 / 안쪽 그늘 ----------
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.27, H - 1.6 - BASE_Y, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 })
  );
  trunk.position.y = BASE_Y + (H - 1.6 - BASE_Y) / 2;
  group.add(trunk);

  const foliage = makeFoliageTexture(renderer);
  foliage.repeat.set(9, 7);
  const coreH = H - 0.45 - YB;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(R0 * 0.74, coreH, 40, 8, true),
    new THREE.MeshStandardMaterial({ map: foliage, color: 0xb9c2ad, roughness: 1, side: THREE.DoubleSide })
  );
  core.position.y = YB + coreH / 2 - 0.05;
  group.add(core);

  // ---------- 마이크로 전구 ----------
  const LIGHT_COUNT = 5200;
  const lp = new Float32Array(LIGHT_COUNT * 3);
  const lCard = new Int32Array(LIGHT_COUNT);
  const lHN = new Float32Array(LIGHT_COUNT);
  const lTheta = new Float32Array(LIGHT_COUNT);
  const lPhase = new Float32Array(LIGHT_COUNT);
  const lSpeed = new Float32Array(LIGHT_COUNT);
  const lTone = new Float32Array(LIGHT_COUNT); // 0: 웜, 1: 쿨(살짝 초록빛 흰색)
  const lSize = new Float32Array(LIGHT_COUNT);
  const cardWeights = cards.map((c) => c.len * (0.15 + c.outer * c.outer));
  const total = cardWeights.reduce((a, b) => a + b, 0);
  const cum = [];
  cardWeights.reduce((a, b, i) => (cum[i] = a + b), 0);
  const pickCard = () => {
    const r = R() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const v = new THREE.Vector3();
  for (let i = 0; i < LIGHT_COUNT; i++) {
    let ci = -1;
    if (R() < 0.07) {
      // 안쪽 깊은 곳 (주 가지 위)
      const b = branches[(R() * branches.length) | 0];
      const s = b.L * (0.2 + R() * 0.7);
      const qq = b.path(s);
      v.copy(qq.p); v.y += 0.04;
    } else {
      ci = pickCard();
      const u = 0.3 + R() * 0.62;
      const z = (R() - 0.5) * 0.5;
      v.set(u, -0.07 * u * u - 0.1 * z * z + 0.2 + R() * 0.12, z).applyMatrix4(cardMatrices[ci]);
    }
    lp[i * 3] = v.x; lp[i * 3 + 1] = v.y; lp[i * 3 + 2] = v.z;
    lCard[i] = ci;
    lHN[i] = THREE.MathUtils.clamp((v.y - YB) / (H - YB), 0, 1);
    lTheta[i] = Math.atan2(v.z, v.x);
    lPhase[i] = R() * Math.PI * 2;
    lSpeed[i] = 2.5 + R() * 5.5;
    lTone[i] = R() < 0.13 ? 1 : 0;
    lSize[i] = 0.75 + R() * 0.55;
  }
  const lightGeo = new THREE.BufferGeometry();
  lightGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const lColor = new Float32Array(LIGHT_COUNT * 3);
  const lInt = new Float32Array(LIGHT_COUNT);
  const colorAttr = new THREE.BufferAttribute(lColor, 3).setUsage(THREE.DynamicDrawUsage);
  const intAttr = new THREE.BufferAttribute(lInt, 1).setUsage(THREE.DynamicDrawUsage);
  lightGeo.setAttribute('aColor', colorAttr);
  lightGeo.setAttribute('aIntensity', intAttr);
  lightGeo.setAttribute('aSize', new THREE.BufferAttribute(lSize, 1));

  const lightMat = new THREE.ShaderMaterial({
    uniforms: {
      uScale: { value: 500 },
      uSize: { value: 0.26 },
      uMinPx: { value: 2.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aIntensity;
      attribute float aSize;
      uniform float uScale;
      uniform float uSize;
      uniform float uMinPx;
      varying vec3 vColor;
      varying float vI;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vColor = aColor;
        vI = aIntensity;
        float px = uSize * aSize * (0.55 + 0.45 * clamp(aIntensity, 0.0, 2.0)) * uScale / -mv.z;
        gl_PointSize = max(px, uMinPx);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vI;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float core = exp(-r * r * 16.0);
        float halo = exp(-r * r * 4.5) * 0.34 + exp(-r * 3.0) * 0.1;
        float g = (core * 1.6 + halo) * vI;
        vec3 c = mix(vColor, vec3(1.0), clamp(core * vI * 0.55, 0.0, 0.8));
        gl_FragColor = vec4(c * g, clamp(g * 0.42, 0.0, 1.0));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const lights = new THREE.Points(lightGeo, lightMat);
  lights.renderOrder = 10;
  lights.frustumCulled = false;
  group.add(lights);

  // ---------- 선물상자 ----------
  group.add(buildGifts(renderer, BASE_Y));

  // ---------- 클릭 판정용 보이지 않는 도형 ----------
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const treeHit = new THREE.Mesh(new THREE.ConeGeometry(R0 * 1.08, H - YB + 1.0, 16), hitMat);
  treeHit.position.y = YB - 0.5 + (H - YB + 1.0) / 2;
  const baseH = YB - 0.5 - BASE_Y;
  const baseHit = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, baseH, 20), hitMat);
  baseHit.position.y = BASE_Y + baseH / 2;
  group.add(treeHit, baseHit);

  return {
    group,
    cardMesh,
    glowAttr,
    glowUniforms,
    lights,
    lightMat,
    hit: { tree: treeHit, base: baseHit },
    L: { count: LIGHT_COUNT, card: lCard, hN: lHN, theta: lTheta, phase: lPhase, speed: lSpeed, tone: lTone, color: lColor, intensity: lInt, colorAttr, intAttr },
    cardCount: cards.length,
  };
}

export function buildShadow() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 7.4),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false, opacity: 0.9 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = TREE.BASE_Y - 0.01;
  return m;
}
