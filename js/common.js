/* 학생/선생님 화면 공용 코드 */

/* ▶ 사이트 이름: 여기만 바꾸면 화면 위 제목과 브라우저 탭 이름이 모두 바뀌어요 */
const APP_NAME = '별별리그';
/** 앱 버전 (html 의 ?v= 와 같게). 선생님 방보다 옛 버전인 학생 화면은 스스로 새로고침해요 */
const APP_VER = 20270109;
const APP_ICON = '⭐';
/* 로고: 네이비 바탕에 별 */
const BRAND_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="5" width="33" height="33" rx="9" fill="#1b1b3a"/><rect x="1.5" y="1.5" width="33" height="33" rx="9" fill="#ffc93c" stroke="#1b1b3a" stroke-width="3"/><path d="M18 7.2l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45-5.8-3.05-5.8 3.05 1.1-6.45-4.7-4.6 6.5-.95z" fill="#ff5c8a" stroke="#1b1b3a" stroke-width="2.2" stroke-linejoin="round"/></svg>';
document.querySelectorAll('.brand-name').forEach((el) => { el.textContent = APP_NAME; });
document.querySelectorAll('.brand-icon').forEach((el) => { el.innerHTML = BRAND_SVG; });
document.title = APP_NAME + (document.body.classList.contains('host') ? ' (선생님)' : '');
if (typeof SFX !== 'undefined') SFX.button(document.getElementById('btnSound'));
const SIZE = 15;
const CELLS = SIZE * SIZE;
const $ = (id) => document.getElementById(id);

/* 서버 시간 보정 */
let serverOffset = 0;
function setServerOffset(o) { serverOffset = Number(o) || 0; }
function serverNow() { return Date.now() + serverOffset; }

function fmtTime(sec) {
  if (sec == null) return '-';
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function toast(msg, ms = 2200) {
  let el = $('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

/* data-deadline(서버 시각 ms)이 있는 요소의 남은 시간을 표시 */
function tickDeadlines() {
  document.querySelectorAll('[data-deadline]').forEach((el) => {
    const d = Number(el.dataset.deadline);
    if (!d) { el.textContent = ''; return; }
    const left = Math.max(0, (d - serverNow()) / 1000);
    el.textContent = el.dataset.format === 'sec' ? `${Math.ceil(left)}초` : fmtTime(Math.ceil(left));
    el.classList.toggle('urgent', left <= 10);
  });
}
setInterval(tickDeadlines, 250);

/* ---------------- 일정 간격 실행 (창이 가려져도 느려지지 않게) ----------------
   크롬은 창이 최소화되거나 다른 창에 가려진 채 5분이 지나면 setInterval 을 1분에 한 번으로 늦춰요.
   별도 일꾼(Web Worker)의 타이머는 그렇게 늦춰지지 않아서, 심판 판정(시간 초과 등)을 제때 할 수 있어요. */
function startTicker(fn, ms) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${Number(ms) || 500});`], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = () => fn();
    return { stop: () => { w.terminate(); URL.revokeObjectURL(url); } };
  } catch (e) {
    const t = setInterval(fn, ms);
    return { stop: () => clearInterval(t) };
  }
}

/* ---------------- 화면 꺼짐 막기 (Wake Lock) ----------------
   방에 들어가 있는 동안 휴대폰·노트북 화면이 저절로 꺼지지 않게 해요 (화면이 꺼지면 연결이 끊겨요).
   다른 앱으로 갔다 오면 풀리니 돌아올 때 다시 걸어요. 지원하지 않는 브라우저는 그냥 넘어가요. */
const awake = { want: false, lock: null, busy: false };
async function keepAwake(on) {
  awake.want = !!on;
  if (!('wakeLock' in navigator)) return;
  if (!on) {
    if (awake.lock) { const l = awake.lock; awake.lock = null; l.release().catch(() => {}); }
    return;
  }
  if (awake.lock || awake.busy || document.hidden) return;
  awake.busy = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    l.addEventListener('release', () => { if (awake.lock === l) awake.lock = null; });
    if (awake.want) awake.lock = l; else l.release().catch(() => {});
  } catch (e) { /* 배터리 절약 모드 등으로 거절되면 그냥 둬요 */ }
  awake.busy = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && awake.want) keepAwake(true); });
// 화면을 한 번 누른 뒤에야 허락하는 브라우저도 있어요
document.addEventListener('pointerdown', () => { if (awake.want && !awake.lock) keepAwake(true); }, true);

/* ---------------- 연결 상태 띠 ----------------
   F: fb.js 모듈, opt: { role: 'host' | 'viewer' | 'student' (또는 그걸 돌려주는 함수), active: () => 지금 방에 있는지 }
   잠깐(2.5초 안) 끊겼다 붙는 건 표시하지 않고, 오래 끊기면 안내를 바꾸고, 다시 붙으면 '다시 연결됐어요' 를 잠깐 보여 줘요. */
function connBar(F, opt) {
  const el = document.createElement('div');
  el.id = 'connBar';
  el.className = 'conn-bar hidden';
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
  let downAt = 0, shown = false, okTimer = null, html = '';
  const put = (cls, h) => {
    el.className = `conn-bar ${cls}`;
    if (h !== html) { html = h; el.innerHTML = h; const b = el.querySelector('button'); if (b) b.onclick = () => { F.nudge(true); downAt = Date.now(); update(); }; }
  };
  const update = () => {
    const role = typeof opt.role === 'function' ? opt.role() : opt.role;
    const host = role === 'host';
    const want = opt.active();
    const on = F.isConnected() && navigator.onLine !== false;
    if (!want || on) {
      if (want && on && shown) {
        put('ok', '✅ 다시 연결됐어요' + (host ? ' · 밀린 판정을 처리해요' : ''));
        clearTimeout(okTimer);
        okTimer = setTimeout(() => { if (!shown) put('hidden', ''); }, 2500);
      } else if (!want) put('hidden', '');
      shown = false; downAt = 0;
      return;
    }
    if (!downAt) downAt = Date.now();
    const t = Date.now() - downAt;
    const offline = navigator.onLine === false;
    if (t < 2500 && !offline) return;
    shown = true;
    clearTimeout(okTimer);
    const long = t > 12000;
    const head = offline ? '📵 인터넷이 끊겼어요' : host ? '⚠️ 선생님 화면 연결이 끊겼어요' : '📶 연결이 끊겼어요';
    const tail = offline ? '와이파이·데이터를 확인해 주세요'
      : long ? `연결이 오래 걸려요 · 인터넷을 확인해 주세요${host ? '' : ' (사람이 많으면 늦어질 수 있어요)'}`
        : '다시 연결하는 중…';
    const note = host ? ' <small>판정이 잠시 멈춰요. 다시 연결되면 이어서 처리해요</small>'
      : role === 'viewer' ? ' <small>다시 연결되면 화면이 바로 따라와요</small>' : ' <small>점수와 경기는 그대로예요</small>';
    put(`down ${host ? 'host' : ''}`, `<b>${head}</b> · ${tail}${note}${long || offline ? ' <button type="button">다시 연결</button>' : ''}`);
  };
  F.watchConn(update);
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  setInterval(update, 1000);
  return { update };
}

/* ---------------- 오목판 (SVG) ---------------- */
let boardUid = 0;
class Board {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.uid = ++boardUid;
    this.cell = 40;
    this.pad = 28;
    this.S = this.pad * 2 + (SIZE - 1) * this.cell;
    this.cells = new Array(CELLS).fill(0);
    this.stoneEls = new Array(CELLS).fill(null);
    this.pending = -1;
    this.canMove = false;
    this.myColor = 0;

    const ns = 'http://www.w3.org/2000/svg';
    this.ns = ns;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${this.S} ${this.S}`);
    svg.classList.add('board-svg');
    if (opts.mini) svg.classList.add('mini');
    const u = this.uid;
    svg.innerHTML = `
      <defs>
        <radialGradient id="gb${u}" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#777"/><stop offset="100%" stop-color="#0b0b0b"/></radialGradient>
        <radialGradient id="gw${u}" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#cfcfcf"/></radialGradient>
      </defs>
      <rect x="0" y="0" width="${this.S}" height="${this.S}" rx="10" fill="#e2b764"/>`;
    // 격자
    let d = '';
    for (let i = 0; i < SIZE; i++) {
      const p = this.pad + i * this.cell, a = this.pad, b = this.pad + (SIZE - 1) * this.cell;
      d += `M${a} ${p}H${b}M${p} ${a}V${b}`;
    }
    const grid = document.createElementNS(ns, 'path');
    grid.setAttribute('d', d);
    grid.setAttribute('stroke', '#6b4a1a');
    grid.setAttribute('stroke-width', '1.3');
    svg.appendChild(grid);
    for (const [r, c] of [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]) {
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', this.pad + c * this.cell);
      dot.setAttribute('cy', this.pad + r * this.cell);
      dot.setAttribute('r', 4.5);
      dot.setAttribute('fill', '#6b4a1a');
      svg.appendChild(dot);
    }
    this.gStones = document.createElementNS(ns, 'g');
    this.gMarks = document.createElementNS(ns, 'g');
    svg.appendChild(this.gStones);
    svg.appendChild(this.gMarks);
    this.ghost = document.createElementNS(ns, 'circle');
    this.ghost.setAttribute('r', this.cell * 0.44);
    this.ghost.classList.add('ghost');
    this.ghost.style.display = 'none';
    svg.appendChild(this.ghost);
    this.svg = svg;
    el.innerHTML = '';
    el.appendChild(svg);

    if (opts.interactive) this.bindEvents();
  }

  pos(i) { return [this.pad + (i % SIZE) * this.cell, this.pad + Math.floor(i / SIZE) * this.cell]; }

  idxFromEvent(e) {
    const pt = this.svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(this.svg.getScreenCTM().inverse());
    const c = Math.round((p.x - this.pad) / this.cell), r = Math.round((p.y - this.pad) / this.cell);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return -1;
    return r * SIZE + c;
  }

  showGhost(idx, pending) {
    if (idx < 0 || !this.canMove || this.cells[idx]) { this.ghost.style.display = 'none'; return; }
    const [x, y] = this.pos(idx);
    this.ghost.setAttribute('cx', x);
    this.ghost.setAttribute('cy', y);
    this.ghost.setAttribute('fill', `url(#${this.myColor === 1 ? 'gb' : 'gw'}${this.uid})`);
    this.ghost.classList.toggle('pending', !!pending);
    this.ghost.style.display = '';
  }

  bindEvents() {
    this.svg.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && this.pending < 0) this.showGhost(this.idxFromEvent(e), false);
    });
    this.svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && this.pending < 0) this.ghost.style.display = 'none';
    });
    this.svg.addEventListener('pointerup', (e) => {
      if (!this.canMove) return;
      const idx = this.idxFromEvent(e);
      if (idx < 0 || this.cells[idx]) return;
      // 터치(태블릿/폰): 한 번 눌러 위치 확인 → 같은 곳을 한 번 더 누르면 착수
      if (e.pointerType !== 'mouse' && this.pending !== idx) {
        this.pending = idx;
        this.showGhost(idx, true);
        if (this.opts.onPending) this.opts.onPending(idx);
        return;
      }
      this.pending = -1;
      this.ghost.style.display = 'none';
      if (this.opts.onMove) this.opts.onMove(idx);
    });
  }

  /** st: {board(string), lastMove, winLine, canMove, myColor} */
  setState(st) {
    const ns = this.ns;
    const str = st.board || '';
    for (let i = 0; i < CELLS; i++) {
      const v = Number(str[i] || 0);
      if (v === this.cells[i]) continue;
      if (this.stoneEls[i]) { this.stoneEls[i].remove(); this.stoneEls[i] = null; }
      if (v) {
        const [x, y] = this.pos(i);
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', x);
        c.setAttribute('cy', y);
        c.setAttribute('r', this.cell * 0.44);
        c.setAttribute('fill', `url(#${v === 1 ? 'gb' : 'gw'}${this.uid})`);
        c.setAttribute('stroke', v === 1 ? '#000' : '#999');
        c.setAttribute('stroke-width', '1');
        c.classList.add('stone');
        this.gStones.appendChild(c);
        this.stoneEls[i] = c;
      }
      this.cells[i] = v;
    }
    // 표시(마지막 수, 오목 줄)
    this.gMarks.innerHTML = '';
    if (st.lastMove != null && this.cells[st.lastMove]) {
      const [x, y] = this.pos(st.lastMove);
      const m = document.createElementNS(ns, 'circle');
      m.setAttribute('cx', x); m.setAttribute('cy', y); m.setAttribute('r', 6);
      m.setAttribute('fill', '#e5383b');
      this.gMarks.appendChild(m);
    }
    if (st.winLine && st.winLine.length) {
      const [x1, y1] = this.pos(st.winLine[0]);
      const [x2, y2] = this.pos(st.winLine[st.winLine.length - 1]);
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      l.setAttribute('stroke', '#e5383b'); l.setAttribute('stroke-width', '8');
      l.setAttribute('stroke-linecap', 'round'); l.setAttribute('opacity', '0.75');
      this.gMarks.appendChild(l);
    }
    this.canMove = !!st.canMove;
    this.myColor = st.myColor || 0;
    this.svg.classList.toggle('can-move', this.canMove);
    if (!this.canMove || (this.pending >= 0 && this.cells[this.pending])) {
      this.pending = -1;
      this.ghost.style.display = 'none';
    }
  }
}

