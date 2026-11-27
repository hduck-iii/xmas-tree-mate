// 트리 밑 선물상자 더미 (포장지·리본·나비매듭)
import * as THREE from './vendor/three.module.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { rng } from './textures.js';

function canvasTex(renderer, draw, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

const diagStripes = (g, S, bg, fg, n, w) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  g.fillStyle = fg;
  const step = S / n;
  for (let i = -n; i < n * 2; i++) {
    g.beginPath();
    g.moveTo(i * step, 0);
    g.lineTo(i * step + w, 0);
    g.lineTo(i * step + w - S, S);
    g.lineTo(i * step - S, S);
    g.closePath();
    g.fill();
  }
};

const grain = (g, S, alpha, seed) => {
  const R = rng(seed);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${alpha * R()})`;
    g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2);
  }
};

function makePapers(renderer) {
  return {
    candy: canvasTex(renderer, (g, S) => { diagStripes(g, S, '#f6f1e8', '#c4161c', 8, S / 16); grain(g, S, 0.05, 1); }),
    silver: canvasTex(renderer, (g, S) => { diagStripes(g, S, '#e9eaec', '#2b2d31', 7, S / 14); grain(g, S, 0.05, 2); }),
    plaid: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#b3121d'; g.fillRect(0, 0, S, S);
      const band = (col, a, pos, w) => {
        g.fillStyle = col; g.globalAlpha = a;
        g.fillRect(pos, 0, w, S); g.fillRect(0, pos, S, w);
        g.globalAlpha = 1;
      };
      for (const o of [0, S / 2]) {
        band('#123d24', 0.55, o + S * 0.1, S * 0.12);
        band('#0b0b0b', 0.35, o + S * 0.32, S * 0.05);
        band('#f2e6c8', 0.7, o + S * 0.26, S * 0.012);
        band('#e8c15a', 0.8, o + S * 0.44, S * 0.01);
      }
      grain(g, S, 0.06, 3);
    }),
    dots: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#7d1420'; g.fillRect(0, 0, S, S);
      g.fillStyle = '#e2b95a';
      const n = 8;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const ox = (x + (y % 2) * 0.5) * (S / n), oy = (y + 0.5) * (S / n);
        g.beginPath(); g.arc(ox % S, oy, S / 40, 0, Math.PI * 2); g.fill();
        if (ox + S / 40 > S) { g.beginPath(); g.arc(ox - S, oy, S / 40, 0, Math.PI * 2); g.fill(); }
      }
      grain(g, S, 0.05, 4);
    }),
    red: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#b9111b'; g.fillRect(0, 0, S, S);
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2;
      for (let i = 0; i < S; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); }
      grain(g, S, 0.05, 5);
    }),
    gold: canvasTex(renderer, (g, S) => {
      const gr = g.createLinearGradient(0, 0, S, S);
      gr.addColorStop(0, '#e9c76a'); gr.addColorStop(0.5, '#c99a3a'); gr.addColorStop(1, '#e3bd5e');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.strokeStyle = 'rgba(255,240,200,0.25)'; g.lineWidth = 2;
      for (let i = -S; i < S * 2; i += 32) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
        g.beginPath(); g.moveTo(i, S); g.lineTo(i + S, 0); g.stroke();
      }
    }),
    kraft: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#c59f6e'; g.fillRect(0, 0, S, S);
      grain(g, S, 0.1, 6);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < S; i += S / 8) g.fillRect(i, 0, 3, S);
    }),
    green: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#1d5a37'; g.fillRect(0, 0, S, S);
      const R = rng(9);
      g.fillStyle = 'rgba(240,215,140,0.85)';
      for (let i = 0; i < 70; i++) {
        const x = R() * S, y = R() * S, r = 3 + R() * 5;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const rr = k % 2 ? r * 0.45 : r;
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.fill();
      }
      grain(g, S, 0.05, 7);
    }),
    white: canvasTex(renderer, (g, S) => {
      g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, S, S);
      g.fillStyle = '#c4161c';
      for (let y = 0; y < S; y += S / 4) g.fillRect(0, y + S / 16, S, S / 26);
      for (let x = 0; x < S; x += S / 4) g.fillRect(x + S / 16, 0, S / 26, S);
      grain(g, S, 0.04, 8);
    }),
  };
}

// 포장지별 리본 색
const STYLES = [
  { paper: 'candy', ribbon: 0xd9ad4c, metalRibbon: true },
  { paper: 'red', ribbon: 0xdcb257, metalRibbon: true },
  { paper: 'gold', ribbon: 0xb3121d, metalPaper: true },
  { paper: 'plaid', ribbon: 0xd6aa4a, metalRibbon: true },
  { paper: 'silver', ribbon: 0xf2f2f2 },
  { paper: 'dots', ribbon: 0xe0b85a, metalRibbon: true },
  { paper: 'kraft', ribbon: 0xb3121d },
  { paper: 'white', ribbon: 0xc4161c },
  { paper: 'green', ribbon: 0xd9ad4c, metalRibbon: true },
];

export function buildGifts(renderer, groundY) {
  const R = rng(1225);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const papers = makePapers(renderer);
  const group = new THREE.Group();

  const loopGeo = new THREE.TorusGeometry(0.5, 0.06, 10, 40);
  const knotGeo = new THREE.SphereGeometry(0.5, 16, 12);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tailGeo = new THREE.BoxGeometry(1, 1, 1);

  const ribbonMats = new Map();
  const ribbonMat = (st) => {
    const k = st.ribbon + (st.metalRibbon ? 'm' : '');
    if (!ribbonMats.has(k)) {
      ribbonMats.set(k, new THREE.MeshStandardMaterial({
        color: st.ribbon,
        roughness: st.metalRibbon ? 0.28 : 0.38,
        metalness: st.metalRibbon ? 0.8 : 0.15,
        envMap: env,
        envMapIntensity: 1.0,
      }));
    }
    return ribbonMats.get(k);
  };
  const paperMat = (st, size) => {
    const map = papers[st.paper].clone();
    const r = THREE.MathUtils.clamp(size * 1.2, 0.5, 1.6);
    map.repeat.set(r, r);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      map,
      roughness: st.metalPaper ? 0.32 : 0.62,
      metalness: st.metalPaper ? 0.6 : 0.02,
      envMap: env,
      envMapIntensity: st.metalPaper ? 1.0 : 0.45,
    });
  };

  const makeGift = (w, h, d, st) => {
    const g = new THREE.Group();
    const avg = (w + d + h) / 3;
    const pm = paperMat(st, avg);
    const rm = ribbonMat(st);
    const lidH = Math.min(0.22 * h, 0.16);
    const body = new THREE.Mesh(boxGeo, pm);
    body.scale.set(w, h - lidH * 0.6, d);
    body.position.y = (h - lidH * 0.6) / 2;
    const lid = new THREE.Mesh(boxGeo, pm);
    lid.scale.set(w * 1.035, lidH, d * 1.035);
    lid.position.y = h - lidH / 2;
    g.add(body, lid);
    // 리본 띠 (十자)
    const rw = THREE.MathUtils.clamp(Math.min(w, d) * 0.14, 0.06, 0.13);
    const b1 = new THREE.Mesh(boxGeo, rm);
    b1.scale.set(w * 1.035 + 0.02, h + 0.012, rw);
    b1.position.y = h / 2;
    const b2 = new THREE.Mesh(boxGeo, rm);
    b2.scale.set(rw, h + 0.012, d * 1.035 + 0.02);
    b2.position.y = h / 2;
    g.add(b1, b2);
    // 나비매듭
    const bow = new THREE.Group();
    const b = Math.min(w, d) * (0.34 + R() * 0.1);
    for (const [ry, s] of [[0, 1], [Math.PI / 2, 0.82]]) {
      for (const sd of [-1, 1]) {
        const loop = new THREE.Mesh(loopGeo, rm);
        loop.scale.set(b * s, b * s * 0.72, b * s * 3.2);
        loop.position.set(sd * b * s * 0.48, b * s * 0.3, 0);
        loop.rotation.z = sd * -0.42;
        const holder = new THREE.Group();
        holder.rotation.y = ry;
        holder.add(loop);
        bow.add(holder);
      }
    }
    const knot = new THREE.Mesh(knotGeo, rm);
    knot.scale.set(b * 0.36, b * 0.26, b * 0.36);
    knot.position.y = b * 0.08;
    bow.add(knot);
    // 리본 꼬리
    for (const sd of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeo, rm);
      tail.scale.set(b * 0.95, 0.012, rw * 0.9);
      tail.position.set(sd * b * 0.42, 0.006, sd * b * 0.25);
      tail.rotation.y = sd * 0.5 + 0.3;
      bow.add(tail);
    }
    bow.position.y = h + 0.006;
    bow.rotation.y = R() * Math.PI;
    g.add(bow);
    return g;
  };

  // 배치: 줄기 둘레로 겹치지 않게
  const placed = [];
  const fits = (x, z, rad) => {
    if (Math.hypot(x, z) < 0.42 + rad * 0.6) return false;
    for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < (p.rad + rad) * 0.86) return false;
    return true;
  };
  let styleIdx = 0;
  const nextStyle = () => STYLES[(styleIdx++ * 4 + ((R() * 2) | 0)) % STYLES.length];
  const big = [];
  let tries = 0;
  while (placed.length < 13 && tries < 5000) {
    tries++;
    const a = R() * Math.PI * 2;
    const rr = 0.95 + Math.sqrt(R()) * 1.95;
    const w = 0.75 + R() * 0.6, d = 0.7 + R() * 0.5, h = 0.5 + R() * 0.7;
    const rad = 0.5 * Math.hypot(w, d);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (Math.hypot(x, z) + rad * 0.6 > 3.25) continue;
    if (!fits(x, z, rad)) continue;
    const gift = makeGift(w, h, d, nextStyle());
    gift.position.set(x, groundY, z);
    gift.rotation.y = a + (R() - 0.5) * 0.9;
    group.add(gift);
    placed.push({ x, z, rad });
    if (w > 1.0 && d > 0.9) big.push({ gift, w, h, d });
  }
  // 작은 상자를 큰 상자 위에 쌓기
  for (const B of big.slice(0, 3)) {
    const w = B.w * (0.5 + R() * 0.15), d = B.d * (0.5 + R() * 0.15), h = 0.34 + R() * 0.26;
    const top = makeGift(w, h, d, nextStyle());
    top.position.set((R() - 0.5) * 0.1, B.h + 0.01, (R() - 0.5) * 0.1);
    top.rotation.y = (R() - 0.5) * 1.2;
    // 위 상자는 아래 상자 나비매듭을 가리므로 아래 매듭 제거
    B.gift.children[B.gift.children.length - 1].visible = false;
    B.gift.add(top);
  }
  // 자잘한 작은 상자
  tries = 0;
  let smalls = 0;
  while (smalls < 6 && tries < 3000) {
    tries++;
    const a = R() * Math.PI * 2;
    const rr = 1.2 + R() * 2.0;
    const w = 0.42 + R() * 0.2, d = 0.38 + R() * 0.18, h = 0.32 + R() * 0.2;
    const rad = 0.5 * Math.hypot(w, d);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (Math.hypot(x, z) + rad > 3.35 || !fits(x, z, rad)) continue;
    const gift = makeGift(w, h, d, nextStyle());
    gift.position.set(x, groundY, z);
    gift.rotation.y = R() * Math.PI;
    group.add(gift);
    placed.push({ x, z, rad });
    smalls++;
  }
  return group;
}
