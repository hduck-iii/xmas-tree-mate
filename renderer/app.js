import * as THREE from './vendor/three.module.js';
import { createSeason } from './seasons/index.js';
import { chime } from './sound.js';
import { createMockApi } from './mock-api.js';
import { initPanel } from './panel.js';
import { initWorkPanel } from './work-panel.js';
import { createFireworks } from './fireworks.js';
import { createRain } from './rain.js';

const api = window.treeApi || createMockApi();
document.documentElement.dataset.platform = api.platform === 'darwin' ? 'mac' : 'win';
const Q = new URLSearchParams(location.search);
const TEST = {
  show: Q.has('show'),
  t: Number(Q.get('t') || 0),
  rot: Q.has('rot') ? Number(Q.get('rot')) : null,
  elev: Q.has('elev') ? Number(Q.get('elev')) : null,
  bubble: Q.get('bubble'),
  keys: Number(Q.get('keys') || 0),
  enter: Q.has('enter'),
  still: Q.has('still'),
  season: Q.get('season'),
  sim: Number(Q.get('sim') || 0),
};

// ---------------- 렌더러 ----------------
const canvas = document.getElementById('scene');
function fatal(msg) {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="ui" style="position:fixed;inset:auto 8px 40% 8px;background:#fffaf0;color:#2a2a22;border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.5;text-align:center">${msg}</div>`
  );
  window.treeApi?.setIgnoreMouse(false);
}
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  premultipliedAlpha: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: TEST.still,
});
} catch (e) {
  fatal('3D 그래픽(WebGL)을 켤 수 없어요.<br>그래픽 드라이버를 업데이트한 뒤 다시 실행해 주세요.');
  throw e;
}
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const FOV = 26;
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 300);

const hemi = new THREE.HemisphereLight(0xe8efff, 0x3b2d22, 1.15);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0dc, 1.8);
key.position.set(5, 9, 8);
scene.add(key);
const rim = new THREE.DirectionalLight(0xaabfe2, 0.6);
rim.position.set(-7, 5, -4);
scene.add(rim);
const front = new THREE.DirectionalLight(0xffffff, 0.4);
front.position.set(0, 2, 10);
scene.add(front);

// ---------------- 계절 (나무 바꾸기) ----------------
let season = null;
const baseLight = { hemi: 1.15, key: 1.8 };
let hitTargets = [];
const FRAME = { top: 10.5, bottom: -1.7, halfW: 3.55, topFrac: 0.85, botFrac: 0.1 };
const UI_TOP = 66; // main.js와 같은 값
const UI_BOT = 34;
function setSeason(name) {
  if (season && season.name === name) return;
  if (season) {
    scene.remove(season.root);
    season.dispose();
  }
  season = createSeason(name, renderer);
  scene.add(season.root);
  // 계절마다 빛 색 맞추기 (겨울은 기본값)
  const Lg = season.lighting || { sky: 0xe8efff, ground: 0x3b2d22, hemi: 1.15, key: 0xfff0dc, keyI: 1.8, rimI: 0.6 };
  hemi.color.setHex(Lg.sky);
  hemi.groundColor.setHex(Lg.ground);
  hemi.intensity = Lg.hemi;
  baseLight.hemi = Lg.hemi;
  baseLight.key = Lg.keyI;
  key.color.setHex(Lg.key);
  key.intensity = Lg.keyI;
  rim.intensity = Lg.rimI;
  hitTargets = season.hit;
  Object.assign(FRAME, season.frame);
  if (settings) season.setSettings(settings);
  season.spin.rotation.y = view.rotY;
  layout();
  if (TEST.still) window.__season = season;
}

// ---------------- 눈 (겨울) ----------------
const snow = (() => {
  const N = 380;
  const pos = new Float32Array(N * 3);
  const spd = new Float32Array(N);
  const size = new Float32Array(N);
  const R = Math.random;
  const box = { bottom: -1.55, top: 11 };
  const reset = (i, top) => {
    const a = R() * Math.PI * 2, r = 1.2 + Math.sqrt(R()) * 3.4;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = top ? box.top + R() * 1.5 : box.bottom + R() * (box.top - box.bottom + 1.5);
    pos[i * 3 + 2] = Math.sin(a) * r;
    spd[i] = 0.35 + R() * 0.5;
    size[i] = 0.6 + R() * 0.9;
  };
  for (let i = 0; i < N; i++) reset(i, false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, uMinPx: { value: 3 } },
    vertexShader: `uniform float uScale; uniform float uMinPx; attribute float aSize; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = max(0.17*aSize*uScale/-mv.z, uMinPx*aSize); }`,
    fragmentShader: `void main(){ float r = length(gl_PointCoord-0.5)*2.0; if(r>1.0) discard; float a = (exp(-r*r*5.0)*0.75 + exp(-r*r*1.6)*0.2); gl_FragColor = vec4(vec3(1.0)*a, a); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 11;
  return {
    points,
    mat,
    update(t, dt) {
      for (let i = 0; i < N; i++) {
        pos[i * 3 + 1] -= spd[i] * dt;
        pos[i * 3] += Math.sin(t * 0.8 + i) * 0.12 * dt;
        if (pos[i * 3 + 1] < box.bottom) reset(i, true);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
})();
scene.add(snow.points);

// ---------------- 비 (야근하는 날) / 불꽃놀이 (퇴근 1분 전) ----------------
const rain = createRain(THREE);
scene.add(rain.points);
const fw = createFireworks(document.getElementById('fw'));

// ---------------- 화면 맞춤 (창 크기가 바뀌면 그 해상도로 다시 렌더) ----------------
const DEFAULT_ELEV = 0.09;
const view = { rotY: 0.6, elev: DEFAULT_ELEV, elevTarget: null, vel: 0, dist: 30, targetY: 5 };
if (TEST.rot !== null) view.rotY = TEST.rot;
if (TEST.elev !== null) view.elev = TEST.elev;

const stage = document.getElementById('stage');
function layout() {
  const w = Math.max(1, stage.clientWidth);
  const h = Math.max(1, stage.clientHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  // 위·아래 UI 자리는 고정 픽셀 → 나무만 창 크기를 따라감
  FRAME.topFrac = 1 - UI_TOP / h;
  FRAME.botFrac = (UI_BOT + 8) / h;
  const spanH = (FRAME.top - FRAME.bottom) / (FRAME.topFrac - FRAME.botFrac);
  const spanW = (2 * FRAME.halfW) / camera.aspect;
  const V = Math.max(spanH, spanW);
  view.dist = V / (2 * tanHalf);
  view.targetY = FRAME.bottom + (0.5 - FRAME.botFrac) * V;
  camera.updateProjectionMatrix();
  const pxPerUnit = (h * dpr) / (2 * tanHalf);
  if (season) season.resize(pxPerUnit, dpr);
  snow.mat.uniforms.uScale.value = pxPerUnit;
  snow.mat.uniforms.uMinPx.value = 2.5 * dpr;
  rain.mat.uniforms.uScale.value = pxPerUnit;
  rain.mat.uniforms.uMinPx.value = 7 * dpr;
  fw.resize(w, h, dpr);
  document.documentElement.style.setProperty('--ui', '1'); // 말풍선·버튼은 늘 같은 크기
}

function placeCamera() {
  const e = view.elev;
  camera.position.set(0, view.targetY + view.dist * Math.sin(e), view.dist * Math.cos(e));
  camera.lookAt(0, view.targetY + (FRAME.top - view.targetY) * 0.0, 0);
}

window.addEventListener('resize', layout);
new ResizeObserver(layout).observe(stage);

// 설정 패널이 열리면 창이 넓어지고, 트리는 원래 자리(stage)에 그대로 남는다
const panelEl = document.getElementById('panel');
function applyLayoutInfo(L) {
  if (!L) return;
  if (L.panel) {
    Object.assign(stage.style, { left: L.offX + 'px', top: L.offY + 'px', width: L.treeW + 'px', height: L.treeH + 'px' });
    panelEl.style.setProperty('--panel-w', L.panelW + 'px');
    panelEl.className = 'ui ' + (L.side === 'right' ? 'right' : 'left');
    panelEl.hidden = false;
  } else {
    Object.assign(stage.style, { left: '0px', top: '0px', width: '100%', height: '100%' });
    panelEl.hidden = true;
  }
  layout();
}
api.onLayout && api.onLayout(applyLayoutInfo);
api.getLayout && api.getLayout().then(applyLayoutInfo);
initPanel(api);
initWorkPanel(api);

// ---------------- 마우스: 트리 위에서만 클릭을 받고 나머지는 바탕화면으로 통과 ----------------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function hitTest(x, y) {
  if (!season) return null;
  const r = canvas.getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(hitTargets, false);
  if (!hits.length) return null;
  return hits[0].object === season.baseHit ? 'base' : 'tree';
}

let interactive = false;
function setInteractive(v) {
  if (v !== interactive) {
    interactive = v;
    api.setIgnoreMouse(!v);
  }
}

let drag = null;
let lastInteract = -1e9;
let hoverUntil = 0;

window.addEventListener('pointermove', (e) => {
  if (drag) {
    if (drag.mode === 'rotate') {
      const now = performance.now();
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const dt = Math.max(8, now - drag.t) / 1000;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.t = now;
      view.rotY += dx * 0.011;
      view.elev = THREE.MathUtils.clamp(view.elev + dy * 0.004, -0.12, 0.6);
      view.vel = view.vel * 0.5 + ((dx * 0.011) / dt) * 0.5;
      lastInteract = now;
    }
    hoverUntil = performance.now() + 1600;
    return;
  }
  const overUI = e.target instanceof Element && e.target.closest('.ui');
  const h = overUI ? 'ui' : hitTest(e.clientX, e.clientY);
  setInteractive(!!h);
  if (h) hoverUntil = performance.now() + 1600;
  canvas.style.cursor = h === 'tree' ? 'grab' : h === 'base' ? 'move' : 'default';
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const h = hitTest(e.clientX, e.clientY);
  if (!h) return;
  canvas.setPointerCapture(e.pointerId);
  setInteractive(true);
  if (h === 'tree') {
    drag = { mode: 'rotate', x: e.clientX, y: e.clientY, t: performance.now(), x0: e.clientX, y0: e.clientY, t0: e.timeStamp };
    view.vel = 0;
    view.elevTarget = null;
    canvas.style.cursor = 'grabbing';
  } else {
    drag = { mode: 'move' };
    api.dragStart();
  }
});

let clickTimer = null;
function endDrag(e) {
  if (!drag) return;
  if (drag.mode === 'move') api.dragEnd();
  if (drag.mode === 'rotate' && e && e.type === 'pointerup') {
    const moved = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    if (moved < 5 && e.timeStamp - drag.t0 < 450) {
      // 한 번 클릭 → 문구 바꾸기 (더블클릭이면 취소)
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => api.bubbleRandom && api.bubbleRandom(), 240);
    }
  }
  drag = null;
  lastInteract = performance.now();
  canvas.style.cursor = 'grab';
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('lostpointercapture', endDrag);

canvas.addEventListener('dblclick', (e) => {
  clearTimeout(clickTimer);
  if (hitTest(e.clientX, e.clientY) === 'tree') view.elevTarget = DEFAULT_ELEV;
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  api.showMenu();
});

// Ctrl(⌘) + 휠, 맥 트랙패드 핀치: 크기 조절 (핀치는 작은 값이 여러 번 오므로 모아서 처리)
let wheelAcc = 0;
let wheelT = 0;
window.addEventListener(
  'wheel',
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelT > 400) wheelAcc = 0;
    wheelT = now;
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    if (Math.abs(wheelAcc) >= 40) {
      api.sizeStep(wheelAcc < 0 ? 0.1 : -0.1);
      wheelAcc = 0;
    }
  },
  { passive: false }
);