/* ---------------- 순위표 ---------------- */
const RESULT_LABEL = { W: '승', L: '패', D: '무', B: '부', R: '쉼', '-': '–' };

function rankDelta(s, round) {
  if (round <= 1) return '';
  if (s.prevRank == null) return '<span class="delta new">NEW</span>';
  const d = s.prevRank - s.rank;
  if (d > 0) return `<span class="delta up">▲${d}</span>`;
  if (d < 0) return `<span class="delta down">▼${-d}</span>`;
  return '<span class="delta same">–</span>';
}

/** 개인 점수 글자: 반 대항전(1:1 게임)이면 '경기당 N점', 아니면 'N점' */
function scoreText(s) { return s.pg != null ? `경기당 ${s.pg}점` : `${s.score}점`; }

/** 순위 배지 (아케이드 스타일 숫자 동그라미) */
function medal(rank) { return `<span class="rk rk${rank >= 1 && rank <= 3 ? rank : 'n'}">${rank}</span>`; }

function standingsTable(list, { meId = null, round = 0, showDelta = false, showResults = true, compact = false, party = false, anim = false } = {}) {
  if (!list || !list.length) return '<p class="muted">아직 참가자가 없어요.</p>';
  // 🎨 낙서 탐정 같은 단체 게임: 맞힌 횟수 · 그린 횟수
  // 🔔 브레인벨: 정답 횟수 · 실수 횟수 (party: 'bell')
  if (party) {
    const bell = party === 'bell';
    const prow = (s) => `<tr class="${s.id === meId ? 'me' : ''} ${s.rank <= 3 ? 'top' + s.rank : ''}">
      <td class="rank">${medal(s.rank)}</td>
      <td class="name">${typeof avatarHtml === 'function' ? avatarHtml(s.look || avGuest(s.name), { size: 30, cls: 'st-av' }) : ''}${s.team ? teamTag(s.team, s.teamIdx) : ''}${esc(s.name)}${s.connected ? '' : ' <span class="off" title="접속 끊김">●</span>'}</td>
      <td class="score">${s.score}</td><td class="wdl">✅ ${s.wins}번</td><td class="wdl">${bell ? `❌ ${s.losses || 0}번` : `🖌 ${s.drew || 0}번`}</td></tr>`;
    return `<table class="standings ${compact ? 'compact' : ''}"><thead><tr><th>순위</th><th>이름</th><th>점수</th><th>${bell ? '정답' : '맞힘'}</th><th>${bell ? '실수' : '그림'}</th></tr></thead>
      <tbody>${list.map(prow).join('')}</tbody></table>`;
  }
  const rows = list.map((s) => {
    const res = showResults
      ? `<td class="results">${s.results.map((r) => `<span class="r r-${r.type === '-' ? 'x' : r.type}" title="${r.round}R ${esc(r.opp || '')} ${r.pts}점${r.b ? ` ⚡${r.b}` : ''}">${RESULT_LABEL[r.type]}</span>`).join('')}</td>`
      : '';
    // 순위가 바뀐 줄은 예전 자리에서 새 자리로 움직여요 (라운드 결과 화면을 처음 열 때 한 번)
    const mv = showDelta && anim && round > 1 && s.prevRank != null ? s.prevRank - s.rank : 0;
    return `<tr class="${s.id === meId ? 'me' : ''} ${s.rank <= 3 ? 'top' + s.rank : ''}${mv ? ` mv ${mv > 0 ? 'up' : 'down'}" style="--d:${mv}` : ''}">
      <td class="rank">${medal(s.rank)} ${showDelta ? rankDelta(s, round) : ''}</td>
      <td class="name">${typeof avatarHtml === 'function' ? avatarHtml(s.look || avGuest(s.name), { size: 30, cls: 'st-av' }) : ''}${s.team ? teamTag(s.team, s.teamIdx) : ''}${esc(s.name)}${s.connected ? '' : ' <span class="off" title="접속 끊김">●</span>'}</td>
      <td class="score">${s.pg != null ? `${s.pg}<small class="pg-sub">총 ${s.score}점 · ${s.games}경기${s.bonus ? ` · ⚡${s.bonus}` : ''}</small>` : `${s.score}${s.bonus ? `<small class="pg-sub" title="⚡보너스: 점수가 같을 때 순위를 가려요">⚡${s.bonus}</small>` : ''}`}</td>
      <td class="wdl">${s.wins}승 ${s.draws}무 ${s.losses}패${s.byes ? ` <small>부${s.byes}</small>` : ''}</td>
      ${compact ? '' : `<td class="avgt">${s.avgWinTime != null ? fmtTime(s.avgWinTime) : '-'}</td>`}
      ${res}
    </tr>`;
  }).join('');
  return `<table class="standings ${compact ? 'compact' : ''}">
    <thead><tr><th>순위</th><th>이름</th>${list[0].pg != null ? '<th title="쉬는 판은 빼고, 실제로 한 경기만 나눠서 계산해요">경기당 점수</th>' : '<th>점수</th>'}<th>전적</th>${compact ? '' : '<th title="이긴 경기의 평균 시간">평균 승리시간</th>'}${showResults ? '<th>라운드별</th>' : ''}</tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function podium(list) {
  const top = [1, 2, 3].map((r) => list.filter((s) => s.rank === r));
  const block = (r, arr) => arr.length
    ? `<div class="pod pod${r}">${typeof avatarHtml === 'function' ? `<div class="pod-avs">${arr.slice(0, 4).map((s) => avatarHtml(s.look || avGuest(s.name), { size: arr.length > 1 ? 52 : r === 1 ? 92 : 72 })).join('')}</div>` : ''}<div class="pod-names">${arr.map((s) => esc(s.name)).join('<br>')}</div><div class="pod-score">${scoreText(arr[0])}</div><div class="pod-step">${medal(r)}</div></div>`
    : `<div class="pod pod${r} empty"><div class="pod-step">${medal(r)}</div></div>`;
  return `<div class="podium">${block(2, top[1])}${block(1, top[0])}${block(3, top[2])}</div>`;
}

/** 결승전 우승자 표시 */
/** 경기 이름: 4강 1경기 / 결승전 / 3경기 */
function matchLabel(m, short) {
  if (m.stage === 'semi') return short ? `4강 ${m.no}` : `🏅 4강 ${m.no}경기`;
  if (m.isFinal) return short ? '결승' : '🏆 결승전';
  return `${m.no}경기${m.star ? (short ? ' 🌟' : ' · 🌟 보너스 매치') : ''}`;
}
/** 4강 토너먼트 대진표. br = meta/bracket, fin = meta/final */
function bracketHtml(br, fin, meId) {
  if (!br || !br.seeds) return '';
  const S = br.seeds;
  const row = (p, won, lost) => (p
    ? `<div class="br-p ${won ? 'won' : ''} ${lost ? 'lost' : ''} ${p.id === meId ? 'me' : ''}"><span class="br-seed">${p.rank}</span><span class="br-n">${esc(p.name)}</span>${won ? '<span class="br-w">승</span>' : ''}</div>`
    : '<div class="br-p tbd"><span class="br-seed">?</span><span class="br-n">대기 중</span></div>');
  const semi = (key, a, b) => {
    const r = br[key];
    return `<div class="br-m">${row(a, r && r.w === a.id, r && r.w && r.w !== a.id)}${row(b, r && r.w === b.id, r && r.w && r.w !== b.id)}</div>`;
  };
  const seedOf = (id) => S.find((p) => p.id === id);
  const f1 = br.sf1 && br.sf1.w ? seedOf(br.sf1.w) : null;
  const f2 = br.sf2 && br.sf2.w ? seedOf(br.sf2.w) : null;
  const champ = fin && fin.championId;
  return `<div class="bracket">
      <div class="br-col"><div class="br-h">4강</div>${semi('sf1', S[0], S[3])}${semi('sf2', S[1], S[2])}</div>
      <div class="br-col br-mid"><div class="br-h">결승</div><div class="br-m">${row(f1, champ && f1 && champ === f1.id, champ && f1 && champ !== f1.id)}${row(f2, champ && f2 && champ === f2.id, champ && f2 && champ !== f2.id)}</div></div>
      <div class="br-col br-end"><div class="br-h">우승</div><div class="br-champ ${champ ? 'on' : ''}">${champ ? `👑 ${esc(fin.championName)}` : '?'}</div></div>
    </div>`;
}

function championHtml(fin) {
  return `<div class="champion">
      <div class="champ-crown">👑</div>
      <div class="champ-label">최종 우승</div>
      <div class="champ-name">${esc(fin.championName)}</div>
      <div class="champ-sub">🥈 준우승 ${esc(fin.runnerUpName)} · ${esc(fin.reason)}</div>
    </div>`;
}

function stateLabel(state) {
  return { lobby: '대기 중', playing: '경기 중', roundEnd: '라운드 종료', finished: '리그 종료', final: '🏆 결승전', draw: '🎨 낙서 탐정 중', bell: '🔔 브레인벨 중' }[state] || state;
}

/* ================================================================
   리그 로직 (선생님 화면이 심판 역할을 하며, 학생 화면도 표시용으로 사용)
   ================================================================ */
const GAMES = { omok: '오목', typing: '타자 대결', memory: '짝맞추기', chosung: '초성퀴즈', flag: '국기 퀴즈', order: '넘버러쉬', ten: '버블텐', draw: '낙서 탐정', bell: '브레인벨' };
const GAME_ICON = { omok: '⚫⚪', typing: '☔', memory: '🃏', chosung: 'ㄱㄴ', flag: '🏳️', order: '🔢', ten: '💧', draw: '🎨', bell: '🔔' };
const GAME_DESC = {
  omok: '15×15 판에서 다섯 줄 먼저!',
  typing: '떨어지는 단어를 빨리 쳐서 막기!',
  memory: '같은 그림 카드 짝을 더 많이 찾기!',
  chosung: '초성만 보고 낱말을 먼저 맞히기!',
  flag: '국기를 보고 나라 이름 먼저 맞히기!',
  order: '1부터 순서대로 빨리 누르기!',
  ten: '물방울을 이어 합 10 만들기!',
  draw: '다 같이! 한 명이 그리고 모두가 맞혀요',
  bell: '다 같이! 조건이 맞는 순간 종을 땡!',
};
/** 1:1 경기가 아니라 반 전체가 한 판에 함께하는 단체 게임 */
const PARTY_GAMES = ['draw', 'bell'];
const BELL_MODE_IDS = ['mix', 'fruit', 'num', 'shape', 'mult', 'color', 'memory', 'rule', 'trap', 'dice', 'coin', 'arrow', 'animal', 'clock', 'stroop'];
function isParty(game) { return PARTY_GAMES.includes(game); }
/* 종목 아이콘 (선 그림) — 카드·소개 화면용. 글자 사이에 쓰는 곳은 GAME_ICON(이모지) */
const GAME_SVG = (() => {
  const w = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  return {
    omok: w('<path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke-opacity=".35"/><circle cx="9" cy="9" r="3.4" fill="currentColor"/><circle cx="15" cy="15" r="3.4" fill="#fff"/>'),
    typing: w('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M9.5 10h.01M12.5 10h.01M15.5 10h.01M18 10h.01M7.5 14h9"/>'),
    memory: w('<rect x="3.5" y="5.5" width="10" height="14" rx="2" transform="rotate(-9 8.5 12.5)"/><rect x="10.5" y="4" width="10" height="14" rx="2" fill="#fff"/><path d="m15.5 8.2.9 1.9 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" fill="currentColor" stroke="none"/>'),
    chosung: w('<rect x="3" y="4" width="18" height="16" rx="3.5"/><path d="M7 9h4.2v6.5M13.5 8.5v6.5H18"/>'),
    flag: w('<path d="M5 21V4"/><path d="M5 4.5c2.2-1.3 4.4-1.3 6.6 0s4.4 1.3 6.9 0v9c-2.5 1.3-4.7 1.3-6.9 0s-4.4-1.3-6.6 0"/><circle cx="11.8" cy="9" r="1.9" fill="currentColor" stroke="none"/>'),
    order: w('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke-opacity=".35"/><path d="M5.4 5.1 6.4 4.6v3" stroke-width="1.4"/><circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="1.3" fill="currentColor" stroke="none" opacity=".45"/>'),
    draw: w('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.9 1.6-1.9-.3-1 .3-2 1.5-2h1.6a3.8 3.8 0 0 0 3.8-3.8c0-5.2-3.8-9.3-8.5-9.3z"/><circle cx="7.6" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="10.4" cy="7.4" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.8" cy="7.6" r="1.2" fill="currentColor" stroke="none"/>'),
    bell: w('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0M12 3.5V5"/><path d="M2.8 8.5a9.5 9.5 0 0 1 2.4-4M21.2 8.5a9.5 9.5 0 0 0-2.4-4" stroke-width="1.5"/>'),
    ten: w('<circle cx="7.5" cy="15.5" r="4.5"/><circle cx="16.5" cy="8.5" r="4.5"/><path d="M10.6 12.4l2.8-2.8" stroke-dasharray="1.6 1.6"/><path d="M5.6 14a2 2 0 0 1 1.6-1.6M14.6 7a2 2 0 0 1 1.6-1.6" stroke-width="1.4"/>'),
  };
})();

/** 받침에 맞는 조사: jo('가온', '을', '를') → '가온을' (HTML 이스케이프 포함) */
function jo(w, a, b) {
  const t = String(w || ''), c = t.charCodeAt(t.length - 1);
  const has = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 > 0 : /[0-9lmnr]$/i.test(t);
  return esc(t) + (has ? a : b);
}
/** 글자 사이에 넣는 작은 종목 아이콘 (선 그림) */
function gIco(g) { return GAME_SVG[g] ? `<span class="gi gi-${g}">${GAME_SVG[g]}</span>` : ''; }

/* 종목별로 경기 진행 기록이 저장되는 곳 (rooms/코드/아래) */
const GAME_PATH = { omok: 'moves', typing: 'typing', memory: 'flips', chosung: 'quiz', flag: 'quiz', order: 'typing', ten: 'typing' };
const GAME_DATA_KEYS = ['moves', 'typing', 'flips', 'quiz'];
/** 없어진 종목 (명예의 전당에 남은 기록은 선생님 화면이 지워요) */
const GAME_REMOVED = ['spot'];
/** 라운드를 새로 시작할 때 지울 경기 기록 */
function clearedGameData() {
  const o = { matches: null, resign: null, draw: null, bell: null };
  for (const k of GAME_DATA_KEYS) o[k] = null;
  return o;
}
const DEFAULT_SETTINGS = {
  game: 'omok',
  rounds: 10, moveTime: 30, roundTime: 300,
  typingTime: 90, typingLevel: 2,
  memoryPairs: 10, quizCount: 10, quizTime: 20,
  orderSize: 5, orderBoards: 3, orderTime: 180,
  tenCount: 30, tenTime: 120,
  drawTime: 80, drawTurns: 0, drawHint: 1, drawShow: 1, drawMiss: 10, drawTopics: 'animal,food,thing,sport', drawWords: '',
  bellMode: 'mix', bellRounds: 12, bellSpeed: 2,
  winPts: 100, drawPts: 50, lossPts: 20, byePts: 60, speedBonus: 50,
  teamMode: 0, teams: ['1반', '2반'], teamInfo: [], school: '', grade: 0,
  oly: 0, olyGames: '', olyRnd: 0, olyN: 0,
  autoNext: 0, autoDelay: 15,
};
const LIMITS = {
  rounds: [1, 30], moveTime: [0, 300], roundTime: [0, 3600],
  typingTime: [30, 300], typingLevel: [1, 3],
  memoryPairs: [6, 15], quizCount: [3, 20], quizTime: [10, 60],
  orderSize: [3, 6], orderBoards: [1, 5], orderTime: [30, 600],
  tenCount: [10, 80], tenTime: [30, 600],
  drawTime: [30, 180], drawTurns: [0, 40], drawHint: [0, 1], drawShow: [0, 1], drawMiss: [0, 50],
  bellRounds: [5, 40], bellSpeed: [1, 3],
  winPts: [0, 1000], drawPts: [0, 1000], lossPts: [0, 1000], byePts: [0, 1000], speedBonus: [0, 1000],
  teamMode: [0, 1], oly: [0, 1], olyRnd: [0, 1], olyN: [0, 12], autoNext: [0, 1], autoDelay: [5, 120], grade: [0, 6],
};
const MAX_TEAMS = 6;
/** 반 이름 목록 정리: "1반, 2반" 또는 배열 → 겹치지 않는 2~6개 */
function parseTeams(v) {
  const raw = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : String(v || '').split(/[,，\n]/);
  const out = [];
  for (const t of raw) {
    let n = String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, 30);
    if (/^\d+$/.test(n)) n += '반';      // '3' → '3반'
    if (n && !out.includes(n)) out.push(n);
  }
  return out.slice(0, MAX_TEAMS);
}
function sanitizeSettings(input, base = DEFAULT_SETTINGS, minRounds = 1) {
  const out = { ...DEFAULT_SETTINGS, ...base };
  if (input && GAMES[input.game]) out.game = input.game;
  if (!GAMES[out.game]) out.game = 'omok';
  for (const k of Object.keys(LIMITS)) {
    if (input && input[k] !== undefined && input[k] !== '' && input[k] !== null) {
      const n = Math.round(Number(input[k]));
      if (Number.isFinite(n)) out[k] = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], n));
    }
  }
  out.rounds = Math.max(out.rounds, minRounds);
  if (input && input.teams !== undefined) {
    const t = parseTeams(input.teams);
    if (t.length >= 2) out.teams = t;
  }
  out.teams = parseTeams(out.teams);
  if (out.teams.length < 2) out.teams = [...DEFAULT_SETTINGS.teams];
  if (input && input.school !== undefined) out.school = cleanSchool(input.school);
  out.school = cleanSchool(out.school);
  // 학급마다 학교·학년·반 (반 이름은 여기서 만들어요)
  if (input && input.teamInfo !== undefined) {
    const ti = cleanTeamInfo(input.teamInfo);
    if (ti.length >= 2) out.teamInfo = ti;
  }
  out.teamInfo = cleanTeamInfo(out.teamInfo);
  if (out.teamInfo.length >= 2) {
    out.teams = teamNamesOf(out.teamInfo);
    out.school = out.teamInfo[0].sc;
    out.grade = out.teamInfo[0].g;
  } else out.teamInfo = [];
  delete out.school2;
  // 낙서 탐정: 주제와 선생님 문제
  if (input && typeof input.drawTopics === 'string') out.drawTopics = input.drawTopics;
  if (input && typeof input.drawWords === 'string') out.drawWords = input.drawWords;
  out.drawWords = String(out.drawWords || '').slice(0, 2000);
  if (typeof drawTopicList === 'function') {
    const tl = drawTopicList(out.drawTopics).filter((t) => t !== 'custom' || drawCustomList(out.drawWords).length);
    out.drawTopics = (tl.length ? tl : drawTopicList(DEFAULT_SETTINGS.drawTopics)).join(',');
  }
  // 브레인벨: 미션 모드
  if (input && typeof input.bellMode === 'string') out.bellMode = input.bellMode;
  if (!BELL_MODE_IDS.includes(out.bellMode)) out.bellMode = 'mix';
  // 🏅 반 대항 올림픽: 종목 순서
  if (input && typeof input.olyGames === 'string') out.olyGames = input.olyGames;
  out.olyGames = olyParse(out.olyGames).join(',');
  return out;
}
/** 🏅 여러 종목(올림픽) 설정이 덜 됐으면 안내 문구 */
function olySetupError(input) {
  if (!input || !Number(input.oly)) return '';
  const n = olyParse(input.olyGames).length;
  if (Number(input.olyRnd)) {
    if (n < 2) return '🎲 랜덤 종목은 뽑을 후보 종목을 2개 이상 켜 주세요.';
    if (Number(input.olyN) > n) return `🎲 후보 종목(${n}개)보다 많이 뽑을 수는 없어요. 종목 수를 줄이거나 후보를 더 켜 주세요.`;
    return '';
  }
  return n < 2 ? '🏅 여러 종목은 종목을 2개 이상 골라 주세요. (누른 순서대로 진행해요)' : '';
}
/** 학교 이름 정리 (반 대항전 학급 명예의 전당용) */
function cleanSchool(v) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 20); }
/** 반 이름 보기 좋게: '3' → '3반' */
function teamLabel(t) { const s = String(t || '').trim(); return /^\d+$/.test(s) ? `${s}반` : s; }
const CLASS_MAX = 10;
const toInt = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
/** 반 대항 학급 목록 정리: [{ sc: 학교, g: 학년(0=아직), c: 반 }] · 겹치면 하나만 */
function cleanTeamInfo(v) {
  const raw = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [];
  const out = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const o = { sc: cleanSchool(x.sc), g: toInt(x.g, 0, 6), c: toInt(x.c, 1, CLASS_MAX) };
    if (!out.some((y) => y.sc === o.sc && y.g === o.g && y.c === o.c)) out.push(o);
  }
  return out.slice(0, MAX_TEAMS);
}
/** 학급 목록 → 반 이름: 서로 구별될 만큼만 길게 ('3반' / '5학년 3반' / '별빛초 3반' / '별빛초 5학년 3반') */
function teamNamesOf(info) {
  const oneSchool = new Set(info.map((x) => x.sc)).size <= 1;
  const oneGrade = new Set(info.map((x) => x.g)).size <= 1;
  return info.map((x) => [oneSchool ? '' : x.sc, oneGrade || !x.g ? '' : `${x.g}학년`, `${x.c}반`].filter(Boolean).join(' '));
}
/** 반 이름 → { sc: 학교, g: 학년, n: 반 } */
function teamInfoOf(t, settings) {
  const info = settings ? cleanTeamInfo(settings.teamInfo) : [];
  const i = info.length && settings.teams ? settings.teams.indexOf(t) : -1;
  if (i >= 0 && info[i]) return { sc: info[i].sc, g: info[i].g, n: `${info[i].c}반` };
  return { sc: cleanSchool(settings && settings.school), g: Number(settings && settings.grade) || 0, n: teamLabel(t) };
}
/** 학급 순위에서 쓰는 학급 key: '학교|학년|반' */
function classKeyOf(settings, t) {
  const { sc, g, n } = teamInfoOf(t, settings);
  return `${sc}|${g}|${n}`;
}
/** 반 대항 학급들 한 줄: '별빛초 5학년' · '별빛초 5·6학년' · '별빛초 vs 달빛초 5학년' */
function classesLabel(settings) {
  const info = ((settings && settings.teams) || []).map((t) => teamInfoOf(t, settings));
  const schools = [...new Set(info.map((x) => x.sc).filter(Boolean))];
  const grades = [...new Set(info.map((x) => x.g).filter(Boolean))].sort((a, b) => a - b);
  const g = grades.length ? ` ${grades.join('·')}학년` : '';
  return schools.length > 1 ? `${schools.join(' vs ')}${grades.length === 1 ? g : ''}` : `${schools[0] || ''}${g}`.trim();
}
/** 학급 이름: '별빛초 5학년 3반' */
function classLabel(school, grade, team) { return `${school} ${grade}학년 ${teamLabel(team)}`; }
/** 반 대항전 설정이 덜 됐으면 안내 문구 */
function teamSetupError(input) {
  if (!input || !Number(input.teamMode)) return '';
  const raw = Array.isArray(input.teamInfo) ? input.teamInfo : input.teamInfo ? Object.values(input.teamInfo) : [];
  if (raw.length) {
    const info = cleanTeamInfo(raw);
    if (info.some((x) => !x.sc)) return '반 대항전은 학급마다 학교 이름을 꼭 써 주세요. (🏫 학급 명예의 전당에 남아요)';
    if (info.some((x) => !x.g)) return '반 대항전은 학급마다 학년을 꼭 골라 주세요.';
    if (info.length < 2) return '반 대항전은 서로 다른 학급을 2개 이상 정해 주세요.';
    return '';
  }
  if (parseTeams(input.teams).length < 2) return '반 대항전은 서로 다른 반을 2개 이상 골라 주세요.';
  if (!cleanSchool(input.school)) return '반 대항전은 학교 이름을 꼭 써 주세요. (🏫 학급 명예의 전당에 남아요)';
  if (!(Number(input.grade) >= 1 && Number(input.grade) <= 6)) return '반 대항전은 학년을 꼭 골라 주세요.';
  return '';
}

/* ---------------- 반 대항 ---------------- */
function isTeamMode(settings) { return !!(settings && settings.teamMode); }
/** 학생의 반 (설정에 없는 반이면 null) */
function teamOfPlayer(p, settings) {
  return p && p.team && settings.teams.includes(p.team) ? p.team : null;
}
const TEAM_COLORS = ['#3d5afe', '#d6265a', '#0e8a4a', '#8b3dff', '#c96a00', '#0b8aa3'];
function teamTag(name, idx) {
  return `<span class="team-tag" style="--tc:${TEAM_COLORS[idx % TEAM_COLORS.length]}">${esc(name)}</span>`;
}
/** 반 대항 순위: 경기당 평균 점수(반 총점 ÷ 그 반이 치른 경기 수) 높은 순.
 *  반 인원이 달라도 공평하도록 쉼(0점)은 경기 수에 넣지 않아요.
 *  [{ name, idx, total, games, perGame, count, avg, wins, rank, members }] */
/* 🏐 세트제 (1:1 게임 반 대항전)
   라운드마다 그 라운드만 따로 반끼리 겨뤄요(그 라운드의 경기당 평균 점수). 1등 반이 세트 1점, ⭐ 골든 라운드(마지막 라운드)는 2점.
   🌟 보너스 매치(라운드마다 랜덤으로 한 경기)는 그 라운드 반 점수에 2배로 들어가요. 개인 점수는 그대로예요.
   결과 기록: results[].x = 2 (보너스 매치), results[].gr = 1 (골든 라운드)
   순위: 세트 → 경기당 평균 점수 → 합산 점수. 한 번 점수가 벌어져도 라운드마다 새 승부라 따라잡을 수 있어요. */
const isSetMode = (settings) => isTeamMode(settings) && !isParty(settings.game);
function computeTeamStandings(players, stats, settings, meta) {
  const list = settings.teams.map((name, idx) => ({ name, idx, total: 0, games: 0, count: 0, wins: 0, sets: 0, members: [] }));
  const sets = isSetMode(settings);
  const rounds = {};   // { 라운드: { gold, t: { 반: { s, g } } } }
  for (const [id, p] of Object.entries(players || {})) {
    const t = list.find((x) => x.name === teamOfPlayer(p, settings));
    if (!t) continue;
    const s = normalizeStats(stats && stats[id]);
    t.total += s.score; t.wins += s.wins; t.count += 1;
    // 단체 게임(낙서 탐정)은 경기가 없어서 '1인당 평균'으로 겨뤄요
    const played = s.results.filter((r) => r.type === 'W' || r.type === 'L' || r.type === 'D');
    t.games += isParty(settings.game) ? 1 : played.length;
    t.members.push({ id, name: p.name, score: s.score });
    if (sets) for (const r of played) {
      const R = rounds[r.round] || (rounds[r.round] = { gold: false, t: {} });
      const w = Number(r.x) === 2 ? 2 : 1;
      const x = R.t[t.name] || (R.t[t.name] = { s: 0, g: 0 });
      x.s += (Number(r.pts) || 0) * w; x.g += w;
      if (r.gr) R.gold = true;
    }
  }
  for (const t of list) {
    t.avg = t.count ? Math.round(t.total / t.count) : 0;
    t.perGame = t.games ? Math.round(t.total / t.games * 10) / 10 : 0;
    t.members.sort((a, b) => b.score - a.score);
  }
  let log = null, live = null;
  if (sets) {
    const cur = Number(meta && meta.round) || 0, playing = !!(meta && meta.state === 'playing');
    log = [];
    for (const r of Object.keys(rounds).map(Number).sort((a, b) => a - b)) {
      const R = rounds[r];
      const avg = Object.entries(R.t).filter(([, x]) => x.g > 0).map(([n, x]) => [n, x.s / x.g]);
      if (!avg.length) continue;
      const best = Math.max(...avg.map((a) => a[1]));
      const win = avg.filter((a) => Math.abs(a[1] - best) < 1e-9).map((a) => a[0]);
      const draw = avg.length > 1 && win.length === avg.length;   // 모두 같으면 무승부 라운드
      if (playing && r >= cur) { live = { r, gold: R.gold, lead: draw ? [] : win }; continue; }
      const pts = R.gold ? 2 : 1;
      if (!draw) for (const n of win) { const t = list.find((x) => x.name === n); if (t) t.sets += pts; }
      log.push({ r, gold: R.gold, win: draw ? [] : win, pts });
    }
    list.sort((a, b) => b.sets - a.sets || b.perGame - a.perGame || b.total - a.total || a.idx - b.idx);
  } else list.sort((a, b) => b.perGame - a.perGame || b.total - a.total || a.idx - b.idx);
  const same = (a, b) => a.sets === b.sets && a.perGame === b.perGame && a.total === b.total;
  list.forEach((t, i) => { t.rank = i > 0 && same(list[i - 1], t) ? list[i - 1].rank : i + 1; });
  list.sets = sets; list.log = log; list.live = live;
  return list;
}
/** 1등 반 이름 (공동 1위면 null) */
function teamWinner(teams) {
  if (!teams || !teams.length || (teams[0].perGame <= 0 && !teams[0].sets)) return null;
  return teams.length < 2 || teams[1].rank > 1 ? teams[0].name : null;
}
/** 반 대항 점수판 (막대) */
function teamBoardHtml(teams, { title = '반 대항 점수', myTeam = null, finished = false, party = false } = {}) {
  if (!teams || !teams.length) return '';
  const sets = !party && teams.sets;
  const maxSet = sets ? Math.max(0, ...teams.map((t) => t.sets)) : 0;
  const max = Math.max(1, ...teams.map((t) => t.perGame));
  const lead = teamWinner(teams);
  const colorOf = (n) => { const t = teams.find((x) => x.name === n); return TEAM_COLORS[(t ? t.idx : 0) % TEAM_COLORS.length]; };
  const rows = teams.map((t) => `<div class="tb-row ${t.name === myTeam ? 'mine' : ''} ${t.name === lead ? 'lead' : ''}" style="--tc:${TEAM_COLORS[t.idx % TEAM_COLORS.length]}">
      <span class="tb-rank">${t.rank}</span>
      <span class="tb-name">${esc(t.name)}${t.name === myTeam ? ' <small>우리 반</small>' : ''}</span>
      <span class="tb-bar"><i style="width:${sets && maxSet ? Math.round(t.sets / maxSet * 100) : sets ? 0 : Math.round(t.perGame / max * 100)}%"></i></span>
      ${sets ? `<span class="tb-total tb-sets">${t.sets}<small>세트</small></span>
      <span class="tb-sub">경기당 ${t.perGame}점 · 합산 ${t.total}점 · ${t.games}경기 · ${t.count}명</span>`
    : `<span class="tb-total"><small>${party ? '1인당' : '경기당'}</small> ${t.perGame}<small>점</small></span>
      <span class="tb-sub">합산 ${t.total}점 · ${party ? '' : `${t.games}경기 · `}${t.count}명</span>`}
    </div>`).join('');
  const head = finished && lead ? `<div class="tb-win">🏆 <b>${esc(lead)}</b> 우승!</div>`
    : finished ? '<div class="tb-win">🤝 공동 1위!</div>' : '';
  // 라운드별 세트 기록: 1R 3반 · 2R 무 · 3R ⭐4반(2세트) · 4R 진행 중
  const chip = (x, liveChip) => {
    const who = x.win.length ? x.win.map(esc).join('·') : x.lead && x.lead.length ? x.lead.map(esc).join('·') : liveChip ? '' : '무';
    const c = (x.win || x.lead || [])[0];
    return `<span class="tb-rd ${x.gold ? 'gold' : ''} ${liveChip ? 'live' : ''} ${c ? 'won' : ''}" ${c ? `style="--tc:${colorOf(c)}"` : ''}>${x.r}R ${x.gold ? '⭐' : ''}${liveChip ? (who ? `${who} 앞서는 중` : '진행 중') : who}${!liveChip && x.gold && x.win.length ? ' <small>+2</small>' : ''}</span>`;
  };
  const roundsLine = sets && ((teams.log && teams.log.length) || teams.live)
    ? `<div class="tb-rounds"><small>라운드별 세트</small>${(teams.log || []).map((x) => chip(x)).join('')}${teams.live ? chip({ ...teams.live, win: [] }, true) : ''}</div>` : '';
  const rule = sets ? '라운드마다 이긴 반이 세트 1점 (⭐골든 라운드 2점) · 세트가 같으면 경기당 평균' : `${party ? '1인당' : '경기당'} 평균 점수로 순위를 정해요`;
  return `<div class="team-board-in"><div class="tb-title">${title} <small>· ${rule}</small></div>${head}${rows}${roundsLine}</div>`;
}

/** 한글 입력(조합 중) Enter가 브라우저마다 달라서 keydown + keyup 둘 다 확인 */
function bindEnter(input, fn) {
  let composing = false;
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.isComposing || e.keyCode === 229) { composing = true; return; }
    e.preventDefault();
    composing = false;
    fn(input.value);
  });
  input.addEventListener('keyup', (e) => {
    if (e.key !== 'Enter' || !composing || e.isComposing) return;
    composing = false;
    fn(input.value);
  });
}

/* ---------------- 🏅 반 대항 올림픽 ----------------
   반 대항전에서 여러 종목을 차례로 해요. 같은 방·같은 학생 그대로, 종목이 끝날 때마다 반 순위로 메달을 줘요.
   settings.oly(1 켜짐) · settings.olyGames('typing,order,bell' 순서)
   meta/oly { idx: 지금 몇 번째 종목(0부터), res: { 순번: { g: 종목, t: [반 이름…], r: [등수…] } } } */
const OLY_MAX = 12;
function olyParse(v) {
  const out = [];
  for (const g of String(v || '').split(',')) if (GAMES[g] && !out.includes(g)) out.push(g);
  return out.slice(0, OLY_MAX);
}
const olyList = (settings) => olyParse(settings && settings.olyGames);
/** 몇 종목을 하나요? 🎲 랜덤이면 후보 중 olyN개 (0이면 후보 전부) */
function olyCount(settings) {
  const n = olyList(settings).length, k = Number(settings && settings.olyN) || 0;
  return settings && settings.olyRnd && k >= 2 ? Math.min(k, n) : n;
}
/** 실제로 할 종목들 (순서대로). 🎲 랜덤이면 아직 안 뽑힌 자리는 후보 순서일 뿐이에요 */
const olyEvents = (settings) => olyList(settings).slice(0, olyCount(settings));
/** 올림픽(여러 종목)인가요? 반 대항전이면 반끼리, 아니면 개인끼리 메달을 모아요 */
function isOly(settings) { return !!(settings && settings.oly && olyCount(settings) >= 2); }
const isTeamOly = (settings) => isOly(settings) && !!settings.teamMode;
const olyName = (settings) => (isTeamOly(settings) ? '반 대항 올림픽' : '별별 올림픽');
const OLY_MEDAL = ['🥇', '🥈', '🥉'];
/** 종목 결과 하나 → { 반: 등수 } */
function olyRanks(res) {
  const t = Object.values((res && res.t) || {}), r = Object.values((res && res.r) || {});
  const out = {};
  t.forEach((name, i) => { if (name && Number(r[i]) >= 1) out[name] = Number(r[i]); });
  return out;
}
/** 단체 종목(낙서 탐정·브레인벨)은 라운드 세트가 없어서, 1등 반이 이만큼 세트를 가져가요 */
const OLY_PARTY_SETS = 2;
/** 반 대항 결과의 세트: { 반: 세트 } */
function olySets(res) {
  const t = Object.values((res && res.t) || {}), v = Object.values((res && res.s) || {});
  const out = {};
  t.forEach((name, i) => { if (name) out[name] = Number(v[i]) || 0; });
  return out;
}
/** 개인전 결과의 이름: { id: 이름 } */
function olyNames(res) {
  const t = Object.values((res && res.t) || {}), n = Object.values((res && res.n) || {});
  const out = {};
  t.forEach((id, i) => { if (id) out[id] = n[i] || id; });
  return out;
}
/** 메달표: 금 → 은 → 동 → 종목 점수(1등 = 반 수만큼, 꼴등 = 1점) 순
    [{ name, idx, g, s, b, pts, rank, per: { 순번: 등수 } }] */
function olyMedals(settings, oly) {
  const res = (oly && oly.res) || {};
  let list;
  if (settings.teamMode) list = (settings.teams || []).map((name, idx) => ({ name, key: name, idx, g: 0, s: 0, b: 0, pts: 0, per: {} }));
  else {   // 개인전: 결과에 나온 학생 모두 (이름은 가장 최근 것)
    const names = {};
    Object.values(res).forEach((x) => Object.assign(names, olyNames(x)));
    list = Object.entries(names).map(([id, name], idx) => ({ name, key: id, idx, g: 0, s: 0, b: 0, pts: 0, per: {} }));
  }
  for (const T of list) { T.sets = 0; T.ps = {}; }
  for (const [i, x] of Object.entries(res)) {
    if (!x) continue;
    const rk = olyRanks(x), n = Object.keys(rk).length, st = olySets(x);
    for (const T of list) {
      const r = rk[T.key];
      if (!r) continue;
      T.per[i] = r;
      if (r === 1) T.g += 1; else if (r === 2) T.s += 1; else if (r === 3 && n >= 3) T.b += 1;
      T.pts += Math.max(1, n - r + 1);
      T.ps[i] = st[T.key] || 0;
      T.sets += st[T.key] || 0;
    }
  }
  // 반 대항: 모든 종목의 세트를 더해서 (같으면 종목 점수) · 개인전: 금 → 은 → 동 → 종목 점수
  if (settings.teamMode) list.sort((a, b) => b.sets - a.sets || b.pts - a.pts || a.idx - b.idx);
  else list.sort((a, b) => b.g - a.g || b.s - a.s || b.b - a.b || b.pts - a.pts || a.idx - b.idx);
  const same = settings.teamMode ? (a, b) => a.sets === b.sets && a.pts === b.pts : (a, b) => a.g === b.g && a.s === b.s && a.b === b.b && a.pts === b.pts;
  list.forEach((T, i) => { T.rank = i > 0 && same(list[i - 1], T) ? list[i - 1].rank : i + 1; });
  return list;
}
/** 🎲 랜덤 순서: idx번째 종목을 남은 종목 중에서 뽑아 그 자리로 옮겨요 → { g, games(새 순서 문자열), pool(뽑을 수 있던 종목) } */
function olyPick(settings, idx) {
  const list = olyList(settings), rest = list.slice(idx);
  const g = rest[Math.floor(Math.random() * rest.length)];   // 남은 후보(아직 안 한 종목) 중에서
  return { g, games: list.slice(0, idx).concat([g], rest.filter((x) => x !== g)).join(','), pool: rest };
}

/* ---------------- 🎲 종목 룰렛 ----------------
   meta/spin { g: 뽑힌 종목, p: 후보 종목 'a,b,c', at: 뽑은 시각(서버), t: 제목 }
   선생님·학생 화면 모두 15초 안에 받은 새 룰렛이면 한 번만 보여 줘요. */
function maybeGameSpin(spin) {
  if (!spin || !spin.at || !GAMES[spin.g] || serverNow() - spin.at > 15000) return;
  const key = String(spin.at);
  try { if (sessionStorage.getItem('byeol.spin') === key) return; sessionStorage.setItem('byeol.spin', key); } catch (e) { return; }
  gameSpinShow(spin.g, String(spin.p || '').split(',').filter((g) => GAMES[g]), spin.t);
}
function gameSpinShow(g, pool, title) {
  pool = pool && pool.length >= 2 ? pool.slice() : Object.keys(GAMES);
  if (!pool.includes(g)) pool.push(g);
  document.querySelectorAll('.spin-ov').forEach((x) => x.remove());
  const ov = document.createElement('div');
  ov.className = 'spin-ov';
  ov.innerHTML = `<div class="spin-box"><div class="spin-title">${esc(title || '🎲 다음 종목은…?')}</div>
    <div class="spin-reel"><div class="spin-item"></div></div><div class="spin-sub">두구두구…</div></div>`;
  document.body.appendChild(ov);
  const item = ov.querySelector('.spin-item');
  const steps = 20 + Math.floor(Math.random() * 6);
  let i = 0, k = Math.floor(Math.random() * pool.length), prev = null;
  const tick = () => {
    i += 1;
    let cur = i >= steps ? g : pool[(k + i) % pool.length];
    if (i === steps - 1 && cur === g && pool.length > 1) cur = pool[(k + i + 1) % pool.length] === g ? pool[(k + i + 2) % pool.length] : pool[(k + i + 1) % pool.length];
    if (cur === prev && i < steps && pool.length > 1) { k += 1; cur = pool[(k + i) % pool.length]; }
    prev = cur;
    item.innerHTML = `<span class="si-ic">${gIco(cur)}</span><span class="si-nm">${esc(GAMES[cur])}</span>`;
    item.classList.remove('bump'); void item.offsetWidth; item.classList.add('bump');
    if (typeof sfx === 'function') sfx(i >= steps ? 'fanfare' : 'click', true);
    if (i >= steps) {
      ov.classList.add('done');
      ov.querySelector('.spin-sub').textContent = '이 종목으로 해요! 🎉';
      if (typeof confetti === 'function') confetti(90);
      const close = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 450); };
      ov.onclick = close;
      setTimeout(close, 2800);
      return;
    }
    const t = i / steps;
    setTimeout(tick, 55 + 420 * t * t * t);
  };
  tick();
}

/** 끝난 종목 수 */
const olyDone = (oly) => Object.values((oly && oly.res) || {}).filter(Boolean).length;
const olyIdx = (oly) => Math.max(0, Number(oly && oly.idx) || 0);
/** 종목 순서 띠: ✅ 끝난 종목 · ▶ 지금 종목 · 다음 종목 */
function olyStripHtml(settings, oly) {
  const games = olyEvents(settings), idx = olyIdx(oly), res = (oly && oly.res) || {};
  return `<div class="oly-strip">${games.map((g, i) => {
    if (settings.olyRnd && !res[i] && i > idx) return `<span class="oly-ev rnd"><small>${i + 1}</small> 🎲 ?</span>`;   // 아직 안 뽑힌 종목
    const st = res[i] ? 'done' : i === idx ? 'now' : '';
    const nm = olyNames(res[i]);
    let tag = '';
    if (res[i] && settings.teamMode) {
      const st2 = olySets(res[i]);
      tag = ` <em>${(settings.teams || []).map((t, k) => `<b class="oly-sn" style="--tc:${TEAM_COLORS[k % TEAM_COLORS.length]}" title="${esc(t)}">${st2[t] || 0}</b>`).join(' : ')} 세트</em>`;
    } else if (res[i]) {
      const win = Object.entries(olyRanks(res[i])).filter(([, r]) => r === 1).map(([t]) => nm[t] || t);
      if (win.length) tag = ` <em>🥇 ${esc(win.join('·'))}</em>`;
    }
    return `<span class="oly-ev ${st}"><small>${i + 1}</small> ${gIco(g)} ${esc(GAMES[g])}${tag}</span>`;
  }).join('<span class="oly-arrow">›</span>')}</div>`;
}
/** 대기실 안내 띠 */
function olyBannerHtml(settings, oly) {
  if (!isOly(settings)) return '';
  const games = olyEvents(settings), idx = olyIdx(oly);
  const g = settings.game;
  return `<div class="oly-banner"><div class="oly-title">🏅 ${olyName(settings)} <b>${Math.min(idx + 1, games.length)} / ${games.length}번째 종목</b> · ${gIco(g)} ${esc(GAMES[g])}</div>
    ${olyStripHtml(settings, oly)}${olyDone(oly) ? olyTableHtml(settings, oly, { compact: true }) : ''}</div>`;
}
/** 메달표 */
function olyTableHtml(settings, oly, { compact = false, myTeam = null, title = '' } = {}) {
  const tm = !!settings.teamMode;
  let list = olyMedals(settings, oly);
  if (tm) {   // 🏐 반 대항: 종목마다 딴 세트 → 세트 합계
    const games = olyEvents(settings), res = (oly && oly.res) || {};
    const hide = (i) => settings.olyRnd && !res[i] && i > olyIdx(oly);
    const head = games.map((g, i) => (hide(i) ? '<th class="oly-g" title="아직 안 뽑혔어요">🎲</th>' : `<th class="oly-g" title="${esc(GAMES[g])}">${gIco(g)}</th>`)).join('');
    const rows = list.map((T) => `<tr class="${T.key === myTeam ? 'me' : ''} ${T.rank === 1 && olyDone(oly) ? 'lead' : ''}">
        <td class="rk">${medal(T.rank)}</td><td class="nm">${teamTag(T.name, T.idx)}</td>
        ${compact ? '' : games.map((g, i) => `<td class="oly-g">${res[i] ? `<b>${T.ps[i] || 0}</b>` : '<span class="muted">·</span>'}</td>`).join('')}
        <td class="pt oly-sum"><b>${T.sets}</b> 세트</td></tr>`).join('');
    return `<div class="oly-table-wrap ${compact ? 'compact' : ''}">${title ? `<div class="oly-th">${title}</div>` : ''}
      <table class="oly-table"><thead><tr><th>순위</th><th>반</th>${compact ? '' : head}<th title="모든 종목에서 딴 세트를 더해요">세트 합계</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }
  const games = olyEvents(settings), res = (oly && oly.res) || {};
  const nT = tm ? settings.teams.length : Math.max(3, list.length);
  const bronze = nT >= 3;
  const hide = (i) => settings.olyRnd && !res[i] && i > olyIdx(oly);
  // 개인전은 학생이 많으니 위쪽만 (내 줄은 꼭 보여요)
  const cut = tm ? list.length : compact ? 5 : 12;
  const shown = list.filter((T, i) => i < cut || T.key === myTeam);
  const head = games.map((g, i) => (hide(i) ? '<th class="oly-g" title="아직 안 뽑혔어요">🎲</th>' : `<th class="oly-g" title="${esc(GAMES[g])}">${gIco(g)}</th>`)).join('');
  const rows = shown.map((T) => `<tr class="${T.key === myTeam ? 'me' : ''} ${T.rank === 1 && olyDone(oly) ? 'lead' : ''}">
      <td class="rk">${medal(T.rank)}</td><td class="nm">${tm ? teamTag(T.name, T.idx) : esc(T.name)}</td>
      <td class="md">🥇 <b>${T.g}</b></td><td class="md">🥈 <b>${T.s}</b></td>${bronze ? `<td class="md">🥉 <b>${T.b}</b></td>` : ''}
      ${compact ? '' : games.map((g, i) => `<td class="oly-g">${res[i] ? (T.per[i] ? (OLY_MEDAL[T.per[i] - 1] && (T.per[i] < 3 || bronze) ? OLY_MEDAL[T.per[i] - 1] : `${T.per[i]}위`) : '-') : '<span class="muted">·</span>'}</td>`).join('')}
      <td class="pt">${T.pts}점</td></tr>`).join('');
  const more = list.length - shown.length;
  return `<div class="oly-table-wrap ${compact ? 'compact' : ''}">${title ? `<div class="oly-th">${title}</div>` : ''}
    <table class="oly-table"><thead><tr><th>순위</th><th>${tm ? '반' : '이름'}</th><th>금</th><th>은</th>${bronze ? '<th>동</th>' : ''}${compact ? '' : head}<th title="종목마다 1등 = ${tm ? '반' : '참가자'} 수만큼, 꼴등 = 1점">종목 점수</th></tr></thead>
    <tbody>${rows}</tbody></table>${more > 0 && list.length ? `<div class="muted small center">… 그 밖에 ${more}명</div>` : ''}</div>`;
}
/** 올림픽 종합 우승 반 (공동이면 여러 반) */
function olyChampions(settings, oly) { return olyMedals(settings, oly).filter((T) => T.rank === 1).map((T) => T.name); }
/** 🏐 반 대항 올림픽에서 한 종목이 끝났을 때 머리말: 우승 대신 '이번 종목에서 딴 세트' */
function olyEventHeadHtml(settings, oly, myTeam = null) {
  const idx = olyIdx(oly), res = (oly && oly.res) || {};
  const i = res[idx] ? idx : idx - 1;
  const x = res[i];
  const g = (x && x.g) || settings.game;
  const st = olySets(x);
  const line = (settings.teams || []).map((t, k) => `<span class="oly-ev-set ${t === myTeam ? 'me' : ''}">${teamTag(t, k)} <b>+${st[t] || 0}</b>세트</span>`).join('');
  return `<h1 class="team-win-h">${gIco(g)} ${esc(GAMES[g] || '')} 끝!</h1>
    <div class="oly-ev-sets">${x ? line : '<span class="muted">세트 계산 중…</span>'}</div>
    <p class="muted small">한 종목 승패가 아니라, 모든 종목 세트를 더해서 우승 반을 정해요</p>`;
}
/** 다 끝났나요? */
function olyFinished(settings, oly) { const res = (oly && oly.res) || {}; return isOly(settings) && olyEvents(settings).every((_, i) => res[i]); }
/** 종목 결과 화면의 올림픽 판: 이번 종목 메달 · 종목 순서 · 메달표 (다 끝나면 종합 우승) */
function olyPanelHtml(settings, oly, { myTeam = null } = {}) {
  if (!isOly(settings)) return '';
  const tm = !!settings.teamMode;
  const games = olyEvents(settings), idx = Math.min(olyIdx(oly), games.length - 1), res = (oly && oly.res) || {};
  const all = olyFinished(settings, oly);
  const nT = tm ? settings.teams.length : 3;
  const medal = (r) => (r === 1 || r === 2 || (r === 3 && nT >= 3) ? OLY_MEDAL[r - 1] : `${r}위`);
  const cur = res[idx] ? olyRanks(res[idx]) : null;
  const curNames = olyNames(res[idx]);
  const g = (res[idx] && res[idx].g) || games[idx];
  const curSets = olySets(res[idx]);
  const curLine = cur && tm ? (settings.teams || []).map((t, i) => `<span class="oly-cm">${teamTag(t, i)} <b>${curSets[t] || 0}</b>세트</span>`).join('')
    : cur ? Object.entries(cur).filter(([, r]) => tm || r <= 3).sort((a, b) => a[1] - b[1]).map(([t, r]) => `<span class="oly-cm">${medal(r)} ${esc(tm ? t : curNames[t] || t)}</span>`).join('') : '<span class="muted">메달 계산 중…</span>';
  let head;
  if (all) {
    const list = olyMedals(settings, oly), champs = list.filter((T) => T.rank === 1);
    const mine = myTeam && list.find((T) => T.key === myTeam);
    const iWon = mine && mine.rank === 1;
    const tie = tm && list.length > 1 && list[0].sets === list[1].sets;
    const sumLine = tm ? ` <span class="oly-final-sets">${list.map((T) => `${esc(T.name)} ${T.sets}`).join(' : ')} 세트${tie ? (champs.length > 1 ? ' · 세트도 종목 점수도 같아 공동 우승!' : ' · 세트가 같아서 종목 순위 점수로 정했어요') : ''}</span>` : '';
    head = `<div class="oly-champ">🏆 ${tm ? '올림픽 종합 우승' : '별별 올림픽 종합 1등'} <b>${champs.map((T) => esc(T.name)).join(' · ')}</b>!${sumLine}</div>
      ${mine ? `<div class="oly-mine">${iWon ? (tm ? '🎉 <b>우리 반이 종합 우승!</b> 모두 정말 잘했어요!' : '🎉 <b>내가 종합 1등!</b> 정말 대단해요!') : tm ? `우리 반(${esc(myTeam)})은 세트 합계 <b>${mine.sets}세트</b>로 <b>${mine.rank}위</b> · 모두 수고했어요!` : `나는 종합 <b>${mine.rank}위</b> · 금 ${mine.g} · 은 ${mine.s}${nT >= 3 ? ` · 동 ${mine.b}` : ''} · 모두 수고했어요!`}</div>` : ''}`;
  } else head = `<div class="oly-ph">🏅 ${olyName(settings)} <b>${idx + 1} / ${games.length}번째 종목</b> ${gIco(g)} ${esc(GAMES[g])} <span class="oly-cur">${curLine}</span></div>`;
  return `<div class="oly-panel ${all ? 'final' : ''}">${head}${olyStripHtml(settings, oly)}
    ${olyTableHtml(settings, oly, { myTeam, title: tm ? (all ? '🏐 최종 세트 합계' : '🏐 지금까지 세트 합계') : (all ? '🏅 최종 메달표' : '🏅 지금까지 메달표') })}
    ${tm && !all ? `<div class="oly-next-note muted small">종목마다 이긴 라운드의 세트(⭐골든 라운드 2세트)를 모두 더해서 우승 반을 정해요 · 낙서 탐정·브레인벨은 1등 반이 ${OLY_PARTY_SETS}세트</div>` : ''}
    ${all ? '' : `<div class="oly-next-note muted small">${idx + 1 < games.length && settings.olyRnd ? `다음 종목은 🎲 <b>룰렛으로 뽑아요!</b> (남은 후보 ${olyList(settings).length - idx - 1}종목 중 하나)` : idx + 1 < games.length ? `다음 종목: ${gIco(games[idx + 1])} <b>${esc(GAMES[games[idx + 1]])}</b> · 선생님이 시작하면 ${tm ? '같은 반' : '같은 친구들'} 그대로 이어서 해요` : '마지막 종목이에요!'}</div>`}
  </div>`;
}

