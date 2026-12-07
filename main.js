// Xmas Tree Mate — 바탕화면 3D 크리스마스 트리 + 뽀모도로 타이머
const { app, BrowserWindow, ipcMain, Menu, Tray, screen, nativeImage, Notification, systemPreferences, shell } = require('electron');
const IS_MAC = process.platform === 'darwin';
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'win32') app.setAppUserModelId('com.haha.xmastreemate');

const BASE_W = 300;
const BASE_H = 500;
const SIZE_MIN = 0.5;
const SIZE_MAX = 3.0;

// 계절마다 나무 모양이 달라서 창 비율도 다르게
const SEASON_BASE = {
  winter: [300, 500],
  spring: [410, 480],
  summer: [390, 500],
  autumn: [320, 500],
};

const DEFAULTS = {
  season: 'winter',
  size: 1.0,
  focusMin: 25,
  breakMin: 5,
  autoStart: true,
  // 출퇴근 시간 (켜 두면 출근 시각을 기준으로 집중/휴식이 돌아감)
  workMode: true,
  workStart: '09:00',
  workEnd: '18:00',
  lunchStart: '12:00',
  lunchEnd: '13:00',
  workDays: [1, 2, 3, 4, 5],
  endFireworks: true,
  sparkleSec: 20,
  palette: 'warm',
  idleBrightness: 60,
  sound: true,
  volume: 40,
  bubble: true,
  notify: false,
  msgFocus: '{집중}분 집중 끝! 잠깐 쉬어 가요 ☕',
  msgBreak: '휴식 끝! 다시 {집중}분 달려 볼까요? 🎄',
  showTimer: true,
  autoRotate: true,
  snow: false,
  alwaysOnTop: true,
  openAtLogin: false,
  autoUpdate: true,
  typing: true,
  typingLevel: 'mid',
  cheerMin: 10,
  cheerRemain5: true,
  cheerStart: true,
  msgStart: '집중 시작! {집중}분 동안 옆에 있을게요 🎄',
  cheers: [
    '잘하고 있어요 ✨',
    '지금 이 흐름 좋아요 🎄',
    '어깨 힘 빼고, 숨 한 번 크게',
    '물 한 모금 마시고 계속 가요 💧',
    '조금만 더 하면 별이 켜져요 ⭐',
    '반짝반짝 집중 중 ✨',
    '하나씩 끝내는 중!',
    '화면만 보지 말고 눈도 깜빡깜빡 👀',
  ].join('\n'),
};

const ICON = path.join(__dirname, 'assets', 'icon.png');
const TRAY_ICON = path.join(__dirname, 'assets', IS_MAC ? 'trayTemplate.png' : 'tray.png');

let settings = { ...DEFAULTS };
let winState = {};
let treeWin = null;
let panelWin = null; // 설정 창 (트리와 따로 움직임)
let tray = null;
let dragTimer = null;
let W = null; // renderer/work-schedule.mjs (출퇴근 일정 계산)
let day = null; // 오늘 하루만 쓰는 일정 (반차·오늘만 시간·휴가·야근)
let rawDay = null;
let otLog = {}; // 추가 근무 기록 (평일 야근 + 주말근무) { 'YYYY-MM-DD': 분 }

// ---------------- 설정 저장/불러오기 ----------------
const dataFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadData() {
  try {
    const raw = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
    settings = sanitize({ ...DEFAULTS, ...(raw.settings || {}) });
    winState = raw.window || {};
    rawDay = raw.day || null;
    otLog = raw.overtime && typeof raw.overtime === 'object' ? raw.overtime : {};
  } catch {
    settings = { ...DEFAULTS };
    winState = {};
  }
}

let saveTimer = null;
function saveData() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
      fs.writeFileSync(dataFile(), JSON.stringify({ settings, window: winState, day, overtime: otLog }, null, 2), 'utf8');
    } catch (e) {
      console.error('설정 저장 실패', e);
    }
  }, 300);
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function validHM(v) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}
const step5 = (v) => Math.round(v / 5) * 5;

function sanitize(s) {
  const o = { ...s };
  o.season = ['spring', 'summer', 'autumn', 'winter'].includes(o.season) ? o.season : 'winter';
  o.size = clamp(Math.round(Number(o.size) * 10) / 10 || 1, SIZE_MIN, SIZE_MAX);
  o.focusMin = clamp(step5(Number(o.focusMin) || 25), 5, 180);
  o.breakMin = clamp(step5(Number(o.breakMin) || 0), 0, 60);
  o.sparkleSec = [10, 20, 30].includes(Number(o.sparkleSec)) ? Number(o.sparkleSec) : 20;
  o.palette = ['warm', 'gold', 'multi'].includes(o.palette) ? o.palette : 'warm';
  o.idleBrightness = clamp(Number(o.idleBrightness) || 0, 0, 100);
  o.volume = clamp(Number(o.volume) || 0, 0, 100);
  for (const k of ['autoStart', 'sound', 'bubble', 'notify', 'showTimer', 'autoRotate', 'snow', 'alwaysOnTop', 'openAtLogin', 'autoUpdate']) o[k] = !!o[k];
  o.msgFocus = String(o.msgFocus ?? DEFAULTS.msgFocus).slice(0, 80);
  o.msgBreak = String(o.msgBreak ?? DEFAULTS.msgBreak).slice(0, 80);
  o.msgStart = String(o.msgStart ?? DEFAULTS.msgStart).slice(0, 80);
  o.typingLevel = ['low', 'mid', 'high'].includes(o.typingLevel) ? o.typingLevel : 'mid';
  o.cheerMin = [0, 5, 10, 15, 30].includes(Number(o.cheerMin)) ? Number(o.cheerMin) : 10;
  for (const k of ['typing', 'cheerRemain5', 'cheerStart']) o[k] = !!o[k];
  o.cheers = String(o.cheers ?? DEFAULTS.cheers).slice(0, 2000);
  o.workMode = !!o.workMode;
  o.endFireworks = !!o.endFireworks;
  for (const k of ['workStart', 'workEnd', 'lunchStart', 'lunchEnd']) o[k] = validHM(o[k]) || DEFAULTS[k];
  o.workDays = Array.isArray(o.workDays) ? [...new Set(o.workDays.map(Number).filter((n) => n >= 0 && n <= 6))].sort() : DEFAULTS.workDays.slice();
  return o;
}

// ---------------- 뽀모도로 타이머 ----------------
const timer = { phase: 'focus', running: false, endAt: 0, remainingMs: 0 };

const durMs = (phase) => (phase === 'break' ? settings.breakMin : settings.focusMin) * 60000;

const workOn = () => !!(W && day && settings.workMode);

function timerState() {
  if (workOn()) {
    const w = W.workState(settings, day, Date.now());
    return {
      work: true,
      phase: w.phase,
      running: true,
      endAt: w.endsAt,
      since: w.since,
      weekend: w.weekend,
      reason: w.sched.reason,
      remainingMs: w.endsAt ? Math.max(0, w.endsAt - Date.now()) : 0,
      focusMin: settings.focusMin,
      breakMin: settings.breakMin,
    };
  }
  return {
    phase: timer.phase,
    running: timer.running,
    endAt: timer.endAt,
    remainingMs: timer.running ? Math.max(0, timer.endAt - Date.now()) : timer.remainingMs,
    focusMin: settings.focusMin,
    breakMin: settings.breakMin,
  };
}

function broadcast(channel, data) {
  for (const w of [treeWin, panelWin]) {
    if (w && !w.isDestroyed()) w.webContents.send(channel, data);
  }
}