document.addEventListener('mouseleave', () => {
  if (!drag) hoverUntil = Math.min(hoverUntil, performance.now() + 500);
});

// ---------------- 상단 도구줄 / 말풍선 / 타이머 ----------------
const $ = (id) => document.getElementById(id);
const toolbar = $('toolbar');
const bubble = $('bubble');
const bubbleText = $('bubbleText');
const pill = $('pill');
const pillLabel = $('pillLabel');
const pillText = $('pillText');

const btnMove = $('btnMove');
btnMove.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  btnMove.setPointerCapture(e.pointerId);
  drag = { mode: 'move' };
  api.dragStart();
});
btnMove.addEventListener('pointerup', endDrag);
btnMove.addEventListener('lostpointercapture', endDrag);
$('btnSparkle').addEventListener('click', () => api.testSparkle());
$('btnSettings').addEventListener('click', () => api.openSettings());
$('btnToday').addEventListener('click', () => api.openWork && api.openWork());
const leaveBtn = $('leaveBtn');
leaveBtn.addEventListener('click', () => api.leaveWork && api.leaveWork());
$('btnHide').addEventListener('click', () => api.hide());
pill.addEventListener('click', () => api.timerToggle());
bubble.addEventListener('click', () => api.bubbleRandom && api.bubbleRandom());