/** 두 선수 점수판 (새 종목 공용). sa/sb: 점수, unit: 단위, subA/subB: 아래 작은 글씨 */
function duelPanelsHtml(v, meId, { sa, sb, unit = '점', subA = '', subB = '', turnId = null } = {}) {
  let left = { p: v.black, s: sa, sub: subA }, right = { p: v.white, s: sb, sub: subB };
  if (meId && v.white.id === meId) [left, right] = [right, left];
  const lead = left.s === right.s ? null : (left.s > right.s ? left.p.id : right.p.id);
  const one = ({ p, s, sub }) => `<div class="tg-pl ${p.id === meId ? 'me' : ''} ${v.status === 'done' && v.winner === p.id ? 'won' : ''} ${lead === p.id ? 'lead' : ''} ${turnId === p.id ? 'turn' : ''}">
      <div class="tg-name">${turnId === p.id ? '👉 ' : ''}${esc(p.name)}${p.id === meId ? ' <small>(나)</small>' : ''}${p.connected ? '' : ' <small class="off">끊김</small>'}${v.status === 'done' && v.winner === p.id ? ' 👑' : ''}</div>
      <div class="tg-score">${s}<small>${unit}</small></div>
      ${sub ? `<div class="tg-sub">${sub}</div>` : ''}
    </div>`;
  return `<div class="tg-panels">${one(left)}<div class="tg-vs">VS</div>${one(right)}</div>`;
}

