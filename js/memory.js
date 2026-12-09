/* ===========================================================
   짝맞추기 기억력 대결 🃏
   - 두 선수가 같은 카드판(seed)을 번갈아 뒤집어요
   - 짝을 맞히면 1점 + 한 번 더! 틀리면 잠깐 보여 준 뒤 상대 차례
   - 카드가 다 맞춰지면 짝을 더 많이 찾은 사람 승리
   기록: flips/{경기}/{000..} = { c: 카드 번호(-1 = 시간 초과로 차례 넘김), t, by }
   =========================================================== */
const MEMORY_FACES = [...'🐶🐱🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐤🦄🐝🦋🐢🐙🐬🐳🍎🍌🍇🍓🍉🍒🍑🍍🥕🌽🍩🍪🎈⭐🌈⚽🚗🚀🌻🍄🎁🎸🍦'.match(/\p{Extended_Pictographic}/gu)];
const MEMORY_MISS_MS = 1300;   // 틀린 두 장을 보여 주는 시간

function memoryLayout(seed, pairs) {
  const rnd = mulberry32(seed);
  const faces = [...MEMORY_FACES];
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }
  const cards = [];
  for (let p = 0; p < pairs; p++) cards.push(faces[p], faces[p]);
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}

/** 기록을 처음부터 다시 따라가며 판 상태 계산 */
function replayFlips(flips, cards, black, white) {
  const keys = Object.keys(flips || {}).sort();
  const owner = new Array(cards.length).fill(null);   // 맞힌 사람 uid
  let turn = black, open = [], lastMiss = null, lastT = 0, badKey = null, matched = 0, lastMatch = null;
  const score = { [black]: 0, [white]: 0 };
  for (let k = 0; k < keys.length; k++) {
    const key = keys[k], f = flips[key];
    const c = f && f.c;
    if (key !== pad3(k) || !Number.isInteger(c) || c < -1 || c >= cards.length || matched === cards.length) { badKey = key; break; }
    if (c === -1) {          // 시간 초과 → 차례 넘김
      if (f.by !== 'host') { badKey = key; break; }
      open = []; turn = turn === black ? white : black; lastMiss = null; lastT = f.t || lastT;
      continue;
    }
    if (f.by !== turn || owner[c] || open.includes(c)) { badKey = key; break; }
    lastT = f.t || lastT;
    open.push(c);
    lastMiss = null;
    if (open.length === 2) {
      const [a, b] = open;
      if (cards[a] === cards[b]) {
        owner[a] = owner[b] = turn; score[turn] += 1; matched += 2; lastMatch = { a, b, t: lastT, by: turn };
      } else {
        lastMiss = { a, b, t: lastT, by: turn };
        turn = turn === black ? white : black;
      }
      open = [];
    }
  }
  return { owner, turn, open, lastMiss, lastMatch, lastT, badKey, matched, score, count: badKey ? keys.indexOf(badKey) : keys.length, done: matched === cards.length };
}

function buildMemoryView(id, m, flips, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const cards = memoryLayout(m.seed, m.pairs || settings.memoryPairs);
  const rp = replayFlips(flips, cards, m.black, m.white);
  const mt = settings ? settings.moveTime : 0;
  const base = Math.max(rp.lastT || 0, v.startAt) + (rp.lastMiss ? MEMORY_MISS_MS : 0);
  return {
    ...v, cards, rp, pairs: cards.length / 2,
    sa: rp.score[m.black] || 0, sb: rp.score[m.white] || 0,
    turnId: rp.turn,
    missUntil: rp.lastMiss ? rp.lastMiss.t + MEMORY_MISS_MS : 0,
    turnDeadline: v.status === 'playing' && !rp.done && mt > 0 ? base + mt * 1000 : null,
    pendingDone: v.status === 'playing' && rp.done,
  };
}

