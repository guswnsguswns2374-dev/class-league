/* ===========================================================
   버블텐 💧 (물방울 이어서 10 만들기)
   - 둥둥 떠 있는 물방울을 끌어서 이어요. 2개든 3개든 4개든, 합이 10이면 펑! 터져요
   - 마우스·손가락으로 끌면서 지나가는 물방울이 이어지고, 손을 떼면 판정
     (되돌아가면 마지막 물방울이 빠져요 · 끌기가 어려우면 하나씩 눌러도 돼요)
   - 두 선수에게 같은 물방울(seed)이 같은 순서로 떠올라요
   - 물방울을 먼저 다 터뜨린 사람 승리 / 시간이 끝나면 많이 터뜨린 사람 승리
   기록: typing/{경기}/{uid} = { score: 터뜨린 물방울 수, hp: 5(안 씀), miss: 틀린 수, done: 다 끝낸 서버 시각 }
   (넘버러쉬와 같은 자리·규칙을 써서 Firebase 규칙을 바꾸지 않아도 돼요)
   =========================================================== */
const TEN_FIELD = 10;            // 한 번에 떠 있는 물방울 수
const TEN_SLOTS = 12;            // 물방울 자리 (겹치지 않게)
const TEN_FREEZE_MS = 600;       // 틀리면 멈추는 시간

/** 물방울 순서: 합이 10인 묶음(2~4개)을 이어 붙여요. 같은 seed → 두 사람에게 같은 순서 */
const tenCache = new Map();
function tenQueue(seed, count) {
  const k = `${seed}|${count}`;
  if (!tenCache.has(k)) {
    if (tenCache.size > 40) tenCache.clear();
    const rnd = mulberry32((seed ^ 0x5bd1e995) | 0);
    const q = [];
    while (q.length < count) {
      const left = count - q.length;
      const r = rnd();
      let size = r < 0.5 ? 2 : r < 0.85 ? 3 : 4;
      if (size > left) size = left;
      if (left - size === 1) size = left >= 3 && size === 2 ? 3 : 2;   // 1개만 남지 않게
      if (size < 2) size = 2;
      // 10을 size개의 1~9로 나누기
      // 10을 size개의 1~9로 고르게 나누기 (맞을 때까지 다시 뽑기)
      let parts;
      do {
        parts = [];
        for (let i = 1; i < size; i++) parts.push(1 + Math.floor(rnd() * (10 - size + 1)));
        parts.push(10 - parts.reduce((x, y) => x + y, 0));
      } while (parts[size - 1] < 1 || parts[size - 1] > 9);
      q.push(...parts);
    }
    tenCache.set(k, q.slice(0, count));
  }
  return tenCache.get(k);
}

/** 떠 있는 물방울 중에 합이 10이 되는 묶음(2개 이상)이 있나 */
function tenSolvable(nums) {
  const n = nums.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let s = 0, c = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { s += nums[i]; c++; }
    if (s === 10 && c >= 2) return true;
  }
  return false;
}

function buildTenView(id, m, data, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const total = m.tcount || settings.tenCount || 30;
  const a = orderState((data || {})[m.black], total), b = orderState((data || {})[m.white], total);
  // 사람이 할 수 없을 만큼 빠른 완주 시각은 무시 (물방울 하나에 0.15초 미만)
  for (const x of [a, b]) if (x.done && x.done < (v.startAt || 0) + total * 150) x.done = 0;
  return { ...v, total, a, b, sa: a.score, sb: b.score, endAt: v.startAt + (m.limit || settings.tenTime || 120) * 1000 };
}

function tenPanelsHtml(v, meId) {
  const sub = (s) => `<span class="od-mini"><i style="width:${Math.round(s.score / v.total * 100)}%"></i></span><span>${s.done ? '🏁 다 터뜨림!' : `남은 ${v.total - s.score}개`}</span>${s.miss ? `<span class="od-miss">실수 ${s.miss}</span>` : ''}`;
  return duelPanelsHtml(v, meId, { sa: v.sa, sb: v.sb, unit: '개', subA: sub(v.a), subB: sub(v.b) });
}

