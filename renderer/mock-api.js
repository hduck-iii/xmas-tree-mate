// 브라우저에서 미리 볼 때 쓰는 대체 API (Electron 안에서는 쓰이지 않음)
export function createMockApi() {
  const DEFAULTS = {
    size: 1, focusMin: 25, breakMin: 5, autoStart: true, sparkleSec: 20, palette: 'warm',
    idleBrightness: 60, sound: false, volume: 40, bubble: true, notify: false,
    msgFocus: '{집중}분 집중 끝! 잠깐 쉬어 가요 ☕', msgBreak: '휴식 끝! 다시 {집중}분 달려 볼까요? 🎄',
    showTimer: true, autoRotate: true, snow: false, alwaysOnTop: true, openAtLogin: false, autoUpdate: true,
    typing: true, typingLevel: 'mid', cheerMin: 10, cheerRemain5: true, cheerStart: true,
    msgStart: '집중 시작! {집중}분 동안 옆에 있을게요 🎄',
    cheers: '잘하고 있어요 ✨\n지금 이 흐름 좋아요 🎄\n물 한 모금 마시고 계속 가요 💧',
  };
  const q = new URLSearchParams(location.search);
  let settings = { ...DEFAULTS, season: 'winter' };
  if (q.get('season')) settings.season = q.get('season');
  if (q.get('palette')) settings.palette = q.get('palette');
  if (q.get('snow')) settings.snow = q.get('snow') === '1';
  if (q.get('rotate')) settings.autoRotate = q.get('rotate') === '1';
  if (q.get('idle')) settings.idleBrightness = Number(q.get('idle'));
  if (q.get('login')) settings.openAtLogin = true;
  const L = { settings: [], timer: [], sparkle: [], layout: [], typing: [], bubble: [] };
  // 브라우저 미리보기: 이 페이지에서 키를 누르면 타자 효과
  window.addEventListener('keydown', (e) => emit('typing', { n: 1, enter: e.key === 'Enter' }));
  const layoutState = { panel: q.has('panel'), side: q.get('side') || 'left', panelW: 384, treeW: 300, treeH: 500, offX: q.get('side') === 'right' ? 0 : 384, offY: 160 };
  const timer = { phase: 'focus', running: true, endAt: Date.now() + 25 * 60000, remainingMs: 25 * 60000 };
  const state = () => ({ ...timer, remainingMs: timer.running ? timer.endAt - Date.now() : timer.remainingMs, focusMin: settings.focusMin, breakMin: settings.breakMin });
  const emit = (k, d) => L[k].forEach((f) => f(d));
  return {
    platform: q.get('platform') === 'mac' ? 'darwin' : 'win32',
    getTypingState: async () => (q.get('platform') === 'mac' ? 'needs-permission' : 'on'),
    // ?login=ok|temp|missing|off|portable 로 자동 실행 안내 확인
    getLoginStatus: async () => {
      const k = q.get('login') || 'ok';
      const exe = 'C:\\Users\\아이씨티웨이\\Desktop\\XmasTreeMate\\Xmas Tree Mate.exe';
      const base = { checked: true, platform: 'win32', want: true, exe, temp: false, portable: false };
      if (k === 'temp') return { ...base, temp: true, exe: 'C:\\Users\\아이씨~1\\AppData\\Local\\Temp\\Temp1_x.zip\\XmasTreeMate.exe', registered: null };
      if (k === 'missing') return { ...base, registered: { path: 'C:\\Users\\아이씨티웨이\\Downloads\\old\\XmasTreeMate.exe', exists: false, enabled: true } };
      if (k === 'off') return { ...base, registered: { path: exe, exists: true, enabled: false } };
      if (k === 'portable') return { ...base, portable: true, registered: { path: exe, exists: true, enabled: true } };
      return { ...base, registered: { path: exe, exists: true, enabled: true } };
    },
    onLoginStatus: () => {},
    // ?upd=norepo|idle|latest|available|portable|downloading|installing|error|mac 로 업데이트 칸 확인
    getUpdate: async () => {
      const k = q.get('upd') || 'idle';
      const base = { state: k, current: '1.6.0', version: '1.6.1', repo: 'haha/xmas-tree-mate', canInstall: true, installed: true, platform: 'win32', auto: true, size: 86 * 1048576, progress: 0.42, checkedAt: Date.now() - 3 * 60000, page: 'https://github.com/haha/xmas-tree-mate/releases/latest', notes: '## 바뀐 점\n- 여름 버드나무 바람 더 자연스럽게\n- **업데이트 버튼** 추가\n- 자잘한 버그 수정', error: '' };
      if (k === 'portable') return { ...base, state: 'available', installed: false };
      if (k === 'mac') return { ...base, state: 'available', canInstall: false, platform: 'darwin' };
      if (k === 'error') return { ...base, error: '인터넷에 연결할 수 없어요. 연결을 확인하고 다시 해 주세요.' };
      if (k === 'latest') return { ...base, version: '1.6.0' };
      return base;
    },
    checkUpdate: async () => ({ state: 'latest', current: '1.6.0', version: '1.6.0', checkedAt: Date.now(), canInstall: true, installed: true }),
    installUpdate: async () => {},
    openUpdatePage: () => {},
    onUpdate: () => {},
    onUpdateFocus: () => {},
    onTypingState: () => {},
    requestTypingPermission: () => {},
    getSettings: async () => settings,
    setSettings: async (p) => { settings = { ...settings, ...p }; emit('settings', settings); return settings; },
    resetDefaults: async () => { settings = { ...DEFAULTS }; emit('settings', settings); return settings; },
    onSettings: (cb) => L.settings.push(cb),
    getTimer: async () => state(),
    onTimer: (cb) => L.timer.push(cb),
    onSparkle: (cb) => L.sparkle.push(cb),
    onTyping: (cb) => L.typing.push(cb),
    onBubble: (cb) => L.bubble.push(cb),
    timerToggle: () => {
      if (timer.running) { timer.remainingMs = timer.endAt - Date.now(); timer.running = false; }
      else { timer.running = true; timer.endAt = Date.now() + timer.remainingMs; }
      emit('timer', state());
    },
    timerReset: () => { timer.endAt = Date.now() + settings.focusMin * 60000; emit('timer', state()); },
    timerSkip: () => {},
    testSparkle: () => emit('sparkle', { kind: 'test', message: '반짝반짝 ✨ 미리보기예요' }),
    testCheer: () => emit('bubble', { message: ['잘하고 있어요 ✨', '지금 이 흐름 좋아요 🎄', '물 한 모금 마시고 계속 가요 💧'][(Math.random() * 3) | 0], persist: true }),
    bubbleRandom: () => emit('bubble', { message: ['잘하고 있어요 ✨', '지금 이 흐름 좋아요 🎄', '물 한 모금 마시고 계속 가요 💧'][(Math.random() * 3) | 0], persist: true }),
    ready: () => setTimeout(() => emit('bubble', { message: '잘하고 있어요 ✨', persist: true, quiet: true }), 0),
    setIgnoreMouse: () => {},
    dragStart: () => {},
    dragEnd: () => {},
    showMenu: () => {},
    openSettings: () => { layoutState.panel = !layoutState.panel; emit('layout', { ...layoutState }); },
    closeSettings: () => { layoutState.panel = false; emit('layout', { ...layoutState }); },
    getLayout: async () => ({ ...layoutState }),
    onLayout: (cb) => L.layout.push(cb),
    hide: () => {},
    sizeStep: () => {},
  };
}
