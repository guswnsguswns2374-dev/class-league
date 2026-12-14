/* 🎨 그림 맞히기 — 한 명이 그리고 모두가 맞혀요 (단체 게임)
   - 제시어 목록(주제별), 정답 모양(○○ ○이 …), 정답 비교
   - DrawBoard: 그림판 (보기 전용 / 그리기). 그림은 짧은 조각(chunk)으로 나눠 실시간으로 보내요.
     조각: { s: 획 번호, c: 색, w: 굵기, p: 'x,y x,y …' (1000×750 기준) } · { k: 'clear' } 전체 지우기 · { k: 'undo' } 한 획 되돌리기
*/

const DRAW_W = 1000, DRAW_H = 750;

/* ---------------- 제시어 (| 뒤는 같이 정답으로 인정하는 말) ---------------- */
const DRAW_TOPICS = {
  animal: { label: '🐶 동물', words: ['강아지', '고양이', '토끼', '기린', '코끼리', '사자', '호랑이', '펭귄', '거북이', '뱀', '원숭이', '돼지', '닭', '오리', '물고기', '고래', '상어', '문어', '게|꽃게', '나비', '꿀벌|벌', '개미', '거미', '달팽이', '개구리', '부엉이|올빼미', '공룡', '얼룩말', '하마', '악어', '다람쥐', '박쥐', '캥거루', '낙타', '젖소|소', '말', '양', '쥐', '앵무새', '해파리', '불가사리', '고슴도치', '판다', '여우', '곰', '병아리', '오징어', '수달'] },
  food: { label: '🍎 음식', words: ['사과', '바나나', '수박', '포도', '딸기', '당근', '김밥', '피자', '햄버거', '라면', '떡볶이', '아이스크림', '케이크|생일케이크', '도넛|도너츠', '사탕', '달걀프라이|계란프라이|계란후라이|달걀후라이', '치킨|통닭', '핫도그', '주먹밥', '만두', '옥수수', '파인애플', '감자튀김', '우유', '식빵|빵', '초밥', '국수', '김치', '버섯', '체리', '레몬', '솜사탕', '팝콘', '샌드위치', '수박바', '붕어빵', '귤', '복숭아', '고구마', '컵라면'] },
  thing: { label: '✏️ 물건', words: ['우산', '연필', '지우개', '가위', '시계', '안경', '의자', '책상', '컴퓨터', '휴대폰|핸드폰|스마트폰', '텔레비전|티비|TV', '냉장고', '칫솔', '거울', '열쇠', '가방|책가방', '모자', '신발|운동화', '양말', '장갑', '풍선', '양초|촛불', '전구', '망치', '사다리', '선풍기', '컵', '숟가락', '포크', '베개', '침대', '책', '편지', '선물|선물상자', '왕관', '로봇', '종', '기타', '피아노', '북', '자석', '돋보기', '우체통', '리코더', '줄자', '빗자루', '휴지', '마스크'] },
  job: { label: '👩‍🚒 직업', words: ['의사', '소방관', '경찰관|경찰', '선생님|교사', '요리사', '가수', '화가', '우주비행사', '농부', '어부', '미용사', '축구선수', '마술사', '택배기사', '과학자', '해적', '간호사', '비행기조종사|조종사|파일럿', '발레리나', '사진작가|사진사', '집배원|우체부', '수의사', '목수', '프로게이머', '유튜버'] },
  sport: { label: '⚽ 운동·놀이', words: ['축구', '야구', '농구', '배구', '수영', '줄넘기', '스키', '썰매', '자전거', '그네', '미끄럼틀', '시소', '연날리기', '팽이|팽이치기', '윷놀이', '줄다리기', '달리기', '태권도', '볼링', '탁구', '배드민턴', '숨바꼭질', '눈싸움', '눈사람', '낚시', '캠핑', '등산', '훌라후프', '공기놀이', '비석치기', '제기차기', '딱지치기', '씨름', '스케이트'] },
  nature: { label: '🌈 자연·날씨', words: ['해|태양', '달', '별', '구름', '비', '눈', '무지개', '번개', '바람', '산', '바다', '섬', '강', '폭포', '화산', '나무', '꽃', '해바라기', '선인장', '단풍|단풍잎', '지구', '태풍', '파도', '사막', '동굴', '고드름', '눈사태', '나뭇잎', '열매', '연못', '우주', '별똥별'] },
  place: { label: '🚌 장소·탈것', words: ['학교', '병원', '놀이공원|놀이동산', '동물원', '도서관', '수영장', '집', '성', '등대', '다리', '기차', '버스', '비행기', '배', '자동차', '헬리콥터', '로켓', '소방차', '구급차', '오토바이', '잠수함', '열기구', '트럭', '지하철', '운동장', '교실', '시장', '경찰차', '캠핑카', '공항'] },
  proverb: { label: '📜 속담', words: [
    '가는 말이 고와야 오는 말이 곱다', '고래 싸움에 새우 등 터진다', '원숭이도 나무에서 떨어진다', '소 잃고 외양간 고친다',
    '그림의 떡', '누워서 떡 먹기', '하늘의 별 따기', '낮말은 새가 듣고 밤말은 쥐가 듣는다', '바늘 도둑이 소도둑 된다',
    '개구리 올챙이 적 생각 못 한다', '우물 안 개구리', '빈 수레가 요란하다', '등잔 밑이 어둡다', '세 살 버릇 여든까지 간다',
    '호랑이도 제 말 하면 온다', '작은 고추가 맵다', '꿩 먹고 알 먹는다', '금강산도 식후경', '백지장도 맞들면 낫다',
    '티끌 모아 태산', '돌다리도 두들겨 보고 건너라', '발 없는 말이 천 리 간다', '사공이 많으면 배가 산으로 간다',
    '믿는 도끼에 발등 찍힌다', '닭 쫓던 개 지붕 쳐다본다', '하룻강아지 범 무서운 줄 모른다', '열 번 찍어 안 넘어가는 나무 없다',
    '눈 감으면 코 베어 간다', '벼는 익을수록 고개를 숙인다', '마른하늘에 날벼락',
  ] },
};
const DRAW_TOPIC_KEYS = Object.keys(DRAW_TOPICS);
const DRAW_DEFAULT_TOPICS = 'animal,food,thing,sport';