function emitTimer() {
  broadcast('timer:state', timerState());
  refreshTray();
}

// 집중 중 응원 말풍선
const cheer = { next: Infinity, remain5Done: false, lastIdx: -1 };
function resetCheer() {
  cheer.next = settings.cheerMin > 0 ? settings.cheerMin * 60000 : Infinity;
  cheer.remain5Done = false;
}
// 트리 화면이 준비되기 전에 보낸 말풍선/반짝은 버려지지 않게 모아 뒀다가 준비되면 보냄
let rendererReady = false;
let pendingOut = [];
function toTree(channel, data) {
  if (treeWin && !treeWin.isDestroyed() && rendererReady) treeWin.webContents.send(channel, data);
  else {
    pendingOut.push([channel, data]);
    if (pendingOut.length > 4) pendingOut.shift();
  }
}
// 말풍선은 늘 떠 있고, 문구만 시점에 따라 바뀜
let bubbleMsg = '';
function setBubble(message) {
  if (!message) return;
  bubbleMsg = message;
  toTree('bubble', { message, persist: true });
}
// 잠깐만 보여 주고 원래 문구로 돌아가는 말풍선 (미리보기용)
function tempBubble(message, seconds) {
  if (!message) return;
  toTree('bubble', { message, seconds });
}
function initialBubble() {
  if (workOn() && !['focus', 'break'].includes(W.workState(settings, day, Date.now()).phase)) return todaySummary();
  return timer.phase === 'break' ? '잠깐 쉬어 가는 중이에요 ☕' : pickCheer() || '잘하고 있어요 ✨';
}
function pickCheer(exclude = bubbleMsg) {
  const lines = settings.cheers.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(fillMsg);
  if (!lines.length) return null;
  const pool = lines.length > 1 ? lines.filter((l) => l !== exclude) : lines;
  return pool[Math.floor(Math.random() * pool.length)];
}
// 지금 단계의 시작·끝 (출퇴근 모드면 시계 기준, 아니면 뽀모도로 타이머)
function phaseInfo() {
  if (workOn()) {
    const w = W.workState(settings, day, Date.now());
    return { phase: w.phase, running: true, endAt: w.endsAt, startAt: w.startAt };
  }
  return { phase: timer.phase, running: timer.running, endAt: timer.endAt, startAt: timer.endAt - durMs(timer.phase) };
}
function cheerTick() {
  const p = phaseInfo();
  if (p.phase !== 'focus' || !p.running || !p.endAt) return;
  const remain = p.endAt - Date.now();
  const elapsed = Date.now() - p.startAt;
  const durMin = (p.endAt - p.startAt) / 60000;
  if (settings.cheerRemain5 && !cheer.remain5Done && durMin >= 15 && remain <= 5 * 60000 && remain > 60000) {
    cheer.remain5Done = true;
    setBubble('5분 남았어요, 마무리 🔥');
    return;
  }
  if (elapsed >= cheer.next) {
    cheer.next += settings.cheerMin * 60000;
    if (remain > 90000 && !(cheer.remain5Done && remain <= 5 * 60000)) setBubble(pickCheer());
  }
}

function startPhase(phase) {
  timer.phase = phase;
  timer.remainingMs = durMs(phase);
  if (timer.running) timer.endAt = Date.now() + timer.remainingMs;
  resetCheer();
  emitTimer();
}

function timerToggle() {
  // 출퇴근 모드에선 시계 따라 도는 거라 멈출 수 없음 → 오늘 일정을 잠깐 보여 줌
  if (workOn()) return tempBubble(todaySummary(), 6);
  if (timer.running) {
    timer.remainingMs = Math.max(0, timer.endAt - Date.now());
    timer.running = false;
  } else {
    if (timer.remainingMs <= 0) timer.remainingMs = durMs(timer.phase);
    timer.running = true;
    timer.endAt = Date.now() + timer.remainingMs;
  }
  emitTimer();
}

function timerReset() {
  startPhase('focus');
}

function nextPhase(ended) {
  return ended === 'focus' && settings.breakMin > 0 ? 'break' : 'focus';
}

function timerSkip() {
  startPhase(nextPhase(timer.phase));
}

function fillMsg(tpl) {
  return String(tpl)
    .replaceAll('{집중}', settings.focusMin)
    .replaceAll('{휴식}', settings.breakMin);
}

function fireSparkle(kind) {
  const TEST_MSG = {
    winter: '반짝반짝 ✨ 미리보기예요',
    spring: '꽃잎이 흩날려요 🌸 미리보기예요',
    summer: '바람이 불어와요 🌿 미리보기예요',
    autumn: '은행잎이 우수수 🍂 미리보기예요',
  };
  const message = kind === 'test' ? TEST_MSG[settings.season] : fillMsg(kind === 'break' ? settings.msgBreak : settings.msgFocus);
  toTree('sparkle', { kind });
  // 끝날 때 문구는 말풍선에 그대로 남겨 두고, 미리보기 문구는 잠깐만
  if (kind === 'test') tempBubble(message, settings.sparkleSec + 2);
  else setBubble(message);
  if (kind !== 'test' && settings.notify && Notification.isSupported()) {
    new Notification({ title: 'Xmas Tree Mate', body: message, silent: true, icon: ICON }).show();
  }
}

setInterval(() => {
  if (workOn()) workTick();
  else if (timer.running && Date.now() >= timer.endAt) {
    const ended = timer.phase;
    fireSparkle(ended);
    startPhase(nextPhase(ended));
  }
  cheerTick();
  refreshTray();
}, 250);

// ---------------- 출퇴근 · 반차 · 야근 ----------------
let lastWork = null;

function workPublic() {
  if (!W || !day) return { mode: false, ready: false };
  const now = Date.now();
  const w = W.workState(settings, day, now);
  const sc = w.sched;
  let otMin = 0;
  if (w.extra) otMin = W.extraMin(settings, day, now);
  else if (day.leftAt) otMin = otLog[day.date] || 0;
  return {
    mode: settings.workMode,
    ready: true,
    date: day.date,
    dow: sc.dow,
    phase: w.phase,
    endsAt: w.endsAt,
    since: w.since,
    sched: {
      off: sc.off,
      rest: sc.rest,
      reason: sc.reason,
      start: sc.off ? null : W.min2hm(sc.start),
      end: sc.off ? null : W.min2hm(sc.end),
      lunch: sc.lunch ? sc.lunch.map(W.min2hm) : null,
      leave: W.leaveLabel(day),
    },
    base: { start: settings.workStart, end: settings.workEnd, lunch: [settings.lunchStart, settings.lunchEnd] },
    day: { type: day.type, leave: day.leave, leaveWhen: day.leaveWhen, start: day.start, end: day.end, overtime: day.overtime, otUntil: day.otUntil, leftAt: day.leftAt, leftAuto: day.leftAuto },
    otMin: Math.round(otMin),
    rain: settings.workMode && W.extraOn(day, sc) && !day.leftAt,
    extra: w.extra,
    weekend: w.weekend,
    canLeave: settings.workMode && (w.phase === 'overtime' || (w.weekend && w.extra)),
    stats: W.otStats(otLog, now),
    log: otLog,
  };
}
function broadcastWork() {
  broadcast('work:state', workPublic());
}

