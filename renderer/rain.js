// 야근하는 날 내리는 비 (모든 계절, 겨울엔 눈 대신)
export function createRain(THREE) {
  const N = 560;
  const pos = new Float32Array(N * 3);
  const spd = new Float32Array(N);
  const size = new Float32Array(N);
  const R = Math.random;
  const box = { bottom: -1.6, top: 12 };
  const WIND = -0.9; // 살짝 비스듬히
  const reset = (i, top) => {
    const a = R() * Math.PI * 2;
    const r = 0.6 + Math.sqrt(R()) * 4.2;
    pos[i * 3] = Math.cos(a) * r + (top ? 1.2 : 0);
    pos[i * 3 + 1] = top ? box.top + R() * 2 : box.bottom + R() * (box.top - box.bottom + 2);
    pos[i * 3 + 2] = Math.sin(a) * r;
    spd[i] = 9 + R() * 5;
    size[i] = 0.7 + R() * 0.7;
  };
  for (let i = 0; i < N; i++) reset(i, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, uMinPx: { value: 6 }, uAlpha: { value: 0 } },
    vertexShader: `uniform float uScale; uniform float uMinPx; attribute float aSize; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
      gl_PointSize = max(0.75*aSize*uScale/-mv.z, uMinPx*aSize); vA = aSize; }`,
    // 점 하나를 가늘고 긴 빗줄기 모양으로
    fragmentShader: `uniform float uAlpha; varying float vA;
      void main(){ vec2 p = gl_PointCoord-0.5; float x = p.x + p.y*0.09;
      float a = smoothstep(0.07, 0.0, abs(x)) * smoothstep(0.5, 0.05, abs(p.y)) * (0.55+0.45*(1.0-p.y-0.5));
      a *= uAlpha * (0.6 + 0.4*vA);
      if (a < 0.01) discard;
      gl_FragColor = vec4(vec3(0.56, 0.68, 0.86)*a, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 12;
  let on = false;
  let k = 0;
  return {
    points,
    mat,
    set on(v) {
      on = !!v;
      if (on) points.visible = true;
    },
    get on() {
      return on;
    },
    // 0~1: 비가 얼마나 내리는지 (켜고 끌 때 천천히)
    get k() {
      return k;
    },
    update(dt) {
      k += ((on ? 1 : 0) - k) * Math.min(1, dt * 1.2);
      if (!on && k < 0.01) {
        k = 0;
        points.visible = false;
        return;
      }
      mat.uniforms.uAlpha.value = k * 0.95;
      for (let i = 0; i < N; i++) {
        pos[i * 3 + 1] -= spd[i] * dt;
        pos[i * 3] += WIND * dt;
        if (pos[i * 3 + 1] < box.bottom) reset(i, true);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
