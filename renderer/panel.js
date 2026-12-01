// 트리 창 안에 붙는 설정 패널
export function initPanel(api) {
  let S = {};
  const fmtOut = {
    size: (v) => `${Math.round(v * 100)}%`,
    idleBrightness: (v) => `${v}%`,
    volume: (v) => `${v}%`,
  };

  const set = (partial) => api.setSettings(partial);

  // 스테퍼 (5분 단위)
  document.querySelectorAll('.stepper').forEach((el) => {
    const key = el.dataset.key;
    const min = Number(el.dataset.min), max = Number(el.dataset.max), step = Number(el.dataset.step);
    el.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        const v = Math.min(max, Math.max(min, (S[key] || 0) + Number(b.dataset.d) * step));
        set({ [key]: v });
      })
    );
  });

  // 선택 버튼
  document.querySelectorAll('.seg').forEach((el) => {
    const key = el.dataset.key;
    el.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => set({ [key]: el.dataset.num ? Number(b.dataset.v) : b.dataset.v }))
    );
  });

  // 슬라이더
  document.querySelectorAll('input[type=range]').forEach((el) => {
    const key = el.dataset.key;
    let t = null;
    el.addEventListener('input', () => {
      const v = Number(el.value);
      const out = document.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = (fmtOut[key] || String)(v);
      clearTimeout(t);
      t = setTimeout(() => set({ [key]: v }), key === 'size' ? 60 : 30);
    });
  });

  // 체크박스
  document.querySelectorAll('#panel input[type=checkbox]').forEach((el) => {
    el.addEventListener('change', () => set({ [el.dataset.key]: el.checked }));
  });

  // 문구
  document.querySelectorAll('#panel input[type=text], #panel textarea').forEach((el) => {
    let t = null;
    el.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => set({ [el.dataset.key]: el.value }), 400);
    });
  });

  // 시간 (출근·퇴근·점심)
  document.querySelectorAll('#panel input[type=time][data-key]').forEach((el) => {
    el.addEventListener('change', () => el.value && set({ [el.dataset.key]: el.value }));
  });

  // 일하는 요일
  document.querySelectorAll('#panel .days').forEach((el) => {
    const key = el.dataset.key;
    el.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        const d = Number(b.dataset.d);
        const cur = new Set(S[key] || []);
        cur.has(d) ? cur.delete(d) : cur.add(d);
        set({ [key]: [...cur] });
      })
    );
  });

  // 계절 라디오
  const SEASON_HINT = {
    spring: '벚꽃나무 · 시간이 되면 꽃잎이 바람 타고 흩날려요',
    summer: '버드나무 · 시간이 되면 센 바람에 가지가 크게 흔들려요',
    autumn: '은행나무 · 시간이 되면 은행잎이 우수수 떨어져요',
    winter: '크리스마스 트리 · 시간이 되면 꼬마전구가 반짝여요',
  };
  document.querySelectorAll('#panel input[name=season]').forEach((el) =>
    el.addEventListener('change', () => el.checked && set({ season: el.value }))
  );

  function render(s) {
    S = s;
    document.querySelectorAll('#panel input[name=season]').forEach((el) => (el.checked = el.value === s.season));
    const sh = document.getElementById('seasonHint');
    if (sh) sh.textContent = SEASON_HINT[s.season] || '';
    document.querySelectorAll('.season-use, #pillUse').forEach((u) => u.setAttribute('href', '#ic-' + (s.season || 'winter')));
    document.querySelectorAll('.stepper').forEach((el) => {
      const v = s[el.dataset.key];
      el.querySelector('output').textContent = v === 0 && el.dataset.zero ? el.dataset.zero : `${v}분`;
      const [minus, plus] = el.querySelectorAll('button');
      minus.disabled = v <= Number(el.dataset.min);
      plus.disabled = v >= Number(el.dataset.max);
    });
    document.querySelectorAll('.seg').forEach((el) => {
      el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', String(s[el.dataset.key]) === b.dataset.v));
    });
    document.querySelectorAll('input[type=range]').forEach((el) => {
      if (document.activeElement !== el) el.value = s[el.dataset.key];
      const out = document.querySelector(`[data-out="${el.dataset.key}"]`);
      if (out) out.textContent = (fmtOut[el.dataset.key] || String)(s[el.dataset.key]);
    });
    document.querySelectorAll('#panel input[type=checkbox]').forEach((el) => (el.checked = !!s[el.dataset.key]));
    document.querySelectorAll('#panel input[type=text], #panel textarea, #panel input[type=time][data-key]').forEach((el) => {
      if (document.activeElement !== el) el.value = s[el.dataset.key];
    });
    document.querySelectorAll('#panel .days').forEach((el) => {
      const on = new Set(s[el.dataset.key] || []);
      el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', on.has(Number(b.dataset.d))));
    });
    document.documentElement.dataset.work = s.workMode ? 'on' : 'off';
  }

  // 지금 타이머
  let T = null;
  const nowLabel = document.getElementById('nowLabel');
  const nowTime = document.getElementById('nowTime');
  const p2 = (n) => String(n).padStart(2, '0');
  const fmt = (ms, up) => {
    const t = Math.max(0, up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
    const h = Math.floor(t / 3600);
    return h ? `${h}:${p2(Math.floor((t % 3600) / 60))}:${p2(t % 60)}` : `${Math.floor(t / 60)}:${p2(t % 60)}`;
  };
  const NOW_LABEL = { focus: '집중 중', break: '휴식 중', lunch: '점심시간', before: '출근까지', after: '퇴근했어요', done: '퇴근했어요', overtime: '야근 중', off: '오늘은 쉬는 날' };
  setInterval(() => {
    if (!T) return;
    if (T.work) {
      nowLabel.textContent = T.phase === 'off' && T.reason === 'vacation' ? '오늘은 휴가' : NOW_LABEL[T.phase] || '';
      nowTime.textContent = T.phase === 'overtime' ? fmt(Date.now() - T.since, true) : T.endAt ? fmt(T.endAt - Date.now()) : '';
      return;
    }
    const rem = T.running ? T.endAt - Date.now() : T.remainingMs;
    nowLabel.textContent = (T.phase === 'break' ? '휴식' : '집중') + (T.running ? ' 중' : ' · 일시정지');
    nowTime.textContent = fmt(rem);
  }, 250);

  document.getElementById('tToggle').addEventListener('click', () => api.timerToggle());
  document.getElementById('tReset').addEventListener('click', () => api.timerReset());
  document.getElementById('tSkip').addEventListener('click', () => api.timerSkip());
  document.getElementById('preview').addEventListener('click', () => api.testSparkle());
  const pf = document.getElementById('previewFw');
  if (pf) pf.addEventListener('click', () => api.testFireworks && api.testFireworks());
  const pc = document.getElementById('previewCheer');
  if (pc) pc.addEventListener('click', () => api.testCheer && api.testCheer());
  document.getElementById('reset').addEventListener('click', () => api.resetDefaults());

  api.getSettings().then(render);
  api.onSettings(render);
  api.getTimer().then((t) => (T = t));
  api.onTimer((t) => (T = t));

  // 타자 효과 권한 안내 (맥)
  const notice = document.getElementById('typingNotice');
  const noticeText = document.getElementById('typingNoticeText');
  const permBtn = document.getElementById('btnTypingPerm');
  let typingState = 'off';
  const renderTyping = () => {
    const on = S.typing;
    if (on && typingState === 'needs-permission') {
      noticeText.innerHTML =
        "맥에서는 <b>손쉬운 사용</b> 권한이 있어야 다른 앱에서 칠 때도 반응해요. 아래 버튼을 누른 뒤 <b>시스템 설정 → 개인정보 보호 및 보안 → 손쉬운 사용</b>에서 Xmas Tree Mate를 켜 주세요. 켜면 몇 초 안에 적용돼요.";
      permBtn.hidden = false;
      notice.hidden = false;
    } else if (on && typingState === 'unavailable') {
      noticeText.textContent = '이 컴퓨터에서는 키 입력 감지를 쓸 수 없어서 타자 효과가 꺼져 있어요.';
      permBtn.hidden = true;
      notice.hidden = false;
    } else {
      notice.hidden = true;
    }
  };
  permBtn.addEventListener('click', () => api.requestTypingPermission && api.requestTypingPermission());
  api.getTypingState && api.getTypingState().then((st) => { typingState = st; renderTyping(); });
  api.onTypingState && api.onTypingState((st) => { typingState = st; renderTyping(); });
  api.onSettings(() => setTimeout(renderTyping, 0));
  api.getSettings().then(() => setTimeout(renderTyping, 0));

  // 자동 실행 상태 (Windows 레지스트리에 실제로 적힌 내용 기준)
  const loginHint = document.getElementById('loginHint');
  let LS = null;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const shortPath = (p) => {
    const parts = String(p || '').split(/[\\/]/);
    return parts.length > 3 ? '…\\' + parts.slice(-3).join('\\') : String(p || '');
  };
  const renderLogin = () => {
    if (!loginHint) return;
    const want = !!S.openAtLogin;
    if (!LS || !LS.checked || (!want && !LS.temp)) {
      loginHint.hidden = true;
      return;
    }
    let html = '';
    let warn = false;
    if (LS.platform !== 'win32') {
      html = want ? '✓ 로그인 항목에 등록돼 있어요.' : '';
    } else if (LS.temp) {
      warn = true;
      html =
        '⚠ 지금 <b>압축 파일 안에서 바로</b> 실행 중이라 자동 실행을 등록할 수 없어요. 압축을 먼저 폴더에 푼 다음, 그 폴더 안의 exe로 실행해 주세요.';
    } else if (!want) {
      html = '';
    } else if (LS.diagFailed) {
      html = '자동 실행 위치: <span class="path">' + esc(shortPath(LS.exe)) + '</span>';
    } else if (!LS.registered) {
      warn = true;
      html = '⚠ 자동 실행 등록이 안 됐어요. 스위치를 껐다가 다시 켜 보세요.';
    } else if (!LS.registered.exists) {
      warn = true;
      html = '⚠ 등록된 exe 파일이 없어요: <span class="path">' + esc(shortPath(LS.registered.path)) + '</span>';
    } else if (!LS.registered.enabled) {
      warn = true;
      html = '⚠ Windows 설정(시작 프로그램)에서 꺼져 있어요. 설정 → 앱 → 시작 프로그램에서 Xmas Tree Mate를 켜 주세요.';
    } else {
      html = '✓ 자동 실행 등록됨 · <span class="path">' + esc(shortPath(LS.registered.path)) + '</span>';
      if (LS.portable) html += '<br>exe 한 개짜리(포터블) 버전은 켤 때마다 압축을 푸느라 컴퓨터를 막 켰을 땐 수십 초 늦게 뜰 수 있어요. 바로 뜨게 하려면 <b>폴더 버전</b>을 쓰세요.';
    }
    loginHint.innerHTML = html;
    loginHint.classList.toggle('warn', warn);
    loginHint.hidden = !html;
  };
  if (api.getLoginStatus) api.getLoginStatus().then((st) => { LS = st; renderLogin(); }).catch(() => {});
  if (api.onLoginStatus) api.onLoginStatus((st) => { LS = st; renderLogin(); });
  api.onSettings(() => setTimeout(renderLogin, 0));

  // 업데이트 (GitHub Releases)
  const U = {
    sec: document.getElementById('updateSec'),
    cur: document.getElementById('updCurrent'),
    check: document.getElementById('btnUpdCheck'),
    msg: document.getElementById('updMsg'),
    bar: document.getElementById('updBar'),
    install: document.getElementById('btnUpdInstall'),
    page: document.getElementById('btnUpdPage'),
  };
  let UP = null;
  const mb = (n) => (n ? ` · ${Math.max(1, Math.round(n / 1048576))}MB` : '');
  const ago = (t) => {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? '방금 확인' : m < 60 ? `${m}분 전 확인` : `${Math.round(m / 60)}시간 전 확인`;
  };
  const notesText = (b) =>
    String(b || '')
      .split(/\r?\n/)
      .filter((l) => !/^\s*#/.test(l))
      .map((l) => l.replace(/^\s*(#+|[-*+]|\d+\.)\s*/, '').replace(/\*\*|__|`/g, '').trim())
      .filter(Boolean)
      .slice(0, 4)
      .join('\n');
  const renderUpdate = () => {
    if (!U.sec || !UP) return;
    const st = UP.state;
    U.cur.textContent = 'v' + UP.current;
    U.check.disabled = st === 'checking' || st === 'downloading' || st === 'installing' || st === 'norepo';
    U.check.textContent = st === 'checking' ? '확인 중…' : '업데이트 확인';
    let msg = '';
    let cls = '';
    U.bar.hidden = true;
    U.bar.classList.remove('busy');
    U.install.hidden = true;
    U.page.hidden = true;
    if (st === 'norepo') {
      msg = '이 버전은 GitHub에서 받은 버전이 아니라서 업데이트를 확인할 수 없어요. GitHub 릴리스에서 XmasTreeMate-Setup.exe를 한 번 설치하면 그다음부터 여기서 바로 업데이트돼요.';
    } else if (st === 'checking') {
      U.bar.hidden = false;
      U.bar.classList.add('busy');
      U.bar.firstElementChild.style.width = '';
    } else if (st === 'latest') {
      msg = `✓ 최신 버전이에요 (${ago(UP.checkedAt)})`;
      cls = 'good';
    } else if (st === 'available') {
      msg = `새 버전 v${UP.version}이 나왔어요!${mb(UP.size)}`;
      const n = notesText(UP.notes);
      if (n) msg += '\n' + n;
      cls = 'new';
      U.install.hidden = false;
      U.install.textContent = UP.canInstall ? `🎁 지금 업데이트 (v${UP.version})` : '다운로드 페이지 열기';
      U.page.hidden = !UP.canInstall;
      if (UP.canInstall && !UP.installed) msg += '\n누르면 설치 버전으로 바뀌어요. 시작 메뉴와 바탕화면에 바로가기가 생기고, 지금 쓰는 exe나 폴더는 지워도 돼요.';
      if (UP.error) msg += '\n⚠ ' + UP.error;
    } else if (st === 'downloading') {
      const pct = Math.round((UP.progress || 0) * 100);
      msg = `새 버전 받는 중… ${pct}%`;
      U.bar.hidden = false;
      U.bar.firstElementChild.style.width = pct + '%';
    } else if (st === 'installing') {
      msg = '설치하는 중이에요. 잠깐 트리가 사라졌다가 새 버전으로 다시 켜져요 🎄';
      cls = 'new';
      U.bar.hidden = false;
      U.bar.firstElementChild.style.width = '100%';
    } else if (st === 'error') {
      msg = '⚠ ' + (UP.error || '업데이트를 확인하지 못했어요.');
      cls = 'err';
    }
    U.msg.textContent = msg;
    U.msg.className = 'upd-msg' + (cls ? ' ' + cls : '');
  };
  if (U.sec && api.getUpdate) {
    api.getUpdate().then((st) => { UP = st; renderUpdate(); });
    api.onUpdate((st) => { UP = st; renderUpdate(); });
    U.check.addEventListener('click', () => api.checkUpdate().then((st) => { UP = st; renderUpdate(); }));
    U.install.addEventListener('click', () => {
      if (!UP) return;
      if (UP.canInstall) api.installUpdate();
      else api.openUpdatePage();
    });
    U.page.addEventListener('click', () => api.openUpdatePage());
    setInterval(() => UP && UP.state === 'latest' && renderUpdate(), 60000);
    if (api.onUpdateFocus)
      api.onUpdateFocus(() => {
        U.sec.scrollIntoView({ block: 'center', behavior: 'smooth' });
        U.sec.classList.remove('flash');
        void U.sec.offsetWidth;
        U.sec.classList.add('flash');
      });
  } else if (U.sec) {
    U.sec.hidden = true;
  }

  document.getElementById('panelClose').addEventListener('click', () => api.closeSettings && api.closeSettings());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('panel').hidden) api.closeSettings && api.closeSettings();
  });
}
