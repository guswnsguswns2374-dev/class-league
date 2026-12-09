/* ===========================================================
   타자 대결 "단어 소나기 ☔"
   - 두 선수에게 같은 단어가 같은 순서/위치로 떨어집니다 (seed 사용)
   - 땅에 닿기 전에 입력하고 Enter → 점수
   - 콤보 5번마다 상대에게 ⚡공격 단어 1개
   - 놓치면 하트 -1, 하트 0이 되면 패배 / 시간 끝나면 점수 비교
   =========================================================== */
const TYPING_HP = 5;

const TYPING_WORDS = [...new Set(`
사과 바나나 포도 딸기 수박 참외 복숭아 귤 감자 고구마 당근 오이 호박 토마토 양파 버섯 옥수수
학교 교실 칠판 연필 지우개 공책 필통 가방 책상 의자 친구 선생님 운동장 급식 도서관 강당
음악 미술 체육 과학 수학 국어 사회 영어 하늘 구름 바람 햇살 무지개 소나기 눈사람 우산 장화
바다 파도 모래 조개 갈매기 고래 상어 문어 오징어 거북이 토끼 강아지 고양이 다람쥐 호랑이
사자 코끼리 기린 원숭이 펭귄 부엉이 참새 나비 꿀벌 개미 잠자리 무당벌레 달팽이 개구리
기차 버스 자전거 비행기 택시 지하철 로켓 우주 별똥별 지구 화성 행성 은하수 시계 달력 거울
침대 이불 베개 냉장고 컴퓨터 전화기 피아노 기타 리코더 노래 그림 사진 편지 선물 생일
케이크 사탕 과자 우유 주스 김밥 떡볶이 라면 피자 치킨 비빔밥 불고기 김치 만두 송편
축구 야구 농구 배구 줄넘기 달리기 수영 태권도 피구 술래잡기 숨바꼭질 공원 놀이터 미끄럼틀
그네 시소 모래성 나무 꽃밭 해바라기 장미 튤립 민들레 단풍잎 소나무 열매 씨앗 새싹
봄 여름 가을 겨울 아침 점심 저녁 내일 오늘 어제 행복 사랑 용기 희망 우정 약속 감사 칭찬
웃음 꿈 모험 보물 지도 나침반 망원경 현미경 자석 풍선 팽이 퍼즐 블록 인형 로봇 공룡
요정 마법사 왕관 기사 해적 탐험가 소방관 경찰관 의사 간호사 요리사 농부 과학자 화가 가수
`.trim().split(/\s+/))];

const TYPING_HARD = [...new Set(`
아이스크림 롤러코스터 텔레비전 스파게티 오케스트라 크리스마스 공룡발자국 우주정거장
반딧불이 줄다리기 무궁화꽃 고슴도치 도깨비방망이 해바라기씨 무지개다리 소방차사이렌
초콜릿케이크 미끄럼틀놀이 별자리지도 바닷속탐험 비밀번호 수수께끼 피아노연주 종이비행기
`.trim().split(/\s+/))];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** level: 1 쉬움, 2 보통, 3 어려움 */
function typingSchedule(seed, durationMs, level) {
  const slow = { 1: 1.35, 2: 1.0, 3: 0.75 }[level] || 1;
  const rnd = mulberry32(seed);
  const list = [];
  let t = 500, i = 0, lastX = 0.5;
  while (t < durationMs - 1500) {
    const prog = t / durationMs;
    const word = TYPING_WORDS[Math.floor(rnd() * TYPING_WORDS.length)];
    let x = 0.1 + rnd() * 0.8;
    if (Math.abs(x - lastX) < 0.15) x = x > 0.5 ? x - 0.3 : x + 0.3;
    lastX = x;
    const fall = (10500 - 4500 * prog) * (0.9 + rnd() * 0.2) * slow;
    list.push({ id: 'w' + i++, word, x, t, fall });
    t += (2400 - 1100 * prog) * (0.75 + rnd() * 0.5) * slow;
  }
  return list;
}