/** 종목별 두 선수 점수판 */
function gamePanelsHtml(v, meId) {
  switch (v.game) {
    case 'typing': return typingPanelsHtml(v, meId);
    case 'memory': return memoryPanelsHtml(v, meId);
    case 'chosung': case 'flag': return quizPanelsHtml(v, meId);
    case 'order': return orderPanelsHtml(v, meId);
    case 'ten': return tenPanelsHtml(v, meId);
    default: return '';
  }
}
/** 경기 진행 상황 한 줄 (선생님 카드·관전용) */
function gameStatusHtml(v) {
  if (v.status !== 'playing') return '<span class="done-tag">종료</span>';
  const now = serverNow();
  if (v.startAt && now < v.startAt) return '⏳ 곧 시작';
  const t = (d) => `<span class="timer" data-deadline="${d}" data-format="sec"></span>`;
  switch (v.game) {
    case 'typing': return `☔ 남은 ${t(v.endAt)}`;
    case 'order': return `🔢 남은 ${t(v.endAt)}`;
    case 'ten': return `💧 남은 ${t(v.endAt)}`;
    case 'chosung': case 'flag': {
      const st = quizNow(v, now);
      return st.phase === 'end' ? '판정 중' : `${gIco(v.game)} ${Math.min(st.idx + 1, v.tl.list.length)}/${v.tl.list.length}번 문제`;
    }
    case 'memory': {
      if (v.pendingDone) return '판정 중';
      const who = v.turnId === v.black.id ? v.black.name : v.white.name;
      return `🃏 ${esc(who)} 차례 ${v.turnDeadline ? t(v.turnDeadline) : ''}`;
    }
    default: return '';
  }
}
/** 경기 화면 데이터의 공통 부분 */
function baseView(id, m, players, presence) {
  const nm = (uid, fb) => (players && players[uid] ? players[uid].name : fb);
  return {
    id, no: m.no, round: m.round, game: m.game || 'omok', isFinal: !!m.isFinal, stage: m.stage || null,
    black: { id: m.black, name: nm(m.black, m.blackName), connected: !!(presence && presence[m.black]) },
    white: { id: m.white, name: nm(m.white, m.whiteName), connected: !!(presence && presence[m.white]) },
    status: m.status, winner: m.winner || null, reason: m.reason || '',
    duration: m.duration ?? null, points: m.points || null, bonus: m.bonus || 0,
    startAt: m.startAt || m.startedAt, seed: m.seed,
  };
}