function todaySummary() {
  const P = workPublic();
  if (!P.ready) return '';
  if (P.sched.off) {
    if (P.sched.reason === 'vacation') return '오늘은 휴가예요 🏖 푹 쉬어요';
    if (P.sched.reason === 'leave') return '오늘은 쉬는 날이에요 ☕';
    return '오늘은 쉬는 날이에요 ☕ 좋은 하루 보내요';
  }
  let t = `오늘 ${P.sched.start}–${P.sched.end}`;
  if (P.sched.leave) t += ` · ${P.sched.leave}`;
  if (P.sched.lunch) t += ` · 점심 ${P.sched.lunch[0]}`;
  if (P.weekend && !P.day.leftAt) t += ` · 주말근무 ☔ 추가 근무 ${W.fmtDur(P.otMin)}`;
  if (P.day.overtime && !P.day.leftAt) t += P.day.otUntil ? ` · 야근 ${P.day.otUntil}까지 ☔` : ' · 야근 ☔';
  return t;
}

// 날짜가 바뀌면 오늘 일정을 새로. 야근이 자정을 넘기면 다음 날 오후 1시까지는 어제 일정으로 이어감 (밤샘 대비)
function rolloverDay(now) {
  const key = W.dateKey(now);
  if (day.date === key) return;
  const osc = W.daySchedule(settings, day, day.date);
  if (W.extraOn(day, osc) && !day.leftAt) {
    const cutoff = W.at(day.date, 1440 + 13 * 60);
    // 컴퓨터가 꺼져 있다가(또는 잠자기) 날짜가 바뀐 뒤 켜졌으면 → 13시까지 기다리지 않고 꺼진 시각으로 바로 마감
    const wasOff = day.lastSeen > 0 && now - day.lastSeen > 20 * 60000;
    if (wasOff && now < cutoff) {
      closeOvertime(day.lastSeen, true);
      const t = new Date(day.lastSeen);
      const hm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
      const msg = `어제는 컴퓨터가 꺼진 ${hm}까지로 추가 근무 ${W.fmtDur(otLog[day.date] || 0)}을 기록했어요. 다르면 설정에서 고쳐 주세요 ✎`;
      setBubble(msg);
      setTimeout(() => setBubble(msg), 8000); // 켜질 때 인사·응원에 묻히지 않게 한 번 더
      log('extra closed at last seen', day.date, hm, otLog[day.date] || 0);
      day = W.freshDay(key);
      lastWork = null;
      saveData();
      broadcastWork();
      emitTimer();
      return;
    }
    if (now < cutoff) return;
    // 퇴근 버튼을 안 누르고 지나감: 앱이 꺼져 있었으면 마지막으로 켜져 있던 시각, 계속 켜져 있었으면 예정 퇴근 시각으로 기록
    const sc = osc;
    const planned = W.otUntilAt(day, sc) || (day.type === 'weekend' ? W.at(day.date, sc.end) : null);
    const leftAt = day.lastSeen && day.lastSeen < cutoff - 10 * 60000 ? day.lastSeen : planned || cutoff;
    closeOvertime(leftAt, true);
    log('overtime auto-closed', day.date, otLog[day.date] || 0);
  }
  day = W.freshDay(key);
  lastWork = null;
  saveData();
  broadcastWork();
  emitTimer();
}

function closeOvertime(leftAt, auto) {
  const min = W.extraMin(settings, day, leftAt);
  if (min > 0) otLog[day.date] = min;
  else delete otLog[day.date];
  day.leftAt = leftAt;
  day.leftAuto = !!auto;
  return min;
}

function onWorkTransition(prev, cur) {
  const p = prev.phase;
  const c = cur.phase;
  if ((p === 'focus' || p === 'break') && (c === 'focus' || c === 'break')) return fireSparkle(p);
  if (c === 'lunch') {
    toTree('sparkle', { kind: 'lunch' });
    return setBubble('점심시간이에요! 맛있게 드세요 🍱');
  }
  if (p === 'lunch' && c === 'focus') return setBubble('점심 끝! 오후도 같이 힘내요 💪');
  if (p === 'before' && c === 'focus') return setBubble('출근! 오늘도 옆에서 응원할게요 🎄');
  if (c === 'after') return setBubble('퇴근 시간이에요! 오늘도 수고했어요 🎉');
  if (c === 'overtime') return setBubble(cur.weekend ? '주말근무 퇴근 시간이 지났어요… 끝나면 퇴근 버튼을 눌러 주세요 ☔' : '야근 시작… 끝나면 아래 퇴근 버튼을 눌러 주세요 ☔');
}

function workTick() {
  const now = Date.now();
  rolloverDay(now);
  const w = W.workState(settings, day, now);
  if (lastWork && lastWork.key !== w.key) {
    onWorkTransition(lastWork, w);
    resetCheer();
    emitTimer();
    broadcastWork();
  } else if (!lastWork) {
    resetCheer();
    emitTimer();
  }
  lastWork = w;
  // 퇴근 1분 전: 트리 뒤에서 불꽃놀이 (야근하는 날은 빼고)
  if (settings.endFireworks && !day.overtime && day.type !== 'weekend' && !day.leftAt && w.E && now >= w.E - 60000 && now < w.E && day.fw !== w.E) {
    day.fw = w.E;
    toTree('fireworks', { until: w.E + 5000 });
    setBubble('퇴근 1분 전! 오늘도 정말 수고했어요 🎆');
    if (settings.notify && Notification.isSupported()) new Notification({ title: 'Xmas Tree Mate', body: '퇴근 1분 전이에요 🎆', silent: true, icon: ICON }).show();
  }
  if (w.extra) {
    // 예정한 야근 시간이 되면 한 번 알려 줌
    if (w.phase === 'overtime' && w.endsAt && now >= w.endsAt && !day.otRemind) {
      day.otRemind = true;
      setBubble('예정한 퇴근 시간이에요! 끝났으면 퇴근 버튼을 눌러 주세요 🏃');
      saveData();
    }
    // 앱이 꺼져도 언제까지 켜져 있었는지 남겨 둠 (퇴근 버튼을 못 눌렀을 때 기록용)
    if (now - day.lastSeen > 60000) {
      day.lastSeen = now;
      saveData();
    }
  }
}

function workChanged() {
  lastWork = null;
  saveData();
  broadcastWork();
  emitTimer();
}

function setDay(partial) {
  if (!W || !day) return workPublic();
  const p = { ...(partial || {}) };
  const prevOt = day.overtime;
  // 휴가로 바꾸면 반차·시간 변경·야근은 의미 없음
  if (p.type === 'vacation') Object.assign(p, { leave: 'none', start: null, end: null, overtime: false, otUntil: null });
  const wasWeekend = day.type === 'weekend';
  day = W.normalizeDay(settings, W.sanitizeDay({ ...day, ...p, date: day.date }, day.date));
  if (day.overtime && !prevOt) {
    day.otRemind = false;
    if (!day.otUntil) {
      const sc = W.daySchedule(settings, day, day.date);
      day.otUntil = sc.off ? null : W.min2hm(sc.end + 180);
    }
    setBubble(`오늘은 야근이에요${day.otUntil ? ` (${day.otUntil}까지 예정)` : ''}… 비가 오네요 ☔`);
  } else if (!day.overtime && prevOt && !day.leftAt) {
    setBubble('야근 취소! 제시간에 퇴근해요 🌤');
  }
  if ('otUntil' in p) day.otRemind = false;
  if (day.type === 'weekend' && !wasWeekend) setBubble('주말에도 출근이라니… 출근 시각부터 추가 근무로 쌓여요 ☔💼');
  else if (wasWeekend && day.type !== 'weekend' && !day.leftAt) setBubble('주말근무 취소! 푹 쉬어요 🛋');
  workChanged();
  return workPublic();
}

