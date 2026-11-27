// 봄: 벚꽃나무 + 꽃잎 날리기
import * as THREE from '../vendor/three.module.js';
import {
  rng, canvasTex, barkTexture, grow, tubeGeometry, pointOnNode, cardGeometry, swayMaterial, cardMesh, outwardQuat,
  Particles, smallLeafGeometry, leafMaterial, groundSoft, moundHeight, grassTufts, disposeTree,
} from './common.js';

const GROUND_R = 3.9;

function petalPath(g, r) {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-0.5 * r, -0.22 * r, -0.6 * r, -0.86 * r, -0.13 * r, -r);
  g.lineTo(0, -0.86 * r);
  g.lineTo(0.13 * r, -r);
  g.bezierCurveTo(0.6 * r, -0.86 * r, 0.5 * r, -0.22 * r, 0, 0);
  g.closePath();
}

function drawFlower(g, R, cx, cy, r, pink) {
  const rot = R() * Math.PI * 2;
  g.save();
  g.translate(cx, cy);
  for (let k = 0; k < 5; k++) {
    g.save();
    g.rotate(rot + (k * Math.PI * 2) / 5 + (R() - 0.5) * 0.15);
    const rr = r * (0.92 + R() * 0.12);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, rr);
    grd.addColorStop(0, 'rgb(253,238,243)');
    grd.addColorStop(0.5, `rgb(${253},${232 - pink * 18 | 0},${238 - pink * 12 | 0})`);
    grd.addColorStop(1, `rgb(${248 - pink * 6 | 0},${196 - pink * 40 | 0},${214 - pink * 26 | 0})`);
    g.fillStyle = grd;
    petalPath(g, rr);
    g.fill();
    g.strokeStyle = 'rgba(214,140,168,0.35)';
    g.lineWidth = 1;
    g.stroke();
    // 꽃잎 결
    g.strokeStyle = 'rgba(230,170,195,0.35)';
    g.lineWidth = 0.8;
    for (const s of [-0.2, 0, 0.2]) {
      g.beginPath();
      g.moveTo(0, -0.15 * rr);
      g.quadraticCurveTo(s * rr * 0.8, -0.55 * rr, s * rr, -0.85 * rr);
      g.stroke();
    }
    g.restore();
  }
  // 가운데
  const cg = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.3);
  cg.addColorStop(0, 'rgba(232,120,155,0.85)');
  cg.addColorStop(1, 'rgba(250,215,228,0)');
  g.fillStyle = cg;
  g.beginPath();
  g.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  g.fill();
  // 수술
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + R() * 0.3;
    const l = r * (0.3 + R() * 0.14);
    g.strokeStyle = 'rgba(236,160,185,0.7)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.08, Math.sin(a) * r * 0.08);
    g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
    g.stroke();
    g.fillStyle = R() < 0.6 ? 'rgba(240,205,120,0.9)' : 'rgba(232,140,165,0.9)';
    g.beginPath();
    g.arc(Math.cos(a) * l, Math.sin(a) * l, 1.3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function blossomAtlas(renderer) {
  return canvasTex(renderer, 1024, 512, (g) => {
    const R = rng(41);
    for (let v = 0; v < 2; v++) {
      const ox = v * 512, S = 512;
      const cx = ox + S / 2, cy = S / 2;
      // 꽃 (뒤 → 앞)
      const fl = [];
      for (let i = 0; i < 30; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * S * 0.29;
        fl.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: S * (0.075 + R() * 0.035), pink: R() * R() });
      }
      fl.sort((a, b) => a.y - b.y);
      for (const f of fl) drawFlower(g, R, f.x, f.y, f.r, f.pink);
      // 꽃봉오리
      for (let i = 0; i < 3; i++) {
        const a = R() * Math.PI * 2, d = S * (0.33 + R() * 0.04);
        g.fillStyle = `rgb(${232 + R() * 15 | 0},${120 + R() * 40 | 0},${152 + R() * 30 | 0})`;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 9, 13, a, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

function petalTexture(renderer) {
  return canvasTex(renderer, 128, 128, (g) => {
    g.translate(64, 118);
    const grd = g.createRadialGradient(0, 0, 0, 0, -40, 110);
    grd.addColorStop(0, 'rgb(250,210,225)');
    grd.addColorStop(0.5, 'rgb(255,236,242)');
    grd.addColorStop(1, 'rgb(246,190,210)');
    g.fillStyle = grd;
    petalPath(g, 108);
    g.fill();
    g.strokeStyle = 'rgba(220,150,175,0.5)';
    g.lineWidth = 2;
    g.stroke();
  });
}

export function createSpring(renderer) {
  const R = rng(20260401);
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  // ---- 가지 ----
  const tree = grow(R, {
    origin: new THREE.Vector3(0, -0.1, 0),
    dir: new THREE.Vector3(0.07, 1, 0.03),
    levels: [
      { length: 2.6, radius: 0.33, taper: 0.62, wobble: 0.06 },
      { count: [4, 5], at: [0.78, 1.0], angle: [0.6, 0.9], len: [0.85, 1.0], radius: 0.68, up: 0.02, wobble: 0.12, taper: 0.55, upBias: 0.12 },
      { count: [2, 3], at: [0.4, 1.0], angle: [0.3, 0.65], len: [0.55, 0.7], radius: 0.62, up: -0.03, wobble: 0.18, taper: 0.55 },
      { count: [2, 3], at: [0.3, 1.0], angle: [0.4, 0.8], len: [0.55, 0.72], radius: 0.6, up: -0.05, wobble: 0.22, taper: 0.5 },
      { count: [2, 3], at: [0.25, 1.0], angle: [0.45, 0.9], len: [0.5, 0.68], radius: 0.6, up: -0.06, wobble: 0.28, taper: 0.45 },
    ],
  });
  const bark = barkTexture(renderer, { base: [138, 110, 102], lenticel: true, seed: 12 });
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 1.4, roughness: 0.95, color: 0xffffff });
  spin.add(new THREE.Mesh(tubeGeometry(tree.segs), barkMat));

  // ---- 꽃송이 카드 ----
  const center = new THREE.Vector3();
  tree.tips.forEach((t) => center.add(t.p));
  center.divideScalar(tree.tips.length);
  center.y -= 0.6;
  const cards = [];
  const canopyPts = [];
  const addCard = (p, size) => {
    const out = p.clone().sub(center);
    const q = outwardQuat(R, out, 1.6);
    const pinkish = R();
    cards.push({ p, q, len: size, w: size, light: 1, tint: [1, 0.985 - pinkish * 0.07, 0.99 - pinkish * 0.05] });
    canopyPts.push(p);
  };
  for (const n of tree.nodes) {
    if (n.level < 2) continue;
    const per = n.level === 2 ? 1 : n.level === 3 ? 2 : 3;
    const steps = Math.max(1, Math.round(n.len / 0.2));
    for (let i = 0; i <= steps; i++) {
      const t = 0.15 + (i / steps) * 0.85;
      const base = pointOnNode(n, t);
      for (let k = 0; k < per; k++) {
        const off = new THREE.Vector3(R() - 0.5, (R() - 0.3) * 0.8, R() - 0.5).multiplyScalar(0.25 + n.level * 0.08);
        addCard(base.clone().add(off), 0.5 + R() * 0.32);
      }
    }
  }
  for (const tp of tree.tips) {
    for (let k = 0; k < 16; k++) {
      const off = new THREE.Vector3(R() - 0.5, (R() - 0.35) * 0.9, R() - 0.5).normalize().multiplyScalar(Math.sqrt(R()) * 0.6);
      addCard(tp.p.clone().add(off).addScaledVector(tp.dir, 0.15), 0.55 + R() * 0.3);
    }
  }
  // 둥근 우산 모양으로 빈틈 채우기
  {
    let rx = 0, top = 0;
    for (const c of cards) {
      rx = Math.max(rx, Math.hypot(c.p.x - center.x, c.p.z - center.z));
      top = Math.max(top, c.p.y);
    }
    rx *= 0.92;
    const ry = (top - center.y) * 0.95;
    // 꽃 뭉치 중심을 지붕 위에 흩어 놓고, 뭉치마다 꽃송이를 몰아서 → 송이송이 뭉친 덩어리 + 사이사이 그늘진 틈
    const clumps = [];
    for (let i = 0; i < 52; i++) {
      const th = R() * Math.PI * 2;
      const ph = Math.acos(1 - R() * 1.3);
      const k = 0.78 + R() * 0.22;
      const c = new THREE.Vector3(
        center.x + Math.sin(ph) * Math.cos(th) * rx * k,
        center.y + Math.cos(ph) * ry * k + 0.25,
        center.z + Math.sin(ph) * Math.sin(th) * rx * k
      );
      const tp = tree.tips[(R() * tree.tips.length) | 0].p;
      c.lerp(tp, 0.2 * R());
      clumps.push({ c, r: 0.55 + R() * 0.45 });
    }
    for (const cl of clumps) {
      const n = Math.round(14 + cl.r * 16);
      const outDir = cl.c.clone().sub(center).normalize();
      for (let k = 0; k < n; k++) {
        const off = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(Math.cbrt(R()) * cl.r);
        off.addScaledVector(outDir, cl.r * 0.25); // 바깥쪽으로 볼록
        addCard(cl.c.clone().add(off), 0.5 + R() * 0.28);
      }
    }
  }
  // 그늘: 아래쪽·안쪽은 어둡게, 위·바깥은 밝게
  {
    let top = 0, bot = 99, rmax = 0;
    for (const c of cards) {
      top = Math.max(top, c.p.y);
      bot = Math.min(bot, c.p.y);
      rmax = Math.max(rmax, c.p.clone().sub(center).length());
    }
    for (const c of cards) {
      const hN = (c.p.y - bot) / Math.max(0.1, top - bot);
      const rN = c.p.clone().sub(center).length() / rmax;
      c.light = THREE.MathUtils.clamp(0.66 + 0.24 * hN + 0.22 * rN, 0.62, 1.1) * (0.95 + R() * 0.1);
    }
  }
  const blossomTex = blossomAtlas(renderer);
  let maxR = 0, maxY = 0, minY = 99;
  for (const c of cards) {
    maxR = Math.max(maxR, Math.hypot(c.p.x, c.p.z) + c.len * 0.5);
    maxY = Math.max(maxY, c.p.y + c.len * 0.5);
    minY = Math.min(minY, c.p.y);
  }
  // 가장 바깥 몇 개 카드 때문에 나무가 작아지지 않도록 97% 지점 기준으로 화면 맞춤
  const radii = cards.map((c) => Math.hypot(c.p.x, c.p.z)).sort((a, b) => a - b);
  const r97 = radii[Math.floor(radii.length * 0.97)];
  const blossomMat = swayMaterial(blossomTex, { atlas: 2, roughness: 0.7, alphaTest: 0.42, swayBase: 2.4, swayRange: maxY - 2.4, swayAmp: 0.09, transmit: 0.14, radial: center, radialMix: 0.6 });
  const blossoms = cardMesh(cardGeometry({ planes: [0, 1.05, -1.05], center: true, bend: 0.12 }), blossomMat, cards, R, { atlas: 2 });
  spin.add(blossoms);

  // ---- 땅 (잔디 + 떨어진 꽃잎) ----
  const groundY = moundHeight(GROUND_R);
  root.add(groundSoft(renderer, GROUND_R, ['#83ad5c', '#6f9a4b', '#5c8a3e', '#93bf68', '#4e7a35', '#a6c878'], 7));
  spin.add(grassTufts(renderer, R, { radius: GROUND_R * 0.95, count: 150, height: [0.12, 0.24], groundY, palette: ['#6a9a45', '#7fae55', '#577f37', '#93c066', '#a8cd78'] }));
  const petalTex = petalTexture(renderer);
  const petalGeo = smallLeafGeometry(0.22, 0.95);
  const petalMat = leafMaterial(petalTex, { roughness: 0.6, glow: 0.35 });
  {
    const fallen = [];
    for (let i = 0; i < 420; i++) {
      const a = R() * Math.PI * 2, rr = GROUND_R * 0.92 * Math.pow(R(), 0.7);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + (R() - 0.5) * 0.4, R() * 6.28, (R() - 0.5) * 0.4, 'YXZ'));
      const s = 0.1 + R() * 0.06;
      fallen.push({ p: new THREE.Vector3(x, (groundY(x, z) ?? 0) + 0.015, z), q, len: s, w: s, light: 0.92 + R() * 0.1 });
    }
    spin.add(cardMesh(petalGeo.clone(), petalMat, fallen, R));
  }

  // ---- 날리는 꽃잎 ----
  const petals = new Particles({
    capacity: 900,
    geometry: petalGeo,
    material: petalMat,
    groundY,
    colors: ['#ffffff', '#fff3f7', '#ffe6ef', '#f8dbe6'],
    size: [0.13, 0.2],
    fall: 0.42,
    flutter: 0.45,
    spin: 4.5,
    settle: 10,
    bounds: 10,
  });
  spin.add(petals.mesh);
  const spawnFromCanopy = (n, burst = 0.4) => {
    for (let i = 0; i < n; i++) {
      const p = canopyPts[(Math.random() * canopyPts.length) | 0];
      const out = p.clone().sub(center).normalize();
      petals.spawn(
        p.x + (Math.random() - 0.5) * 0.3, p.y + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.3,
        out.x * burst * Math.random(), out.y * burst * Math.random() * 0.5, out.z * burst * Math.random()
      );
    }
  };

  // ---- 클릭 판정 ----
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const canopyHit = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hitMat);
  canopyHit.scale.set(maxR, (maxY - minY) / 2 + 0.3, maxR);
  canopyHit.position.y = (maxY + minY) / 2;
  const trunkHit = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3, 8), hitMat);
  trunkHit.position.y = 1.4;
  const baseHit = new THREE.Mesh(new THREE.CylinderGeometry(GROUND_R, GROUND_R, 0.5, 20), hitMat);
  baseHit.position.y = -0.1;
  spin.add(canopyHit, trunkHit, baseHit);

  // ---- 상태 ----
  let showStart = -1, showDur = 20, lastT = 0, emitAcc = 0, lastKey = -99;
  const wind = { x: 0.25, y: 0, z: 0.05, swirl: 0, turb: 0.2 };
  const u = blossomMat.userData.u;
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

  return {
    name: 'spring',
    lighting: { sky: 0xfff7f9, ground: 0x6f604f, hemi: 1.15, key: 0xfff3e6, keyI: 1.9, rimI: 0.45 },
    root,
    spin,
    hit: [canopyHit, trunkHit, baseHit],
    baseHit,
    frame: { top: maxY + 0.35, bottom: -0.4, halfW: Math.max(r97 + 0.45, GROUND_R + 0.1) },
    setSettings() {},
    resize() {},
    play(t, sec) {
      showStart = t;
      showDur = sec;
    },
    keys(t, n, enter, level) {
      const per = level === 'high' ? 7 : level === 'low' ? 2 : 4;
      spawnFromCanopy(Math.min(60, n * per), 0.8);
      if (enter) spawnFromCanopy(40, 1.8);
      lastKey = t;
    },
    nudge() {
      spawnFromCanopy(10, 0.8);
    },
    testKeys(t, n, enter, level) {
      this.keys(t, n, enter, level);
      lastT = t - 0.6;
    },
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - lastT)) || 0.016;
      lastT = t;
      let e = 0;
      if (showStart >= 0) {
        const s = t - showStart;
        if (s > showDur + 3) showStart = -1;
        else e = smooth(s / 1.2) * smooth((showDur - s) / 2.5);
        const sv = Math.max(0, s);
        wind.x = 0.25 + 0.9 * e * (0.7 + 0.3 * Math.sin(sv * 0.7));
        wind.z = 0.05 + 0.6 * e * Math.sin(sv * 0.45);
        wind.y = 0.5 * e * (0.6 + 0.4 * Math.sin(sv * 1.3));
        wind.swirl = 0.75 * e;
        wind.turb = 0.25 + 1.2 * e;
      } else {
        wind.x = 0.25 + 0.1 * Math.sin(t * 0.3);
        wind.z = 0.05;
        wind.y = 0;
        wind.swirl = 0;
        wind.turb = 0.2;
      }
      // 꽃잎 내보내기: 평소엔 가끔, 쇼 때는 휘날리게
      emitAcc += dt * (3.5 + 170 * e);
      const n = Math.floor(emitAcc);
      if (n > 0) {
        emitAcc -= n;
        spawnFromCanopy(n, 0.4 + e * 1.2);
      }
      petals.update(t, dt, wind);
      u.uTime.value = t;
      u.uWind.value = 0.35 + 2.2 * e + (t - lastKey < 1 ? 0.3 : 0);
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