/** 종목에 맞게 경기 화면 데이터 만들기 (data: 그 종목의 진행 기록) */
function buildGameView(id, m, data, players, presence, settings) {
  switch (m.game) {
    case 'typing': return buildTypingView(id, m, data, players, presence, settings);
    case 'memory': return buildMemoryView(id, m, data, players, presence, settings);
    case 'chosung': case 'flag': return buildQuizView(id, m, data, players, presence, settings);
    case 'order': return buildOrderView(id, m, data, players, presence, settings);
    case 'ten': return buildTenView(id, m, data, players, presence, settings);
    default: return buildMatchView(id, m, data, players, presence, settings);
  }
}

const pad3 = (n) => String(n).padStart(3, '0');

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
function checkWin(board, idx, color) {
  const r = Math.floor(idx / SIZE), c = idx % SIZE;
  for (const [dr, dc] of DIRS) {
    const line = [idx];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr * SIZE + cc] === color) {
        line.push(rr * SIZE + cc);
        rr += dr * s; cc += dc * s;
      }
    }
    if (line.length >= 5) return line.sort((a, b) => a - b);
  }
  return null;
}

/** 저장된 수(moves)를 순서대로 다시 두어 판 상태를 계산 */
function replayMoves(movesObj) {
  const keys = Object.keys(movesObj || {}).sort();
  const board = new Array(CELLS).fill(0);
  const list = [];
  let badKey = null, winLine = null, winColor = 0;
  for (let k = 0; k < keys.length; k++) {
    const key = keys[k], mv = movesObj[key];
    const i = mv && mv.i;
    if (key !== pad3(k) || !Number.isInteger(i) || i < 0 || i >= CELLS || board[i] || winLine) { badKey = key; break; }
    const color = k % 2 === 0 ? 1 : 2;
    board[i] = color;
    list.push({ key, i, t: mv.t || 0, color });
    const line = checkWin(board, i, color);
    if (line) { winLine = line; winColor = color; }
  }
  return { board, list, badKey, winLine, winColor };
}

