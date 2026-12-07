// 설정 패널: 오늘 일정(반차·오늘만 시간·휴가·외근·주말근무) · 오늘은 야근 · 퇴근 · 추가 근무 기록
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

function fmtDur(min) {
  const m = Math.max(0, Math.round(min || 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}시간 ${r}분` : `${h}시간`) : `${r}분`;
}
const hhmm = (t) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const md = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return `${m}월 ${d}일 (${DOW[new Date(y, m - 1, d).getDay()]})`;
};

export function initWorkPanel(api) {
  if (!api.getWork) {
    document.querySelectorAll('.work-only').forEach((el) => (el.hidden = true));
    return;
  }
  const $ = (id) => document.getElementById(id);
  let P = null;
  const setDay = (partial) => api.setDay(partial).then(render);

  // 선택 버튼들 (평소/주말근무/외근/휴가, 반차, 오전/오후)
  const segs = { dayType: 'type', dayLeave: 'leave', dayLeaveWhen: 'leaveWhen' };
  for (const [id, key] of Object.entries(segs)) {
    $(id).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setDay({ [key]: b.dataset.v })));
  }
  $('dayStart').addEventListener('change', (e) => setDay({ start: e.target.value || null }));
  $('dayEnd').addEventListener('change', (e) => setDay({ end: e.target.value || null }));
  $('dayTimesReset').addEventListener('click', () => setDay({ start: null, end: null }));
  $('btnOvertime').addEventListener('click', () => setDay({ overtime: true }));
  $('btnOtCancel').addEventListener('click', () => setDay({ overtime: false }));
  $('otUntil').addEventListener('change', (e) => setDay({ otUntil: e.target.value || null }));
  $('btnLeave').addEventListener('click', () => api.leaveWork().then(render));
  $('btnUnleave').addEventListener('click', () => api.unleaveWork().then(render));

  // 추가 근무 기록 고치기 (컴퓨터를 꺼서 시간이 잘못 쌓였을 때 등)
  const ed = { date: $('otEditDate'), h: $('otEditH'), m: $('otEditM'), now: $('otEditNow') };
  const fillEdit = (k) => {
    if (!k) return;
    ed.date.value = k;
    const v = (P && P.log && P.log[k]) || 0;
    ed.h.value = Math.floor(v / 60);
    ed.m.value = v % 60;
    ed.now.textContent = v ? `지금 기록: ${md(k)} ${fmtDur(v)}` : `${md(k)}: 기록 없음`;
  };
  const openEdit = (k) => {
    $('otEdit').open = true;
    fillEdit(k);
    $('otEdit').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    ed.h.focus();
  };
  ed.date.addEventListener('change', () => fillEdit(ed.date.value));
  $('otEdit').addEventListener('toggle', () => $('otEdit').open && !ed.date.value && P && fillEdit(P.date));
  const saveExtra = (min) => {
    const k = ed.date.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !api.setExtra) return;
    api.setExtra(k, min).then((p) => {
      render(p);
      fillEdit(k);
      ed.now.textContent = min > 0 ? `저장했어요 ✓ ${md(k)} ${fmtDur(min)}` : `지웠어요 ✓ ${md(k)}`;
    });
  };
  $('btnOtSave').addEventListener('click', () => {
    const h = Math.max(0, Math.floor(Number(ed.h.value) || 0));
    const m = Math.max(0, Math.floor(Number(ed.m.value) || 0));
    saveExtra(Math.min(48 * 60, h * 60 + m));
  });
  $('btnOtDel').addEventListener('click', () => saveExtra(0));
  // 최근 기록을 누르면 바로 고치기
  $('otRecent').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-k]');
    if (li) openEdit(li.dataset.k);
  });

  function render(p) {
    if (!p || !p.ready) return;
    P = p;
    const d = p.day;
    const sc = p.sched;
    $('todayDate').textContent = md(p.date);
    // 오늘 시간 카드
    const tag = $('todayTag');
    tag.hidden = true;
    if (sc.off) {
      $('todayHours').textContent = sc.reason === 'vacation' ? '휴가 🏖' : '쉬는 날 ☕';
      $('todaySub').textContent = sc.reason === 'vacation' ? '오늘은 일 생각 말고 푹 쉬어요' : '일하는 요일이 아니에요. 오늘 출근했다면 아래에서 ‘주말근무’를 눌러 주세요.';
    } else {
      $('todayHours').textContent = `${sc.start} – ${sc.end}`;
      const bits = [];
      if (sc.lunch) bits.push(`점심 ${sc.lunch[0]}–${sc.lunch[1]}`);
      if (d.type === 'weekend') bits.push('출근부터 추가 근무 ☔');
      if (d.overtime) bits.push(d.otUntil ? `야근 ${d.otUntil}까지 예정 ☔` : '야근 ☔');
      $('todaySub').textContent = bits.join(' · ');
      const tags = [];
      if (d.type === 'weekend') tags.push('주말근무');
      if (d.type === 'outside') tags.push('외근');
      if (sc.leave) tags.push(sc.leave);
      if (d.start || d.end) tags.push('오늘만');
      if (tags.length) {
        tag.textContent = tags.join(' · ');
        tag.hidden = false;
      }
    }
    const on = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    // 원래 쉬는 요일이면 [쉬는 날 · 주말근무], 평일이면 [평소 · 외근 · 휴가]
    const rest = !!sc.rest;
    $('dayType').querySelectorAll('button').forEach((b) => {
      const v = b.dataset.v;
      if (v === 'normal') b.textContent = rest ? '쉬는 날' : '평소';
      b.hidden = rest ? v !== 'normal' && v !== 'weekend' : v === 'weekend';
    });
    on('dayType', d.type);
    on('dayLeave', d.leave);
    on('dayLeaveWhen', d.leaveWhen);
    $('leaveWhenRow').hidden = d.leave === 'none';
    $('dayMore').hidden = d.type === 'vacation' || (sc.off && sc.reason === 'weekend');
    const ds = $('dayStart');
    const de = $('dayEnd');
    if (document.activeElement !== ds) ds.value = d.start || p.base.start;
    if (document.activeElement !== de) de.value = d.end || p.base.end;
    ds.classList.toggle('changed', !!d.start);
    de.classList.toggle('changed', !!d.end);
    $('dayTimesReset').hidden = !(d.start || d.end);

    // 야근 · 퇴근
    const workDay = !sc.off;
    const wk = workDay && d.type === 'weekend'; // 주말근무: 출근부터 추가 근무, 야근 버튼 대신 바로 퇴근 버튼
    $('otBox').hidden = !workDay && !d.leftAt;
    $('btnOvertime').hidden = !workDay || wk || d.overtime || !!d.leftAt;
    $('otOn').hidden = !(d.overtime || wk) || !!d.leftAt;
    $('otUntilRow').hidden = wk;
    $('btnOtCancel').hidden = wk;
    $('leftBox').hidden = !d.leftAt;
    const ou = $('otUntil');
    if (document.activeElement !== ou) ou.value = d.otUntil || '';
    if (wk && !d.leftAt) {
      $('otMsg').textContent = p.extra
        ? `추가 근무 ${fmtDur(p.otMin)}째예요 (${sc.start}부터, 점심 빼고). 끝나면 퇴근하기를 눌러 주세요 ☔`
        : `${sc.start} 출근부터 추가 근무로 쌓여요. 주말엔 비가 와요 ☔`;
    } else if (d.overtime && !d.leftAt) {
      $('otMsg').textContent =
        p.phase === 'overtime'
          ? `야근 ${fmtDur(p.otMin)}째예요. 끝나면 퇴근하기를 눌러 주세요.`
          : `${sc.end}부터 야근 시간이 쌓여요. 비가 내리는 동안 힘내요 ☔`;
    }
    if (d.leftAt) {
      $('leftMsg').textContent =
        p.otMin > 0
          ? `${hhmm(d.leftAt)} 퇴근 · 추가 근무 ${fmtDur(p.otMin)} 기록했어요${d.leftAuto ? ' (퇴근 버튼을 못 눌러서 자동 기록)' : ''} 🌙`
          : `${hhmm(d.leftAt)} 퇴근했어요. 수고했어요 🎉`;
    }

    // 추가 근무 기록
    const st = p.stats;
    $('otWeek').textContent = fmtDur(st.week);
    $('otMonth').textContent = fmtDur(st.month);
    $('otYear').textContent = fmtDur(st.year);
    $('otWeekDays').textContent = st.weekDays ? `${st.weekDays}일` : '없음';
    $('otMonthDays').textContent = st.monthDays ? `${st.monthDays}일` : '없음';
    $('otYearDays').textContent = st.yearDays ? `${st.yearDays}일` : '없음';
    const li = (a, b) => `<li><span>${a}</span><b>${b}</b></li>`;
    $('otRecent').innerHTML = st.recent.length ? st.recent.map(([k, v]) => li(md(k), fmtDur(v)).replace('<li>', `<li data-k="${k}" title="눌러서 고치기">`)).join('') : '<li class="empty">아직 기록이 없어요 🌤</li>';
    const months = st.months.map((v, i) => [i, v]).filter(([, v]) => v > 0);
    $('otMonths').innerHTML = months.length ? months.map(([i, v]) => li(`${i + 1}월`, fmtDur(v))).join('') : '<li class="empty">올해는 추가 근무가 없어요 🎉</li>';
  }

  api.getWork().then(render);
  api.onWork(render);
  // 야근 중엔 몇 분째인지 계속 갱신
  setInterval(() => P && (P.phase === 'overtime' || P.extra) && api.getWork().then(render), 30000);
  if (api.onWorkFocus)
    api.onWorkFocus(() => {
      const sec = $('todaySec');
      sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      sec.classList.remove('flash');
      void sec.offsetWidth;
      sec.classList.add('flash');
    });
}
