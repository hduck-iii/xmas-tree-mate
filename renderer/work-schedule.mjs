// 출퇴근 일정 계산 (main.js와 브라우저 미리보기가 함께 씀 — 시계만 보고 계산하는 순수 함수들)
//
// - 출근 시간을 기준으로 집중/휴식이 돌아가고, 점심시간이 끝나면 그 시각부터 다시 돈다.
// - 반차 4시간, 반반차 2시간 (점심시간은 빼고 셈): 오전 반차면 출근이 14:00, 오후 반차면 퇴근이 14:00.
// - '오늘만' 바꾼 시간·휴가·야근은 그날 하루에만 쓰이고, 날짜가 바뀌면 평소 시간으로 돌아간다.

const pad = (n) => String(n).padStart(2, '0');

export function hm2min(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
}

export function min2hm(n) {
  const v = ((Math.round(n) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
}

export function dateKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 그날 0시 기준 min분의 실제 시각(ms)
export function at(key, min) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 0, min).getTime();
}

export const LEAVE_MIN = { half: 240, quarter: 120 };

export function freshDay(key) {
  return { date: key, type: 'normal', leave: 'none', leaveWhen: 'am', start: null, end: null, overtime: false, otUntil: null, leftAt: null, leftAuto: false, lastSeen: 0, fw: 0, otRemind: false };
}

export function sanitizeDay(d, key) {
  const o = d && typeof d === 'object' ? d : {};
  const hm = (v) => (hm2min(v) === null ? null : min2hm(hm2min(v)));
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : key,
    type: ['normal', 'outside', 'vacation', 'weekend'].includes(o.type) ? o.type : 'normal',
    leave: ['none', 'half', 'quarter'].includes(o.leave) ? o.leave : 'none',
    leaveWhen: o.leaveWhen === 'pm' ? 'pm' : 'am',
    start: hm(o.start),
    end: hm(o.end),
    overtime: !!o.overtime,
    otUntil: hm(o.otUntil),
    leftAt: Number.isFinite(o.leftAt) ? o.leftAt : null,
    leftAuto: !!o.leftAuto,
    lastSeen: Number(o.lastSeen) || 0,
    fw: Number(o.fw) || 0,
    otRemind: !!o.otRemind,
  };
}

// 그날의 근무 시간표 (분 단위, 0시 기준. 퇴근이 출근보다 이르면 다음 날로 봄)
export function daySchedule(s, day, key) {
  const d = day && day.date === key ? day : freshDay(key);
  const dow = new Date(at(key, 0)).getDay();
  const custom = !!(d.start || d.end);
  const workDays = Array.isArray(s.workDays) ? s.workDays : [1, 2, 3, 4, 5];
  const rest = !workDays.includes(dow); // 원래 쉬는 요일 (주말 등)
  const base = { dow, custom, rest, leave: d.leave, leaveWhen: d.leaveWhen, type: d.type };
  if (d.type === 'vacation') return { ...base, off: true, reason: 'vacation' };
  // 쉬는 요일이라도 '주말근무'·외근이거나 오늘만 시간을 적었으면 일하는 날
  if (rest && !custom && d.type !== 'outside' && d.type !== 'weekend') return { ...base, off: true, reason: 'weekend' };

  let start = hm2min(d.start) ?? hm2min(s.workStart) ?? 540;
  let end = hm2min(d.end) ?? hm2min(s.workEnd) ?? 1080;
  if (end <= start) end += 1440;
  const ls = hm2min(s.lunchStart);
  const le = hm2min(s.lunchEnd);
  const lunch = ls !== null && le !== null && le > ls ? [ls, le] : null;
  const inLunch = (t) => lunch && t >= lunch[0] && t < lunch[1];

  const amt = LEAVE_MIN[d.leave] || 0;
  if (amt && d.leaveWhen === 'am') {
    // 출근을 일한 시간 기준으로 뒤로 (점심시간은 건너뜀)
    let t = start;
    let left = amt;
    while (left > 0 && t < end) {
      if (inLunch(t)) { t = lunch[1]; continue; }
      const next = lunch && t < lunch[0] ? lunch[0] : Infinity;
      const step = Math.min(left, next - t);
      t += step;
      left -= step;
    }
    if (inLunch(t)) t = lunch[1];
    start = t;
  } else if (amt) {
    let t = end;
    let left = amt;
    while (left > 0 && t > start) {
      if (lunch && t > lunch[0] && t <= lunch[1]) { t = lunch[0]; continue; }
      const prev = lunch && t > lunch[1] ? lunch[1] : -Infinity;
      const step = Math.min(left, t - prev);
      t -= step;
      left -= step;
    }
    if (lunch && t > lunch[0] && t <= lunch[1]) t = lunch[0];
    end = t;
  }
  if (end - start < 5) return { ...base, off: true, reason: 'leave' };

  const lc = lunch && lunch[0] < end && lunch[1] > start ? [Math.max(lunch[0], start), Math.min(lunch[1], end)] : null;
  const segments = lc ? [[start, lc[0]], [lc[1], end]].filter(([a, b]) => b - a > 0) : [[start, end]];
  return { ...base, off: false, reason: null, start, end, lunch: lc, segments };
}

// 야근 예정 시각(ms). 퇴근 시각보다 이르게 적으면 다음 날로 봄 (예: 18시 퇴근, 01:00까지)
export function otUntilAt(day, sc) {
  const u = hm2min(day.otUntil);
  if (u === null || sc.off) return null;
  let m = u;
  while (m <= sc.end) m += 1440;
  if (m - sc.end > 1440) m -= 1440;
  return at(day.date, m);
}

