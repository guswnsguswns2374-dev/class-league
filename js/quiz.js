/* ===========================================================
   초성퀴즈 ㄱㄴ
   - 두 선수에게 같은 문제(seed)가 같은 시각에 나와요
   - 초성을 보고 낱말을 먼저 입력해 맞힌 사람이 1점 (먼저 맞히면 다음 문제로)
   - 시간의 절반이 지나면 첫 글자 힌트
   기록: quiz/{경기}/{00..} = { by: 맞힌 사람, t: 서버 시각, w: 쓴 낱말 }
   =========================================================== */
const QUIZ_GAP_MS = 2500;      // 정답을 보여 주고 다음 문제까지

const QUIZ_BANK = {
  '동물': '강아지 고양이 토끼 호랑이 사자 코끼리 기린 원숭이 펭귄 거북이 다람쥐 고슴도치 너구리 여우 늑대 판다 하마 악어 낙타 얼룩말 캥거루 코알라 돌고래 고래 상어 문어 오징어 개구리 나비 잠자리 무당벌레 달팽이 개미 꿀벌 부엉이 참새 독수리 앵무새 공룡 병아리 오리 염소 거미 사슴 두더지',
  '과일·채소': '사과 바나나 포도 딸기 수박 참외 복숭아 레몬 파인애플 체리 망고 키위 감자 고구마 당근 오이 호박 토마토 양파 옥수수 배추 브로콜리 시금치 버섯 마늘 블루베리 자두 고추',
  '음식': '김밥 떡볶이 라면 피자 치킨 비빔밥 불고기 김치 만두 송편 햄버거 짜장면 돈가스 카레 샌드위치 아이스크림 초콜릿 케이크 사탕 과자 떡국 순대 팥빙수 핫도그 도넛 주먹밥 국수 우유 주스 계란말이',
  '학교': '교실 칠판 연필 지우개 공책 필통 가방 책상 의자 운동장 급식 도서관 강당 선생님 친구 숙제 시험 방학 체육복 실내화 크레파스 색종이 가위 계산기 교과서 사물함 받아쓰기 알림장 줄넘기 축구공',
  '직업': '소방관 경찰관 의사 간호사 요리사 농부 과학자 화가 가수 우주비행사 기자 판사 미용사 제빵사 어부 조종사 수의사 운동선수 배우 작가 목수 사진작가 마술사 택배기사',
  '탈것': '자동차 기차 버스 자전거 비행기 택시 지하철 헬리콥터 오토바이 트럭 구급차 소방차 경찰차 로켓 잠수함 유모차 킥보드 열기구 요트 케이블카 포클레인',
  '자연': '하늘 구름 바람 무지개 소나기 눈사람 바다 파도 모래 호수 폭포 화산 사막 나무 해바라기 장미 튤립 민들레 단풍 소나무 태양 지구 우주 번개 은하수 별똥별 고드름 안개 바위 개나리',
  '놀이·운동': '야구 농구 배구 달리기 수영 태권도 피구 탁구 배드민턴 스케이트 스키 씨름 술래잡기 숨바꼭질 윷놀이 제기차기 팽이 연날리기 그네 시소 미끄럼틀 공기놀이 딱지치기 볼링 자전거타기 줄다리기 보물찾기 가위바위보',
  '물건': '시계 달력 거울 침대 이불 베개 냉장고 컴퓨터 전화기 텔레비전 피아노 기타 리코더 우산 장화 안경 모자 장갑 양말 운동화 풍선 인형 로봇 퍼즐 망원경 현미경 자석 나침반 지도 선풍기 칫솔 치약 수건 비누 열쇠 손전등 사다리 청소기',
};
const QUIZ_CATS = Object.keys(QUIZ_BANK);
const QUIZ_WORDS = [];                      // [{ w, cat }]
for (const cat of QUIZ_CATS) for (const w of new Set(QUIZ_BANK[cat].split(/\s+/))) QUIZ_WORDS.push({ w, cat });
const QUIZ_ALL = new Set(QUIZ_WORDS.map((x) => x.w));

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function chosungOf(word) {
  return [...String(word)].map((ch) => {
    const c = ch.charCodeAt(0) - 0xac00;
    return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }).join('');
}
function quizNorm(s) { return String(s || '').replace(/\s+/g, '').trim(); }
/** 정답 확인: 정답 낱말이거나, 낱말 목록에 있는 같은 초성 낱말이면 인정 */
function quizCorrect(answer, q) {
  if (q.flag) return typeof flagCorrect === 'function' && flagCorrect(answer, q);
  const a = quizNorm(answer);
  return a === q.w || (QUIZ_ALL.has(a) && chosungOf(a) === q.cho);
}