function leaveWork() {
  if (!workOn() || day.leftAt) return workPublic();
  const now = Date.now();
  if (W.extraOn(day, W.daySchedule(settings, day, day.date))) {
    const min = closeOvertime(now, false);
    setBubble(min > 0 ? `추가 근무 ${W.fmtDur(min)}, 정말 수고했어요 🌙 조심히 들어가요` : '퇴근! 오늘도 수고했어요 🎉');
  } else {
    day.leftAt = now;
    setBubble('퇴근! 오늘도 수고했어요 🎉');
  }
  toTree('fireworks', { until: now + 6000 });
  log('leave', day.date, day.overtime ? otLog[day.date] || 0 : '-');
  workChanged();
  return workPublic();
}

function undoLeave() {
  if (!W || !day || !day.leftAt) return workPublic();
  delete otLog[day.date];
  day.leftAt = null;
  day.leftAuto = false;
  setBubble('퇴근 취소! 다시 같이 있어요 🎄');
  workChanged();
  return workPublic();
}

// 설정 → 추가 근무 기록 고치기
function setExtra(date, min) {
  if (!W || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return workPublic();
  const m = Math.round(Number(min));
  if (Number.isFinite(m) && m > 0) otLog[date] = Math.min(48 * 60, m);
  else delete otLog[date];
  log('extra edited', date, otLog[date] || 0);
  saveData();
  broadcastWork();
  return workPublic();
}

function openWork() {
  openSettings('work:focus');
}

// ---------------- 기록 (문제 생기면 %APPDATA%\Xmas Tree Mate\log.txt 확인) ----------------
function log(...args) {
  try {
    const f = path.join(app.getPath('userData'), 'log.txt');
    try {
      if (fs.statSync(f).size > 512 * 1024) fs.writeFileSync(f, '');
    } catch {}
    fs.appendFileSync(f, `[${new Date().toISOString()}] ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`);
  } catch {}
}
process.on('uncaughtException', (e) => log('main error', String(e && e.stack ? e.stack : e)));

// ---------------- 창 크기/위치 ----------------
// 트리의 '아래 가운데' 화면 좌표(anchor)를 기준으로 창을 배치한다.
// 설정은 따로 떠 있는 창이라 트리 창은 늘 트리 크기 그대로다.
const PANEL_W = 384;
const PANEL_MIN_H = 660;
let anchor = null; // { cx, by }
let lastLayout = null;

function displayFor(pt) {
  return screen.getDisplayNearestPoint({ x: Math.round(pt.cx), y: Math.round(pt.by - 10) });
}

// 나무만 크기 설정을 따르고, 위(말풍선)·아래(남은 시간) 자리는 고정 픽셀
const UI_TOP = 66;
const UI_BOT = 34;
const MIN_W = 250;
function treeDims(size, display) {
  const wa = display.workArea;
  const [bw, bh] = SEASON_BASE[settings.season] || [BASE_W, BASE_H];
  let area = bh * 0.75 * size; // 나무가 차지하는 높이
  let w = bw * size;
  const maxArea = wa.height - UI_TOP - UI_BOT;
  if (area > maxArea) {
    const k = maxArea / area;
    area *= k;
    w *= k;
  }
  return { w: Math.max(MIN_W, Math.round(w)), h: Math.round(area + UI_TOP + UI_BOT) };
}

function computeLayout() {
  const d = displayFor(anchor);
  const wa = d.workArea;
  const { w, h } = treeDims(settings.size, d);
  // 트리가 화면 밖으로 너무 나가지 않게
  anchor.cx = clamp(anchor.cx, wa.x + w * 0.2, wa.x + wa.width - w * 0.2);
  anchor.by = clamp(anchor.by, wa.y + h * 0.5, wa.y + wa.height + h * 0.3);
  const tx = Math.round(anchor.cx - w / 2);
  const ty = Math.round(anchor.by - h);
  const b = { x: tx, y: ty, width: w, height: h };
  return { bounds: b, layout: { treeW: w, treeH: h, offX: 0, offY: 0 } };
}

function setBoundsSafe(win, b) {
  win.setResizable(true);
  win.setBounds(b);
  win.setResizable(false);
}

let applying = false;
function applyLayout() {
  if (!treeWin) return;
  const { bounds, layout } = computeLayout();
  lastLayout = layout;
  applying = true;
  setBoundsSafe(treeWin, bounds);
  setTimeout(() => (applying = false), 300);
  treeWin.webContents.send('layout', layout);
  saveAnchor();
}

function anchorFromWindow() {
  if (!treeWin || !lastLayout) return;
  const b = treeWin.getBounds();
  anchor = {
    cx: b.x + lastLayout.offX + lastLayout.treeW / 2,
    by: b.y + lastLayout.offY + lastLayout.treeH,
  };
}

function saveAnchor() {
  if (!anchor) return;
  winState = { ...winState, cx: Math.round(anchor.cx), by: Math.round(anchor.by) };
  delete winState.x;
  delete winState.y;
  delete winState.width;
  delete winState.height;
  saveData();
}

function rememberBounds() {
  anchorFromWindow();
  saveAnchor();
}

function applySize() {
  applyLayout();
}

function initAnchor() {
  const primary = screen.getPrimaryDisplay();
  const { w } = treeDims(settings.size, primary);
  if (Number.isFinite(winState.cx) && Number.isFinite(winState.by)) {
    anchor = { cx: winState.cx, by: winState.by };
  } else if (Number.isFinite(winState.x) && Number.isFinite(winState.y)) {
    // 이전 버전 저장 형식
    anchor = { cx: winState.x + (winState.width || w) / 2, by: winState.y + (winState.height || 0) };
  } else {
    const wa = primary.workArea;
    anchor = { cx: wa.x + wa.width - w / 2 - 40, by: wa.y + wa.height };
  }
}

// ---------------- 창 만들기 ----------------
function createTreeWindow() {
  if (!anchor) initAnchor();
  const { bounds, layout } = computeLayout();
  lastLayout = layout;
  treeWin = new BrowserWindow({
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: settings.alwaysOnTop,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    backgroundColor: '#00000000',
    show: false,
    title: 'Xmas Tree Mate',
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  treeWin.setIgnoreMouseEvents(true, { forward: true });
  if (IS_MAC) {
    // 모든 데스크톱(Spaces)에서 보이게, 다른 창 위에 살짝 떠 있게
    treeWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
    if (settings.alwaysOnTop) treeWin.setAlwaysOnTop(true, 'floating');
  }
  treeWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  treeWin.once('ready-to-show', () => treeWin.showInactive());
  // 페이지가 안 뜨면 1.5초 뒤에라도 보이게
  setTimeout(() => treeWin && !treeWin.isVisible() && treeWin.showInactive(), 1500);

  const wc = treeWin.webContents;
  wc.on('did-finish-load', () => wc.send('layout', lastLayout));
  wc.on('did-start-loading', () => (rendererReady = false));
  wc.on('did-fail-load', (_e, code, desc, url) => log('did-fail-load', code, desc, url));
  wc.on('render-process-gone', (_e, d) => log('render-process-gone', d));
  wc.on('unresponsive', () => log('renderer unresponsive'));
  wc.on('console-message', (e, level, message, line, source) => {
    const d = typeof level === 'object' ? level : e && e.message ? e : { level, message, line, source };
    const lv = d.level;
    const msg = String(d.message || '');
    if (/GL Driver Message|GPU stall|CONTEXT_LOST/.test(msg)) return;
    if (lv === 'error' || lv === 'warning' || lv >= 2) log('console', lv, msg, d.sourceId || d.source || '', d.lineNumber || d.line || '');
  });
  wc.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') wc.toggleDevTools();
  });

  let movedTimer = null;
  treeWin.on('moved', () => {
    if (applying) return;
    clearTimeout(movedTimer);
    movedTimer = setTimeout(rememberBounds, 300);
  });
  treeWin.on('closed', () => {
    treeWin = null;
  });
}

// 설정 창 첫 위치: 지난번 자리, 없으면 트리 옆(공간이 넓은 쪽)
function panelBounds() {
  const d = displayFor(anchor);
  const H = Math.min(d.workArea.height, PANEL_MIN_H);
  const saved = winState.panel;
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    const sd = screen.getDisplayNearestPoint({ x: Math.round(saved.x + PANEL_W / 2), y: Math.round(saved.y + 30) });
    const wa = sd.workArea;
    const h = Math.min(wa.height, PANEL_MIN_H);
    return { x: clamp(saved.x, wa.x, wa.x + wa.width - PANEL_W), y: clamp(saved.y, wa.y, wa.y + wa.height - h), width: PANEL_W, height: h };
  }
  const wa = d.workArea;
  const { w } = treeDims(settings.size, d);
  const tx = anchor.cx - w / 2;
  const x = tx - wa.x >= PANEL_W ? tx - PANEL_W : tx + w;
  const y = Math.min(anchor.by, wa.y + wa.height) - H;
  return { x: Math.round(clamp(x, wa.x, wa.x + wa.width - PANEL_W)), y: Math.round(clamp(y, wa.y, wa.y + wa.height - H)), width: PANEL_W, height: H };
}

