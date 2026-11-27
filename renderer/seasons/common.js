// 계절 나무들이 함께 쓰는 도구: 텍스처, 가지(튜브), 잎/꽃 카드, 떨어지는 입자, 땅
import * as THREE from '../vendor/three.module.js';
import { rng } from '../textures.js';

export { rng };
const UP = new THREE.Vector3(0, 1, 0);
const XAX = new THREE.Vector3(1, 0, 0);

export function canvasTex(renderer, w, h, draw, { repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------- 나무껍질 ----------------
export function barkTexture(renderer, { base = [70, 56, 48], streak = 0.35, lenticel = false, seed = 1 } = {}) {
  return canvasTex(
    renderer,
    256,
    512,
    (g, W, H) => {
      const R = rng(seed);
      g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      g.fillRect(0, 0, W, H);
      // 세로 결
      for (let i = 0; i < 260; i++) {
        const x = R() * W;
        const l = 0.6 + R() * 0.8;
        g.strokeStyle = `rgba(${(base[0] * l) | 0},${(base[1] * l) | 0},${(base[2] * l) | 0},${0.35 + R() * 0.4})`;
        g.lineWidth = 1 + R() * 3;
        g.beginPath();
        let y = R() * H - 40;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          y += 15 + R() * 30;
          g.lineTo(x + (R() - 0.5) * 6, y);
        }
        g.stroke();
      }
      // 깊은 골
      g.strokeStyle = `rgba(20,14,10,${streak})`;
      for (let i = 0; i < 40; i++) {
        const x = R() * W;
        g.lineWidth = 2 + R() * 3;
        g.beginPath();
        g.moveTo(x, -10);
        let y = -10;
        let xx = x;
        while (y < H + 10) {
          y += 20 + R() * 40;
          xx += (R() - 0.5) * 10;
          g.lineTo(xx, y);
        }
        g.stroke();
      }
      // 벚나무 특유의 가로 껍질눈
      if (lenticel) {
        for (let i = 0; i < 160; i++) {
          const x = R() * W, y = R() * H;
          g.fillStyle = `rgba(${150 + R() * 40},${120 + R() * 30},${100 + R() * 20},${0.35 + R() * 0.35})`;
          g.fillRect(x, y, 8 + R() * 22, 1.5 + R() * 2);
        }
      }
      // 이음매 없이: 가장자리 섞기
      const img = g.getImageData(0, 0, W, H);
      const edge = 12;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < edge; x++) {
          const a = x / edge;
          const i1 = (y * W + x) * 4, i2 = (y * W + (W - edge + x)) * 4;
          for (let c = 0; c < 3; c++) {
            const v = img.data[i1 + c] * a + img.data[i2 + c] * (1 - a);
            img.data[i1 + c] = v;
          }
        }
      g.putImageData(img, 0, 0);
    },
    { repeat: true }
  );
}