function quizQuestions(seed, count) {
  const rnd = mulberry32(seed);
  const pool = [...QUIZ_WORDS];
  const out = [];
  const usedCho = new Set();
  while (out.length < count && pool.length) {
    const i = Math.floor(rnd() * pool.length);
    const it = pool.splice(i, 1)[0];
    const cho = chosungOf(it.w);
    if (usedCho.has(cho)) continue;
    usedCho.add(cho);
    out.push({ ...it, cho });
  }
  return out;
}

/** 문제별 시작·끝 시각 계산 (맞힌 기록이 있으면 그 순간에 끝) */
function quizTimeline(m, claims, questions) {
  const qt = (m.qtime || 20) * 1000;
  let start = m.startAt;
  const list = [];
  const bad = [];
  questions.forEach((q, i) => {
    const key = String(i).padStart(2, '0');
    let c = claims && claims[key];
    if (c && !(c.by === m.black || c.by === m.white) ) { bad.push(key); c = null; }
    else if (c && !(Number(c.t) >= start && Number(c.t) <= start + qt + 1500 && quizCorrect(c.w, q))) { bad.push(key); c = null; }
    const end = c ? Number(c.t) : start + qt;
    list.push({ i, key, q, start, end, claim: c || null });
    start = end + QUIZ_GAP_MS;
  });
  return { list, bad, finishAt: list.length ? list[list.length - 1].end : m.startAt };
}

/** 초성퀴즈·국기 퀴즈 문제 (같은 seed → 두 선수에게 같은 문제) */
const quizQCache = new Map();
function questionsFor(game, seed, count) {
  const k = `${game}|${seed}|${count}`;
  if (!quizQCache.has(k)) {
    if (quizQCache.size > 60) quizQCache.clear();
    quizQCache.set(k, game === 'flag' ? flagQuestions(seed, count) : quizQuestions(seed, count));
  }
  return quizQCache.get(k);
}
function buildQuizView(id, m, claims, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const questions = questionsFor(m.game, m.seed, m.qcount || settings.quizCount);
  const tl = quizTimeline(m, claims, questions);
  const sa = tl.list.filter((x) => x.claim && x.claim.by === m.black).length;
  const sb = tl.list.filter((x) => x.claim && x.claim.by === m.white).length;
  return {
    ...v, questions, tl, sa, sb, qtime: m.qtime || settings.quizTime,
    endAt: tl.list.length ? tl.list[tl.list.length - 1].start + (m.qtime || settings.quizTime) * 1000 : v.startAt,
  };
}

/** 지금 몇 번 문제인지: { idx, phase: 'wait'|'ask'|'show'|'end', item } */
function quizNow(v, now = serverNow()) {
  const list = v.tl.list;
  if (now < v.startAt) return { idx: 0, phase: 'wait', item: list[0] };
  for (const it of list) {
    if (now < it.start) return { idx: it.i, phase: 'show', item: list[it.i - 1], next: it };
    if (now < it.end) return { idx: it.i, phase: 'ask', item: it };
  }
  const last = list[list.length - 1];
  return { idx: list.length - 1, phase: now < last.end + QUIZ_GAP_MS ? 'show' : 'end', item: last };
}

function quizPanelsHtml(v, meId) {
  return duelPanelsHtml(v, meId, { sa: v.sa, sb: v.sb, unit: '문제' });
}