class TypingGame {
  /**
   * opts: { field, input, countdown, seed, startAt, duration(ms), level, initial, onReport(state), onFinish() }
   */
  constructor(opts) {
    this.o = opts;
    this.schedule = typingSchedule(opts.seed, opts.duration, opts.level);
    this.next = 0;
    this.active = [];
    const s = opts.initial || {};
    this.state = {
      score: s.score || 0, hp: s.hp ?? TYPING_HP, combo: 0, best: s.best || 0,
      attacks: s.attacks || 0, seen: s.seen || 0, cleared: s.cleared || 0, missed: s.missed || 0, last: s.last || '',
    };
    this.pendingAttacks = 0;
    this.finished = this.state.hp <= 0;
    const el0 = serverNow() - opts.startAt;
    if (el0 > 0) while (this.next < this.schedule.length && this.schedule[this.next].t < el0 - 800) this.next++;
    opts.field.querySelectorAll('.tg-word').forEach((e) => e.remove());
    // 한글 입력 중(조합 중) Enter는 브라우저마다 다르게 와서, keyup에서 한 번 더 확인
    this.enterWhileComposing = false;
    this.onKey = (e) => {
      if (e.key !== 'Enter') return;
      if (e.isComposing || e.keyCode === 229) { this.enterWhileComposing = true; return; }
      e.preventDefault();
      this.enterWhileComposing = false;
      this.submit(opts.input.value);
    };
    this.onKeyUp = (e) => {
      if (e.key !== 'Enter' || !this.enterWhileComposing || e.isComposing) return;
      this.enterWhileComposing = false;
      this.submit(opts.input.value);
    };
    opts.input.addEventListener('keydown', this.onKey);
    opts.input.addEventListener('keyup', this.onKeyUp);
    opts.input.disabled = this.finished;
    opts.input.value = '';
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.o.input.removeEventListener('keydown', this.onKey);
    this.o.input.removeEventListener('keyup', this.onKeyUp);
    this.o.field.querySelectorAll('.tg-word').forEach((e) => e.remove());
    this.o.countdown.textContent = '';
  }

  elapsed() { return serverNow() - this.o.startAt; }

