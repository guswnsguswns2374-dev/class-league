/* ===========================================================
   넘버러쉬 🔢 (1부터 순서대로 누르기) (집중력 훈련)
   - 두 선수에게 같은 숫자판(seed)이 나와요
   - 1부터 순서대로 빨리 누르기! 틀리면 잠깐 멈춰요
   - 정해진 판 수를 먼저 다 끝낸 사람 승리 / 시간이 끝나면 많이 찾은 사람 승리
   기록: typing/{경기}/{uid} = { score: 찾은 개수(모든 판 합), hp: 5(안 씀), miss: 틀린 수, done: 다 끝낸 서버 시각 }
   (타자 대결과 같은 자리·같은 규칙을 써서 Firebase 규칙을 바꾸지 않아도 돼요)
   =========================================================== */
const ORDER_FREEZE_MS = 800;     // 틀리면 멈추는 시간

/** 판 하나의 숫자 배치 (같은 seed·판 번호 → 두 사람에게 같은 판) */
const orderCache = new Map();
function orderLayout(seed, size, board) {
  const k = `${seed}|${size}|${board}`;
  if (!orderCache.has(k)) {
    if (orderCache.size > 80) orderCache.clear();
    const rnd = mulberry32((seed ^ Math.imul(board + 1, 0x9E3779B1)) | 0);
    const a = Array.from({ length: size * size }, (_, i) => i + 1);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    orderCache.set(k, a);
  }
  return orderCache.get(k);
}

function orderState(raw, total) {
  const s = raw || {};
  const score = Math.max(0, Math.min(total, Math.floor(Number(s.score) || 0)));
  return { score, miss: Math.max(0, Math.floor(Number(s.miss) || 0)), done: score >= total && Number(s.done) > 0 ? Number(s.done) : 0 };
}

function buildOrderView(id, m, data, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const size = m.size || settings.orderSize || 5;
  const boards = m.boards || settings.orderBoards || 3;
  const N = size * size, total = N * boards;
  const a = orderState((data || {})[m.black], total), b = orderState((data || {})[m.white], total);
  // 사람이 누를 수 없을 만큼 빠른 완주 시각은 무시 (한 칸에 0.15초 미만)
  for (const x of [a, b]) if (x.done && x.done < (v.startAt || 0) + total * 150) x.done = 0;
  return {
    ...v, size, boards, N, total, a, b, sa: a.score, sb: b.score,
    endAt: v.startAt + (m.limit || settings.orderTime || 180) * 1000,
  };
}

/** 몇 번째 판, 다음 숫자 */
function orderPos(score, N) { return { board: Math.floor(score / N), next: (score % N) + 1 }; }

function orderPanelsHtml(v, meId) {
  const sub = (s) => {
    const p = orderPos(s.score, v.N);
    const where = s.done ? '🏁 완주!' : `${Math.min(p.board + 1, v.boards)}/${v.boards}판 · 다음 ${p.next}`;
    return `<span class="od-mini"><i style="width:${Math.round(s.score / v.total * 100)}%"></i></span><span>${where}</span>${s.miss ? `<span class="od-miss">실수 ${s.miss}</span>` : ''}`;
  };
  return duelPanelsHtml(v, meId, { sa: v.sa, sb: v.sb, unit: '개', subA: sub(v.a), subB: sub(v.b) });
}