/** 초성퀴즈 화면. opts: { onAnswer(word, item) → Promise } */
class QuizPlay {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = '';
    el.innerHTML = `<div class="qz-box">
        <div class="qz-top"><span class="qz-no"></span><span class="qz-cat"></span><span class="qz-time"></span></div>
        <div class="qz-bar"><i></i></div>
        <div class="qz-cho"></div>
        <div class="qz-hint"></div>
        <div class="qz-msg"></div>
      </div>
      <div class="tg-input-row qz-input-row">
        <input class="qz-input" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="정답을 쓰고 Enter!">
        <button class="btn primary qz-send">확인</button>
      </div>
      <ol class="qz-log"></ol>`;
    this.q = (s) => el.querySelector(s);
    this.input = this.q('.qz-input');
    bindEnter(this.input, (val) => this.submit(val));
    this.q('.qz-send').onclick = () => { this.submit(this.input.value); this.input.focus(); };
    this.raf = requestAnimationFrame(() => this.loop());
  }
  destroy() { this.destroyed = true; cancelAnimationFrame(this.raf); this.el.innerHTML = ''; }

  update(v, meId) {
    this.v = v; this.meId = meId;
    // 국기는 경기 시작 전에 미리 불러와서 두 사람에게 동시에 보이게
    if (v.game === 'flag' && this.preloaded !== v.seed) {
      this.preloaded = v.seed;
      this.imgs = v.questions.map((q) => { const im = new Image(); im.src = flagSrc(q.flag); return im; });
    }
    this.el.classList.toggle('qz-flagmode', v.game === 'flag');
    this.q('.qz-input-row').classList.toggle('hidden', !meId || v.status !== 'playing');
    this.paint(true);
  }

  submit(raw) {
    const v = this.v;
    const word = quizNorm(raw);
    if (!v || !this.meId || !word || v.status !== 'playing') return;
    const st = quizNow(v);
    if (st.phase !== 'ask' || st.item.claim) return;
    if (!quizCorrect(word, st.item.q)) {
      this.input.value = '';
      this.input.classList.remove('wrong'); void this.input.offsetWidth; this.input.classList.add('wrong');
      this.say('❌ 땡! 다시 생각해 봐요', 'bad');
      sfx('wrong');
      return;
    }
    this.input.value = '';
    Promise.resolve(this.o.onAnswer && this.o.onAnswer(word, st.item)).then((ok) => {
      if (ok === false) this.say('😮 아깝다! 상대가 먼저 맞혔어요', 'bad');
    });
  }

  say(msg, cls = '') {
    const el = this.q('.qz-msg');
    el.textContent = msg; el.className = 'qz-msg show ' + cls;
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => { el.className = 'qz-msg'; }, 1400);
  }

  loop() {
    if (this.destroyed) return;
    this.paint(false);
    this.raf = requestAnimationFrame(() => this.loop());
  }

  paint(force) {
    const v = this.v;
    if (!v) return;
    const now = serverNow();
    const st = v.status === 'playing' ? quizNow(v, now) : { idx: v.tl.list.length - 1, phase: 'end', item: null };
    const it = st.item;
    const nm = (uid) => (uid === v.black.id ? v.black.name : v.white.name);
    const left = it && st.phase === 'ask' ? Math.max(0, it.end - now) : 0;
    const frac = it && st.phase === 'ask' ? left / (v.qtime * 1000) : 0;
    const hint = st.phase === 'ask' && frac < 0.5;
    const key = `${st.idx}|${st.phase}|${hint}|${it && it.claim ? it.claim.by : ''}|${v.status}|${force ? Math.random() : ''}`;
    // 남은 시간 막대는 매 프레임
    this.q('.qz-bar i').style.width = `${Math.round(frac * 100)}%`;
    this.q('.qz-bar').classList.toggle('urgent', st.phase === 'ask' && left < 5000);
    this.q('.qz-time').textContent = st.phase === 'ask' ? `${Math.ceil(left / 1000)}초` : '';
    if (key === this.key) return;
    this.key = key;
    // 효과음: 새 문제 · 힌트 · 정답(나/상대) · 시간 끝
    const sk = `${st.idx}|${st.phase}|${hint}|${it && it.claim ? it.claim.by : ''}`;
    if (this.sk !== undefined && sk !== this.sk && v.status === 'playing') {
      if (st.phase === 'ask' && !this.sk.startsWith(`${st.idx}|ask`)) sfx('question');
      else if (st.phase === 'ask' && hint) sfx('hint');
      else if (st.phase === 'show' && !this.sk.startsWith(`${st.idx}|show`)) {
        sfx(it.claim ? (it.claim.by === this.meId ? 'correct' : this.meId ? 'oppScore' : 'pop') : 'timeout');
      }
    }
    this.sk = sk;
    const total = v.tl.list.length;
    const cho = this.q('.qz-cho');
    this.q('.qz-no').textContent = st.phase === 'end' ? '끝!' : `${Math.min(st.idx + 1, total)} / ${total}`;
    this.q('.qz-cat').textContent = it && st.phase !== 'wait' && st.phase !== 'end' ? `${it.q.flag ? '🌏' : '📂'} ${it.q.cat}` : '';
    const flagImg = (q) => `<img class="qz-flag" src="${flagSrc(q.flag)}" alt="국기" draggable="false">`;
    const tiles = (s, cls = '') => [...s].map((ch) => `<span class="qz-tile ${cls}">${esc(ch)}</span>`).join('');
    const box = this.q('.qz-box');
    box.classList.remove('got', 'timeout');
    if (st.phase === 'wait') {
      cho.innerHTML = `<span class="qz-count">${Math.max(1, Math.ceil((v.startAt - now) / 1000))}</span>`;
      setTimeout(() => { this.key = ''; }, 300);
      this.q('.qz-hint').textContent = '곧 첫 문제가 나와요! 입력칸을 눌러 준비하세요';
    } else if (st.phase === 'ask' && it.q.flag) {
      cho.innerHTML = flagImg(it.q);
      this.q('.qz-hint').innerHTML = hint ? `💡 힌트: <span class="qz-chohint">${tiles(it.q.cho, 'sm')}</span>` : `<span class="muted">${[...it.q.w].length}글자 나라예요</span>`;
      if (this.meId && document.activeElement !== this.input && !this.focusedFor) { this.focusedFor = true; this.input.focus(); }
    } else if (st.phase === 'ask') {
      cho.innerHTML = tiles(it.q.cho);
      this.q('.qz-hint').innerHTML = hint ? `💡 힌트: 첫 글자는 <b>${esc(it.q.w[0])}</b>` : '';
      if (this.meId && document.activeElement !== this.input && !this.focusedFor) { this.focusedFor = true; this.input.focus(); }
    } else if (st.phase === 'show') {
      cho.innerHTML = it.q.flag ? `${flagImg(it.q)}<div class="qz-flagname">${esc(it.q.w)}</div>` : tiles(it.q.w, 'ans');
      if (it.claim) {
        box.classList.add('got');
        this.q('.qz-hint').innerHTML = `⭕ <b>${esc(nm(it.claim.by))}</b>${it.claim.by === this.meId ? ' (나)' : ''} 정답!`;
      } else {
        box.classList.add('timeout');
        this.q('.qz-hint').innerHTML = it.q.flag ? `⏰ 시간 끝! 정답은 <b>${esc(it.q.w)}</b>` : '⏰ 시간 끝! 정답은 위의 낱말이에요';
      }
    } else {
      cho.innerHTML = '<span class="qz-end">🏁</span>';
      this.q('.qz-hint').textContent = v.status === 'done' ? v.reason : '모든 문제 끝! 판정 중이에요...';
    }
    // 지난 문제 기록
    const past = v.tl.list.filter((x) => now >= x.end || v.status === 'done');
    this.q('.qz-log').innerHTML = past.map((x) => `<li class="${x.claim ? (x.claim.by === this.meId ? 'mine' : 'opp') : 'none'}">${x.q.flag ? `<img class="qz-logflag" src="${flagSrc(x.q.flag)}" alt="">` : ''}<b>${esc(x.q.w)}</b> ${x.q.flag ? '' : `<small>${esc(x.q.cho)}</small> `}· ${x.claim ? `${esc(nm(x.claim.by))} ⭕` : '시간 끝'}</li>`).join('');
  }
}
