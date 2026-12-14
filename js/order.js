/* ===========================================================
   넘버러쉬 🔢 (1부터 순서대로 누르기) (집중력 훈련)
   - 두 선수에게 같은 숫자판(seed)이 나와요
   - 1부터 순서대로 빨리 누르기! 틀리면 잠깐 멈춰요
   - 판마다 승부: 그 판을 먼저 다 찾은 사람이 1승, 두 사람 모두 다음 판으로 (3판이면 2선승, 5판이면 3선승)
   - 시간이 끝나면 이긴 판 수 → 같으면 지금 판에서 더 많이 찾은 사람
   기록: typing/{경기}/{uid} = { score: 맞게 누른 수(모든 판 합, 늘기만 해요), hp: 5(안 씀), miss: 틀린 수,
                               bd: 지금 판 번호, c: 그 판에서 찾은 개수, f: { 판 번호: 그 판을 다 찾은 서버 시각 } }
   (타자 대결과 같은 자리·같은 규칙을 써서 Firebase 규칙을 바꾸지 않아도 돼요)
   =========================================================== */
const ORDER_FREEZE_MS = 800;     // 틀리면 멈추는 시간
const ORDER_BREAK_MS = 2500;     // 한 판이 끝나고 다음 판까지 쉬는 시간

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

/** 다 끝내면 이기는 경주 기록 (버블텐도 같이 써요) */
function orderState(raw, total) {
  const s = raw || {};
  const score = Math.max(0, Math.min(total, Math.floor(Number(s.score) || 0)));
  return { score, miss: Math.max(0, Math.floor(Number(s.miss) || 0)), done: score >= total && Number(s.done) > 0 ? Number(s.done) : 0 };
}

/** 이기는 데 필요한 판 수 (3판 → 2, 5판 → 3, 1판 → 1) */
const orderNeed = (boards) => Math.floor(boards / 2) + 1;

function orderRaw(raw) {
  const s = raw || {};
  const f = {};
  for (const [k, t] of Object.entries(s.f && typeof s.f === 'object' ? s.f : {})) if (Number(t) > 0) f[k] = Number(t);
  return {
    score: Math.max(0, Math.floor(Number(s.score) || 0)), miss: Math.max(0, Math.floor(Number(s.miss) || 0)),
    bd: Math.max(0, Math.floor(Number(s.bd) || 0)), c: Math.max(0, Math.floor(Number(s.c) || 0)), f,
  };
}

function buildOrderView(id, m, data, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const size = m.size || settings.orderSize || 5;
  const boards = m.boards || settings.orderBoards || 3;
  const N = size * size, need = orderNeed(boards);
  const A = orderRaw((data || {})[m.black]), B = orderRaw((data || {})[m.white]);
  // 판마다 먼저 다 찾은 사람이 1승 (사람이 누를 수 없을 만큼 빠른 기록은 무시: 한 칸에 0.15초 미만)
  const sets = [];
  let k = 0, start = v.startAt || 0, wa = 0, wb = 0;
  while (k < boards && wa < need && wb < need) {
    const min = start + N * 150;
    const ta = A.f[k] >= min ? A.f[k] : 0, tb = B.f[k] >= min ? B.f[k] : 0;
    if (!ta && !tb) break;
    const aWin = ta && (!tb || ta <= tb);
    const at = aWin ? ta : tb;
    sets.push({ w: aWin ? m.black : m.white, at, start });
    if (aWin) wa += 1; else wb += 1;
    k += 1;
    start = at + ORDER_BREAK_MS;
  }
  const over = wa >= need || wb >= need || k >= boards;
  const prog = (X) => (over ? 0 : X.bd === k ? Math.min(N, X.c) : 0);
  const a = { score: A.score, miss: A.miss, c: prog(A), wins: wa, f: A.f };
  const b = { score: B.score, miss: B.miss, c: prog(B), wins: wb, f: B.f };
  return {
    ...v, size, boards, N, need, a, b, sa: wa, sb: wb, sets,
    cur: Math.min(k, boards - 1), curStart: start, over,
    overAt: over && sets.length ? sets[sets.length - 1].at : 0,
    endAt: v.startAt + (m.limit || settings.orderTime || 180) * 1000,
  };
}

function orderPanelsHtml(v, meId) {
  const sub = (s, id) => {
    const marks = v.sets.map((x) => (x.w === id ? '🟢' : '⚪')).join('');
    const where = v.over ? (s.wins >= v.need ? '🏆 승리!' : '') : `${v.cur + 1}판째 ${s.c}/${v.N}`;
    return `<span class="od-mini"><i style="width:${Math.round(s.c / v.N * 100)}%"></i></span><span>${marks ? `${marks} ` : ''}${where}</span>${s.miss ? `<span class="od-miss">실수 ${s.miss}</span>` : ''}`;
  };
  return duelPanelsHtml(v, meId, { sa: v.sa, sb: v.sb, unit: '승', subA: sub(v.a, v.black.id), subB: sub(v.b, v.white.id) });
}