  loop() {
    if (this.destroyed) return;
    const el = this.elapsed();
    const H = Math.max(120, this.o.field.clientHeight - 58);
    const cd = this.o.countdown;
    if (el < 0) { cd.textContent = Math.ceil(-el / 1000); cd.className = 'tg-countdown show'; }
    else if (el < 900 && !this.finished) { cd.textContent = '시작!'; cd.className = 'tg-countdown show go'; }
    else if (!this.finished) { cd.className = 'tg-countdown'; }

    if (!this.finished && el >= 0) {
      while (this.next < this.schedule.length && this.schedule[this.next].t <= el) this.spawn(this.schedule[this.next++], false);
      while (this.pendingAttacks > 0) { this.pendingAttacks--; this.spawnAttack(el); }
      for (const a of [...this.active]) {
        const p = (el - a.t) / a.fall;
        if (p >= 1) this.miss(a);
        else a.el.style.transform = `translate(-50%, ${Math.max(0, p) * H}px)`;
      }
      if (el >= this.o.duration || this.state.hp <= 0) this.finish();
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  spawn(w, attack) {
    const el = document.createElement('div');
    el.className = 'tg-word' + (attack ? ' attack' : '');
    el.textContent = (attack ? '⚡' : '') + w.word;
    this.o.field.appendChild(el);
    // 화면이 좁아도 단어가 잘리지 않게 좌우 위치 조정
    const W = this.o.field.clientWidth, ew = el.offsetWidth;
    el.style.left = Math.min(W - ew / 2 - 6, Math.max(ew / 2 + 6, w.x * W)) + 'px';
    this.active.push({ ...w, el, attack });
  }

  spawnAttack(el) {
    const word = TYPING_HARD[Math.floor(Math.random() * TYPING_HARD.length)];
    const slow = { 1: 1.35, 2: 1.0, 3: 0.75 }[this.o.level] || 1;
    this.spawn({ id: 'a' + Math.random(), word, x: 0.15 + Math.random() * 0.7, t: el, fall: 7000 * slow }, true);
  }

  remove(a, cls) {
    this.active = this.active.filter((x) => x !== a);
    a.el.classList.add(cls);
    setTimeout(() => a.el.remove(), 450);
  }

  miss(a) {
    this.remove(a, 'missed');
    this.state.hp = Math.max(0, this.state.hp - 1);
    this.state.combo = 0;
    this.state.missed += 1;
    this.o.field.classList.remove('shake'); void this.o.field.offsetWidth; this.o.field.classList.add('shake');
    this.report();
  }

  submit(raw) {
    const text = String(raw || '').trim();
    this.o.input.value = '';
    if (!text || this.finished || this.elapsed() < 0) return;
    const hits = this.active.filter((a) => a.word === text);
    if (!hits.length) {
      this.state.combo = 0;
      this.o.input.classList.remove('wrong'); void this.o.input.offsetWidth; this.o.input.classList.add('wrong');
      this.report();
      return;
    }
    const el = this.elapsed();
    hits.sort((a, b) => (el - b.t) / b.fall - (el - a.t) / a.fall);
    const a = hits[0];
    this.remove(a, 'cleared');
    const gain = text.length * 10 + Math.min(this.state.combo, 10) * 2 + (a.attack ? 30 : 0);
    this.state.score += gain;
    this.state.combo += 1;
    this.state.best = Math.max(this.state.best, this.state.combo);
    this.state.cleared += 1;
    this.state.last = text;
    if (this.state.combo % 5 === 0) {
      this.state.attacks += 1;
      this.flash('⚡ 공격!');
    } else {
      this.flash('+' + gain);
    }
    this.report();
  }

  flash(msg) {
    const f = document.createElement('div');
    f.className = 'tg-flash';
    f.textContent = msg;
    this.o.field.appendChild(f);
    setTimeout(() => f.remove(), 800);
  }

  /** 상대가 보낸 공격 수(누적) */
  setOppAttacks(n) {
    n = n || 0;
    if (n > this.state.seen) {
      this.pendingAttacks += n - this.state.seen;
      this.state.seen = n;
      this.report();
    }
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.o.input.disabled = true;
    for (const a of [...this.active]) this.remove(a, 'cleared');
    const cd = this.o.countdown;
    cd.textContent = this.state.hp <= 0 ? '하트가 다 떨어졌어요 💔' : '끝! ⏰';
    cd.className = 'tg-countdown show end';
    this.report();
    if (this.o.onFinish) this.o.onFinish();
  }

  report() {
    const { combo, ...rest } = this.state;
    if (this.o.onReport) this.o.onReport({ ...rest, combo });
  }
}

/** 타자 경기 화면용 데이터 */
function buildTypingView(id, m, tstate, players, presence, settings) {
  const nm = (uid, fb) => (players && players[uid] ? players[uid].name : fb);
  const st = (uid) => ({ score: 0, hp: TYPING_HP, combo: 0, best: 0, attacks: 0, seen: 0, cleared: 0, missed: 0, last: '', ...((tstate || {})[uid] || {}) });
  return {
    id, no: m.no, round: m.round, game: 'typing', isFinal: !!m.isFinal,
    black: { id: m.black, name: nm(m.black, m.blackName), connected: !!(presence && presence[m.black]) },
    white: { id: m.white, name: nm(m.white, m.whiteName), connected: !!(presence && presence[m.white]) },
    a: st(m.black), b: st(m.white),
    seed: m.seed, startAt: m.startAt, endAt: m.startAt + (m.limit || settings.typingTime || 90) * 1000,
    level: m.level || settings.typingLevel || 2,
    status: m.status, winner: m.winner || null, reason: m.reason || '',
    duration: m.duration ?? null, points: m.points || null, bonus: m.bonus || 0,
  };
}

function heartsHtml(hp) {
  let s = '';
  for (let i = 0; i < TYPING_HP; i++) s += i < hp ? '💖' : '🤍';
  return s;
}

/** 두 선수 점수판 (meId가 있으면 내 쪽을 왼쪽에) */
function typingPanelsHtml(v, meId) {
  let left = { p: v.black, s: v.a }, right = { p: v.white, s: v.b };
  if (meId && v.white.id === meId) [left, right] = [right, left];
  const lead = left.s.score === right.s.score ? null : (left.s.score > right.s.score ? left.p.id : right.p.id);
  const one = ({ p, s }) => `<div class="tg-pl ${p.id === meId ? 'me' : ''} ${v.status === 'done' && v.winner === p.id ? 'won' : ''} ${lead === p.id ? 'lead' : ''}">
      <div class="tg-name">${esc(p.name)}${p.id === meId ? ' <small>(나)</small>' : ''}${p.connected ? '' : ' <small class="off">끊김</small>'}${v.status === 'done' && v.winner === p.id ? ' 👑' : ''}</div>
      <div class="tg-score">${s.score}<small>점</small></div>
      <div class="tg-hearts">${heartsHtml(s.hp)}</div>
      <div class="tg-sub">${s.combo >= 2 ? `<span class="tg-combo">🔥 ${s.combo}콤보</span>` : ''}${s.last ? `<span class="tg-last">✔ ${esc(s.last)}</span>` : ''}</div>
    </div>`;
  return `<div class="tg-panels">${one(left)}<div class="tg-vs">VS</div>${one(right)}</div>`;
}

/** 종목에 맞게 경기 화면 데이터 만들기 */
function buildGameView(id, m, movesObj, tstate, players, presence, settings) {
  return m.game === 'typing'
    ? buildTypingView(id, m, tstate, players, presence, settings)
    : buildMatchView(id, m, movesObj, players, presence, settings);
}
