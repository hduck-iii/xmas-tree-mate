// 소리 파일 없이 만드는 짧은 종소리
let ctx = null;

function bell(ac, out, freq, t, gain) {
  const partials = [
    [1, 1],
    [2.76, 0.32],
    [5.4, 0.1],
  ];
  for (const [mul, g] of partials) {
    const o = ac.createOscillator();
    const v = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq * mul;
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(gain * g, t + 0.006);
    v.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 / Math.sqrt(mul));
    o.connect(v).connect(out);
    o.start(t);
    o.stop(t + 1.8);
  }
}

export function chime(volume = 0.4) {
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const out = ctx.createGain();
    out.gain.value = Math.max(0, Math.min(1, volume)) * 0.35;
    out.connect(ctx.destination);
    const now = ctx.currentTime + 0.03;
    const notes = [1318.5, 1568.0, 1975.5, 2637.0];
    notes.forEach((f, i) => bell(ctx, out, f, now + i * 0.13, 0.9));
    // 반짝이는 잔음
    for (let i = 0; i < 6; i++) {
      bell(ctx, out, 2637 * (1 + ((i * 37) % 5) * 0.12), now + 0.7 + i * 0.09, 0.25);
    }
  } catch (e) {
    console.warn('sound', e);
  }
}