function openSettings(focusChannel) {
  if (!treeWin) createTreeWindow();
  const focusTo = typeof focusChannel === 'string' ? focusChannel : null;
  if (panelWin && !panelWin.isDestroyed()) {
    panelWin.show();
    panelWin.focus();
    if (focusTo) panelWin.webContents.send(focusTo);
    return;
  }
  panelWin = new BrowserWindow({
    ...panelBounds(),
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: false,
    alwaysOnTop: settings.alwaysOnTop,
    fullscreenable: false,
    maximizable: false,
    minimizable: false,
    backgroundColor: '#00000000',
    show: false,
    title: '트리 설정',
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  if (IS_MAC && settings.alwaysOnTop) panelWin.setAlwaysOnTop(true, 'floating');
  panelWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'));
  panelWin.once('ready-to-show', () => {
    if (!panelWin) return;
    panelWin.show();
    panelWin.focus();
  });
  const pwc = panelWin.webContents;
  pwc.on('did-finish-load', () => focusTo && setTimeout(() => panelWin && pwc.send(focusTo), 250));
  pwc.on('render-process-gone', (_e, d) => log('panel render-process-gone', d));
  pwc.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') pwc.toggleDevTools();
  });
  // 설정 창을 옮긴 자리를 기억 (다음에 열 때 그 자리)
  const savePanelPos = () => {
    if (!panelWin || panelWin.isDestroyed()) return;
    const b = panelWin.getBounds();
    winState = { ...winState, panel: { x: b.x, y: b.y } };
    saveData();
  };
  let t = null;
  panelWin.on('moved', () => {
    clearTimeout(t);
    t = setTimeout(savePanelPos, 300);
  });
  panelWin.on('close', () => {
    clearTimeout(t);
    savePanelPos();
  });
  panelWin.on('closed', () => {
    panelWin = null;
  });
}

function closeSettings() {
  if (panelWin && !panelWin.isDestroyed()) panelWin.close();
}

function showTree() {
  if (!treeWin) createTreeWindow();
  else treeWin.showInactive();
}

function toggleTree() {
  if (treeWin && treeWin.isVisible()) treeWin.hide();
  else showTree();
}

// ---------------- 메뉴/트레이 ----------------
function buildMenu() {
  return Menu.buildFromTemplate([
    { label: '✨ 지금 효과 보기', click: () => fireSparkle('test') },
    {
      label: '계절',
      submenu: [
        ['spring', '🌸 봄 · 벚꽃나무'],
        ['summer', '🌿 여름 · 버드나무'],
        ['autumn', '🍂 가을 · 은행나무'],
        ['winter', '🎄 겨울 · 크리스마스 트리'],
      ].map(([v, label]) => ({ label, type: 'radio', checked: settings.season === v, click: () => updateSettings({ season: v }) })),
    },
    { type: 'separator' },
    ...workMenu(),
    { type: 'separator' },
    {
      label: '크기',
      submenu: [0.6, 0.8, 1.0, 1.4, 2.0, 2.6].map((s) => ({
        label: `${Math.round(s * 100)}%`,
        type: 'radio',
        checked: Math.abs(settings.size - s) < 0.05,
        click: () => updateSettings({ size: s }),
      })),
    },
    { label: '자동 회전', type: 'checkbox', checked: settings.autoRotate, click: (i) => updateSettings({ autoRotate: i.checked }) },
    { label: '항상 위에 표시', type: 'checkbox', checked: settings.alwaysOnTop, click: (i) => updateSettings({ alwaysOnTop: i.checked }) },
    { label: '⚙ 설정…', click: () => openSettings() },
    { label: upd.state === 'available' ? `🎁 새 버전 v${upd.version} 설치…` : '업데이트 확인…', click: () => focusUpdate(true) },
    { type: 'separator' },
    { label: treeWin && treeWin.isVisible() ? '트리 숨기기' : '트리 보이기', click: toggleTree },
    { label: '종료', click: () => app.quit() },
  ]);
}

function workMenu() {
  if (!workOn()) {
    return [
      { label: timer.running ? '⏸ 타이머 일시정지' : '▶ 타이머 시작', click: timerToggle },
      { label: '⟲ 처음부터 다시', click: timerReset },
      { label: timer.phase === 'focus' && settings.breakMin > 0 ? '⏭ 휴식으로 건너뛰기' : '⏭ 다음 집중으로 건너뛰기', click: timerSkip },
    ];
  }
  const P = workPublic();
  const items = [{ label: '📅 오늘 일정…', click: openWork }];
  if (P.sched.rest && P.day.type !== 'vacation' && !P.day.leftAt) {
    if (P.day.type === 'weekend') items.push({ label: '🛋 주말근무 취소', click: () => setDay({ type: 'normal' }) });
    else items.push({ label: '💼 오늘은 주말근무', click: () => (setDay({ type: 'weekend' }), openWork()) });
  }
  if (!P.sched.off && !P.day.leftAt) {
    if (P.day.overtime) items.push({ label: '🌤 야근 취소', click: () => setDay({ overtime: false }) });
    else items.push({ label: '☔ 오늘은 야근', click: () => (setDay({ overtime: true }), openWork()) });
  }
  if (P.canLeave || ((P.day.overtime || P.weekend) && !P.sched.off && !P.day.leftAt)) items.push({ label: '🏃 퇴근하기', click: leaveWork });
  if (P.day.leftAt) items.push({ label: '↩ 퇴근 취소', click: undoLeave });
  return items;
}

let lastTip = '';
function refreshTray() {
  if (!tray) return;
  const st = timerState();
  const m = Math.ceil(st.remainingMs / 60000);
  const LABEL = { focus: '집중', break: '휴식', lunch: '점심', before: '출근 전', after: '퇴근', done: '퇴근', overtime: '야근', off: '쉬는 날' };
  const label = LABEL[st.phase] || '집중';
  let tip;
  if (st.work && st.phase === 'overtime') tip = `Xmas Tree Mate · ${st.weekend ? '주말근무' : '야근'} ${W.fmtDur((Date.now() - st.since) / 60000)}째`;
  else if (st.work && !st.endAt) tip = `Xmas Tree Mate · ${label}`;
  else tip = `Xmas Tree Mate · ${label} ${m}분 남음${st.running ? '' : ' (일시정지)'}`;
  if (tip !== lastTip) {
    tray.setToolTip(tip);
    lastTip = tip;
  }
}