// ---------------- 추가 근무 ----------------
// 평일 야근: 정규 퇴근 시각부터 / 주말근무: 출근 시각부터 (점심시간은 뺌)
export function isWeekendWork(day, sc) {
  return !sc.off && day.type === 'weekend';
}
export function extraOn(day, sc) {
  return !sc.off && (!!day.overtime || day.type === 'weekend');
}

// 평일에 '오늘만 시간'으로 퇴근을 정규 퇴근보다 늦게 적으면 → 정규 퇴근부터 야근으로 바꿈
// (예: 18시 퇴근인데 오늘만 22:00 → 18:00까지 근무 + 22:00까지 야근 예정)
export function normalizeDay(s, day) {
  if (!day || day.type === 'weekend' || day.type === 'vacation' || !day.end) return day;
  const reg = daySchedule(s, { ...day, end: null }, day.date);
  const cur = daySchedule(s, day, day.date);
  if (reg.off || cur.off || cur.end <= reg.end) return day;
  return { ...day, end: null, overtime: true, otUntil: day.end };
}

// t 시각까지 쌓인 추가 근무 (분)
export function extraMin(s, day, t) {
  const sc = daySchedule(s, day, day.date);
  if (!extraOn(day, sc)) return 0;
  const weekend = day.type === 'weekend';
  const from = at(day.date, weekend ? sc.start : sc.end);
  let ms = t - from;
  if (weekend && sc.lunch) {
    const a = Math.max(from, at(day.date, sc.lunch[0]));
    const b = Math.min(t, at(day.date, sc.lunch[1]));
    if (b > a) ms -= b - a;
  }
  return Math.max(0, Math.round(ms / 60000));
}

// 지금 무엇을 하는 시간인지
// phase: off(휴가/쉬는 날) before(출근 전) focus break lunch after(퇴근 후) overtime(야근) done(퇴근 버튼 누름)
export function workState(s, day, now) {
  const key = day.date;
  const sc = daySchedule(s, day, key);
  const r = { date: key, sched: sc, phase: 'off', endsAt: null, startAt: null, since: null, S: null, E: null, key: '', extra: false, weekend: false };
  if (sc.off) {
    r.key = `${key}|off`;
    if (day.leftAt) r.phase = 'done';
    return r;
  }
  const S = at(key, sc.start);
  const E = at(key, sc.end);
  r.S = S;
  r.E = E;
  r.weekend = isWeekendWork(day, sc);
  // 추가 근무가 쌓이는 중 (비·퇴근 버튼)
  r.extra = extraOn(day, sc) && !day.leftAt && now >= (r.weekend ? S : E);
  if (day.leftAt) {
    r.phase = 'done';
  } else if (now >= E) {
    if (extraOn(day, sc)) {
      r.phase = 'overtime';
      r.since = now - extraMin(s, day, now) * 60000; // 지금까지 쌓인 추가 근무만큼
      r.startAt = E;
      r.endsAt = otUntilAt(day, sc);
    } else r.phase = 'after';
  } else if (now < S) {
    r.phase = 'before';
    r.endsAt = S;
  } else if (sc.lunch && now >= at(key, sc.lunch[0]) && now < at(key, sc.lunch[1])) {
    r.phase = 'lunch';
    r.startAt = at(key, sc.lunch[0]);
    r.endsAt = at(key, sc.lunch[1]);
  } else {
    const F = Math.max(1, s.focusMin) * 60000;
    const B = Math.max(0, s.breakMin) * 60000;
    const C = F + B;
    let si = sc.segments.findIndex(([a, b]) => now >= at(key, a) && now < at(key, b));
    if (si < 0) si = sc.segments.length - 1;
    const A = at(key, sc.segments[si][0]);
    const Bend = at(key, sc.segments[si][1]);
    const ci = Math.floor((now - A) / C);
    const k = now - A - ci * C;
    const cs = A + ci * C;
    if (k < F) {
      r.phase = 'focus';
      r.startAt = cs;
      r.endsAt = Math.min(cs + F, Bend);
    } else {
      r.phase = 'break';
      r.startAt = cs + F;
      r.endsAt = Math.min(cs + C, Bend);
    }
    r.key = `${key}|${r.phase}|${si}.${ci}`;
    return r;
  }
  r.key = `${key}|${r.phase}`;
  return r;
}

// 추가 근무 기록: { 'YYYY-MM-DD': 분 }
export function otStats(log, now) {
  const d = new Date(now);
  const today = dateKey(now);
  const wk = dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
  const mo = today.slice(0, 7);
  const yr = today.slice(0, 4);
  const S = { week: 0, weekDays: 0, month: 0, monthDays: 0, year: 0, yearDays: 0, months: Array(12).fill(0), recent: [] };
  for (const [k, v] of Object.entries(log || {})) {
    if (!(v > 0)) continue;
    if (k.slice(0, 4) === yr) {
      S.year += v;
      S.yearDays++;
      S.months[Number(k.slice(5, 7)) - 1] += v;
    }
    if (k.slice(0, 7) === mo) {
      S.month += v;
      S.monthDays++;
    }
    if (k >= wk && k <= today) {
      S.week += v;
      S.weekDays++;
    }
  }
  S.recent = Object.entries(log || {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 8);
  return S;
}

export function fmtDur(min) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}시간 ${r}분` : `${h}시간`) : `${r}분`;
}

export function leaveLabel(day) {
  if (!day || day.leave === 'none' || !LEAVE_MIN[day.leave]) return '';
  return `${day.leaveWhen === 'pm' ? '오후' : '오전'} ${day.leave === 'half' ? '반차' : '반반차'}`;
}