/** 주제 목록 정리: 'animal,food' → ['animal','food'] (custom = 선생님 문제) */
function drawTopicList(v) {
  const ok = [...DRAW_TOPIC_KEYS, 'custom'];
  const out = String(v || '').split(',').map((x) => x.trim()).filter((x, i, a) => ok.includes(x) && a.indexOf(x) === i);
  return out;
}
/** 선생님이 쓴 문제 목록 (줄바꿈·쉼표로 나눠요) */
function drawCustomList(text) {
  return String(text || '').split(/[\n,，]/).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 30)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 200);
}
/** 고를 수 있는 제시어 전체: [{ topic, word, alts:[정답들] }] */
function drawWordPool(settings) {
  const topics = drawTopicList(settings.drawTopics);
  const custom = drawCustomList(settings.drawWords);
  const pool = [];
  for (const t of topics) {
    const list = t === 'custom' ? custom : DRAW_TOPICS[t].words;
    for (const w of list) {
      const alts = w.split('|').map((x) => x.trim()).filter(Boolean);
      if (alts.length) pool.push({ topic: t, word: alts[0], alts });
    }
  }
  return pool;
}
function drawTopicLabel(t) { return t === 'custom' ? '🧑‍🏫 선생님 문제' : DRAW_TOPICS[t] ? DRAW_TOPICS[t].label : ''; }