// ---------------- 가지 만들기 ----------------
// levels[0]이 줄기. 각 단계: count(자식 수), at(부모의 어디서), angle(갈라지는 각), len(길이 비), radius(굵기 비), up(위로/아래로 휘는 정도), wobble(구불거림)
export function grow(R, spec) {
  const segs = [];
  const tips = [];
  const nodes = [];
  const steps = 5;
  function branch(p0, dir, len, r0, level) {
    const L = spec.levels[level];
    const pts = [p0.clone()];
    let p = p0.clone();
    const d = dir.clone().normalize();
    for (let i = 1; i <= steps; i++) {
      d.x += (R() - 0.5) * (L.wobble ?? 0.15);
      d.y += (R() - 0.5) * (L.wobble ?? 0.15) + (L.up ?? 0) * 0.22;
      d.z += (R() - 0.5) * (L.wobble ?? 0.15);
      d.normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    const r1 = Math.max(0.006, r0 * (L.taper ?? 0.55));
    segs.push({ pts, r0, r1 });
    nodes.push({ pts, level, r0, r1, len });
    const next = spec.levels[level + 1];
    if (!next) {
      tips.push({ p: pts[steps].clone(), dir: d.clone(), level });
      return;
    }
    const n = Math.round(next.count[0] + R() * (next.count[1] - next.count[0]));
    const twist = R() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const t = next.at[0] + (n > 1 ? (k / (n - 1)) * (next.at[1] - next.at[0]) : R() * (next.at[1] - next.at[0]));
      const fi = Math.min(steps - 0.001, t * steps);
      const i0 = Math.floor(fi);
      const f = fi - i0;
      const cp = pts[i0].clone().lerp(pts[i0 + 1], f);
      const tan = pts[i0 + 1].clone().sub(pts[i0]).normalize();
      const perp = new THREE.Vector3().crossVectors(tan, Math.abs(tan.y) < 0.9 ? UP : XAX).normalize();
      perp.applyAxisAngle(tan, twist + (k / n) * Math.PI * 2 + (R() - 0.5) * 0.9);
      const ang = THREE.MathUtils.lerp(next.angle[0], next.angle[1], R());
      const cd = tan.clone().applyAxisAngle(perp, ang);
      cd.y += next.upBias ?? 0;
      cd.normalize();
      const clen = len * THREE.MathUtils.lerp(next.len[0], next.len[1], R());
      const cr = THREE.MathUtils.lerp(r0, r1, t) * (next.radius ?? 0.62);
      branch(cp, cd, clen, cr, level + 1);
    }
    if (L.keepTip) tips.push({ p: pts[steps].clone(), dir: d.clone(), level });
  }
  branch(spec.origin, spec.dir, spec.levels[0].length, spec.levels[0].radius, 0);
  return { segs, tips, nodes };
}