// 말풍선은 늘 떠 있음. baseMsg = 지금 문구, 미리보기 문구는 잠깐 보였다가 baseMsg로 돌아감
let baseMsg = '';
let tempTimer = null;
function renderBubble(msg, pop) {
  bubbleText.textContent = msg || '';
  const on = !!msg && !!(settings && settings.bubble);
  bubble.classList.toggle('show', on);
  if (on && pop) {
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
  }
}
function showBubble(msg, seconds) {
  // 잠깐 보여 주기 (미리보기 등)
  clearTimeout(tempTimer);
  renderBubble(msg, true);
  if (seconds && seconds < 900) tempTimer = setTimeout(() => ((tempTimer = null), renderBubble(baseMsg, true)), seconds * 1000);
}
function setBaseBubble(msg, pop) {
  baseMsg = msg;
  if (!tempTimer) renderBubble(baseMsg, pop);
}

let timerState = null;
api.getTimer().then((s) => (timerState = s));
api.onTimer((s) => (timerState = s));

const pad2 = (n) => String(n).padStart(2, '0');
function fmt(ms, up) {
  const t = Math.max(0, up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}

const WORK_LABEL = { focus: '집중', break: '휴식', lunch: '점심', before: '출근까지', after: '퇴근', done: '퇴근', overtime: '야근' };
// 남은 시간 칸에 보일 글자 (출퇴근 모드면 시계 기준 단계)
function pillParts(ts, now = Date.now()) {
  if (!ts.work) {
    const rem = ts.running ? ts.endAt - now : ts.remainingMs;
    return { label: ts.phase === 'break' ? '휴식' : '집중', text: fmt(rem), rest: ts.phase === 'break', paused: !ts.running };
  }
  const ph = ts.phase;
  if (ph === 'overtime') return { label: '야근', text: fmt(now - ts.since, true), ot: true };
  if (ph === 'off') return { label: ts.reason === 'vacation' ? '휴가' : '쉬는 날', text: '푹 쉬어요', rest: true };
  if (ts.endAt) return { label: WORK_LABEL[ph] || '집중', text: fmt(ts.endAt - now), rest: ph !== 'focus' };
  return { label: WORK_LABEL[ph] || '퇴근', text: '수고했어요 🎉', rest: true };
}

let lastPill = '';
function updatePill() {
  if (!timerState) return;
  const P = pillParts(timerState);
  const txt = `${P.label}|${P.text}|${P.rest}|${P.ot}|${P.paused}`;
  if (txt === lastPill) return;
  lastPill = txt;
  pill.classList.toggle('break', !!P.rest);
  pill.classList.toggle('ot', !!P.ot);
  pillLabel.textContent = P.label;
  pillText.textContent = P.text;
  pill.classList.toggle('paused', !!P.paused);
  pill.title = timerState.work ? '클릭하면 오늘 일정이 보여요 · 우클릭 메뉴' : timerState.running ? '클릭하면 일시정지 · 우클릭 메뉴' : '클릭하면 다시 시작 · 우클릭 메뉴';
}

// ---------------- 출퇴근 상태 (비·퇴근 버튼) ----------------
let work = null;
function applyWork(w) {
  work = w;
  rain.on = !!(w && w.rain);
  leaveBtn.hidden = !(w && w.mode && w.phase === 'overtime');
  applyWeather();
}
function applyWeather() {
  if (!settings) return;
  const want = TEST.season || settings.season || 'winter';
  // 겨울에 비가 오면 눈은 그침
  snow.points.visible = !!settings.snow && want === 'winter' && !rain.on;
}
api.getWork && api.getWork().then(applyWork);
api.onWork && api.onWork(applyWork);
api.onFireworks &&
  api.onFireworks(({ until }) => {
    fw.start(until);
    if (settings && settings.sound) chime(settings.volume / 100);
  });

// ---------------- 설정 ----------------
let settings = null;
function applySettings(s) {
  const first = !settings;
  settings = s;
  const want = TEST.season || s.season || 'winter';
  if (!season || season.name !== want) {
    if (season && !first) {
      // 바뀔 때 살짝 사라졌다 나타나기
      canvas.style.opacity = '0';
      setTimeout(() => {
        setSeason(want);
        requestAnimationFrame(() => (canvas.style.opacity = '1'));
      }, 220);
    } else setSeason(want);
  }
  season.setSettings(s);
  document.documentElement.dataset.season = want;
  applyWeather();
  pill.hidden = !s.showTimer;
  if (!tempTimer) renderBubble(baseMsg, false);
  if (first && TEST.show) season.play(0, s.sparkleSec);
}

const clock = () => (TEST.show ? TEST.t : performance.now() / 1000);

function startShow(message) {
  if (!settings) return;
  season.play(clock(), settings.sparkleSec);
  if (settings.sound) chime(settings.volume / 100);
}

api.onSettings(applySettings);
api.onSparkle(({ message }) => startShow(message));
api.onBubble &&
  api.onBubble(({ message, seconds, persist, quiet }) => {
    if (!message) return;
    if (persist) setBaseBubble(message, !quiet);
    else showBubble(message, seconds || 6);
    if (!quiet && season && settings && settings.bubble) season.nudge(clock()); // 문구 바뀔 때 살짝 효과
  });
api.onTyping &&
  api.onTyping(({ n, enter }) => {
    if (!settings || !settings.typing) return;
    season.keys(clock(), n || 1, !!enter, settings.typingLevel);
  });

// ---------------- 그리기 루프 ----------------
const AUTO_SPEED = (Math.PI * 2) / 80; // 80초에 한 바퀴
let autoK = 0;
let lastFrame = 0;

function frame(nowMs) {
  if (TEST.still && (window.__frames || 0) >= 3) return;
  requestAnimationFrame(frame);
  if (!settings) return;
  const busy = season.active || drag || Math.abs(view.vel) > 0.02 || fw.active;
  // 가만히 있을 땐 프레임을 낮춰서 노트북 배터리/GPU 아끼기
  const fps = busy ? 60 : season.lively || settings.autoRotate || snow.points.visible || rain.points.visible ? 30 : 12;
  if (lastFrame && nowMs - lastFrame < 1000 / fps - 2) return;
  const dt = lastFrame ? Math.min(0.05, (nowMs - lastFrame) / 1000) : 0.016;
  lastFrame = nowMs;
  const t = clock();

  if (!drag && TEST.rot === null) {
    if (Math.abs(view.vel) > 0.001) {
      view.rotY += view.vel * dt;
      view.vel *= Math.pow(0.03, dt);
    }
    const want = settings.autoRotate && nowMs - lastInteract > 2500 ? 1 : 0;
    autoK += (want - autoK) * Math.min(1, dt * 1.5);
    view.rotY += AUTO_SPEED * autoK * dt;
  }
  if (view.elevTarget !== null) {
    view.elev += (view.elevTarget - view.elev) * Math.min(1, dt * 6);
    if (Math.abs(view.elevTarget - view.elev) < 0.001) view.elevTarget = null;
  }
  season.spin.rotation.y = view.rotY;
  placeCamera();

  if (TEST.sim && !window.__simDone) {
    window.__simDone = true;
    for (let k = Math.round(TEST.sim / 0.033); k > 0; k--) season.update(t - k * 0.033, 0.033);
  }
  if (TEST.keys && !window.__keysDone) {
    window.__keysDone = true;
    season.testKeys(t, TEST.keys, TEST.enter, settings.typingLevel);
  }
  season.update(t, dt);
  if (snow.points.visible) snow.update(t, dt);
  if (rain.points.visible) {
    rain.update(dt);
    // 비 오는 날은 조금 어둑하게
    hemi.intensity = baseLight.hemi * (1 - 0.22 * rain.k);
    key.intensity = baseLight.key * (1 - 0.3 * rain.k);
  }
  if (fw.active) fw.step(dt);

  toolbar.classList.toggle('show', !!drag || performance.now() < hoverUntil);
  updatePill();
  renderer.render(scene, camera);
  if (!window.__readySent) {
    // 첫 화면을 그린 뒤에 준비됐다고 알림 → 그 전에 온 말풍선도 이때 받음
    window.__readySent = true;
    api.ready && api.ready();
  }
  if (TEST.still) window.__frames = (window.__frames || 0) + 1;
}

api.getSettings().then((s) => {
  applySettings(s);
  if (TEST.bubble) showBubble(TEST.bubble, 999);
  requestAnimationFrame(frame);
});