function normalizeStats(s) {
  s = s || {};
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x != null) : v && typeof v === 'object' ? Object.values(v) : []);
  return {
    score: s.score || 0, wins: s.wins || 0, draws: s.draws || 0, losses: s.losses || 0, byes: s.byes || 0,
    bonus: s.bonus || 0,
    rests: s.rests || 0, drew: s.drew || 0,
    blackCount: s.blackCount || 0,
    winTimes: arr(s.winTimes),
    opponents: s.opponents && typeof s.opponents === 'object' ? { ...s.opponents } : {},
    results: arr(s.results),
  };
}

function avgOf(list) { return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null; }

/** 순위: 총점 → 승수 → 평균 승리시간(짧을수록) */
function computeStandings(players, stats, presence, prevRanks, settings) {
  const tm = isTeamMode(settings);
  // 반 대항전(1:1 게임): 인원이 많은 반은 쉬는 판이 생기므로 개인 순위도 '경기당 평균 점수'로 매겨요.
  const usePg = tm && !isParty(settings && settings.game);
  const list = Object.entries(players || {}).map(([id, p]) => {
    const s = normalizeStats(stats && stats[id]);
    const team = tm ? teamOfPlayer(p, settings) : null;
    const games = s.results.filter((r) => r.type === 'W' || r.type === 'L' || r.type === 'D').length;
    return {
      id, name: p.name, connected: !!(presence && presence[id]), look: p.av && p.av.c ? p.av : null,
      team, teamIdx: team ? settings.teams.indexOf(team) : -1,
      score: s.score, wins: s.wins, draws: s.draws, losses: s.losses, byes: s.byes, bonus: s.bonus,
      avgWinTime: avgOf(s.winTimes), results: s.results, drew: s.drew,
      games, pg: usePg ? (games ? Math.round(s.score / games * 10) / 10 : 0) : null,
    };
  });
  const key = (s) => `${s.pg}|${s.score}|${s.bonus}|${s.wins}|${s.avgWinTime == null ? 1e9 : s.avgWinTime}`;
  // 점수 → ⚡보너스(점수에 안 더함, 동점일 때만) → 승수 → 평균 승리시간
  list.sort((a, b) => (usePg ? b.pg - a.pg : 0) || b.score - a.score || b.bonus - a.bonus || b.wins - a.wins ||
    (a.avgWinTime ?? 1e9) - (b.avgWinTime ?? 1e9) || String(a.name).localeCompare(String(b.name), 'ko'));
  let rank = 0;
  list.forEach((s, i) => {
    if (i === 0 || key(list[i - 1]) !== key(s)) rank = i + 1;
    s.rank = rank;
    s.prevRank = prevRanks && prevRanks[s.id] != null ? prevRanks[s.id] : null;
  });
  return list;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 랜덤 매칭 + 같은 상대 반복 최소화 + 부전승 공평 배분 + 흑 횟수 균형
 *  teamOf(id)가 있으면 반 대항: 서로 다른 반끼리만 매칭하고, 짝이 없는 학생은 쉼(rests) */
function makePairings(uids, statsMap, teamOf = null) {
  const st = (id) => statsMap[id];
  let pool = shuffle([...uids]);
  let bye = null;
  const rests = [];
  if (teamOf) {
    // 가장 많은 반에서 (쉰 횟수가 적은 학생부터) 빼서, 다른 반끼리 모두 짝지을 수 있게
    const pickRest = (cands) => {
      const min = Math.min(...cands.map((id) => st(id).rests || 0));
      const c = cands.filter((id) => (st(id).rests || 0) === min);
      return c[Math.floor(Math.random() * c.length)];
    };
    for (;;) {
      const groups = {};
      for (const id of pool) (groups[teamOf(id)] = groups[teamOf(id)] || []).push(id);
      const sizes = Object.values(groups).sort((x, y) => y.length - x.length);
      const big = sizes[0] ? sizes[0].length : 0;
      if (pool.length && big * 2 <= pool.length && pool.length % 2 === 0) break;
      if (!pool.length) break;
      // 짝수 맞추기만 남았으면 가장 큰 반(여럿이면 쉰 횟수가 적은 학생 있는 반)에서
      const bigs = sizes.filter((g) => g.length === big);
      const id = pickRest(bigs.flat());
      rests.push(id);
      pool.splice(pool.indexOf(id), 1);
    }
  } else if (pool.length % 2 === 1) {
    const minBye = Math.min(...pool.map((id) => st(id).byes));
    const cands = pool.filter((id) => st(id).byes === minBye);
    bye = cands[Math.floor(Math.random() * cands.length)];
    pool.splice(pool.indexOf(bye), 1);
  }
  const SAME = 1e6;   // 같은 반끼리 짝 = 사실상 금지
  const cost = (arr) => {
    let c = 0;
    for (let i = 0; i < arr.length; i += 2) {
      const n = st(arr[i]).opponents[arr[i + 1]] || 0; c += n * n;
      if (teamOf && teamOf(arr[i]) === teamOf(arr[i + 1])) c += SAME;
    }
    return c;
  };
  // 반 대항: 반별로 모아 세운 뒤 i번째와 i+n/2번째를 짝지으면 항상 다른 반끼리 (가장 큰 반 ≤ 절반)
  const arrange = () => {
    if (!teamOf) return shuffle([...pool]);
    const groups = {};
    for (const id of shuffle([...pool])) (groups[teamOf(id)] = groups[teamOf(id)] || []).push(id);
    const line = shuffle(Object.values(groups)).sort((x, y) => y.length - x.length).flat();
    const h = line.length / 2, out = [];
    for (let i = 0; i < h; i++) out.push(line[i], line[i + h]);
    return out;
  };
  let best = arrange(), bestCost = cost(best);
  for (let t = 0; t < 200 && bestCost > 0; t++) {
    const arr = arrange(); const c = cost(arr);
    if (c < bestCost) { best = arr; bestCost = c; }
  }
  for (let t = 0; t < 2000 && bestCost > 0 && best.length >= 4; t++) {
    const i = Math.floor(Math.random() * best.length), j = Math.floor(Math.random() * best.length);
    if (Math.floor(i / 2) === Math.floor(j / 2)) continue;
    [best[i], best[j]] = [best[j], best[i]];
    const c = cost(best);
    if (c <= bestCost) bestCost = c; else [best[i], best[j]] = [best[j], best[i]];
  }
  const pairs = [];
  for (let i = 0; i < best.length; i += 2) {
    let a = best[i], b = best[i + 1];
    if (st(a).blackCount > st(b).blackCount || (st(a).blackCount === st(b).blackCount && Math.random() < 0.5)) [a, b] = [b, a];
    pairs.push([a, b]);
  }
  return { pairs, bye, rests };
}

/** DB의 경기 정보 + 수 목록 → 화면 표시용 경기 상태 */
function buildMatchView(id, m, movesObj, players, presence, settings) {
  const rp = replayMoves(movesObj);
  const last = rp.list[rp.list.length - 1];
  const mt = settings ? settings.moveTime : 0;
  const playing = m.status === 'playing' && !rp.winLine;
  const nm = (uid, fallback) => (players && players[uid] ? players[uid].name : fallback);
  return {
    id, no: m.no, round: m.round, game: 'omok', isFinal: !!m.isFinal, stage: m.stage || null,
    black: { id: m.black, name: nm(m.black, m.blackName), connected: !!(presence && presence[m.black]) },
    white: { id: m.white, name: nm(m.white, m.whiteName), connected: !!(presence && presence[m.white]) },
    board: rp.board.join(''),
    turn: rp.list.length % 2 === 0 ? 1 : 2,
    moveCount: rp.list.length,
    lastMove: last ? last.i : null,
    lastMoveAt: last ? last.t : m.startedAt,
    status: m.status,
    pendingWin: m.status === 'playing' && !!rp.winLine,
    winner: m.winner || null,
    reason: m.reason || '',
    winLine: m.winLine || rp.winLine,
    duration: m.duration ?? null,
    points: m.points || null,
    bonus: m.bonus || 0,
    turnDeadline: playing && mt > 0 ? (last ? last.t : m.startedAt) + mt * 1000 : null,
    replay: rp,
  };
}

/* 축하 색종이 🎉 */
function confetti(count = 70) {
  const colors = ['#ff5c8a', '#3d5afe', '#b6f23a', '#ffc93c', '#3dd8ff', '#1b1b3a'];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
    c.style.animationDelay = Math.random() * 0.5 + 's';
    c.style.transform = `rotate(${Math.random() * 360}deg)`;
    if (Math.random() < 0.3) c.style.borderRadius = '50%';
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4200);
  }
}
const celebrated = new Set();
function celebrateOnce(key, count) { if (celebrated.has(key)) return; celebrated.add(key); confetti(count); }