// 가지 → 끝이 가늘어지는 관 모양 메시
export function tubeGeometry(segs) {
  const pos = [], nor = [], uv = [], idx = [];
  let base = 0;
  const N = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), prevN = new THREE.Vector3();
  for (const s of segs) {
    const curve = new THREE.CatmullRomCurve3(s.pts, false, 'centripetal');
    const len = curve.getLength();
    const n = Math.max(2, Math.ceil(len / 0.2));
    const radial = s.r0 > 0.2 ? 10 : s.r0 > 0.08 ? 7 : s.r0 > 0.03 ? 5 : 4;
    const uRep = Math.max(1, Math.round(s.r0 * 8));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = curve.getPointAt(t);
      curve.getTangentAt(t, T);
      if (i === 0) {
        N.crossVectors(T, Math.abs(T.y) < 0.9 ? UP : XAX).normalize();
      } else {
        // 평행 이동으로 꼬임 최소화
        N.copy(prevN).sub(T.clone().multiplyScalar(prevN.dot(T))).normalize();
      }
      prevN.copy(N);
      B.crossVectors(T, N).normalize();
      const r = THREE.MathUtils.lerp(s.r0, s.r1, Math.pow(t, 0.9));
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const cx = Math.cos(a), sy = Math.sin(a);
        const nx = N.x * cx + B.x * sy, ny = N.y * cx + B.y * sy, nz = N.z * cx + B.z * sy;
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        nor.push(nx, ny, nz);
        uv.push((j / radial) * uRep, (t * len) / 1.2);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < radial; j++) {
        const a = base + i * (radial + 1) + j;
        const b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    base += (n + 1) * (radial + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// 가지 위의 점 고르기
export function pointOnNode(node, t) {
  const pts = node.pts;
  const fi = Math.min(pts.length - 1.001, t * (pts.length - 1));
  const i0 = Math.floor(fi);
  return pts[i0].clone().lerp(pts[i0 + 1], fi - i0);
}

// ---------------- 잎/꽃 카드 ----------------
// planes: 길이축(x)을 기준으로 기울인 평면 각도들. center면 카드 중심이 원점
export function cardGeometry({ planes = [0, 1.1], center = false, bend = 0.06, seg = 3 } = {}) {
  const pos = [], nor = [], uv = [], idx = [];
  let base = 0;
  for (const tilt of planes) {
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let j = 0; j <= 1; j++)
      for (let i = 0; i <= seg; i++) {
        const u = i / seg;
        const x = center ? u - 0.5 : u;
        const a = j - 0.5;
        let y = -a * st, z = a * ct;
        y -= bend * (center ? 4 * (u - 0.5) * (u - 0.5) : u * u) + bend * 0.8 * z * z;
        pos.push(x, y, z);
        nor.push(0, ct, st);
        uv.push(u, j);
      }
    for (let i = 0; i < seg; i++) {
      const a = base + i, c = base + i + seg + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    base += (seg + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// 바람 흔들림 + 아틀라스(텍스처 여러 장)를 지원하는 재질
export function swayMaterial(map, { atlas = 1, roughness = 0.75, alphaTest = 0.5, swayBase = 0, swayRange = 1, swayAmp = 0.1, transmit = 0, radial = null, radialMix = 0.85 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    map,
    alphaTest,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness,
    metalness: 0,
  });
  const u = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uSwayBase: { value: swayBase },
    uSwayRange: { value: swayRange },
    uSwayAmp: { value: swayAmp },
    uTransmit: { value: transmit },
    uCenter: { value: radial && radial.isVector3 ? radial.clone() : new THREE.Vector3() },
    uRadialMix: { value: radialMix },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime; uniform float uWind; uniform float uSwayBase; uniform float uSwayRange; uniform float uSwayAmp;
uniform vec3 uCenter; uniform float uRadialMix;
${radial === 'attr' ? 'attribute vec3 aCenter;' : ''}
${atlas > 1 ? 'attribute float aVar;' : ''}`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
${atlas > 1 ? `#ifdef USE_MAP
  vMapUv.x = (vMapUv.x + aVar) / ${atlas.toFixed(1)};
#endif` : ''}`
      )
      .replace(
        '#include <defaultnormal_vertex>',
        radial
          ? `#include <defaultnormal_vertex>
#ifdef USE_INSTANCING
  {
    // 잎/꽃 덩어리를 구름처럼: 법선을 수관 중심에서 바깥으로
    vec3 rn = normalize(instanceMatrix[3].xyz - ${radial === 'attr' ? 'aCenter' : 'uCenter'} + vec3(0.0, 0.35, 0.0));
    transformedNormal = normalize(mix(transformedNormal, normalMatrix * rn, uRadialMix));
  }
#endif`
          : '#include <defaultnormal_vertex>'
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  vec3 ip = instanceMatrix[3].xyz;
#else
  vec3 ip = vec3(0.0);
#endif
float hS = clamp((mvPosition.y - uSwayBase) / uSwayRange, 0.0, 1.0);
float ph = ip.x * 0.8 + ip.z * 1.1 + ip.y * 0.45;
float w = uWind * uSwayAmp * hS;
mvPosition.x += (sin(uTime * 1.3 + ph) * 0.55 + sin(uTime * 2.9 + ph * 1.7) * 0.2 + 0.45) * w;
mvPosition.z += (cos(uTime * 1.05 + ph * 1.3) * 0.5) * w;
mvPosition.y += sin(uTime * 3.3 + ph * 2.0) * 0.12 * w;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`
      );
    if (radial) {
      // 양면 모두 같은 법선을 쓰게 (뒷면이 칙칙하게 어두워지지 않도록)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')
      );
    }
    if (transmit > 0) {
      // 잎 뒷면으로 빛이 비치는 느낌 (역광일 때 밝게)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTransmit;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uTransmit;'
        );
    }
  };
  m.customProgramCacheKey = () => `sway-${atlas}-${transmit > 0}-${radial === 'attr' ? 'attr' : !!radial}`;
  return m;
}

// 카드 배치 → InstancedMesh
export function cardMesh(geo, mat, cards, R, { atlas = 1 } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, cards.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  const col = new THREE.Color();
  const vars = new Float32Array(cards.length);
  cards.forEach((c, i) => {
    if (c.q) q.copy(c.q);
    else {
      e.set(c.roll ?? 0, -(c.heading ?? 0), c.pitch ?? 0, 'YZX');
      q.setFromEuler(e);
    }
    s.set(c.len, c.w ?? c.len, c.w ?? c.len);
    m4.compose(c.p, q, s);
    mesh.setMatrixAt(i, m4);
    const l = c.light ?? 1;
    col.setRGB(l * (c.tint?.[0] ?? 1), l * (c.tint?.[1] ?? 1), l * (c.tint?.[2] ?? 1));
    mesh.setColorAt(i, col);
    vars[i] = c.v ?? (atlas > 1 ? Math.floor(R() * atlas) : 0);
  });
  if (atlas > 1) geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(vars, 1));
  if (cards.length && cards[0].center) {
    const ce = new Float32Array(cards.length * 3);
    cards.forEach((c, i) => ce.set([c.center.x, c.center.y, c.center.z], i * 3));
    geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(ce, 3));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

// 무작위 방향(바깥쪽을 조금 더 향하게)
export function outwardQuat(R, outward, spread = 1.2) {
  const d = outward.clone().normalize();
  d.x += (R() - 0.5) * spread;
  d.y += (R() - 0.5) * spread + 0.15;
  d.z += (R() - 0.5) * spread;
  d.normalize();
  // 카드의 법선(y축)을 d 쪽으로, 그 축으로 한 바퀴 무작위 회전
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  const spin = new THREE.Quaternion().setFromAxisAngle(d, R() * Math.PI * 2);
  return spin.multiply(q);
}

// ---------------- 떨어지는/날리는 입자 (꽃잎·잎) ----------------
export class Particles {
  constructor({ capacity, geometry, material, groundY, colors, size = [0.1, 0.16], fall = 0.5, flutter = 0.6, spin = 3, settle = 8, bounds = 9 }) {
    this.cap = capacity;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.groundY = groundY; // (x,z) => y
    this.colors = colors.map((c) => new THREE.Color(c));
    this.size = size;
    this.fall = fall;
    this.flutter = flutter;
    this.spinRate = spin;
    this.settle = settle;
    this.bounds = bounds;
    this.p = new Float32Array(capacity * 3);
    this.v = new Float32Array(capacity * 3);
    this.r = new Float32Array(capacity * 3);
    this.w = new Float32Array(capacity * 3);
    this.sz = new Float32Array(capacity);
    this.ph = new Float32Array(capacity);
    this.st = new Uint8Array(capacity); // 0 없음, 1 날기, 2 내려앉음
    this.age = new Float32Array(capacity);
    this.next = 0;
    this.alive = 0;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, this.colors[i % this.colors.length]);
    }
    this.mesh.instanceColor.needsUpdate = true;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._t = new THREE.Vector3();
    this._dirty = true;
  }

  spawn(x, y, z, vx = 0, vy = 0, vz = 0) {
    // 빈 자리 찾기 (가득 차면 가장 오래된 자리 재사용)
    let i = -1;
    for (let k = 0; k < this.cap; k++) {
      const j = (this.next + k) % this.cap;
      if (this.st[j] !== 1) {
        i = j;
        break;
      }
    }
    if (i < 0) i = this.next;
    this.next = (i + 1) % this.cap;
    const R = Math.random;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.r.set([R() * 6.28, R() * 6.28, R() * 6.28], i * 3);
    const s = this.spinRate;
    this.w.set([(R() - 0.5) * s, (R() - 0.5) * s, (R() - 0.5) * s], i * 3);
    this.sz[i] = this.size[0] + R() * (this.size[1] - this.size[0]);
    this.ph[i] = R() * 100;
    this.st[i] = 1;
    this.age[i] = 0;
    this._dirty = true;
  }

  get flying() {
    let n = 0;
    for (let i = 0; i < this.cap; i++) if (this.st[i] === 1) n++;
    return n;
  }

  update(t, dt, wind) {
    // wind: {x, y, z, swirl, turb}
    const { p, v, r, w, st, age, sz, ph } = this;
    const m = this._m, q = this._q, e = this._e, s = this._s, tr = this._t;
    let any = false;
    const drag = 1.6;
    for (let i = 0; i < this.cap; i++) {
      const k = st[i];
      if (k === 0) continue;
      any = true;
      const i3 = i * 3;
      if (k === 1) {
        const x = p[i3], y = p[i3 + 1], z = p[i3 + 2];
        const f = this.flutter;
        const tx = wind.x + Math.sin(t * 1.7 + ph[i]) * f + (wind.swirl ? -z * wind.swirl : 0) + (wind.turb ? Math.sin(t * 3.1 + ph[i] * 2 + y) * wind.turb : 0);
        const tz = wind.z + Math.cos(t * 1.3 + ph[i] * 1.3) * f + (wind.swirl ? x * wind.swirl : 0) + (wind.turb ? Math.cos(t * 2.7 + ph[i] + x) * wind.turb : 0);
        const ty = -this.fall + (wind.y || 0) + Math.sin(t * 2.3 + ph[i] * 0.7) * f * 0.5;
        v[i3] += (tx - v[i3]) * drag * dt;
        v[i3 + 1] += (ty - v[i3 + 1]) * drag * dt;
        v[i3 + 2] += (tz - v[i3 + 2]) * drag * dt;
        p[i3] += v[i3] * dt;
        p[i3 + 1] += v[i3 + 1] * dt;
        p[i3 + 2] += v[i3 + 2] * dt;
        r[i3] += w[i3] * dt;
        r[i3 + 1] += w[i3 + 1] * dt;
        r[i3 + 2] += w[i3 + 2] * dt;
        const gy = this.groundY(p[i3], p[i3 + 2]);
        if (gy !== null && p[i3 + 1] <= gy + 0.01) {
          p[i3 + 1] = gy + 0.012 + Math.random() * 0.01;
          st[i] = 2;
          age[i] = 0;
          // 바닥에 눕히기
          r[i3] = -Math.PI / 2 + (Math.random() - 0.5) * 0.4;
          r[i3 + 2] = (Math.random() - 0.5) * 0.4;
        } else if (Math.abs(p[i3]) > this.bounds || Math.abs(p[i3 + 2]) > this.bounds || p[i3 + 1] < -6 || p[i3 + 1] > 20) {
          st[i] = 0;
        }
      } else {
        age[i] += dt;
        if (age[i] > this.settle + 1.2) st[i] = 0;
      }
      if (st[i] === 0) {
        m.makeScale(0, 0, 0);
      } else {
        const fade = st[i] === 2 && age[i] > this.settle ? 1 - (age[i] - this.settle) / 1.2 : 1;
        e.set(r[i3], r[i3 + 1], r[i3 + 2]);
        q.setFromEuler(e);
        const k2 = sz[i] * Math.max(0, fade);
        s.set(k2, k2, k2);
        tr.set(p[i3], p[i3 + 1], p[i3 + 2]);
        m.compose(tr, q, s);
      }
      this.mesh.setMatrixAt(i, m);
    }
    if (any || this._dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this._dirty = false;
    }
    this.alive = any;
  }

  clear() {
    this.st.fill(0);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.cap; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// 작은 평면(꽃잎/잎 한 장) — 살짝 휘어 있음
export function smallLeafGeometry(curl = 0.15, aspect = 1) {
  const g = new THREE.PlaneGeometry(1, aspect, 4, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, curl * (x * x * 2 + y * y * 0.6));
  }
  g.computeVertexNormals();
  return g;
}

export function leafMaterial(map, { roughness = 0.7, glow = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness, metalness: 0 });
  if (glow > 0) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)};`
      );
    };
    m.customProgramCacheKey = () => 'leaf-glow-' + glow;
  }
  return m;
}

// ---------------- 땅 ----------------
export function groundSoft(renderer, radius, colors, seed = 3) {
  // 가장자리가 부드럽게 사라지는 둥근 땅
  const tex = canvasTex(renderer, 512, 512, (g, W, H) => {
    const R = rng(seed);
    const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    grd.addColorStop(0, colors[0]);
    grd.addColorStop(0.75, colors[1]);
    grd.addColorStop(1, colors[1]);
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * W * 0.5;
      const x = W / 2 + Math.cos(a) * rr, y = H / 2 + Math.sin(a) * rr;
      g.fillStyle = colors[2 + ((R() * (colors.length - 2)) | 0)];
      g.globalAlpha = 0.25 + R() * 0.5;
      g.fillRect(x, y, 1 + R() * 3, 1 + R() * 3);
    }
    g.globalAlpha = 1;
    // 가장자리 투명
    const img = g.getImageData(0, 0, W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - W / 2, y - H / 2) / (W / 2);
        const a = d < 0.78 ? 1 : Math.max(0, 1 - (d - 0.78) / 0.22);
        img.data[(y * W + x) * 4 + 3] = 255 * a * a;
      }
    g.putImageData(img, 0, 0);
  });
  const geo = new THREE.CircleGeometry(radius, 64, 0, Math.PI * 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const d = Math.hypot(x, y) / radius;
    pos.setZ(i, 0.12 * Math.max(0, 1 - d * d));
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false }));
  mesh.renderOrder = -1;
  return mesh;
}

