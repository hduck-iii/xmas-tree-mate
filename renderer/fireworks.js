// 퇴근 불꽃놀이: 트리 뒤(투명 배경)에 2D 캔버스로 그림
const COLORS = [42, 0, 330, 190, 120, 275, 25]; // 금색·빨강·분홍·하늘·초록·보라·주황 (색상환 각도)

export function createFireworks(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1;
  let H = 1;
  let dpr = 1;
  let until = 0;
  let startedAt = 0;
  let nextLaunch = 0;
  let finaleAt = 0;
  let dirty = false;
  const rockets = [];
  const sparks = [];
  const R = Math.random;

  function resize(w, h, d) {
    W = Math.max(1, w);
    H = Math.max(1, h);
    dpr = d;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const scale = () => Math.min(W, H) / 380;

  function launch(big) {
    const s = scale();
    const x = W * (0.12 + R() * 0.76);
    const ty = H * (0.1 + R() * 0.32);
    const a = 260 * s;
    const d = H * 0.98 - ty;
    rockets.push({ x, y: H * 0.98, vx: (R() - 0.5) * 30 * s, vy: -Math.sqrt(2 * a * d), a, ty, hue: COLORS[(R() * COLORS.length) | 0], big });
  }

  function burst(r) {
    const s = scale();
    const n = r.big ? 110 : 55 + ((R() * 35) | 0);
    const sp = (r.big ? 150 : 95 + R() * 45) * s;
    const two = R() < 0.35 ? COLORS[(R() * COLORS.length) | 0] : r.hue;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + R() * 0.2;
      const v = sp * (0.55 + R() * 0.45);
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: 1, decay: 0.55 + R() * 0.35, hue: i % 2 ? r.hue : two, size: (1.3 + R() * 1.1) * s });
    }
  }

  function update(dt) {
    const now = Date.now();
    if (now < until) {
      const left = until - now;
      if (now >= nextLaunch) {
        launch(false);
        if (left < 9000 && R() < 0.5) launch(false);
        nextLaunch = now + (left < 9000 ? 280 + R() * 320 : 650 + R() * 650);
      }
      // 마지막에 한꺼번에 크게 (퇴근 시각)
      if (finaleAt && now >= finaleAt) {
        finaleAt = 0;
        for (let i = 0; i < 4; i++) launch(true);
      }
    }
    const g = 85 * scale();
    const drag = Math.pow(0.35, dt);
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.vy += r.a * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.vy >= -25 * scale() || r.y <= r.ty) {
        burst(r);
        rockets.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.vx *= drag;
      p.vy = p.vy * drag + g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
  }

  function draw() {
    // 지난 프레임을 조금씩 지워서 꼬리가 남게
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(0, 0, W, H);
    if (!rockets.length && !sparks.length) {
      if (dirty) ctx.clearRect(0, 0, W, H);
      dirty = false;
      return;
    }
    dirty = true;
    ctx.globalCompositeOperation = 'lighter';
    for (const r of rockets) {
      ctx.fillStyle = `hsla(${r.hue},100%,80%,0.9)`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 1.8 * scale(), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of sparks) {
      const a = Math.max(0, p.life);
      ctx.fillStyle = `hsla(${p.hue},100%,${55 + a * 25}%,${a * 0.22})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `hsla(${p.hue},100%,${70 + a * 20}%,${Math.min(1, a * 1.3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    resize,
    // untilMs(실제 시각)까지 쏘고, 긴 쇼면 끝나기 5초 전에 한꺼번에 크게
    start(untilMs) {
      const now = Date.now();
      if (now >= until) {
        startedAt = now;
        nextLaunch = now;
      }
      until = Math.max(until, untilMs);
      finaleAt = until - startedAt > 15000 ? until - 5000 : 0;
    },
    step(dt) {
      update(dt);
      draw();
    },
    get active() {
      return Date.now() < until || rockets.length > 0 || sparks.length > 0 || dirty;
    },
  };
}