function createTray() {
  const img = nativeImage.createFromPath(TRAY_ICON);
  if (IS_MAC) img.setTemplateImage(true);
  tray = new Tray(img.isEmpty() ? nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }) : img);
  if (IS_MAC) {
    // 맥 메뉴 막대: 클릭하면 메뉴
    tray.on('click', () => tray.popUpContextMenu(buildMenu()));
    tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
  } else {
    tray.on('click', toggleTree);
    tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
  }
  refreshTray();
}

// ---------------- 로그인할 때 자동 실행 ----------------
// Windows는 HKCU\...\Run 에 'exe 경로'를 적어 두는 방식이라, exe 위치가 바뀌면(새 버전을 다른 폴더에 풂,
// 압축 파일 안에서 바로 실행 등) 자동 실행이 조용히 실패한다. 그래서 앱이 켜질 때마다 지금 위치로 다시 등록하고,
// 레지스트리에 실제로 적힌 내용을 읽어 기록·설정 화면에 보여 준다.
const LOGIN_NAME = 'com.haha.xmastreemate'; // setAppUserModelId 와 같은 이름(Electron 기본값)
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
let loginState = { checked: false };
let loginPromise = null;

function loginExePath() {
  if (!app.isPackaged) return process.execPath;
  // 포터블 exe는 켤 때마다 임시 폴더에 풀리므로 '원래 exe' 경로를 써야 한다
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}
function isTempPath(p) {
  return /\\(Temp|INetCache|Temporary Internet Files)\\|\.zip\\/i.test(p || '');
}
function cmdExe(cmd) {
  const m = /^\s*"([^"]+)"/.exec(cmd || '') || /^\s*(\S+)/.exec(cmd || '');
  return m ? m[1] : '';
}

// 레지스트리의 Run / StartupApproved 값 중 이 앱 것만 읽는다 (PowerShell, UTF-8 출력)
function readRunEntries() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    const ps = [
      "$ErrorActionPreference = 'SilentlyContinue'",
      '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
      "$run = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'",
      "$ap = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'",
      '$list = @()',
      'if ($run) { foreach ($p in $run.PSObject.Properties) {',
      "  if ($p.Name -like 'PS*') { continue }",
      '  $v = [string]$p.Value',
      "  if (($p.Name -eq 'com.haha.xmastreemate') -or ($p.Name -match 'xmas ?tree ?mate') -or ($v -match 'xmas ?tree ?mate')) {",
      '    $b = -1; if ($ap) { $a = $ap.($p.Name); if ($a -is [byte[]] -and $a.Length -gt 0) { $b = [int]$a[0] } }',
      '    $list += [pscustomobject]@{ name = $p.Name; cmd = $v; approved = $b }',
      '  } } }',
      'ConvertTo-Json -InputObject @($list) -Compress',
    ].join('\n');
    const enc = Buffer.from(ps, 'utf16le').toString('base64');
    require('child_process').execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { windowsHide: true, timeout: 15000, encoding: 'utf8' },
      (err, out) => {
        if (err) {
          log('login diag error', String(err.message || err));
          return resolve(null);
        }
        try {
          const j = JSON.parse(String(out).trim() || '[]');
          resolve((Array.isArray(j) ? j : [j]).filter(Boolean));
        } catch (e) {
          log('login diag parse', String(out).slice(0, 300));
          resolve(null);
        }
      }
    );
  });
}

function regDelete(name) {
  return new Promise((resolve) => {
    require('child_process').execFile('reg.exe', ['delete', RUN_KEY, '/v', name, '/f'], { windowsHide: true, timeout: 8000 }, (err) => {
      log('login cleanup', name, err ? 'fail ' + err.message : 'ok');
      resolve();
    });
  });
}

async function syncLoginItem(reason) {
  const want = !!settings.openAtLogin;
  const exe = loginExePath();
  const temp = app.isPackaged && isTempPath(exe);
  try {
    if (process.platform === 'win32') {
      if (want && temp) {
        // 압축 파일 안에서 바로 실행한 경우: 곧 지워질 경로라 등록하지 않는다(예전 정상 등록을 덮어쓰지 않도록)
        log('login skip (temp path)', exe);
      } else {
        const opts = { openAtLogin: want, path: exe, enabled: want, name: LOGIN_NAME };
        if (!app.isPackaged) opts.args = [app.getAppPath()];
        app.setLoginItemSettings(opts);
      }
    } else if (IS_MAC && (want || reason === 'toggle')) {
      app.setLoginItemSettings({ openAtLogin: want });
    }
  } catch (e) {
    log('login set error', String(e && e.stack ? e.stack : e));
  }

  const st = { checked: true, platform: process.platform, want, exe, temp, portable: !!process.env.PORTABLE_EXECUTABLE_FILE, installed: app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE };
  if (process.platform === 'win32') {
    let items = await readRunEntries();
    if (items) {
      // 예전 버전/다른 이름으로 남은 이 앱의 항목은 정리 (예전 exe가 먼저 켜지는 걸 막음)
      const stale = items.filter((i) => i.name !== LOGIN_NAME);
      for (const s of stale) await regDelete(s.name);
      if (stale.length) items = (await readRunEntries()) || items.filter((i) => i.name === LOGIN_NAME);
      const mine = items.find((i) => i.name === LOGIN_NAME);
      if (mine) {
        const p = cmdExe(mine.cmd);
        st.registered = { path: p, exists: !!p && fs.existsSync(p), enabled: mine.approved < 0 || (mine.approved & 1) === 0, same: p.toLowerCase() === exe.toLowerCase() };
      } else st.registered = null;
      st.cleaned = stale.length;
    } else st.diagFailed = true;
  } else {
    try {
      st.registered = { enabled: app.getLoginItemSettings().openAtLogin };
    } catch {}
  }
  loginState = st;
  log('login item', reason, JSON.stringify(st));
  broadcast('login:status', st);
  return st;
}

// ---------------- 업데이트 (GitHub Releases) ----------------
// GitHub Actions가 빌드할 때 package.json 의 updateRepo 에 "계정/저장소" 를 적어 넣는다.
// 업데이트 확인 → 최신 릴리스의 XmasTreeMate-Setup.exe 를 받아 sha256 확인 → 조용히 설치 → 새 버전으로 다시 켜짐.
const PKG = (() => {
  try {
    return require('./package.json');
  } catch {
    return {};
  }
})();
const UPDATE_REPO = /^[\w.-]+\/[\w.-]+$/.test(String(PKG.updateRepo || '').trim()) ? String(PKG.updateRepo).trim() : '';
const { newerThan, fetchLatest, downloadVerified } = require('./updater');
const upd = { state: UPDATE_REPO ? 'idle' : 'norepo', version: null, notes: '', error: '', progress: 0, page: '', size: 0, checkedAt: 0 };
let updAsset = null;
let updNotified = null;

function isInstalledBuild() {
  // 설치 버전은 exe 옆에 제거 프로그램이 있다
  return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE && fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));
}
function canSelfInstall() {
  return process.platform === 'win32' && app.isPackaged;
}
function updPublic() {
  return {
    ...upd,
    current: app.getVersion(),
    repo: UPDATE_REPO,
    canInstall: canSelfInstall(),
    installed: isInstalledBuild(),
    platform: process.platform,
    auto: !!settings.autoUpdate,
  };
}
function updEmit(patch) {
  Object.assign(upd, patch);
  broadcast('update:state', updPublic());
}
function friendlyError(e) {
  const m = String((e && e.message) || e || '');
  if (/net::|ENOTFOUND|ECONN|ETIMEDOUT|fetch failed/i.test(m)) return '인터넷에 연결할 수 없어요. 연결을 확인하고 다시 해 주세요.';
  return m;
}
const UA = () => ({ 'User-Agent': `XmasTreeMate/${app.getVersion()}` });

