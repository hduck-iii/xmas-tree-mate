// 브라우저에서 미리 볼 때 쓰는 대체 API (Electron 안에서는 쓰이지 않음)
import * as W from './work-schedule.mjs';

export function createMockApi() {
  const DEFAULTS = {
    size: 1, focusMin: 25, breakMin: 5, autoStart: true, sparkleSec: 20, palette: 'warm',
    idleBrightness: 60, sound: false, volume: 40, bubble: true, notify: false,
    msgFocus: '{집중}분 집중 끝! 잠깐 쉬어 가요 ☕', msgBreak: '휴식 끝! 다시 {집중}분 달려 볼까요? 🎄',
    showTimer: true, autoRotate: true, snow: false, alwaysOnTop: true, openAtLogin: false, autoUpdate: true,
    typing: true, typingLevel: 'mid', cheerMin: 10, cheerRemain5: true, cheerStart: true,
    msgStart: '집중 시작! {집중}분 동안 옆에 있을게요 🎄',
    workMode: true, workStart: '09:00', workEnd: '18:00', lunchStart: '12:00', lunchEnd: '13:00', workDays: [1, 2, 3, 4, 5], endFireworks: true,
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
  const L = { settings: [], timer: [], sparkle: [], layout: [], typing: [], bubble: [], work: [], fireworks: [], workFocus: [] };
  if (q.get('work') === '0') settings.workMode = false;
  // ?now=19:30 : 그 시각인 것처럼 (미리보기 전용)
  if (q.get('now')) {
    const [h, m] = q.get('now').split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    const off = d.getTime() - Date.now();
    const real = Date.now.bind(Date);
    Date.now = () => real() + off;
  }
  // ?ot=1 야근(&until=21:00) · ?leave=half-am · ?vac=1 · ?left=1 · ?nolog
  let day = W.freshDay(W.dateKey(Date.now()));
  if (q.get('ot')) Object.assign(day, { overtime: true, otUntil: q.get('until') || '21:00' });
  if (q.get('leave')) {
    const [lv, wh] = q.get('leave').split('-');
    Object.assign(day, { leave: lv, leaveWhen: wh || 'am' });
  }
  if (q.get('vac')) day.type = 'vacation';
  const otLog = {};
  if (!q.has('nolog')) {
    const n = new Date(Date.now());
    [[-1, 95], [-2, 40], [-6, 130], [-9, 75], [-20, 180], [-45, 60], [-70, 150]].forEach(
      ([dd, v]) => (otLog[W.dateKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() + dd))] = v)
    );
  }
  if (q.get('left')) {
    const sc = W.daySchedule(settings, day, day.date);
    day.leftAt = W.at(day.date, sc.end) + 83 * 60000;
    if (day.overtime) otLog[day.date] = 83;
  }
  const workPublic = () => {
    const now = Date.now();
    const w = W.workState(settings, day, now);
    const sc = w.sched;
    return {
      mode: settings.workMode, ready: true, date: day.date, dow: sc.dow, phase: w.phase, endsAt: w.endsAt, since: w.since,
      sched: { off: sc.off, rest: sc.rest, reason: sc.reason, start: sc.off ? null : W.min2hm(sc.start), end: sc.off ? null : W.min2hm(sc.end), lunch: sc.lunch ? sc.lunch.map(W.min2hm) : null, leave: W.leaveLabel(day) },
      base: { start: settings.workStart, end: settings.workEnd, lunch: [settings.lunchStart, settings.lunchEnd] },
      day: { ...day },
      otMin: w.extra ? W.extraMin(settings, day, now) : day.leftAt ? otLog[day.date] || 0 : 0,
      rain: settings.workMode && W.extraOn(day, sc) && !day.leftAt,
      extra: w.extra,
      weekend: w.weekend,
      canLeave: settings.workMode && (w.phase === 'overtime' || (w.weekend && w.extra)),
      stats: W.otStats(otLog, now),
      log: otLog,
    };
  };
  const workTimer = () => {
    const w = W.workState(settings, day, Date.now());
    return { work: true, phase: w.phase, running: true, endAt: w.endsAt, since: w.since, weekend: w.weekend, reason: w.sched.reason, remainingMs: 0, focusMin: settings.focusMin, breakMin: settings.breakMin };
  };
  const pushWork = () => {
    emit('work', workPublic());
    emit('timer', state());
  };
  if (q.get('fw')) setTimeout(() => emit('fireworks', { until: Date.now() + Number(q.get('fw')) * 1000 }), 600);
  // 브라우저 미리보기: 이 페이지에서 키를 누르면 타자 효과
  window.addEventListener('keydown', (e) => emit('typing', { n: 1, enter: e.key === 'Enter' }));
  const layoutState = { offX: 0, offY: 0 };
  const openPanel = () => window.open('settings.html' + location.search, 'xmas-settings', 'width=384,height=660');
  const timer = { phase: 'focus', running: true, endAt: Date.now() + 25 * 60000, remainingMs: 25 * 60000 };
  const state = () => (settings.workMode ? workTimer() : { ...timer, remainingMs: timer.running ? timer.endAt - Date.now() : timer.remainingMs, focusMin: settings.focusMin, breakMin: settings.breakMin });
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
    setSettings: async (p) => { settings = { ...settings, ...p }; emit('settings', settings); pushWork(); return settings; },
    getWork: async () => workPublic(),
    onWork: (cb) => L.work.push(cb),
    setDay: async (p) => {
      const prev = day.overtime;
      if (p.type === 'vacation') Object.assign(p, { leave: 'none', start: null, end: null, overtime: false, otUntil: null });
      day = W.normalizeDay(settings, W.sanitizeDay({ ...day, ...p, date: day.date }, day.date));
      if (day.overtime && !prev && !day.otUntil) day.otUntil = W.min2hm(W.daySchedule(settings, day, day.date).end + 180);
      if (day.overtime && !prev) emit('bubble', { message: `오늘은 야근이에요 (${day.otUntil}까지 예정)… 비가 오네요 ☔`, persist: true });
      pushWork();
      return workPublic();
    },
    leaveWork: async () => {
      const m = W.extraMin(settings, day, Date.now());
      day.leftAt = Date.now();
      if (m) {
        otLog[day.date] = m;
        emit('bubble', { message: `추가 근무 ${W.fmtDur(m)}, 정말 수고했어요 🌙`, persist: true });
      }
      emit('fireworks', { until: Date.now() + 6000 });
      pushWork();
      return workPublic();
    },
    setExtra: async (k, m) => { if (m > 0) otLog[k] = m; else delete otLog[k]; pushWork(); return workPublic(); },
    unleaveWork: async () => {
      if (day.overtime) delete otLog[day.date];
      day.leftAt = null;
      pushWork();
      return workPublic();
    },
    openWork: () => { if (location.pathname.endsWith('settings.html')) setTimeout(() => L.workFocus.forEach((f) => f()), 100); else openPanel(); },
    onWorkFocus: (cb) => L.workFocus.push(cb),
    onFireworks: (cb) => L.fireworks.push(cb),
    testFireworks: () => emit('fireworks', { until: Date.now() + 9000 }),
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
    openSettings: () => openPanel(),
    closeSettings: () => window.close(),
    getLayout: async () => ({ ...layoutState }),
    onLayout: (cb) => L.layout.push(cb),
    hide: () => {},
    sizeStep: () => {},
  };
}