/** 정답 비교용: 띄어쓰기·문장부호 빼고 소문자 */
function drawNorm(s) { return String(s || '').toLowerCase().replace(/[\s.,!?~'"`·…\-_()[\]{}:;]/g, ''); }
function drawIsAnswer(guess, alts) { const g = drawNorm(guess); return !!g && alts.some((a) => drawNorm(a) === g); }

/* ---------------- 정답 모양: '○○ ○이 ○○○' ----------------
   글자 수와 띄어쓰기를 보여 줘요. 속담처럼 낱말이 3개 이상인 문장은 낱말 끝의 조사(은·는·이·가…)와 마지막 '다'를 보여 줘요. */
const DRAW_JOSA = ['은', '는', '이', '가', '을', '를', '에', '도', '의', '로', '와', '과'];
function drawMask(word) {
  const words = String(word).split(' ');
  const sentence = words.length >= 3;
  return words.map((w, wi) => [...w].map((ch, ci) => {
    if (!/[가-힣a-zA-Z0-9]/.test(ch)) return ch;
    if (sentence && w.length >= 2 && ci === w.length - 1 && (DRAW_JOSA.includes(ch) || (wi === words.length - 1 && ch === '다'))) return ch;
    return '○';
  }).join('')).join(' ');
}
/** 힌트: 낱말마다 첫 글자를 보여 줘요 (한 글자 낱말은 그대로 둬요)
    속담처럼 긴 문장은 조사가 이미 보이니까 첫 낱말과 마지막 낱말의 첫 글자만 보여 줘요 */
function drawHintMask(word, mask) {
  const ws = String(word).split(' '), ms = String(mask).split(' ');
  const sentence = ws.length >= 3;
  const first = ws.findIndex((w) => [...w].length >= 2);
  return ms.map((m, i) => {
    const w = ws[i] || '';
    if ([...w].length < 2) return m;
    if (sentence && i !== first && i !== ws.length - 1) return m;
    return [...w][0] + [...m].slice(1).join('');
  }).join(' ');
}
function drawMaskHtml(mask) {
  return `<span class="dw-mask">${String(mask || '').split(' ').map((w) => `<span class="dw-mw">${[...w].map((ch) => `<i class="${ch === '○' ? 'blank' : 'shown'}">${ch === '○' ? '' : esc(ch)}</i>`).join('')}</span>`).join('')}</span>`;
}
function drawLetterCount(word) { return [...String(word || '').replace(/\s/g, '')].length; }

/* ---------------- 점수 ----------------
   맞힌 사람: 40~100점(빨리 맞힐수록) + 1·2·3등 보너스 30·20·10
   그린 사람: 맞힌 친구 비율 × 150점 (+ 모두 맞히면 30점) */
function drawGuessPoints(order, remainFrac) {
  const base = 40 + Math.round(60 * Math.max(0, Math.min(1, remainFrac)));
  return base + ([30, 20, 10][order - 1] || 0);
}
function drawDrawerPoints(solved, guessers) {
  if (!guessers || !solved) return 0;
  return Math.round(150 * solved / guessers) + (solved >= guessers ? 30 : 0);
}

/* ---------------- 그림판 ---------------- */
const DRAW_COLORS = ['#222222', '#e03131', '#f08c00', '#fcc419', '#2f9e44', '#1c7ed6', '#7048e8', '#9c5a2c', '#f783ac'];
const DRAW_SIZES = [[6, '가늘게'], [14, '보통'], [30, '굵게']];
const DRAW_ERASER = '#ffffff';

/** 그림 조각들 → 지금 보이는 조각 목록 (전체 지우기·되돌리기 반영) */
function drawVisible(list) {
  let out = [];
  for (const c of list) {
    if (!c) continue;
    if (c.k === 'clear') out = [];
    else if (c.k === 'undo') {
      const last = out.reduce((m, x) => Math.max(m, Number(x.s) || 0), -1);
      if (last >= 0) out = out.filter((x) => Number(x.s) !== last);
    } else if (typeof c.p === 'string') out.push(c);
  }
  return out;
}
const drawPts = (p) => String(p || '').split(' ').map((xy) => xy.split(',').map(Number)).filter((a) => a.length === 2 && a.every(Number.isFinite));

class DrawBoard {
  /** opts: { editable, onChunk(chunk) → 저장 key (그리는 사람), tool: { c, w } } */
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = opts;
    this.chunks = new Map();     // key → 조각
    this.drawn = [];             // 그려진 key 순서
    this.tool = opts.tool || { c: DRAW_COLORS[0], w: DRAW_SIZES[1][0] };
    this.editable = !!opts.editable;
    el.classList.add('dw-board');
    el.innerHTML = '<canvas></canvas>';
    this.cv = el.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.scale = 1;
    this.resize = () => this.fit();
    if (window.ResizeObserver) { this.ro = new ResizeObserver(this.resize); this.ro.observe(el); } else window.addEventListener('resize', this.resize);
    this.fit();
    this.bindDraw();
  }
  destroy() {
    if (this.ro) this.ro.disconnect(); else window.removeEventListener('resize', this.resize);
    clearInterval(this.flushT);
    this.el.innerHTML = '';
  }
  setEditable(on) { this.editable = !!on; this.el.classList.toggle('dw-edit', this.editable); if (!on) this.endStroke(); }
  fit() {
    const w = Math.max(10, this.el.clientWidth);
    const h = Math.round(w * DRAW_H / DRAW_W);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.style.height = h + 'px';
    if (this.cv.width !== Math.round(w * dpr)) {
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
      this.scale = (w * dpr) / DRAW_W;
      this.redraw();
    }
  }
  clearCanvas() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(0, 0, this.cv.width, this.cv.height);
  }
  paint(c) {
    const pts = drawPts(c.p);
    if (!pts.length) return;
    const k = this.scale, ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = ctx.fillStyle = c.c || '#222';
    ctx.lineWidth = Math.max(1, (Number(c.w) || 10) * k);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (pts.length === 1) {
      ctx.beginPath(); ctx.arc(pts[0][0] * k, pts[0][1] * k, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * k, pts[0][1] * k);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * k, pts[i][1] * k);
    ctx.stroke();
  }
  redraw() {
    this.clearCanvas();
    const keys = [...this.chunks.keys()].sort();
    for (const c of drawVisible(keys.map((k) => this.chunks.get(k)))) this.paint(c);
    if (this.cur && this.cur.pts.length) this.paint({ c: this.cur.c, w: this.cur.w, p: this.cur.pts.map((q) => q.join(',')).join(' ') });
    this.drawn = keys;
  }
  /** 새 차례: 다 지우기 */
  reset() { this.chunks.clear(); this.drawn = []; this.cur = null; this.redraw(); }
  /** 서버에서 받은 조각들 (객체 key → 조각) */
  load(obj) {
    const keys = Object.keys(obj || {}).sort();
    let fresh = [];
    for (const k of keys) if (!this.chunks.has(k)) { this.chunks.set(k, obj[k]); fresh.push(k); }
    if (!fresh.length) return;
    const last = this.drawn.length ? this.drawn[this.drawn.length - 1] : '';
    // 순서대로 뒤에 붙는 보통 획이면 바로 그리고, 지우기·되돌리기가 있거나 순서가 섞이면 처음부터 다시 그려요
    if (fresh[0] > last && fresh.every((k) => !this.chunks.get(k).k)) {
      for (const k of fresh) this.paint(this.chunks.get(k));
      this.drawn.push(...fresh);
    } else this.redraw();
  }
  maxKey() { let m = -1; for (const k of this.chunks.keys()) m = Math.max(m, Number(k)); return m; }
  maxStroke() { let m = -1; for (const c of this.chunks.values()) if (c && !c.k) m = Math.max(m, Number(c.s) || 0); return m; }
  /** 그리는 사람이 보낸 조각을 바로 반영 (서버에 다시 받아도 겹쳐 그리지 않게) */
  addLocal(key, chunk, paint) {
    this.chunks.set(key, chunk);
    if (chunk.k) this.redraw();
    else { if (paint) this.paint(chunk); this.drawn.push(key); }
  }
  hasInk() { return drawVisible([...this.chunks.keys()].sort().map((k) => this.chunks.get(k))).length > 0; }

  /* ----- 그리기 ----- */
  pos(e) {
    const r = this.cv.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(DRAW_W, (e.clientX - r.left) / r.width * DRAW_W)));
    const y = Math.round(Math.max(0, Math.min(DRAW_H, (e.clientY - r.top) / r.height * DRAW_H)));
    return [x, y];
  }
  bindDraw() {
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.editable || (e.button != null && e.button > 0)) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
      this.endStroke();
      const p = this.pos(e);
      this.strokeNo = Math.max(this.strokeNo == null ? -1 : this.strokeNo, this.maxStroke()) + 1;
      this.cur = { id: e.pointerId, s: this.strokeNo, c: this.tool.c, w: this.tool.w, pts: [p], sent: 0 };
      this.paint({ c: this.cur.c, w: this.cur.w, p: p.join(',') });
      clearInterval(this.flushT);
      this.flushT = setInterval(() => this.flush(), 100);
    });
    const move = (e) => {
      const cur = this.cur;
      if (!cur || e.pointerId !== cur.id) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) {
        const p = this.pos(ev), q = cur.pts[cur.pts.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) continue;
        cur.pts.push(p);
        this.paint({ c: cur.c, w: cur.w, p: `${q.join(',')} ${p.join(',')}` });
      }
    };
    cv.addEventListener('pointermove', move);
    const up = (e) => { if (this.cur && e.pointerId === this.cur.id) this.endStroke(); };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('lostpointercapture', up);
  }
  /** 아직 안 보낸 점들을 조각으로 보내요 (앞 조각의 마지막 점부터 이어서) */
  flush() {
    const cur = this.cur;
    if (!cur || !this.opts.onChunk) return;
    if (cur.sent >= cur.pts.length) return;
    const from = cur.sent === 0 ? 0 : cur.sent - 1;
    const chunk = { s: cur.s, c: cur.c, w: cur.w, p: cur.pts.slice(from).map((q) => q.join(',')).join(' ') };
    cur.sent = cur.pts.length;
    const key = this.opts.onChunk(chunk);
    if (key != null) { this.chunks.set(key, chunk); this.drawn.push(key); }
  }
  endStroke() {
    if (!this.cur) return;
    this.flush();
    clearInterval(this.flushT);
    this.cur = null;
  }
  /** 되돌리기·전체 지우기 */
  command(k) {
    this.endStroke();
    if (!this.opts.onChunk) return;
    const chunk = { k };
    const key = this.opts.onChunk(chunk);
    if (key != null) this.addLocal(key, chunk);
  }
}

/** 그리는 사람 도구 모음 HTML */
function drawToolsHtml(tool) {
  return `<div class="dw-tools">
    <div class="dw-colors">${DRAW_COLORS.map((c) => `<button type="button" class="dw-color ${tool.c === c ? 'on' : ''}" data-c="${c}" style="--c:${c}" aria-label="색"></button>`).join('')}
      <button type="button" class="dw-eraser ${tool.c === DRAW_ERASER ? 'on' : ''}" data-c="${DRAW_ERASER}" title="지우개">🧽</button></div>
    <div class="dw-sizes">${DRAW_SIZES.map(([w, t]) => `<button type="button" class="dw-size ${tool.w === w ? 'on' : ''}" data-w="${w}" title="${t}"><i style="--w:${Math.max(4, w / 2)}px"></i></button>`).join('')}
      <button type="button" class="btn ghost small" data-cmd="undo">↩ 되돌리기</button>
      <button type="button" class="btn ghost small danger" data-cmd="clear">🗑 다 지우기</button></div>
  </div>`;
}