export function moundHeight(radius) {
  return (x, z) => {
    const d = Math.hypot(x, z) / radius;
    return d > 1 ? null : 0.12 * Math.max(0, 1 - d * d);
  };
}

// 풀 덤불 카드
export function grassTexture(renderer, seed = 5, palette = ['#5f8a3a', '#78a34a', '#4c7330', '#8fb85a', '#a9c46a']) {
  return canvasTex(renderer, 256, 256, (g, W, H) => {
    const R = rng(seed);
    g.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const x = W * 0.38 + R() * W * 0.24;
      const h = H * (0.35 + R() * 0.6);
      const lean = (x - W / 2) * 2.2 + (R() - 0.5) * 50;
      g.strokeStyle = palette[(R() * palette.length) | 0];
      g.lineWidth = 1.6 + R() * 1.4;
      g.beginPath();
      g.moveTo(x, H);
      g.quadraticCurveTo(x + lean * 0.25, H - h * 0.65, x + lean, H - h);
      g.stroke();
    }
  });
}

export function grassTufts(renderer, R, { radius, count, height = [0.25, 0.45], groundY, palette }) {
  const tex = grassTexture(renderer, 5, palette);
  const mat = swayMaterial(tex, { roughness: 0.9, alphaTest: 0.35, swayAmp: 0.06, swayBase: -2, swayRange: 1 });
  const geo = cardGeometry({ planes: [Math.PI / 2, Math.PI / 2 + 1.05, Math.PI / 2 - 1.05], center: false, bend: 0 });
  // 카드 x축을 위로 세우기
  const cards = [];
  const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  for (let i = 0; i < count; i++) {
    const a = R() * Math.PI * 2;
    const rr = radius * Math.sqrt(0.15 + R() * 0.85);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const gy = groundY(x, z) ?? 0;
    const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * Math.PI * 2).multiply(up);
    const h = height[0] + R() * (height[1] - height[0]);
    cards.push({ p: new THREE.Vector3(x, gy - 0.02, z), q: qq, len: h, w: h * 0.9, light: 0.85 + R() * 0.3 });
  }
  return cardMesh(geo, mat, cards, R);
}

export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        for (const k of ['map', 'bumpMap', 'alphaMap', 'emissiveMap', 'normalMap', 'envMap']) if (m[k]) m[k].dispose();
        m.dispose();
      }
    }
  });
}
