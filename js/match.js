/* ===========================================================
   🤝 교류전 매칭 — 다른 학교·다른 반과 시간을 정해 약속을 잡고,
   그 시간에 반 대항전 방으로 바로 연결해요. (선생님 화면 전용)

   matchBoard/slots/{id}  약속 { by(올린 선생님), sc 학교, g 학년, c 반, n 학생 수, at 시작 시각, dur 분, games, msg,
                                st: open(모집 중)|booked(매칭됨)|cancel, p{uid, sc, g, c, n}(상대 반), srv(쓸 서버),
                                os·ps(그날 두 선생님 상태), room·proom(그날 연 방 코드), ct }
   matchBoard/reqs/{id}/{uid}  매칭 신청 { sc, g, c, n, at } — 올린 선생님이 골라서 수락해요
   선생님은 이 브라우저의 익명 로그인으로 구분해요 (같은 컴퓨터·브라우저에서 열어야 내 약속이 보여요)
   =========================================================== */
const MB_MSG = ['😊 처음이에요, 편하게 해요', '🤝 친선 교류전이에요', '🔥 실력 겨루기 해요', '🗺️ 다른 지역 친구들을 만나고 싶어요'];
const MB_ST = { ready: '✅ 준비됐어요', late: '⏰ 조금 늦어요', off: '😢 오늘은 어려워요' };
const MB_DUR = [[40, '40분'], [45, '45분'], [80, '80분 (두 시간)'], [90, '90분']];
const MB_OPEN_EARLY = 15 * 60000;    // 시작 15분 전부터 방을 열 수 있어요
const MB_BAR_EARLY = 30 * 60000;     // 시작 30분 전부터 화면 위에 알림 띠
const MB_MAX_OPEN = 3;               // 한 선생님이 동시에 모집할 수 있는 약속 수
const MB_KEEP = 24 * 3600000;        // 끝난 약속은 하루 뒤 정리
const MB = { F: null, o: null, data: { slots: {}, reqs: {} }, loaded: false, err: false, unsub: null, tab: 'find', filter: { g: 0, game: '' }, editMe: false, timer: null, barKey: '' };