/** 카드판 화면. opts: { onFlip(c) } — 클릭이 사라지지 않게 카드 DOM은 한 번만 만들고 모양만 바꿔요 */
class MemoryBoard {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = ''; this.btns = []; this.timer = null; this.pending = -1;
    el.innerHTML = '<div class="mem-grid"></div><div class="mem-countdown"></div>';
    this.grid = el.querySelector('.mem-grid');
    this.cd = el.querySelector('.mem-countdown');
  }
  destroy() { clearTimeout(this.timer); this.destroyed = true; this.el.innerHTML = ''; }

  /** v: 경기 데이터, meId: 내 uid(관전이면 null) */
  update(v, meId) {
    if (this.destroyed) return;
    this.v = v; this.meId = meId;
    const key = `${v.id}|${v.cards.length}`;
    if (key !== this.key) {
      this.key = key;
      const n = v.cards.length;
      const cols = n <= 16 ? 4 : n <= 20 ? 5 : 6;
      const rows = Math.ceil(n / cols);
      this.grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      // 화면 높이 안에 카드판이 다 들어오게
      this.grid.style.maxWidth = `min(640px, calc((100vh - ${this.o.reserve || 290}px) * ${cols / rows}))`;
      this.grid.innerHTML = v.cards.map((f, i) => `<button class="mem-card" data-i="${i}"><span class="mem-back">?</span><span class="mem-face">${f}</span></button>`).join('');
      this.btns = [...this.grid.querySelectorAll('.mem-card')];
      this.btns.forEach((b) => { b.onclick = () => this.click(Number(b.dataset.i)); });
      this.pending = -1;
      this.snd = null;
    }
    this.sound(v.rp);
    this.paint();
  }

  /** 뒤집기·짝·꽝 소리 (처음 그릴 때는 조용히) */
  sound(rp) {
    const owned = this.btns.filter((_, i) => rp.owner[i]).length;
    const missT = rp.lastMiss ? rp.lastMiss.t : 0;
    const p = this.snd;
    if (p && this.v.status === 'playing') {
      if (owned > p.owned) sfx('match');
      else if (missT !== p.missT && missT) sfx('nomatch');
      else if (rp.count > p.count) sfx('flip');
    }
    this.snd = { owned, missT, count: rp.count };
  }

  canFlip() {
    const v = this.v;
    if (!v || !this.meId || v.status !== 'playing' || v.pendingDone) return false;
    if (v.turnId !== this.meId) return false;
    const now = serverNow();
    return now >= v.startAt && now >= v.missUntil;
  }

  click(i) {
    const v = this.v;
    if (!this.canFlip() || v.rp.owner[i] || v.rp.open.includes(i) || this.pending >= 0) return;
    this.pending = i;
    this.paint();
    Promise.resolve(this.o.onFlip && this.o.onFlip(i, v.rp.count)).finally(() => { this.pending = -1; });
  }

  paint() {
    const v = this.v, rp = v.rp, now = serverNow();
    const showMiss = rp.lastMiss && now < v.missUntil;
    const youA = v.black.id;
    this.btns.forEach((b, i) => {
      const own = rp.owner[i];
      const up = !!own || rp.open.includes(i) || (showMiss && (rp.lastMiss.a === i || rp.lastMiss.b === i)) || this.pending === i;
      b.classList.toggle('up', up);
      b.classList.toggle('got', !!own);
      b.classList.toggle('own-a', own === youA);
      b.classList.toggle('own-b', !!own && own !== youA);
      b.classList.toggle('mine', !!own && own === this.meId);
      b.classList.toggle('miss', !!showMiss && (rp.lastMiss.a === i || rp.lastMiss.b === i));
      b.classList.toggle('just', !!rp.lastMatch && now - rp.lastMatch.t < 1200 && (rp.lastMatch.a === i || rp.lastMatch.b === i));
    });
    this.grid.classList.toggle('can', this.canFlip());
    // 시작 카운트다운
    const wait = v.startAt - now;
    if (v.status === 'playing' && wait > 0) { this.cd.textContent = Math.ceil(wait / 1000); this.cd.className = 'mem-countdown show'; }
    else this.cd.className = 'mem-countdown';
    // 틀린 카드 보여 주기·카운트다운이 끝나면 다시 그리기
    clearTimeout(this.timer);
    const nextAt = [v.missUntil, v.startAt, rp.lastMatch ? rp.lastMatch.t + 1200 : 0].filter((t) => t > now);
    if (nextAt.length && v.status === 'playing') {
      const wake = Math.min(...nextAt) - now;
      this.timer = setTimeout(() => { this.paint(); if (this.o.onWake) this.o.onWake(); }, Math.min(wake + 30, 1000));
    }
  }
}

function memoryPanelsHtml(v, meId) {
  return duelPanelsHtml(v, meId, {
    sa: v.sa, sb: v.sb, unit: '쌍',
    turnId: v.status === 'playing' && !v.pendingDone ? v.turnId : null,
  });
}
