// 꼬마전구 밝기/색 계산 (평소 은은하게 → 시간이 되면 반짝 쇼)

export const PALETTES = {
  warm: { a: [1.0, 0.8, 0.5], b: [0.86, 1.0, 0.84], mixB: 0.13, glow: [1.0, 0.74, 0.45] },
  gold: { a: [1.0, 0.64, 0.24], b: [1.0, 0.78, 0.42], mixB: 0.3, glow: [1.0, 0.6, 0.28] },
  multi: {
    list: [
      [1.0, 0.25, 0.2],
      [0.35, 1.0, 0.45],
      [0.4, 0.6, 1.0],
      [1.0, 0.82, 0.3],
      [1.0, 0.42, 0.78],
    ],
    glow: [0.95, 0.8, 0.7],
  },
};

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const win = (p, a, b, f = 0.035) => smooth((p - a) / f + 0.5) * (1 - smooth((p - b) / f + 0.5));

export class LightShow {
  constructor(tree) {
    this.tree = tree;
    this.L = tree.L;
    this.start = -1;
    this.dur = 20;
    this.avg = 0;
    this.cardGlow = tree.glowAttr.array;
    // 타자 효과
    this.boost = new Float32Array(this.L.count);
    this.energy = 0;
    this.enterAt = -1e9;
    this.lastKey = -1e9;
    this.lastT = 0;
  }

  // 키를 누를 때마다: 전구 몇 개가 톡톡, 빨리 칠수록 반짝임이 늘고, 엔터는 빛줄기가 위로
  keys(t, n, enter, level) {
    const per = level === 'high' ? 14 : level === 'low' ? 4 : 8;
    const count = this.L.count;
    const total = Math.min(240, n * per);
    for (let k = 0; k < total; k++) {
      const i = (Math.random() * count) | 0;
      const v = 1.3 + Math.random() * 1.3;
      if (this.boost[i] < v) this.boost[i] = v;
    }
    const e = level === 'high' ? 0.09 : level === 'low' ? 0.035 : 0.06;
    this.energy = Math.min(1.2, this.energy + e * n);
    if (enter) this.enterAt = t;
    this.lastKey = t;
  }

  get typingActive() {
    return this.energy > 0.02 || this.lastT - this.lastKey < 1.2 || this.lastT - this.enterAt < 1.2;
  }

  setPalette(name) {
    const P = PALETTES[name] || PALETTES.warm;
    const { count, tone, color, colorAttr } = this.L;
    for (let i = 0; i < count; i++) {
      let c;
      if (P.list) c = P.list[i % P.list.length];
      else c = tone[i] > 0.5 || (name === 'gold' && (i * 7919) % 100 < P.mixB * 100) ? P.b : P.a;
      color[i * 3] = c[0];
      color[i * 3 + 1] = c[1];
      color[i * 3 + 2] = c[2];
    }
    colorAttr.needsUpdate = true;
    this.tree.glowUniforms.uGlowColor.value.setRGB(...P.glow);
  }

  play(now, seconds) {
    this.start = now;
    this.dur = seconds;
  }

  get active() {
    return this.start >= 0;
  }

  update(t, idle) {
    const { count, hN, theta, phase, speed, intensity, card, intAttr } = this.L;
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    const decay = Math.exp(-dt * 4.2);
    this.energy *= Math.exp(-dt * 0.8);
    const energy = this.energy > 0.01 ? this.energy : 0;
    const boost = this.boost;
    const es = t - this.enterAt;
    const enterOn = es >= 0 && es < 1.2;
    const enterFront = es * 1.25 - 0.08;
    const enterFade = 1 - es / 1.2;
    let env = 0;
    let s = 0;
    const D = this.dur;
    if (this.start >= 0) {
      s = t - this.start;
      if (s > D) this.start = -1;
      else env = smooth(s / 0.6) * smooth((D - s) / 1.6);
    }
    const p = s / D;
    const wW = win(p, 0.0, 0.27);
    const wG = win(p, 0.27, 0.53);
    const wS = win(p, 0.53, 0.79);
    const wF = win(p, 0.79, 1.01);
    const wsum = wW + wG + wS + wF || 1;
    const front = ((s * 0.62) % 1.3) - 0.12;
    const glow = this.cardGlow;
    glow.fill(0);
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const ph = phase[i];
      let I = idle * (0.9 + 0.1 * Math.sin(t * 0.55 + ph));
      if (env > 0) {
        let v = 0;
        if (wW > 0.001) {
          const d = hN[i] - front;
          v += wW * (0.18 + 2.3 * Math.exp(-d * d * 95) + (d < 0 ? 0.45 * Math.exp(d * 4) : 0));
        }
        if (wG > 0.001) {
          const x = Math.sin(s * speed[i] + ph);
          v += wG * (0.12 + 2.4 * Math.pow(x > 0 ? x : 0, 14));
        }
        if (wS > 0.001) {
          const a = theta[i] + hN[i] * 10.5 - s * 3.6;
          const c = 0.5 + 0.5 * Math.cos(2 * a);
          v += wS * (0.15 + 2.0 * Math.pow(c, 7));
        }
        if (wF > 0.001) {
          v += wF * (1.55 + 0.45 * Math.sin(s * 23 + ph * 3));
        }
        v /= wsum;
        I = I + (v - I) * env;
      }
      // 타자 효과 더하기
      const b = boost[i];
      if (b > 0.002) {
        I += b;
        boost[i] = b * decay;
      }
      if (energy) {
        const x = Math.sin(t * speed[i] * 1.4 + ph * 2.0);
        if (x > 0.6) I += energy * 1.3 * Math.pow(x, 12);
      }
      if (enterOn) {
        const d = hN[i] - enterFront;
        I += (2.8 * Math.exp(-d * d * 70) + (d < 0 ? 0.5 * Math.exp(d * 6) : 0)) * enterFade;
      }
      intensity[i] = I;
      sum += I;
      const ci = card[i];
      if (ci >= 0) glow[ci] += I * 0.32;
    }
    for (let c = 0; c < glow.length; c++) if (glow[c] > 1.1) glow[c] = 1.1;
    intAttr.needsUpdate = true;
    this.tree.glowAttr.needsUpdate = true;
    this.avg = sum / count;
    this.tree.glowUniforms.uGlowLevel.value = this.avg;
    return env;
  }
}
