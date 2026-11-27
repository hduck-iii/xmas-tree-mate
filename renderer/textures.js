// 절차적으로 그리는 고해상도 텍스처 (이미지 파일 없이 캔버스로 생성)
import * as THREE from './vendor/three.module.js';

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 전나무 가지 한 다발 (가로: 가지 밑동→끝, 세로: 가지 폭)
export function makeSprigTexture(renderer) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(7);
  const cy = H / 2;
  const x0 = 14, x1 = W - 18;

  const stemY = (x) => cy + Math.sin((x / W) * Math.PI) * 6;
  // 가지 폭(실루엣): 밑동은 좁고 중간이 넓고 끝으로 갈수록 좁아짐
  const halfWidth = (t) => {
    const a = Math.min(1, t / 0.18);
    return (H * 0.46) * a * (1 - 0.55 * Math.pow(t, 1.5));
  };

  const needleColor = (tip) => {
    const k = R();
    if (k < 0.08) return `rgb(${150 + R() * 22 | 0},${164 + R() * 20 | 0},${140 + R() * 16 | 0})`; // 은빛 뒷면
    if (k < 0.28) return `rgb(${56 + R() * 16 | 0},${70 + R() * 16 | 0},${52 + R() * 12 | 0})`; // 그늘진 잎
    const base = tip
      ? [124 + R() * 28, 146 + R() * 26, 104 + R() * 20]
      : [82 + R() * 32, 102 + R() * 32, 74 + R() * 24];
    return `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
  };

  // 바늘잎 하나
  const needle = (x, y, ang, len, w, col) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  };

  g.lineCap = 'round';

  // 1) 안쪽 그늘 (밉맵 단계에서도 가지가 비어 보이지 않도록 살짝 불투명한 바탕)
  g.save();
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const x = x0 + (x1 - x0) * t;
    g.lineTo(x, stemY(x) - halfWidth(t) * 0.74);
  }
  for (let i = 60; i >= 0; i--) {
    const t = i / 60;
    const x = x0 + (x1 - x0) * t;
    g.lineTo(x, stemY(x) + halfWidth(t) * 0.74);
  }
  g.closePath();
  g.fillStyle = 'rgba(46,58,40,0.82)';
  g.filter = 'blur(6px)';
  g.fill();
  g.filter = 'none';
  g.restore();

  // 2) 곁가지 (좌우 번갈아)
  const laterals = [];
  let side = 1;
  for (let x = x0 + 30; x < x1 - 30; x += 34 + R() * 12) {
    const t = (x - x0) / (x1 - x0);
    const len = halfWidth(t) * (1.05 + R() * 0.15) / Math.sin(0.9);
    const ang = side * (0.75 + R() * 0.3); // 앞쪽으로 비스듬히
    laterals.push({ x, y: stemY(x), ang, len, t });
    side = -side;
  }

  // 줄기 + 곁가지 대
  g.strokeStyle = 'rgb(78,70,48)';
  for (const L of laterals) {
    g.lineWidth = 3.2 * (1 - L.t * 0.5);
    g.beginPath();
    g.moveTo(L.x, L.y);
    const ex = L.x + Math.cos(L.ang) * L.len, ey = L.y + Math.sin(L.ang) * L.len;
    g.quadraticCurveTo(L.x + Math.cos(L.ang) * L.len * 0.5 + 10, L.y + Math.sin(L.ang) * L.len * 0.45, ex, ey);
    g.stroke();
  }
  g.lineWidth = 7;
  g.beginPath();
  for (let x = x0; x <= x1; x += 8) g.lineTo(x, stemY(x));
  g.stroke();

  // 3) 곁가지 바늘잎
  for (const L of laterals) {
    const steps = Math.floor(L.len / 2.6);
    for (let i = 0; i < steps; i++) {
      const s = i / steps;
      const px = L.x + Math.cos(L.ang) * L.len * s + Math.sin(s * Math.PI) * 6;
      const py = L.y + Math.sin(L.ang) * L.len * s * (1 - 0.08 * s);
      const dir = L.ang - Math.sign(L.ang) * 0.12 * s;
      const nl = (19 + R() * 9) * (1 - 0.35 * s) * (1 - 0.3 * L.t);
      const tip = s > 0.72;
      for (const sd of [-1, 1]) {
        const a = dir + sd * (0.85 + R() * 0.45) - Math.sign(L.ang) * 0.15;
        needle(px, py, a, nl, 2.6 + R() * 1.0, needleColor(tip));
      }
      needle(px, py, dir + (R() - 0.5) * 1.4, nl * 0.85, 2.6, needleColor(tip));
      if (R() < 0.5) needle(px, py, dir + (R() - 0.5) * 2.4, nl * 0.7, 2.4, needleColor(tip));
    }
  }

  // 4) 주 줄기 바늘잎
  for (let x = x0 + 6; x < x1; x += 2.4) {
    const t = (x - x0) / (x1 - x0);
    const y = stemY(x);
    const nl = (24 + R() * 10) * (1 - 0.35 * t);
    const tip = t > 0.82;
    for (const sd of [-1, 1]) {
      const a = sd * (0.95 + R() * 0.5) + 0.05;
      needle(x, y, a, nl, 2.8 + R(), needleColor(tip));
    }
    needle(x, y, (R() - 0.5) * 2.4, nl * 0.75, 2.8, needleColor(tip));
  }

  // 5) 끝눈 (가지 끝 연한 새순 뭉치)
  for (let i = 0; i < 40; i++) {
    const a = (R() - 0.5) * 2.4;
    needle(x1 - 6, stemY(x1), a, 14 + R() * 10, 2.6, needleColor(true));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// 안쪽 채움용 잎 텍스처 (빈틈이 검게 보이지 않도록)
export function makeFoliageTexture(renderer) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const R = rng(31);
  g.fillStyle = 'rgb(40,50,36)';
  g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  for (let i = 0; i < 14000; i++) {
    const x = R() * S, y = R() * S;
    const a = (R() - 0.5) * 2.6 + (R() < 0.5 ? 0 : Math.PI);
    const len = 8 + R() * 16;
    const l = R();
    const col = l < 0.5
      ? `rgb(${50 + R() * 20 | 0},${62 + R() * 22 | 0},${46 + R() * 16 | 0})`
      : l < 0.9
        ? `rgb(${70 + R() * 30 | 0},${88 + R() * 30 | 0},${64 + R() * 22 | 0})`
        : `rgb(${110 + R() * 30 | 0},${128 + R() * 28 | 0},${98 + R() * 20 | 0})`;
    g.strokeStyle = col;
    g.lineWidth = 1.6 + R() * 1.2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -30 || x + ox > S + 30 || y + oy < -30 || y + oy > S + 30) continue;
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

// 라탄 바구니 짜임 무늬
export function makeWickerTexture(renderer) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = rng(11);
  g.fillStyle = '#3b2a1a';
  g.fillRect(0, 0, W, H);
  const rows = 14, cols = 24;
  const rh = H / rows, cw = W / cols;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const over = (r + k) % 2 === 0;
      const x = k * cw, y = r * rh;
      const grad = g.createLinearGradient(0, y, 0, y + rh);
      const l = over ? 1 : 0.78;
      const base = [196 * l + R() * 18, 160 * l + R() * 14, 112 * l + R() * 10];
      grad.addColorStop(0, `rgb(${base[0] * 0.62 | 0},${base[1] * 0.6 | 0},${base[2] * 0.58 | 0})`);
      grad.addColorStop(0.45, `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`);
      grad.addColorStop(1, `rgb(${base[0] * 0.55 | 0},${base[1] * 0.52 | 0},${base[2] * 0.5 | 0})`);
      g.fillStyle = grad;
      const inset = over ? 1.5 : 4;
      g.beginPath();
      g.roundRect(x + inset, y + 2.5, cw - inset * 2 + (over ? 6 : 0), rh - 5, rh * 0.45);
      g.fill();
      // 결 무늬
      g.strokeStyle = 'rgba(80,55,30,0.25)';
      g.lineWidth = 1;
      for (let s = 0; s < 3; s++) {
        const yy = y + rh * (0.3 + s * 0.2) + R() * 2;
        g.beginPath(); g.moveTo(x + 6, yy); g.lineTo(x + cw - 6, yy + R() * 2 - 1); g.stroke();
      }
    }
  }
  // 세로 살대
  for (let k = 0; k <= cols; k += 2) {
    g.fillStyle = 'rgba(40,28,16,0.55)';
    g.fillRect(k * cw - 2, 0, 4, H);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

// 바닥 그림자 (부드러운 원형)
export function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}