async function checkUpdate(manual) {
  if (!UPDATE_REPO) {
    updEmit({ state: 'norepo' });
    return updPublic();
  }
  if (upd.state === 'downloading' || upd.state === 'installing' || upd.state === 'checking') return updPublic();
  updEmit({ state: 'checking', error: '' });
  try {
    const rel = await fetchLatest(UPDATE_REPO, UA());
    const version = rel.version;
    const page = rel.page;
    updAsset = rel.asset;
    if (version && newerThan(version, app.getVersion())) {
      updEmit({ state: 'available', version, notes: rel.notes, page, size: updAsset ? updAsset.size : 0, checkedAt: Date.now() });
      if (!manual && updNotified !== version) {
        updNotified = version;
        tempBubble(`새 버전 v${version}이 나왔어요 🎁 설정에서 바로 업데이트할 수 있어요`, 10);
      }
    } else {
      updEmit({ state: 'latest', version: version || app.getVersion(), page, checkedAt: Date.now() });
    }
    log('update check', UPDATE_REPO, 'latest', version, 'asset', updAsset ? updAsset.name : '-');
  } catch (e) {
    log('update check error', String(e && e.message ? e.message : e));
    updEmit({ state: 'error', error: friendlyError(e) });
  }
  return updPublic();
}

async function installUpdate() {
  if (upd.state !== 'available') return updPublic();
  if (!canSelfInstall() || !updAsset) {
    openUpdatePage();
    return updPublic();
  }
  const dir = path.join(app.getPath('temp'), 'xmas-tree-mate-update');
  const file = path.join(dir, `XmasTreeMate-Setup-${upd.version.replace(/[^\w.-]/g, '')}.exe`);
  updEmit({ state: 'downloading', progress: 0, error: '' });
  try {
    fs.mkdirSync(dir, { recursive: true });
    const r = await downloadVerified(updAsset.url, file, {
      ua: UA()['User-Agent'],
      size: updAsset.size,
      digest: updAsset.digest,
      onProgress: (p) => updEmit({ progress: p }),
    });
    log('update downloaded', file, r.bytes, r.sha256, r.verified ? 'digest ok' : 'no digest');
    updEmit({ state: 'installing', progress: 1 });
    // 설치 버전에서 올리는 거면 --updated(바로가기 유지), 포터블/폴더 버전이면 처음 설치처럼(바로가기 생성)
    const args = ['/S', '--force-run'];
    if (isInstalledBuild()) args.unshift('--updated');
    setTimeout(() => {
      const fail = (e) => {
        log('update spawn error', String(e));
        updEmit({ state: 'available', error: '설치 프로그램을 실행하지 못했어요: ' + friendlyError(e) });
      };
      try {
        const child = require('child_process').spawn(file, args, { detached: true, stdio: 'ignore' });
        child.once('error', fail);
        // 설치 프로그램이 실제로 시작된 뒤에만 종료 (실행 실패하면 앱은 그대로)
        child.once('spawn', () => {
          child.unref();
          log('update installer started', args.join(' '));
          app.quit();
        });
      } catch (e) {
        fail(e);
      }
    }, 1200);
  } catch (e) {
    log('update download error', String(e && e.message ? e.message : e));
    try {
      fs.unlinkSync(file);
    } catch {}
    updEmit({ state: 'available', progress: 0, error: friendlyError(e) });
  }
  return updPublic();
}

function openUpdatePage() {
  const url = upd.page || (UPDATE_REPO ? `https://github.com/${UPDATE_REPO}/releases/latest` : '');
  if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url);
}

// 트레이 메뉴 '업데이트 확인…': 설정을 열고 업데이트 칸으로 이동
function focusUpdate() {
  openSettings('update:focus');
  if (upd.state !== 'available' && upd.state !== 'downloading' && upd.state !== 'installing') checkUpdate(true);
}

// ---------------- 설정 변경 ----------------
function updateSettings(partial) {
  const prev = settings;
  settings = sanitize({ ...settings, ...partial });
  saveData();
  if (settings.size !== prev.size || settings.season !== prev.season) applySize();
  if (settings.alwaysOnTop !== prev.alwaysOnTop) {
    for (const w of [treeWin, panelWin]) if (w && !w.isDestroyed()) w.setAlwaysOnTop(settings.alwaysOnTop, IS_MAC ? 'floating' : undefined);
  }
  if (settings.openAtLogin !== prev.openAtLogin) syncLoginItem('toggle');
  if (settings.autoUpdate !== prev.autoUpdate) broadcast('update:state', updPublic());
  // 현재 단계의 시간이 바뀌면 그 단계를 새로 시작
  if (
    (timer.phase === 'focus' && settings.focusMin !== prev.focusMin) ||
    (timer.phase === 'break' && settings.breakMin !== prev.breakMin)
  ) {
    startPhase(timer.phase === 'break' && settings.breakMin === 0 ? 'focus' : timer.phase);
  } else if (settings.breakMin !== prev.breakMin || settings.focusMin !== prev.focusMin) {
    emitTimer();
  }
  if (settings.typing !== prev.typing) syncTypingHook();
  const workKeys = ['workMode', 'workStart', 'workEnd', 'lunchStart', 'lunchEnd', 'focusMin', 'breakMin'];
  if (workKeys.some((k) => settings[k] !== prev[k]) || String(settings.workDays) !== String(prev.workDays)) {
    lastWork = null;
    if (!settings.workMode && prev.workMode) startPhase('focus');
    broadcastWork();
    emitTimer();
  }
  if (settings.cheerMin !== prev.cheerMin) {
    const pi = phaseInfo();
    const elapsed = pi.running && pi.startAt ? Date.now() - pi.startAt : 0;
    cheer.next = settings.cheerMin > 0 ? (Math.floor(elapsed / (settings.cheerMin * 60000)) + 1) * settings.cheerMin * 60000 : Infinity;
  }
  broadcast('settings:changed', settings);
  return settings;
}