const mbPad = (n) => String(n).padStart(2, '0');
function mbWhen(at) {
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]}) ${mbPad(d.getHours())}:${mbPad(d.getMinutes())}`;
}
function mbDay(at) {
  const a = new Date(at); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  const d = Math.round((a - b) / 86400000);
  return d === 0 ? '오늘' : d === 1 ? '내일' : d > 1 ? `D-${d}` : '지난 약속';
}
const mbClassName = (x) => `${x.sc} ${x.g}학년 ${x.c}반`;
const mbGames = (s) => String(s || '').split(',').filter((g) => GAMES[g]);
const mbGamesHtml = (s) => mbGames(s).map((g) => `<span class="mb-game">${GAME_ICON[g]} ${GAMES[g]}</span>`).join('');
function mbMe() { return MB.F ? MB.F.uidOf(0) : null; }
function mbNow() { return typeof serverNow === 'function' ? serverNow() : Date.now(); }
const mbEnd = (s) => s.at + (s.dur || 40) * 60000;

/* 우리 반 정보 (이 컴퓨터에 저장) */
function mbProfile() {
  try { const p = JSON.parse(localStorage.getItem('byeol.matchMe')); if (p && p.sc) return p; } catch (e) { /* 없음 */ }
  return null;
}
function mbProfileGuess() {
  return mbProfile() || { sc: cleanSchool(localStorage.getItem('byeol.school')), g: Number(localStorage.getItem('byeol.grade')) || 0, c: 1, n: 24 };
}

/* ---------------- 시작 · 데이터 ---------------- */
function mbInit(F, opts) {
  MB.F = F; MB.o = opts || {};
  mbSubscribe();
  if (!MB.timer) MB.timer = setInterval(() => { mbRenderBar(); if (!$('matchModal').classList.contains('hidden')) mbRender(); }, 15000);
}
function mbSubscribe() {
  const F = MB.F;
  F.ready(0).then(() => {
    if (MB.unsub) MB.unsub();
    MB.unsub = F.onValue(F.r('matchBoard'), (s) => {
      const v = s.val() || {};
      MB.data = { slots: v.slots || {}, reqs: v.reqs || {} };
      MB.loaded = true; MB.err = false;
      mbTidy();
      mbRefresh();
    }, () => { MB.err = true; MB.loaded = true; MB.unsub = null; mbRefresh(); });
  }).catch(() => {});
}
function mbRefresh() {
  mbRenderBar();
  if (MB.o.onChange) MB.o.onChange(mbBadge());
  if (!$('matchModal').classList.contains('hidden')) mbRender();
}
/** 지난 약속 정리: 내 약속은 끝나고 하루 뒤, 남의 약속은 일주일 지난 것만 */
let mbTidied = false;
function mbTidy() {
  if (mbTidied) return;
  mbTidied = true;
  const me = mbMe(), now = mbNow(), mine = {}, old = {}, orphan = {};
  for (const [id, s] of Object.entries(MB.data.slots)) {
    if (!s) continue;
    if (s.by === me && mbEnd(s) + MB_KEEP < now) { mine[`slots/${id}`] = null; mine[`reqs/${id}`] = null; }
    else if (s.at < now - 7 * 86400000) old[`slots/${id}`] = null;     // 일주일 지난 남의 약속은 누구나 정리해요
  }
  for (const id of Object.keys(MB.data.reqs)) if (!MB.data.slots[id]) orphan[`reqs/${id}`] = null;
  for (const up of [mine, old, orphan]) if (Object.keys(up).length) MB.F.update(MB.F.r('matchBoard'), up).catch(() => {});
}
const mbSlots = () => Object.entries(MB.data.slots).filter(([, s]) => s && s.at).map(([id, s]) => ({ id, ...s }));
const mbReqs = (id) => Object.entries(MB.data.reqs[id] || {}).filter(([, r]) => r).map(([uid, r]) => ({ uid, ...r })).sort((a, b) => (a.at || 0) - (b.at || 0));
/** 이 컴퓨터에서 숨긴 약속 (상대가 취소한 약속 지우기) */
function mbHidden() { try { return JSON.parse(localStorage.getItem('byeol.matchHide')) || []; } catch (e) { return []; } }
/** 내가 올렸거나 매칭된 약속 */
function mbMine() {
  const me = mbMe(), hide = mbHidden();
  return mbSlots().filter((s) => (s.by === me || (s.p && s.p.uid === me)) && !hide.includes(s.id)).sort((a, b) => a.at - b.at);
}
/** 알림 수: 내 모집에 온 신청 + 곧 시작하는 약속 */
function mbBadge() {
  const me = mbMe(), now = mbNow();
  let n = 0;
  for (const s of mbMine()) {
    if (s.by === me && s.st === 'open' && s.at > now) n += mbReqs(s.id).length;
    if (s.st === 'booked' && now >= s.at - MB_BAR_EARLY && now < mbEnd(s)) n += 1;
    if (s.st === 'booked' && s.by === me && s.ps === 'cancel') n += 1;
  }
  return n;
}

/* ---------------- 화면 위 알림 띠 (곧 시작하는 교류전) ---------------- */
function mbRenderBar() {
  const bar = $('matchBar');
  if (!bar || !MB.F || (MB.o.hidden && MB.o.hidden())) { if (bar) bar.classList.add('hidden'); return; }
  const now = mbNow();
  const s = mbMine().find((x) => x.st === 'booked' && now >= x.at - MB_BAR_EARLY && now < mbEnd(x) && x.ps !== 'cancel');
  if (!s) { bar.classList.add('hidden'); MB.barKey = ''; return; }
  const me = mbMe(), owner = s.by === me;
  const other = owner ? s.p : s;
  const code = s.room || s.proom;
  const mineRoom = code && MB.o.currentCode && MB.o.currentCode() === code;
  const key = JSON.stringify([s.id, code, mineRoom, Math.floor((s.at - now) / 60000), s.os, s.ps]);
  if (key === MB.barKey) return;
  MB.barKey = key;
  const left = s.at - now;
  bar.innerHTML = `<span class="mb-bar-t">🤝 ${left > 0 ? `<b>${Math.ceil(left / 60000)}분 뒤</b>` : '<b>지금</b>'} <b>${esc(mbClassName(other))}</b>과 교류전!</span>
    ${mineRoom ? '<span class="muted small">이 화면에서 진행 중이에요</span>'
      : code ? `<button class="btn primary small" data-mb="board" data-id="${s.id}">📺 상대 방 화면 띄우기 (${code})</button>`
      : now >= s.at - MB_OPEN_EARLY ? `<button class="btn primary small" data-mb="openpick" data-id="${s.id}">▶ 교류전 방 열기</button>`
      : '<span class="muted small">시작 15분 전부터 방을 열 수 있어요</span>'}
    <button class="btn ghost small" data-mb="show">자세히</button>`;
  bar.classList.remove('hidden');
  mbBind(bar);
}

/* ---------------- 창 ---------------- */
function mbOpen(tab) {
  if (MB.err) { MB.err = false; MB.loaded = false; mbSubscribe(); }   // 못 불러왔으면 다시 시도
  if (tab) MB.tab = tab;
  else if (mbBadge()) MB.tab = 'mine';
  if (!mbProfile()) MB.editMe = true;
  $('matchModal').classList.remove('hidden');
  mbRender();
}
function mbClose() { $('matchModal').classList.add('hidden'); }

function mbProfileHtml() {
  const p = mbProfileGuess();
  if (!MB.editMe && mbProfile()) {
    return `<div class="mb-me"><span>우리 반 <b>🏫 ${esc(mbClassName(p))}</b> · ${p.n}명</span><button class="btn ghost small" data-mb="editme">바꾸기</button></div>`;
  }
  const gr = [1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${p.g === n ? 'selected' : ''}>${n}학년</option>`).join('');
  const cl = Array.from({ length: CLASS_MAX }, (_, i) => i + 1).map((n) => `<option value="${n}" ${p.c === n ? 'selected' : ''}>${n}반</option>`).join('');
  return `<div class="mb-me edit">
      <div class="mb-me-t"><b>우리 반 정보</b> <small>약속을 올리거나 신청할 때 상대에게 보여요</small></div>
      <div class="mb-me-row">
        <input id="mbSc" maxlength="20" placeholder="학교 이름 (예: 별빛초)" value="${esc(p.sc || '')}">
        <select id="mbG"><option value="0">학년</option>${gr}</select>
        <select id="mbC">${cl}</select>
        <label class="mb-n"><input id="mbN" type="number" min="2" max="40" value="${p.n || 24}"> 명</label>
        <button class="btn primary small" data-mb="saveme">저장</button>
      </div>
    </div>`;
}
function mbTabsHtml() {
  const me = mbMe(), now = mbNow();
  const nReq = mbMine().filter((s) => s.by === me && s.st === 'open' && s.at > now).reduce((a, s) => a + mbReqs(s.id).length, 0);
  const t = (k, label, badge) => `<button class="mb-tab ${MB.tab === k ? 'on' : ''}" data-mb="tab" data-tab="${k}">${label}${badge ? ` <span class="mb-badge">${badge}</span>` : ''}</button>`;
  return `<div class="mb-tabs">${t('find', '🔎 찾기')}${t('mine', '📅 내 약속', nReq || '')}${t('post', '➕ 약속 올리기')}</div>`;
}
function mbRender() {
  const box = $('matchBody');
  if (!box) return;
  const head = `<h2>🤝 교류전 매칭</h2>
    <p class="muted small mb-lead">다른 학교·다른 반과 <b>시간을 정해 약속</b>하고, 그 시간에 <b>반 대항전</b>으로 바로 만나요. 약속은 <b>이 컴퓨터(브라우저)</b>에 묶여 있어서, 같은 컴퓨터에서 열어야 내 약속이 보여요.</p>`;
  if (MB.err) { box.innerHTML = `${head}<p class="mb-empty">교류전 게시판을 불러오지 못했어요. Firebase <b>보안 규칙을 새 버전으로 다시 게시</b>했는지 확인해 주세요 (서버 1).</p>`; return; }
  if (!MB.loaded) { box.innerHTML = `${head}<p class="mb-empty">불러오는 중…</p>`; return; }
  const pane = MB.tab === 'mine' ? mbMineHtml() : MB.tab === 'post' ? mbPostHtml() : mbFindHtml();
  // 입력 중인 칸은 다시 그리지 않아요 (15초마다 새로 그릴 때 글자가 날아가지 않게)
  const focus = document.activeElement;
  if (focus && box.contains(focus) && /^(INPUT|SELECT|TEXTAREA)$/.test(focus.tagName) && box.dataset.tab === MB.tab) return;
  box.dataset.tab = MB.tab;
  box.innerHTML = head + mbProfileHtml() + mbTabsHtml() + `<div class="mb-pane">${pane}</div>`;
  mbBind(box);
}