/** 물방울 놀이판. opts: { onReport(state, done) } · meId가 없으면 두 사람 남은 물방울을 나란히 (관전) */
class TenPlay {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = ''; this.local = null; this.freezeUntil = 0; this.timer = null;
    this.bubs = []; this.chain = []; this.drag = null; this.tapMode = false; this.uid = 0;
    el.innerHTML = '<div class="tn-wrap"></div><div class="mem-countdown"></div>';
    this.wrap = el.querySelector('.tn-wrap');
    this.cd = el.querySelector('.mem-countdown');
  }
  destroy() {
    clearTimeout(this.timer);
    this.destroyed = true;
    if (this.onMove) {
      window.removeEventListener('pointermove', this.onMove);
      window.removeEventListener('pointerup', this.onUp);
      window.removeEventListener('pointercancel', this.onUp);
    }
    this.el.innerHTML = '';
  }

  update(v, meId) {
    if (this.destroyed) return;
    this.v = v; this.meId = meId;
    const mode = meId ? 'play' : 'watch';
    const key = `${v.id}|${mode}`;
    if (key !== this.key) {
      this.key = key;
      this.local = null;
      this.wrap.className = `tn-wrap tn-${mode}`;
      if (meId) this.buildPlay();
      else this.wrap.innerHTML = [0, 1].map((i) => `<div class="tn-side" data-side="${i}"><div class="od-side-name"></div><div class="tn-pond sm"></div></div>`).join('');
    }
    if (meId) {
      const mine = v.black.id === meId ? v.a : v.b;
      if (!this.local) {
        this.local = { score: mine.score, miss: mine.miss, done: !!mine.done };
        this.fill(true);
      } else if (mine.score > this.local.score) {      // 다른 창에서 더 했으면 따라가기
        this.local.score = mine.score;
        this.fill(true);
      }
    }
    this.paint();
  }

  /* ---------- 내 놀이판 ---------- */
  buildPlay() {
    this.wrap.innerHTML = `<div class="tn-top"><span class="tn-left"></span><span class="tn-goal">물방울을 이어 <b>10</b> 만들기!</span><span class="od-miss-cnt"></span></div>
      <div class="tn-pond"><svg class="tn-line"><polyline points=""/></svg><div class="tn-sum"></div><div class="tn-msg"></div></div>`;
    this.pond = this.wrap.querySelector('.tn-pond');
    this.svg = this.pond.querySelector('svg');
    this.line = this.svg.querySelector('polyline');
    this.sumEl = this.pond.querySelector('.tn-sum');
    this.bubs = []; this.chain = []; this.drag = null; this.tapMode = false;
    this.pond.addEventListener('pointerdown', (e) => {
      if (!this.canPlay()) return;
      e.preventDefault();
      const b = this.bubAt(e.clientX, e.clientY);
      if (!b) { this.clearChain(); return; }            // 빈 곳을 누르면 취소
      if (this.tapMode && this.chain.length) { this.tapAdd(b); return; }
      this.clearChain();
      this.add(b);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      this.drawLine(e.clientX, e.clientY);
    });
    this.onMove = (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.moved = true;
      const b = this.bubAt(e.clientX, e.clientY, 0.62);
      if (b && this.canPlay()) {
        const n = this.chain.length;
        if (n >= 2 && b === this.chain[n - 2]) this.removeLast();   // 되돌아가면 빼기
        else if (!this.chain.includes(b)) this.add(b);
      }
      this.drawLine(e.clientX, e.clientY);
    };
    this.onUp = (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      if (this.chain.length >= 2) { this.judge(); return; }
      if (!d.moved && this.chain.length === 1) { this.tapMode = true; this.drawLine(); return; }   // 하나씩 누르기
      this.clearChain();
    };
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  canPlay() {
    const v = this.v, now = serverNow();
    return !!this.meId && !!this.local && !this.local.done && v.status === 'playing' && now >= v.startAt && now < v.endAt && now >= this.freezeUntil;
  }

  /** 손가락 아래 물방울 (k: 반지름의 몇 배 안쪽까지 — 끌 때는 조금 좁게 해서 스쳐 지나가는 물방울은 안 잡히게) */
  bubAt(x, y, k = 1) {
    let best = null, bd = Infinity;
    for (const b of this.bubs) {
      if (b.gone) continue;
      const r = b.el.getBoundingClientRect();
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (d <= (r.width / 2) * k && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  sum() { return this.chain.reduce((s, b) => s + b.n, 0); }

  add(b) {
    this.chain.push(b);
    b.el.classList.add('sel');
    b.el.dataset.k = this.chain.length;
    sfx('link' + Math.min(this.chain.length, 5));
    this.showSum();
  }
  removeLast() {
    const b = this.chain.pop();
    if (b) { b.el.classList.remove('sel'); delete b.el.dataset.k; }
    this.showSum();
  }
  clearChain() {
    for (const b of this.chain) { b.el.classList.remove('sel'); delete b.el.dataset.k; }
    this.chain = []; this.tapMode = false; this.drag = null;
    this.drawLine();
    this.showSum();
  }

  /** 하나씩 누르기: 합이 10이 되면 펑, 넘으면 땡 */
  tapAdd(b) {
    const n = this.chain.length;
    if (b === this.chain[n - 1]) { this.removeLast(); if (!this.chain.length) this.tapMode = false; this.drawLine(); return; }
    if (this.chain.includes(b)) return;
    this.add(b);
    this.drawLine();
    const s = this.sum();
    if (s === 10) this.judge();
    else if (s > 10) this.judge();
  }

  /** 지금까지 이은 식 (답은 손을 뗀 뒤에 보여 줘요) */
  showSum() {
    if (!this.sumEl) return;
    const n = this.chain.length;
    this.sumEl.textContent = n >= 2 ? this.chain.map((b) => b.n).join(' + ') : '';
    this.sumEl.classList.toggle('show', n >= 2);
  }

  center(b) {
    const r = b.el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }
  /** 이은 물방울을 지나 손가락까지 선 */
  drawLine(x, y) {
    if (!this.pond) return;
    const p = this.pond.getBoundingClientRect();
    const pts = this.chain.map((b) => this.center(b));
    if (this.drag && x != null) pts.push([x, y]);
    this.line.setAttribute('points', pts.map(([a, c]) => `${(a - p.left).toFixed(1)},${(c - p.top).toFixed(1)}`).join(' '));
    this.svg.classList.toggle('on', pts.length >= 2);
    this.svg.classList.remove('bad');
  }

  /** 손을 뗐을 때 / 하나씩 누르기에서 합이 10 이상이 됐을 때 */
  judge() {
    const L = this.local, v = this.v, chain = this.chain;
    const s = this.sum();
    const expr = `${chain.map((b) => b.n).join(' + ')} = ${s}`;
    this.drawLine();
    const p = this.pond.getBoundingClientRect();
    const cs = chain.map((b) => this.center(b));
    const mx = cs.reduce((a, c) => a + c[0], 0) / cs.length - p.left, my = cs.reduce((a, c) => a + c[1], 0) / cs.length - p.top;
    this.chain = []; this.tapMode = false; this.showSum();
    if (s === 10) {
      let got = 0;
      chain.forEach((b, i) => {
        b.gone = true;
        if (!b.helper) got++;
        b.el.classList.remove('sel');
        setTimeout(() => {
          b.el.classList.add('pop');
          this.splash(b);
          sfx('bubble');
          setTimeout(() => b.el.remove(), 420);
        }, i * 70);
      });
      setTimeout(() => this.svg.classList.remove('on'), 160);
      this.float(mx, my, expr, 'good');
      if (chain.length >= 3) setTimeout(() => this.float(mx, my - 34, chain.length >= 4 ? '🌟 대단해요!' : '✨ 멋져요!', 'wow'), 250);
      L.score = Math.min(v.total, L.score + got);
      this.bubs = this.bubs.filter((x) => !x.gone);
      if (L.score >= v.total) {
        L.done = true;
        this.bubs.forEach((b) => b.el.remove());      // 남은 도우미 물방울은 정리
        this.bubs = [];
        setTimeout(() => sfx('fanfare'), 300);
        this.report(true);
      } else {
        this.report();
        setTimeout(() => this.fill(false), 380 + chain.length * 70);
      }
      this.paint();
    } else {
      L.miss += 1;
      this.freezeUntil = serverNow() + TEN_FREEZE_MS;
      this.svg.classList.add('bad');
      for (const b of chain) { b.el.classList.remove('bad'); void b.el.offsetWidth; b.el.classList.add('bad'); }
      this.float(mx, my, expr, 'bad');
      sfx('blub');
      if (navigator.vibrate) navigator.vibrate(70);
      this.pond.classList.add('frozen');
      this.report();
      setTimeout(() => {
        if (this.destroyed) return;
        this.pond.classList.remove('frozen');
        for (const b of chain) { b.el.classList.remove('bad', 'sel'); delete b.el.dataset.k; }
        this.svg.classList.remove('on', 'bad');
        this.paint();
      }, TEN_FREEZE_MS);
      this.paint();
    }
  }

  /** 물방울 터질 때 작은 물방울 튀기 */
  splash(b) {
    const p = this.pond.getBoundingClientRect();
    const [cx, cy] = this.center(b);
    for (let i = 0; i < 7; i++) {
      const d = document.createElement('i');
      d.className = 'tn-drop';
      const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.5, dist = 34 + Math.random() * 26;
      d.style.left = cx - p.left + 'px'; d.style.top = cy - p.top + 'px';
      d.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      d.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      this.pond.appendChild(d);
      setTimeout(() => d.remove(), 600);
    }
  }

  float(x, y, text, cls) {
    const m = document.createElement('div');
    m.className = `tn-float ${cls}`;
    m.textContent = text;
    m.style.left = x + 'px'; m.style.top = y + 'px';
    this.pond.appendChild(m);
    setTimeout(() => m.remove(), 1100);
  }

  /** 떠 있는 물방울 채우기 (터뜨린 만큼 다음 물방울이 떠올라요) */
  fill(reset) {
    if (!this.pond || this.destroyed) return;
    const v = this.v, L = this.local;
    const q = tenQueue(v.seed, v.total);
    if (reset) {
      this.bubs.forEach((b) => b.el.remove());
      this.bubs = [];
      this.clearChain();
      this.next = Math.min(q.length, L.score);        // 이미 터뜨린 만큼은 건너뛰고
    }
    if (L.done) return;
    let added = 0;
    while (this.bubs.length < TEN_FIELD && this.next < q.length) {
      if (!this.addBub(q[this.next++], false, !reset)) break;
      added++;
    }
    // 남은 물방울로 10을 만들 수 없으면 짝이 되는 도우미 물방울을 하나 띄워요
    if (this.bubs.length && !tenSolvable(this.bubs.map((b) => b.n))) {
      const x = this.bubs[Math.floor(Math.random() * this.bubs.length)].n;
      if (this.addBub(10 - x, true, !reset)) added++;
    }
    if (added && !reset) sfx('bubbleUp');
  }

  addBub(n, helper, rise) {
    const free = [...Array(TEN_SLOTS).keys()].filter((s) => !this.bubs.some((b) => b.slot === s));
    if (!free.length) return false;
    const slot = free[Math.floor(Math.random() * free.length)];
    const wide = this.pond.clientWidth >= this.pond.clientHeight;
    const cols = wide ? 4 : 3, rows = TEN_SLOTS / cols;
    const c = slot % cols, r = Math.floor(slot / cols);
    const x = ((c + 0.5 + (Math.random() - 0.5) * 0.35) / cols) * 100;
    const y = ((r + 0.5 + (Math.random() - 0.5) * 0.3) / rows) * 100;
    const el = document.createElement('div');
    el.className = `tn-bub c${n}${rise ? ' rise' : ''}`;
    el.style.left = x + '%'; el.style.top = y + '%';
    el.style.setProperty('--bob', (2.4 + Math.random() * 1.6).toFixed(2) + 's');
    el.style.setProperty('--dl', (-Math.random() * 3).toFixed(2) + 's');
    el.innerHTML = `<span>${n}</span>`;
    this.pond.appendChild(el);
    this.bubs.push({ id: ++this.uid, n, slot, el, helper });
    return true;
  }

  report(done) {
    const L = this.local;
    if (this.o.onReport) this.o.onReport({ score: L.score, hp: TYPING_HP, miss: L.miss }, !!done);
  }

  /* ---------- 관전: 남은 물방울 ---------- */
  paintWatch() {
    const v = this.v;
    const wait = v.status === 'playing' && serverNow() < v.startAt;
    [[v.black, v.a], [v.white, v.b]].forEach(([pl, s], i) => {
      const side = this.wrap.querySelector(`[data-side="${i}"]`);
      side.querySelector('.od-side-name').innerHTML = `${esc(pl.name)} <small>${s.done ? '🏁 다 터뜨림' : `${s.score} / ${v.total}개`}</small>`;
      const pond = side.querySelector('.tn-pond');
      const k = `${s.score}|${wait}`;
      if (pond.dataset.k === k) return;
      pond.dataset.k = k;
      const left = tenQueue(v.seed, v.total).slice(s.score, s.score + TEN_FIELD);
      pond.classList.toggle('hide', wait);
      pond.innerHTML = left.map((n) => `<span class="tn-mini c${n}">${n}</span>`).join('') || '<span class="tn-empty">🏁</span>';
    });
  }

  paint() {
    const v = this.v, now = serverNow();
    if (this.meId && this.local) {
      const L = this.local;
      this.wrap.querySelector('.tn-left').textContent = L.done ? '🏁 다 터뜨렸어요!' : `💧 남은 ${v.total - L.score}개`;
      this.wrap.querySelector('.od-miss-cnt').textContent = L.miss ? `실수 ${L.miss}` : '';
      this.pond.classList.toggle('hide', v.status === 'playing' && now < v.startAt);
      this.pond.classList.toggle('can', this.canPlay());
      this.pond.classList.toggle('done', L.done);
      if (L.done && !this.saidDone) {
        this.saidDone = true;
        const m = this.pond.querySelector('.tn-msg');
        m.textContent = v.status === 'done' ? '경기 끝!' : '🏁 다 터뜨렸어요! 판정 중...';
        m.classList.add('show');
      }
    } else if (!this.meId) this.paintWatch();
    const wait = v.startAt - now;
    if (v.status === 'playing' && wait > 0) { this.cd.textContent = Math.ceil(wait / 1000); this.cd.className = 'mem-countdown show'; }
    else this.cd.className = 'mem-countdown';
    clearTimeout(this.timer);
    if (v.status === 'playing' && wait > 0) this.timer = setTimeout(() => this.paint(), Math.min(wait % 1000 + 30, 1000));
  }
}