// ---------------- IPC ----------------
ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:set', (_e, partial) => updateSettings(partial || {}));
ipcMain.handle('settings:reset', () => updateSettings({ ...DEFAULTS }));
ipcMain.handle('update:get', () => updPublic());
ipcMain.handle('update:check', () => checkUpdate(true));
ipcMain.handle('update:install', () => installUpdate());
ipcMain.on('update:page', openUpdatePage);
ipcMain.handle('login:status', () => (loginState.checked ? loginState : loginPromise || (loginPromise = syncLoginItem('panel'))));
ipcMain.handle('timer:get', () => timerState());
ipcMain.handle('work:get', () => workPublic());
ipcMain.handle('work:day', (_e, partial) => setDay(partial));
ipcMain.handle('work:leave', () => leaveWork());
ipcMain.handle('work:unleave', () => undoLeave());
ipcMain.handle('work:extra', (_e, date, min) => setExtra(date, min));
ipcMain.on('work:open', openWork);
ipcMain.on('fireworks:test', () => toTree('fireworks', { until: Date.now() + 9000 }));
ipcMain.on('timer:toggle', timerToggle);
ipcMain.on('timer:reset', timerReset);
ipcMain.on('timer:skip', timerSkip);
ipcMain.on('sparkle:test', () => fireSparkle('test'));
ipcMain.on('settings:open', () => (panelWin && panelWin.isVisible() ? closeSettings() : openSettings()));
ipcMain.on('settings:close', closeSettings);
ipcMain.handle('layout:get', () => lastLayout);
ipcMain.handle('typing:get', () => typingState);
let greetedOnLaunch = false;
ipcMain.on('renderer:ready', () => {
  rendererReady = true;
  log('renderer ready');
  const q = pendingOut;
  pendingOut = [];
  for (const [ch, data] of q) treeWin && !treeWin.isDestroyed() && treeWin.webContents.send(ch, data);
  if (!greetedOnLaunch) {
    greetedOnLaunch = true;
    if (!bubbleMsg) bubbleMsg = initialBubble();
  }
  treeWin && !treeWin.isDestroyed() && treeWin.webContents.send('bubble', { message: bubbleMsg, persist: true, quiet: true });
});
ipcMain.on('cheer:test', () => setBubble(pickCheer() || '잘하고 있어요 ✨'));
// 트리(또는 말풍선)를 클릭하면 응원 문구 중 하나로
ipcMain.on('bubble:random', () => setBubble(pickCheer() || '잘하고 있어요 ✨'));
ipcMain.on('typing:permission', () => {
  if (!IS_MAC) return;
  try {
    systemPreferences.isTrustedAccessibilityClient(true); // 시스템 설정으로 안내하는 창이 뜸
  } catch (e) {
    log('permission prompt error', String(e));
  }
});
ipcMain.on('win:hide', () => {
  closeSettings();
  treeWin && treeWin.hide();
});
ipcMain.on('menu:show', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  buildMenu().popup({ window: w });
});
ipcMain.on('size:step', (_e, d) => {
  updateSettings({ size: Math.round((settings.size + Number(d || 0)) * 10) / 10 });
});
ipcMain.on('mouse:ignore', (e, ignore) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && w === treeWin) w.setIgnoreMouseEvents(!!ignore, { forward: true });
});
ipcMain.on('drag:start', () => {
  if (!treeWin) return;
  const c = screen.getCursorScreenPoint();
  const [wx, wy] = treeWin.getPosition();
  const off = { x: c.x - wx, y: c.y - wy };
  const started = Date.now();
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    if (!treeWin || Date.now() - started > 60000) return stopDrag();
    const p = screen.getCursorScreenPoint();
    treeWin.setPosition(Math.round(p.x - off.x), Math.round(p.y - off.y));
  }, 10);
});
function stopDrag() {
  clearInterval(dragTimer);
  dragTimer = null;
  rememberBounds();
}
ipcMain.on('drag:end', stopDrag);

// ---------------- 타자 칠 때 반짝임 ----------------
// 어떤 키인지는 저장하지 않고, 눌렸다는 사실과 엔터 여부만 트리에 전달한다.
let hook = null;
let hookRunning = false;
const typingBatch = { n: 0, enter: false, timer: null };
function loadHook() {
  if (hook !== null) return hook;
  try {
    const { uIOhook, UiohookKey: K } = require('uiohook-napi');
    const mods = new Set([K.Shift, K.ShiftRight, K.Ctrl, K.CtrlRight, K.Alt, K.AltRight, K.Meta, K.MetaRight, K.CapsLock]);
    const enters = new Set([K.Enter, K.NumpadEnter]);
    uIOhook.on('keydown', (e) => {
      if (!settings.typing || mods.has(e.keycode)) return;
      typingBatch.n++;
      if (enters.has(e.keycode)) typingBatch.enter = true;
      if (!typingBatch.timer) {
        typingBatch.timer = setTimeout(() => {
          typingBatch.timer = null;
          if (treeWin && !treeWin.isDestroyed()) treeWin.webContents.send('typing', { n: typingBatch.n, enter: typingBatch.enter });
          typingBatch.n = 0;
          typingBatch.enter = false;
        }, 16);
      }
    });
    hook = uIOhook;
  } catch (e) {
    log('typing hook unavailable', String(e));
    hook = false;
  }
  return hook;
}
// 맥은 다른 앱의 키 입력을 받으려면 '손쉬운 사용' 권한이 필요하다
let typingState = 'off';
function typingAllowed() {
  if (!IS_MAC) return true;
  try {
    return systemPreferences.isTrustedAccessibilityClient(false);
  } catch {
    return false;
  }
}
function setTypingState(st) {
  if (st === typingState) return;
  typingState = st;
  if (treeWin && !treeWin.isDestroyed()) treeWin.webContents.send('typing:state', typingState);
}
if (IS_MAC) {
  setInterval(() => {
    if (settings.typing && !hookRunning && typingAllowed()) syncTypingHook();
  }, 4000);
}
function syncTypingHook() {
  if (settings.typing && !hookRunning && !typingAllowed()) {
    setTypingState('needs-permission');
    return;
  }
  const h = loadHook();
  if (!h) setTypingState(settings.typing ? 'unavailable' : 'off');
  if (!h) return;
  if (!settings.typing && !hookRunning) setTypingState('off');
  try {
    if (settings.typing && !hookRunning) {
      h.start();
      hookRunning = true;
      setTypingState('on');
      log('typing hook on');
    } else if (!settings.typing && hookRunning) {
      h.stop();
      hookRunning = false;
      setTypingState('off');
    }
  } catch (e) {
    log('typing hook error', String(e));
    setTypingState(IS_MAC ? 'needs-permission' : 'unavailable');
  }
}
app.on('will-quit', () => {
  if (hook && hookRunning) {
    try {
      hook.stop();
    } catch {}
  }
});

// ---------------- 시작 ----------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showTree);
  app.whenReady().then(async () => {
    loadData();
    try {
      W = await import(require('url').pathToFileURL(path.join(__dirname, 'renderer', 'work-schedule.mjs')).href);
      day = W.normalizeDay(settings, W.sanitizeDay(rawDay, W.dateKey(Date.now())));
      rolloverDay(Date.now());
    } catch (e) {
      W = null;
      log('work schedule load error', String(e && e.stack ? e.stack : e));
    }
    timer.phase = 'focus';
    timer.remainingMs = durMs('focus');
    timer.running = settings.autoStart;
    timer.endAt = Date.now() + timer.remainingMs;
    log('start', app.getVersion(), process.versions.electron, process.platform);
    if (IS_MAC && app.dock) app.dock.hide();
    initAnchor();
    createTray();
    createTreeWindow();
    resetCheer();
    syncTypingHook();
    // 자동 실행: 켤 때마다 지금 exe 위치로 다시 등록 (레지스트리 확인은 비동기라 창 뜨는 걸 막지 않음)
    loginPromise = syncLoginItem('startup');
    // 업데이트: 켜고 30초 뒤, 그 뒤로 6시간마다 조용히 확인 (새 버전이 있으면 말풍선으로 알림)
    setTimeout(() => settings.autoUpdate && checkUpdate(false), 30000);
    setInterval(() => settings.autoUpdate && checkUpdate(false), 6 * 3600 * 1000);
    // 시작 인사는 트리 화면이 준비됐다는 신호(renderer:ready)를 받은 뒤에
    if (IS_MAC && settings.typing && !typingAllowed() && !winState.macHint) {
      setTimeout(() => tempBubble('타자 효과는 맥 권한이 필요해요. 톱니바퀴 설정에서 켤 수 있어요 ✨', 8), 9000);
      winState.macHint = true;
      saveData();
    }
    screen.on('display-removed', () => applyLayout());
    screen.on('display-metrics-changed', () => applyLayout());
  });
  app.on('window-all-closed', () => {
    /* 트레이에 남아 있음 */
  });
}