/** 숫자판 화면. opts: { onReport(기록), stamp() → 서버 시각 표시 } · meId가 없으면 두 사람 판을 작게 나란히 (관전) */
class OrderPlay {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = ''; this.local = null; this.freezeUntil = 0; this.timer = null;
    el.innerHTML = '<div class="od-wrap"></div><div class="mem-countdown"></div>';
    this.wrap = el.querySelector('.od-wrap');
    this.cd = el.querySelector('.mem-countdown');
  }
  destroy() { clearTimeout(this.timer); clearTimeout(this.clearT); clearTimeout(this.sayT); this.destroyed = true; this.el.innerHTML = ''; }

  update(v, meId) {
    if (this.destroyed) return;
    this.v = v; this.meId = meId;
    const mode = meId ? 'play' : 'watch';
    const key = `${v.id}|${mode}|${v.size}`;
    if (key !== this.key) {
      this.key = key;
      this.local = null;
      this.setsSeen = v.sets.length;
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
        this.wrap.innerHTML = [v.black, v.white].map((p, i) => `<div class="od-side" data-side="${i}"><div class="od-side-name"></div><div class="od-grid sm" style="--n:${v.size}"></div></div>`).join('') + '<div class="od-msg"></div>';
      }
    }
    if (meId) {
      const mine = v.black.id === meId ? v.a : v.b;
      // 처음 열었거나 새로고침했으면 저장된 진행 상황부터
      if (!this.local) this.local = { score: mine.score, miss: mine.miss, bd: v.cur, c: mine.c, f: { ...mine.f } };
      else {
        const L = this.local;
        if (mine.score > L.score) L.score = mine.score;
        Object.assign(L.f, mine.f);              // 서버 시각이 붙은 완주 기록으로 바꿔요
        if (L.bd !== v.cur) { L.bd = v.cur; L.c = mine.c; this.freezeUntil = 0; }   // 다음 판으로
        else if (mine.c > L.c) L.c = mine.c;
      }
    }
    // 한 판의 승부가 났어요
    if (v.sets.length > this.setsSeen) {
      this.setsSeen = v.sets.length;
      const last = v.sets[v.sets.length - 1];
      const nm = (id) => (id === v.black.id ? v.black.name : v.white.name);
      const score = `${v.sa} : ${v.sb}`;
      if (meId) {
        const won = last.w === meId;
        const my = v.black.id === meId ? v.sa : v.sb, op = v.black.id === meId ? v.sb : v.sa;
        this.say(`${won ? '🎉' : '😢'} ${v.sets.length}판 ${won ? '승리!' : `${nm(last.w)} 승`} (${my} : ${op})${v.over ? '' : ' · 다음 판 준비!'}`, won ? 'good top' : 'bad top', ORDER_BREAK_MS);
        if (!v.over) sfx(won ? 'match' : 'oppScore');
      } else this.say(`${v.sets.length}판: ${nm(last.w)} 승 (${score})`, 'good top', ORDER_BREAK_MS);
    }
    this.paint();
  }

  playing() {
    const v = this.v, now = serverNow();
    return v.status === 'playing' && !v.over && now >= v.startAt && now >= v.curStart && now < v.endAt;
  }

  press(n, btn) {
    const v = this.v, L = this.local;
    if (!this.meId || !L || !this.playing() || L.bd !== v.cur || L.c >= v.N) return;
    if (serverNow() < this.freezeUntil) return;
    const layout = orderLayout(v.seed, v.size, L.bd);
    if (!layout.includes(n)) return;
    const next = L.c + 1;
    if (n < next) return;                         // 이미 찾은 숫자는 무시
    if (n !== next) {
      L.miss += 1;
      this.freezeUntil = serverNow() + ORDER_FREEZE_MS;
      btn.classList.remove('bad'); void btn.offsetWidth; btn.classList.add('bad');
      this.grid.classList.add('frozen');
      this.say(`앗! ${next}부터 찾아요 · 잠깐 멈춤`, 'bad');
      sfx('wrong');
      if (navigator.vibrate) navigator.vibrate(80);
      this.report();
      clearTimeout(this.clearT);
      this.clearT = setTimeout(() => { if (!this.destroyed) { this.grid.classList.remove('frozen'); this.paint(); } }, ORDER_FREEZE_MS);
      return;
    }
    L.c += 1; L.score += 1;
    // 빨리 이어서 누르면 콤보 🔥
    const t = performance.now();
    this.combo = t - (this.lastHit || 0) < 900 ? (this.combo || 0) + 1 : 1;
    this.lastHit = t;
    this.hitFx(btn, n);
    if (L.c >= v.N) {
      L.f[L.bd] = 'now';                          // 이 판 완주! (저장할 때 서버 시각을 붙여요)
      sfx(v.sa + 1 >= v.need || v.sb + 1 >= v.need ? 'fanfare' : 'match');
      this.grid.classList.remove('cleared'); void this.grid.offsetWidth; this.grid.classList.add('cleared');
    } else if (typeof SFX !== 'undefined' && SFX.step) SFX.step(L.c - 1);
    else sfx('pop');
    if (navigator.vibrate) navigator.vibrate(12);
    this.report();
    this.paint();
  }

  /** 누르는 맛: 칸이 통 튀고, 반짝이가 터지고, 숫자가 떠올라요 */
  hitFx(btn, n) {
    btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
    const g = this.grid, gr = g.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const k = gr.width / (g.offsetWidth || gr.width) || 1;
    const x = (br.left - gr.left + br.width / 2) / k, y = (br.top - gr.top + br.height / 2) / k;
    const add = (cls, html, style) => {
      const d = document.createElement('div');
      d.className = cls; d.innerHTML = html;
      d.style.left = x + 'px'; d.style.top = y + 'px';
      for (const [p, val] of Object.entries(style || {})) d.style.setProperty(p, val);
      g.appendChild(d);
      setTimeout(() => d.remove(), 700);
    };
    const hue = (n * 37) % 360;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5, r = br.width * (0.55 + Math.random() * 0.35) / k;
      add('od-spark', '', { '--dx': `${Math.cos(a) * r}px`, '--dy': `${Math.sin(a) * r}px`, '--c': `hsl(${(hue + i * 40) % 360} 85% 58%)` });
    }
    add('od-float', this.combo >= 3 ? `${n} <small>🔥${this.combo}</small>` : String(n));
  }

  report() {
    const L = this.local;
    if (!this.o.onReport) return;
    const f = {};
    for (const [k, t] of Object.entries(L.f)) f[k] = t === 'now' ? (this.o.stamp ? this.o.stamp() : Date.now()) : t;
    this.o.onReport({ score: L.score, hp: TYPING_HP, miss: L.miss, bd: L.bd, c: L.c, f });
  }

  say(msg, cls = '', ms = 1300) {
    const el = this.wrap.querySelector('.od-msg');
    if (!el) return;
    el.textContent = msg; el.className = 'od-msg show ' + cls;
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => { el.className = 'od-msg'; }, ms);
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
    const waiting = v.status === 'playing' && !v.over && now < Math.max(v.startAt, v.curStart);
    if (this.meId) {
      const L = this.local;
      const full = L.c >= v.N;
      this.drawGrid(this.grid, L.bd, Math.min(L.c, v.N));
      this.grid.classList.toggle('can', this.playing() && !full);
      this.grid.classList.toggle('done', full || v.over);
      this.grid.classList.toggle('hide', waiting);
      this.wrap.querySelector('.od-board-no').textContent = v.boards > 1 ? `${L.bd + 1}판째 (${v.need}선승)` : '한 판 승부';
      this.wrap.querySelector('.od-next b').textContent = v.over ? '🏁' : full ? '⏳' : L.c + 1;
      this.wrap.querySelector('.od-miss-cnt').textContent = L.miss ? `실수 ${L.miss}` : '';
    } else {
      [[v.black, v.a], [v.white, v.b]].forEach(([pl, s], i) => {
        const side = this.wrap.querySelector(`[data-side="${i}"]`);
        side.querySelector('.od-side-name').innerHTML = `${esc(pl.name)} <small>${s.wins}승${v.over ? '' : ` · ${v.cur + 1}판째 다음 <b>${Math.min(s.c + 1, v.N)}</b>`}</small>`;
        const g = side.querySelector('.od-grid');
        this.drawGrid(g, v.cur, s.c);
        g.classList.toggle('done', v.over);
        g.classList.toggle('hide', waiting);
      });
    }
    // 시작 · 다음 판 카운트다운
    const wait = Math.max(v.startAt, v.curStart) - now;
    if (waiting && wait > 0) { this.cd.textContent = Math.ceil(wait / 1000); this.cd.className = 'mem-countdown show'; }
    else this.cd.className = 'mem-countdown';
    clearTimeout(this.timer);
    if (waiting && wait > 0) this.timer = setTimeout(() => this.paint(), Math.min(wait % 1000 + 30, 1000));
  }
}