/** 숫자판 화면. opts: { onReport(state) } · meId가 없으면 두 사람 판을 작게 나란히 (관전) */
class OrderPlay {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = ''; this.local = null; this.freezeUntil = 0; this.timer = null;
    el.innerHTML = '<div class="od-wrap"></div><div class="mem-countdown"></div>';
    this.wrap = el.querySelector('.od-wrap');
    this.cd = el.querySelector('.mem-countdown');
  }
  destroy() { clearTimeout(this.timer); clearTimeout(this.clearT); this.destroyed = true; this.el.innerHTML = ''; }

  update(v, meId) {
    if (this.destroyed) return;
    this.v = v; this.meId = meId;
    const mode = meId ? 'play' : 'watch';
    const key = `${v.id}|${mode}|${v.size}`;
    if (key !== this.key) {
      this.key = key;
      this.local = null;
      this.shownBoard = -1;
      this.wrap.className = `od-wrap od-${mode}`;
      if (meId) {
        this.wrap.innerHTML = `<div class="od-top"><span class="od-board-no"></span><span class="od-next">찾을 숫자 <b></b></span><span class="od-miss-cnt"></span></div>
          <div class="od-grid" style="--n:${v.size}"></div><div class="od-msg"></div>`;
        this.grid = this.wrap.querySelector('.od-grid');
        this.grid.style.maxWidth = `min(560px, calc(100vh - ${this.o.reserve || 300}px))`;
        // 누르는 순간 반응하도록 pointerdown (터치 기기에서 click 지연 없이)
        this.grid.addEventListener('pointerdown', (e) => {
          const b = e.target.closest('.od-cell');
          if (!b) return;
          e.preventDefault();
          this.press(Number(b.dataset.n), b);
        });
      } else {
        this.wrap.innerHTML = [v.black, v.white].map((p, i) => `<div class="od-side" data-side="${i}"><div class="od-side-name"></div><div class="od-grid sm" style="--n:${v.size}"></div></div>`).join('');
      }
    }
    if (meId) {
      // 처음 열었거나 새로고침했으면 저장된 진행 상황부터
      const mine = v.black.id === meId ? v.a : v.b;
      if (!this.local) this.local = { score: mine.score, miss: mine.miss, done: !!mine.done };
      else if (mine.score > this.local.score) { this.local.score = mine.score; this.local.done = !!mine.done || this.local.done; }
    }
    this.paint();
  }

  playing() {
    const v = this.v, now = serverNow();
    return v.status === 'playing' && now >= v.startAt && now < v.endAt;
  }

  press(n, btn) {
    const v = this.v, L = this.local;
    if (!this.meId || !L || L.done || !this.playing()) return;
    if (serverNow() < this.freezeUntil) return;
    const p = orderPos(L.score, v.N);
    const layout = orderLayout(v.seed, v.size, p.board);
    if (!layout.includes(n)) return;
    if (n < p.next) return;                       // 이미 찾은 숫자는 무시
    if (n !== p.next) {
      L.miss += 1;
      this.freezeUntil = serverNow() + ORDER_FREEZE_MS;
      btn.classList.remove('bad'); void btn.offsetWidth; btn.classList.add('bad');
      this.grid.classList.add('frozen');
      this.say(`앗! ${p.next}부터 찾아요 · 잠깐 멈춤`, 'bad');
      sfx('wrong');
      if (navigator.vibrate) navigator.vibrate(80);
      this.report();
      clearTimeout(this.clearT);
      this.clearT = setTimeout(() => { if (!this.destroyed) { this.grid.classList.remove('frozen'); this.paint(); } }, ORDER_FREEZE_MS);
      return;
    }
    L.score += 1;
    const finishedBoard = L.score % v.N === 0;
    if (L.score >= v.total) {
      L.done = true;
      sfx('fanfare');
      this.report(true);
    } else {
      sfx(finishedBoard ? 'match' : 'pop');
      if (finishedBoard) this.say(`✨ ${L.score / v.N}판 끝! 다음 판`, 'good');
      this.report();
    }
    this.paint();
  }

  report(done) {
    const L = this.local;
    if (!this.o.onReport) return;
    // done이면 받는 쪽에서 서버 시각을 붙여 저장해요
    this.o.onReport({ score: L.score, hp: TYPING_HP, miss: L.miss }, !!done);
  }

  say(msg, cls = '') {
    const el = this.wrap.querySelector('.od-msg');
    if (!el) return;
    el.textContent = msg; el.className = 'od-msg show ' + cls;
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => { el.className = 'od-msg'; }, 1300);
  }

  /** 판 하나 그리기 (판이 바뀔 때만 새로 만들고, 찾은 칸 표시만 바꿔요) */
  drawGrid(grid, board, found) {
    const v = this.v;
    if (grid.dataset.board !== String(board)) {
      grid.dataset.board = String(board);
      const layout = orderLayout(v.seed, v.size, Math.min(board, v.boards - 1));
      grid.innerHTML = layout.map((n) => `<button type="button" class="od-cell" data-n="${n}">${n}</button>`).join('');
      grid.classList.remove('flip'); void grid.offsetWidth; grid.classList.add('flip');
    }
    for (const b of grid.children) b.classList.toggle('got', Number(b.dataset.n) <= found);
  }

  paint() {
    const v = this.v, now = serverNow();
    if (this.meId) {
      const L = this.local;
      const p = orderPos(Math.min(L.score, v.total - 1), v.N);
      const allDone = L.score >= v.total;
      this.drawGrid(this.grid, p.board, allDone ? v.N : L.score - p.board * v.N);
      this.grid.classList.toggle('can', this.playing() && !allDone);
      this.grid.classList.toggle('done', allDone);
      this.grid.classList.toggle('hide', v.status === 'playing' && now < v.startAt);
      this.wrap.querySelector('.od-board-no').textContent = `${Math.min(p.board + 1, v.boards)} / ${v.boards}판`;
      this.wrap.querySelector('.od-next b').textContent = allDone ? '🏁' : p.next;
      this.wrap.querySelector('.od-miss-cnt').textContent = L.miss ? `실수 ${L.miss}` : '';
      if (allDone && !this.saidDone) { this.saidDone = true; this.say(v.status === 'done' ? '경기 끝!' : '🏁 다 찾았어요! 판정 중...', 'good'); }
    } else {
      [[v.black, v.a], [v.white, v.b]].forEach(([pl, s], i) => {
        const side = this.wrap.querySelector(`[data-side="${i}"]`);
        const p = orderPos(Math.min(s.score, v.total - 1), v.N);
        const allDone = s.score >= v.total;
        side.querySelector('.od-side-name').innerHTML = `${esc(pl.name)} <small>${allDone ? '🏁 완주' : `${p.board + 1}/${v.boards}판 · 다음 <b>${p.next}</b>`}</small>`;
        const g = side.querySelector('.od-grid');
        this.drawGrid(g, p.board, allDone ? v.N : s.score - p.board * v.N);
        g.classList.toggle('done', allDone);
        g.classList.toggle('hide', v.status === 'playing' && now < v.startAt);
      });
    }
    // 시작 카운트다운
    const wait = v.startAt - now;
    if (v.status === 'playing' && wait > 0) { this.cd.textContent = Math.ceil(wait / 1000); this.cd.className = 'mem-countdown show'; }
    else this.cd.className = 'mem-countdown';
    clearTimeout(this.timer);
    if (v.status === 'playing' && wait > 0) this.timer = setTimeout(() => this.paint(), Math.min(wait % 1000 + 30, 1000));
  }
}