/* 🔎 찾기 */
function mbFindHtml() {
  const me = mbMe(), now = mbNow(), f = MB.filter;
  const list = mbSlots().filter((s) => s.st === 'open' && s.by !== me && s.at > now)
    .filter((s) => (!f.g || s.g === f.g) && (!f.game || mbGames(s.games).includes(f.game)))
    .sort((a, b) => a.at - b.at);
  const gOpt = `<option value="0">모든 학년</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${f.g === n ? 'selected' : ''}>${n}학년</option>`).join('')}`;
  const gmOpt = `<option value="">모든 종목</option>${Object.keys(GAMES).map((k) => `<option value="${k}" ${f.game === k ? 'selected' : ''}>${GAME_ICON[k]} ${GAMES[k]}</option>`).join('')}`;
  const filters = `<div class="mb-filter"><select id="mbFg">${gOpt}</select><select id="mbFgame">${gmOpt}</select>
    <span class="muted small">${list.length}개 모집 중</span></div>`;
  if (!list.length) return filters + '<p class="mb-empty">지금 모집 중인 약속이 없어요.<br><b>➕ 약속 올리기</b>로 먼저 올려 보세요! 다른 선생님이 보고 신청해요.</p>';
  return filters + `<div class="mb-list">${list.map((s) => {
    const reqs = mbReqs(s.id);
    const mine = reqs.find((r) => r.uid === me);
    return `<div class="mb-card">
      <div class="mb-when"><b>${mbWhen(s.at)}</b> <small>${s.dur}분 · ${mbDay(s.at)}</small></div>
      <div class="mb-who">🏫 <b>${esc(mbClassName(s))}</b> <small>${s.n}명</small></div>
      <div class="mb-games">${mbGamesHtml(s.games)}</div>
      ${MB_MSG[s.msg] ? `<div class="mb-msg">${MB_MSG[s.msg]}</div>` : ''}
      <div class="mb-act">${reqs.length ? `<span class="muted small">신청 ${reqs.length}반</span>` : ''}
        ${mine ? `<span class="mb-wait">⏳ 신청했어요 · 수락을 기다려요</span><button class="btn ghost small" data-mb="unreq" data-id="${s.id}">신청 취소</button>`
          : `<button class="btn primary small" data-mb="req" data-id="${s.id}">🙋 매칭 신청</button>`}</div>
    </div>`;
  }).join('')}</div>`;
}

/* 📅 내 약속 */
function mbMineHtml() {
  const me = mbMe(), now = mbNow();
  const mine = mbMine().filter((s) => mbEnd(s) + MB_KEEP > now);
  const posted = mine.filter((s) => s.by === me && s.st === 'open');
  const booked = mine.filter((s) => s.st === 'booked' || s.st === 'cancel');
  const waiting = mbSlots().filter((s) => s.by !== me && (MB.data.reqs[s.id] || {})[me] && !(s.p && s.p.uid === me) && s.at > now - 3600000);
  let html = '';
  html += `<h3 class="mb-h">🤝 잡힌 약속</h3>` + (booked.length ? `<div class="mb-list">${booked.map(mbBookedHtml).join('')}</div>` : '<p class="mb-empty small">아직 잡힌 약속이 없어요.</p>');
  if (posted.length) {
    html += `<h3 class="mb-h">📣 모집 중 <small>신청한 반 중에서 골라 수락해요</small></h3><div class="mb-list">${posted.map((s) => {
      const reqs = mbReqs(s.id);
      const past = s.at <= now;
      return `<div class="mb-card mine">
        <div class="mb-when"><b>${mbWhen(s.at)}</b> <small>${s.dur}분 · ${mbDay(s.at)}</small></div>
        <div class="mb-games">${mbGamesHtml(s.games)}</div>
        <div class="mb-reqs">${past ? '<span class="muted small">시간이 지났어요</span>' : reqs.length ? reqs.map((r) => `<div class="mb-req">
            <span>🏫 <b>${esc(mbClassName(r))}</b> <small>${r.n}명${r.n && Math.abs(r.n - s.n) > 8 ? ' · 인원 차이가 커요' : ''}${r.g !== s.g ? ' · 학년이 달라요' : ''}</small></span>
            <span><button class="btn primary small" data-mb="accept" data-id="${s.id}" data-uid="${r.uid}">수락</button>
            <button class="btn ghost small" data-mb="reject" data-id="${s.id}" data-uid="${r.uid}">거절</button></span></div>`).join('')
          : '<span class="muted small">아직 신청이 없어요. 다른 선생님이 신청하면 여기에 나와요.</span>'}</div>
        <div class="mb-act"><button class="btn ghost small danger" data-mb="del" data-id="${s.id}">약속 지우기</button></div>
      </div>`;
    }).join('')}</div>`;
  }
  if (waiting.length) {
    html += `<h3 class="mb-h">⏳ 신청하고 기다리는 중</h3><div class="mb-list">${waiting.map((s) => `<div class="mb-card">
        <div class="mb-when"><b>${mbWhen(s.at)}</b> <small>${mbDay(s.at)}</small></div>
        <div class="mb-who">🏫 <b>${esc(mbClassName(s))}</b></div>
        <div class="mb-act">${s.st === 'open' ? '<span class="mb-wait">상대 선생님이 고르는 중이에요</span>' : '<span class="muted small">😢 다른 반과 매칭됐어요</span>'}
          <button class="btn ghost small" data-mb="unreq" data-id="${s.id}">${s.st === 'open' ? '신청 취소' : '지우기'}</button></div>
      </div>`).join('')}</div>`;
  }
  return html;
}
function mbBookedHtml(s) {
  const me = mbMe(), now = mbNow(), owner = s.by === me;
  const other = owner ? s.p || {} : s;
  const otherSt = owner ? s.ps : s.os, mySt = owner ? s.os : s.ps;
  const code = s.room || s.proom;
  const open = now >= s.at - MB_OPEN_EARLY && now < mbEnd(s);
  const ended = now >= mbEnd(s);
  let state = '';
  if (s.st === 'cancel' || s.ps === 'cancel') {
    state = `<div class="mb-cancel">❌ ${s.st === 'cancel' ? (owner ? '약속을 취소했어요' : '상대 선생님이 약속을 취소했어요') : (owner ? '상대 반이 약속을 취소했어요' : '약속을 취소했어요')}</div>`;
    const act = owner && s.st !== 'cancel' && s.at > now ? `<button class="btn primary small" data-mb="reopen" data-id="${s.id}">📣 다시 모집하기</button>` : '';
    return `<div class="mb-card off"><div class="mb-when"><b>${mbWhen(s.at)}</b></div><div class="mb-who">🏫 ${esc(mbClassName(other))}</div>${state}
      <div class="mb-act">${act}${owner ? `<button class="btn ghost small" data-mb="del" data-id="${s.id}">지우기</button>` : `<button class="btn ghost small" data-mb="hide" data-id="${s.id}">지우기</button>`}</div></div>`;
  }
  const games = mbGames(s.games);
  const pick = games.length > 1 ? `<select class="mb-gpick" data-id="${s.id}">${games.map((g) => `<option value="${g}">${GAME_ICON[g]} ${GAMES[g]}</option>`).join('')}</select>` : '';
  let day = '';
  if (ended) day = '<span class="muted small">끝난 약속이에요. 결과는 🏛 명예의 전당 → 🏫 학급 순위에 남아요</span>';
  else if (code) day = MB.o.currentCode && MB.o.currentCode() === code ? `<span class="mb-live">🟢 이 화면에서 진행 중 (코드 <b>${code}</b>)</span>`
    : `<button class="btn primary" data-mb="board" data-id="${s.id}">📺 상대 방 화면 띄우기</button><span class="mb-code">참가 코드 <b>${code}</b></span>`;
  else if (open) day = `${pick}<button class="btn primary" data-mb="openroom" data-id="${s.id}">▶ 교류전 방 열기</button>`;
  else day = `<span class="muted small">${mbDay(s.at) === '오늘' ? '시작 15분 전부터' : '약속한 날 시작 15분 전부터'} 여기서 방을 열 수 있어요</span>`;
  return `<div class="mb-card booked">
    <div class="mb-when"><b>${mbWhen(s.at)}</b> <small>${s.dur}분 · <b class="mb-dday">${mbDay(s.at)}</b></small></div>
    <div class="mb-who">🆚 <b>${esc(mbClassName(other))}</b> <small>${other.n || '?'}명</small> ${otherSt ? `<span class="mb-st">${MB_ST[otherSt] || ''}</span>` : ''}</div>
    <div class="mb-games">${mbGamesHtml(s.games)}</div>
    <div class="mb-day">${day}</div>
    ${ended ? '' : `<div class="mb-mys"><span class="muted small">상대에게 알리기</span>${Object.entries(MB_ST).map(([k, t]) => `<button class="mb-chip ${mySt === k ? 'on' : ''}" data-mb="st" data-st="${k}" data-id="${s.id}">${t}</button>`).join('')}</div>
    <div class="mb-act"><button class="btn ghost small" data-mb="ics" data-id="${s.id}">📅 캘린더 파일</button>
      <a class="btn ghost small" target="_blank" rel="noopener" href="${mbGcal(s, other)}">구글 캘린더</a>
      <button class="btn ghost small danger" data-mb="cancel" data-id="${s.id}">약속 취소</button></div>`}
  </div>`;
}

/* ➕ 올리기 */
function mbPostHtml() {
  if (!mbProfile()) return '<p class="mb-empty">먼저 위에 <b>우리 반 정보</b>를 저장해 주세요.</p>';
  const d = new Date(Date.now() + 86400000);
  const ds = `${d.getFullYear()}-${mbPad(d.getMonth() + 1)}-${mbPad(d.getDate())}`;
  const pick = Object.keys(GAMES).map((k) => `<label class="mb-gopt"><input type="checkbox" name="mbGame" value="${k}" ${k === 'bell' ? 'checked' : ''}><span>${GAME_ICON[k]} ${GAMES[k]}</span></label>`).join('');
  return `<div class="mb-post">
    <label>날짜<input id="mbDate" type="date" value="${ds}"></label>
    <label>시작 시각<input id="mbTime" type="time" value="10:40" step="300"></label>
    <label>시간<select id="mbDur">${MB_DUR.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <label>한마디<select id="mbMsg">${MB_MSG.map((m, i) => `<option value="${i}">${m}</option>`).join('')}</select></label>
    <div class="mb-post-games"><b>하고 싶은 종목</b> <small>여러 개 골라도 돼요 · 그날 그중에서 골라 열어요</small><div class="mb-gpicks">${pick}</div></div>
    <button class="btn primary big" data-mb="post">📣 약속 올리기</button>
    <p class="muted small">올리면 모든 별별리그 선생님의 <b>🔎 찾기</b>에 보여요. 신청한 반 중에서 <b>골라서 수락</b>하면 약속이 잡혀요. (한 번에 ${MB_MAX_OPEN}개까지 모집)</p>
  </div>`;
}

/* ---------------- 캘린더 ---------------- */
const mbIcsTime = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function mbGcal(s, other) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: `🤝 교류전 vs ${mbClassName(other)}`, dates: `${mbIcsTime(s.at)}/${mbIcsTime(mbEnd(s))}`, details: `별별리그 교류전 · ${mbGames(s.games).map((g) => GAMES[g]).join(', ')}\n선생님 화면 → 🤝 교류전 → 내 약속에서 방을 열어요` });
  return `https://calendar.google.com/calendar/render?${q}`;
}
function mbIcs(s, other) {
  const esc2 = (t) => String(t).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//byeolbyeol//match//KO', 'BEGIN:VEVENT',
    `UID:${s.id}@byeolbyeol`, `DTSTAMP:${mbIcsTime(Date.now())}`, `DTSTART:${mbIcsTime(s.at)}`, `DTEND:${mbIcsTime(mbEnd(s))}`,
    `SUMMARY:${esc2(`🤝 별별리그 교류전 vs ${mbClassName(other)}`)}`,
    `DESCRIPTION:${esc2(`종목: ${mbGames(s.games).map((g) => GAMES[g]).join(', ')}\n선생님 화면 → 🤝 교류전 → 내 약속에서 방을 열어요`)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:교류전 10분 전이에요', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  a.download = `교류전_${mbWhen(s.at).replace(/[/: ()]/g, '')}.ics`;
  a.click();
}

/* ---------------- 동작 ---------------- */
const mbRid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function mbDo(fn, ok) {
  try { await fn(); if (ok) toast(ok); } catch (e) { toast(MB.F.friendlyError(e), 4000); }
}
/** 약속 시간에 덜 붐비는 서버 고르기 (같은 시간 교류전 인원 합이 가장 적은 곳) */
function mbPickServer(s) {
  const list = MB.F.SERVERS;
  if (list.length < 2) return list[0] || 0;
  const load = Object.fromEntries(list.map((i) => [i, 0]));
  for (const x of mbSlots()) {
    if (x.id === s.id || x.st !== 'booked' || x.srv == null || !(x.srv in load)) continue;
    if (x.at < mbEnd(s) && mbEnd(x) > s.at) load[x.srv] += (x.n || 0) + ((x.p && x.p.n) || 0) + 2;
  }
  return list.slice().sort((a, b) => load[a] - load[b] || a - b)[0];
}
function mbBind(root) {
  root.querySelectorAll('[data-mb]').forEach((el) => {
    const ev = el.tagName === 'SELECT' ? 'onchange' : 'onclick';
    if (el[ev]) return;
    el[ev] = () => mbAction(el.dataset.mb, el);
  });
  const fg = root.querySelector('#mbFg'), fgame = root.querySelector('#mbFgame');
  if (fg) fg.onchange = () => { MB.filter.g = Number(fg.value) || 0; fg.blur(); mbRender(); };
  if (fgame) fgame.onchange = () => { MB.filter.game = fgame.value; fgame.blur(); mbRender(); };
}
async function mbAction(a, el) {
  const F = MB.F, me = mbMe(), id = el.dataset.id, s = id ? { id, ...(MB.data.slots[id] || {}) } : null;
  const base = 'matchBoard';
  if (a === 'tab') { MB.tab = el.dataset.tab; return mbRender(); }
  if (a === 'show') return mbOpen('mine');
  if (a === 'editme') { MB.editMe = true; return mbRender(); }
  if (a === 'saveme') {
    const p = { sc: cleanSchool($('mbSc').value), g: Number($('mbG').value) || 0, c: Number($('mbC').value) || 1, n: Math.max(2, Math.min(40, Number($('mbN').value) || 0)) };
    if (!p.sc) return toast('학교 이름을 써 주세요.');
    if (!p.g) return toast('학년을 골라 주세요.');
    localStorage.setItem('byeol.matchMe', JSON.stringify(p));
    MB.editMe = false;
    document.activeElement && document.activeElement.blur();
    return mbRender();
  }
  const prof = mbProfile();
  if (a === 'post') {
    if (!prof) return toast('먼저 우리 반 정보를 저장해 주세요.');
    const [y, mo, d] = ($('mbDate').value || '').split('-').map(Number);
    const [h, mi] = ($('mbTime').value || '').split(':').map(Number);
    if (!y || h == null || Number.isNaN(h)) return toast('날짜와 시각을 골라 주세요.');
    const at = new Date(y, mo - 1, d, h, mi || 0).getTime();
    if (at < mbNow() + 10 * 60000) return toast('지금부터 10분 뒤 이후의 시간으로 골라 주세요.');
    if (at > mbNow() + 59 * 86400000) return toast('두 달 안의 날짜로 골라 주세요.');
    const games = [...document.querySelectorAll('input[name=mbGame]:checked')].map((c) => c.value);
    if (!games.length) return toast('종목을 하나 이상 골라 주세요.');
    const openN = mbSlots().filter((x) => x.by === me && x.st === 'open' && x.at > mbNow()).length;
    if (openN >= MB_MAX_OPEN) return toast(`모집 중인 약속은 ${MB_MAX_OPEN}개까지예요. 지난 약속을 지우거나 기다려 주세요.`);
    const slot = { by: me, sc: prof.sc, g: prof.g, c: prof.c, n: prof.n, at, dur: Number($('mbDur').value) || 40, games: games.join(','), msg: Number($('mbMsg').value) || 0, st: 'open', ct: F.serverTimestamp() };
    el.disabled = true;
    await mbDo(() => F.set(F.r(`${base}/slots/${mbRid()}`), slot), '약속을 올렸어요! 신청이 오면 📅 내 약속에서 골라 수락해요');
    MB.tab = 'mine';
    return mbRender();
  }
  if (a === 'req') {
    if (!prof) { MB.editMe = true; mbRender(); return toast('먼저 우리 반 정보를 저장해 주세요.'); }
    if (s.sc === prof.sc && s.g === prof.g && s.c === prof.c) return toast('같은 학급이에요. 다른 반 약속에 신청해 주세요.');
    const clash = mbMine().find((x) => x.st === 'booked' && x.at < mbEnd(s) && mbEnd(x) > s.at);
    if (clash && !confirm(`이 시간에 이미 ${mbClassName(clash.by === me ? clash.p || {} : clash)}과 약속이 있어요. 그래도 신청할까요?`)) return;
    return mbDo(() => F.set(F.r(`${base}/reqs/${id}/${me}`), { sc: prof.sc, g: prof.g, c: prof.c, n: prof.n, at: F.serverTimestamp() }), '신청했어요! 상대 선생님이 수락하면 📅 내 약속에 나와요');
  }
  if (a === 'unreq') return mbDo(() => F.remove(F.r(`${base}/reqs/${id}/${me}`)));
  if (a === 'hide') {
    localStorage.setItem('byeol.matchHide', JSON.stringify([...mbHidden().filter((x) => MB.data.slots[x]), id].slice(-50)));
    F.remove(F.r(`${base}/reqs/${id}/${me}`)).catch(() => {});
    return mbRender();
  }
  if (a === 'reject') {
    if (!confirm('이 신청을 거절할까요?')) return;
    return mbDo(() => F.remove(F.r(`${base}/reqs/${id}/${el.dataset.uid}`)));
  }
  if (a === 'accept') {
    const r = (MB.data.reqs[id] || {})[el.dataset.uid];
    if (!r) return;
    if (!confirm(`${mbClassName(r)}과 약속을 잡을까요?\n(다른 신청은 자동으로 마감돼요)`)) return;
    const up = { st: 'booked', p: { uid: el.dataset.uid, sc: r.sc, g: r.g, c: r.c, n: r.n }, srv: mbPickServer(s), os: null, ps: null, room: null, proom: null };
    return mbDo(() => F.update(F.r(`${base}/slots/${id}`), up), '약속이 잡혔어요! 📅 캘린더에도 넣어 두세요');
  }
  if (a === 'del') {
    if (!confirm('이 약속을 지울까요?')) return;
    return mbDo(() => F.update(F.r(base), { [`slots/${id}`]: null, [`reqs/${id}`]: null }));
  }
  if (a === 'cancel') {
    if (!confirm('약속을 취소할까요? 상대 선생님 화면에 취소됐다고 나와요.')) return;
    if (s.by === me) return mbDo(() => F.update(F.r(`${base}/slots/${id}`), { st: 'cancel' }), '약속을 취소했어요');
    return mbDo(() => F.set(F.r(`${base}/slots/${id}/ps`), 'cancel'), '약속을 취소했어요');
  }
  if (a === 'reopen') {
    const up = { [`slots/${id}/st`]: 'open', [`slots/${id}/p`]: null, [`slots/${id}/ps`]: null, [`slots/${id}/os`]: null, [`slots/${id}/srv`]: null };
    if (s.p && s.p.uid) up[`reqs/${id}/${s.p.uid}`] = null;
    return mbDo(() => F.update(F.r(base), up), '다시 모집해요');
  }
  if (a === 'st') {
    const k = el.dataset.st;
    const path = s.by === me ? `${base}/slots/${id}/os` : `${base}/slots/${id}/ps`;
    const cur = s.by === me ? s.os : s.ps;
    return mbDo(() => F.set(F.r(path), cur === k ? null : k));
  }
  if (a === 'ics') return mbIcs(s, s.by === me ? s.p || {} : s);
  if (a === 'openpick') { MB.tab = 'mine'; return mbOpen('mine'); }
  if (a === 'openroom') {
    const sel = document.querySelector(`.mb-gpick[data-id="${id}"]`);
    const game = (sel && sel.value) || mbGames(s.games)[0] || 'bell';
    const other = s.by === me ? s.p : s;
    const mine = s.by === me ? s : s.p;
    if (!other || !mine) return;
    const teamInfo = [{ sc: s.sc, g: s.g, c: s.c }, { sc: s.p.sc, g: s.p.g, c: s.p.c }];
    el.disabled = true;
    try {
      const code = await MB.o.openRoom({ game, teamInfo, srv: s.srv, title: `vs ${mbClassName(other)}` });
      if (!code) return;
      await F.set(F.r(`${base}/slots/${id}/${s.by === me ? 'room' : 'proom'}`), code);
      mbClose();
      toast(`교류전 방(${code})을 열었어요! 상대 선생님 화면에도 바로 연결 버튼이 떠요`, 5000);
    } catch (e) { toast(F.friendlyError(e), 4000); } finally { el.disabled = false; }
    return;
  }
  if (a === 'board') {
    const code = s.room || s.proom;
    if (!code) return;
    if (MB.o.openBoard) MB.o.openBoard(code);
  }
}
