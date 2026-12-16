/* ===========================================================
   🔔 브레인벨 (반 전체가 함께하는 두뇌 순발력 게임)
   - 모두에게 같은 카드 화면이 나오고, 일정 시간마다 카드가 바뀌어요
   - 라운드마다 미션(종을 누르는 조건)이 있어요. 조건이 맞는 순간 🔔 종을 눌러요!
   - 맞게 누른 사람 중 빠른 순서로 1~5등까지 5·4·3·2·1점 (6등부터는 정답만 기록)
   - 잘못 누르면 점수는 그대로지만 그 라운드에서는 더 누를 수 없어요 (마구 누르기 방지)
   - 정답 카드는 1~7번째 중 아무 때나, 카드마다 보이는 시간도 조금씩 달라요 (박자로 눈치채지 못하게)
   - 빠르기는 '내 화면에 카드가 나온 뒤 누를 때까지 걸린 시간'으로 재요 (인터넷 속도 차이가 끼어들지 않게)

   rooms/{코드}/bell/round  { rk, n, ms(미션), seed, lv(난이도 0~1), tg(목표: 곱셈·동전·시계), startAt, step, hit(정답 화면 번호),
                              ds(화면마다 보이는 시간 ms), tail, dec(함정 화면 번호들), hitEnd, endAt, phase: play|reveal, res, nextAt }
   rooms/{코드}/bell/press/{rk}/{uid}_{화면번호}  { rt: 반응 시간(ms), t: 서버 시각 }  (화면마다 한 번, 본인만)
   화면은 seed로 모두의 기기에서 똑같이 만들어요. 정답 화면은 라운드의 마지막 화면 하나예요.
   =========================================================== */

/* ---------------- 재료 ---------------- */
const BELL_COL = {
  r: { hex: '#ef4444', name: '빨강', dot: '🔴' },
  b: { hex: '#3b82f6', name: '파랑', dot: '🔵' },
  g: { hex: '#22c55e', name: '초록', dot: '🟢' },
  y: { hex: '#eab308', name: '노랑', dot: '🟡' },
  p: { hex: '#a855f7', name: '보라', dot: '🟣' },
  o: { hex: '#f97316', name: '주황', dot: '🟠' },
  k: { hex: '#ec4899', name: '분홍', dot: '🌸' },
  s: { hex: '#0ea5e9', name: '하늘', dot: '💧' },
};
const BELL_COL_KEYS = Object.keys(BELL_COL);
/** 색 미션은 헷갈리지 않는 6가지 색만 (파랑·하늘, 빨강·분홍처럼 비슷한 색은 빼요) */
const BELL_COL_CLEAR = ['r', 'b', 'g', 'y', 'p', 'o'];
const BELL_FRUITS = [['🍓', '딸기'], ['🍌', '바나나'], ['🍇', '포도'], ['🍊', '귤'], ['🍎', '사과'], ['🍉', '수박']];
const BELL_SHAPES = {
  circle: { name: '동그라미', svg: '<circle cx="50" cy="50" r="40"/>' },
  tri: { name: '세모', svg: '<path d="M50 10 92 86H8z"/>' },
  sq: { name: '네모', svg: '<rect x="12" y="12" width="76" height="76" rx="6"/>' },
  star: { name: '별', svg: '<path d="m50 6 12.6 27.5 30 3.4-22.4 20.3 6.3 29.6L50 71.6 23.5 86.8l6.3-29.6L7.4 36.9l30-3.4z"/>' },
  dia: { name: '마름모', svg: '<path d="M50 6 92 50 50 94 8 50z"/>' },
  heart: { name: '하트', svg: '<path d="M50 88S8 62 8 34a20 20 0 0 1 42-10 20 20 0 0 1 42 10c0 28-42 54-42 54z"/>' },
};
const BELL_SHAPE_KEYS = Object.keys(BELL_SHAPES);
const BELL_PETS = ['🐶', '🐱', '🐰', '🐻'];
const BELL_ANIMALS = ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐤', '🦆', '🐙'];
const BELL_COINS = [10, 50, 100, 500];
/** 주사위 눈 위치 (100×100) */
const BELL_PIPS = {
  1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[25, 25], [50, 50], [75, 75]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[29, 22], [71, 22], [29, 50], [71, 50], [29, 78], [71, 78]],
};
/** 등수 표시 */
const bellMedal = (o) => ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'][o - 1] || '✅';
/** 1~5등 점수 */
const BELL_PTS = [5, 4, 3, 2, 1];

/* ---------------- 작은 도우미 ---------------- */
function bellRng(rnd) {
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return { rnd, int, pick, shuffle };
}
const bellCount = (list, key) => { const m = {}; list.forEach((x, i) => { const k = key(x); (m[k] = m[k] || []).push(i); }); return m; };
const bellNums = (s) => s.cards.filter((c) => c.t === 'n').map((c) => c.v);
const bellSum = (a) => a.reduce((x, y) => x + y, 0);
/** 카드 목록을 섞어서 화면으로 */
const bellScreen = (g, cards) => ({ cards: g.shuffle(cards) });
/** 1~max 숫자 k개로 합 total 만들기 (안 되면 null) */
function bellParts(g, total, k, max = 9) {
  for (let t = 0; t < 80; t++) {
    const a = [];
    let left = total;
    for (let i = 0; i < k - 1; i++) { const v = g.int(1, Math.max(1, Math.min(max, left - (k - 1 - i)))); a.push(v); left -= v; }
    if (left >= 1 && left <= max) { a.push(left); return a; }
  }
  return null;
}
/** 동전 L개로 tg원 만드는 방법들 */
function bellCoinSets(tg, L) {
  const out = [];
  for (let a = 0; a <= L; a++) for (let b = 0; a + b <= L; b++) for (let c = 0; a + b + c <= L; c++) {
    const d = L - a - b - c;
    if (a * 500 + b * 100 + c * 50 + d * 10 === tg) out.push([...Array(a).fill(500), ...Array(b).fill(100), ...Array(c).fill(50), ...Array(d).fill(10)]);
  }
  return out;
}
const bellCoinCards = (vals) => vals.map((v) => ({ t: 'o', v }));
const bellCoinSum = (s) => bellSum(s.cards.filter((c) => c.t === 'o').map((c) => c.v));

/* ---------------- 미션 ----------------
   g: 모드(묶음) · n: 카드 수 [쉬움, 어려움] · slow: 생각할 시간이 더 필요한 미션은 화면을 조금 더 길게
   rand(ctx): 아무 화면 · fit(ctx): 조건에 맞는 화면 · check(화면, 앞 화면, 목표) → { ok, why, hl: 강조할 카드 } */
const BELL_MISSIONS = {
  fruit5: {
    g: 'fruit', icon: '🍓', n: [9, 14], slow: 1.15,
    text: () => '같은 과일이 <b>딱 5개</b>면 땡!',
    rand({ g, L }) { const fs = g.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 4); return bellScreen(g, Array.from({ length: L }, () => ({ t: 'f', v: g.pick(fs) }))); },
    fit({ g, L }) {
      const fs = g.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 4);
      const cards = Array.from({ length: 5 }, () => ({ t: 'f', v: fs[0] }));
      for (let i = 5; i < L; i++) cards.push({ t: 'f', v: g.pick(fs.slice(1)) });
      return bellScreen(g, cards);
    },
    check(s) {
      for (const [v, idx] of Object.entries(bellCount(s.cards.filter((c) => c.t === 'f'), (c) => c.v))) {
        if (idx.length === 5) { const f = BELL_FRUITS[v]; return { ok: true, why: `${f[0]} ${f[1]} 5개!`, hl: s.cards.map((c, i) => (c.t === 'f' && String(c.v) === v ? i : -1)).filter((i) => i >= 0) }; }
      }
      return { ok: false };
    },
  },
  sum10: {
    g: 'num', icon: '🔢', n: [6, 10], slow: 1.4,
    text: () => '같은 색 숫자를 더해서 <b>10</b>이면 땡!',
    rand({ g, L }) { const cs = g.shuffle(['r', 'b', 'g', 'y', 'p']).slice(0, 4); return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9), c: g.pick(cs) }))); },
    fit({ g, L }) {
      const cs = g.shuffle(['r', 'b', 'g', 'y', 'p']).slice(0, 4);
      const parts = bellParts(g, 10, g.int(2, Math.min(4, L - 2))) || [3, 7];
      const cards = parts.map((v) => ({ t: 'n', v, c: cs[0] }));
      while (cards.length < L) cards.push({ t: 'n', v: g.int(1, 9), c: g.pick(cs.slice(1)) });
      return bellScreen(g, cards);
    },
    check(s) {
      const by = bellCount(s.cards, (c) => c.c);
      for (const [c, idx] of Object.entries(by)) {
        const vals = idx.map((i) => s.cards[i].v);
        if (c !== 'undefined' && bellSum(vals) === 10) return { ok: true, why: `${BELL_COL[c].dot} ${BELL_COL[c].name} ${vals.join(' + ')} = 10`, hl: idx };
      }
      return { ok: false };
    },
  },
  shape4: {
    g: 'shape', icon: '🔷', n: [8, 12], slow: 1.1,
    text: () => '같은 도형이 <b>딱 4개</b>면 땡!',
    rand({ g, L }) { const ks = g.shuffle(BELL_SHAPE_KEYS).slice(0, 5); return bellScreen(g, Array.from({ length: L }, () => ({ t: 's', v: g.pick(ks), c: g.pick(BELL_COL_KEYS) }))); },
    fit({ g, L }) {
      const ks = g.shuffle(BELL_SHAPE_KEYS).slice(0, 5);
      const cards = Array.from({ length: 4 }, () => ({ t: 's', v: ks[0], c: g.pick(BELL_COL_KEYS) }));
      while (cards.length < L) cards.push({ t: 's', v: g.pick(ks.slice(1)), c: g.pick(BELL_COL_KEYS) });
      return bellScreen(g, cards);
    },
    check(s) {
      for (const [v, idx] of Object.entries(bellCount(s.cards, (c) => c.v))) if (idx.length === 4) return { ok: true, why: `${BELL_SHAPES[v].name} 4개!`, hl: idx };
      return { ok: false };
    },
  },
  shapesAll: {
    g: 'shape', icon: '🔷', n: [4, 6], slow: 1,
    text: () => '도형이 <b>모두 다르면</b> 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 's', v: g.pick(BELL_SHAPE_KEYS), c: g.pick(BELL_COL_KEYS) }))); },
    fit({ g, L }) { return bellScreen(g, g.shuffle(BELL_SHAPE_KEYS).slice(0, L).map((v) => ({ t: 's', v, c: g.pick(BELL_COL_KEYS) }))); },
    check(s) { return new Set(s.cards.map((c) => c.v)).size === s.cards.length ? { ok: true, why: '도형이 모두 달라요!', hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  mult: {
    g: 'mult', icon: '✖️', n: [5, 7], slow: 1.35,
    text: (r) => `곱해서 <b>🎯 ${r.tg}</b> 되는 두 수가 있으면 땡!`,
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L, tg }) {
      const pairs = [];
      for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (a * b === tg) pairs.push([a, b]);
      const [a, b] = g.pick(pairs.length ? pairs : [[1, 1]]);
      const cards = [{ t: 'n', v: a }, { t: 'n', v: b }];
      while (cards.length < L) cards.push({ t: 'n', v: g.int(1, 9) });
      return bellScreen(g, cards);
    },
    check(s, prev, tg) {
      const c = s.cards;
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (c[i].v * c[j].v === tg) return { ok: true, why: `${c[i].v} × ${c[j].v} = ${tg}`, hl: [i, j] };
      return { ok: false };
    },
  },
  colorAll: {
    g: 'color', icon: '🌈', n: [4, 6], slow: 1,
    text: () => '카드 색깔이 <b>모두 다르면</b> 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'c', c: g.pick(BELL_COL_CLEAR) }))); },
    fit({ g, L }) { return bellScreen(g, g.shuffle(BELL_COL_CLEAR).slice(0, L).map((c) => ({ t: 'c', c }))); },
    check(s) { return new Set(s.cards.map((c) => c.c)).size === s.cards.length ? { ok: true, why: '색깔이 모두 달라요!', hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  color5: {
    g: 'color', icon: '🌈', n: [8, 11], slow: 1.05,
    text: () => '같은 색이 <b>5개 이상</b>이면 땡!',
    rand({ g, L }) { const cs = g.shuffle(BELL_COL_CLEAR).slice(0, 4); return bellScreen(g, Array.from({ length: L }, () => ({ t: 'c', c: g.pick(cs) }))); },
    fit({ g, L }) {
      const cs = g.shuffle(BELL_COL_CLEAR).slice(0, 4);
      const cards = Array.from({ length: g.int(5, 6) }, () => ({ t: 'c', c: cs[0] }));
      while (cards.length < L) cards.push({ t: 'c', c: g.pick(cs.slice(1)) });
      return bellScreen(g, cards);
    },
    check(s) {
      for (const [c, idx] of Object.entries(bellCount(s.cards, (x) => x.c))) if (idx.length >= 5) return { ok: true, why: `${BELL_COL[c].dot} ${BELL_COL[c].name} ${idx.length}개!`, hl: idx };
      return { ok: false };
    },
  },
  memory: {
    g: 'memory', icon: '🧠', n: [1, 1], slow: 0.9, memo: true,
    text: () => '<b>바로 전 카드와 똑같은</b> 카드가 나오면 땡!',
    rand({ g, prev }) {
      // 반쯤은 앞 카드와 한 가지만 달라요 (헷갈리게)
      const p = prev && prev.cards[0];
      if (p && g.rnd() < 0.5) return { cards: [g.rnd() < 0.5 ? { t: 'm', v: g.int(0, 3), c: p.c } : { t: 'm', v: p.v, c: g.pick(['r', 'b', 'g']) }] };
      return { cards: [{ t: 'm', v: g.int(0, 3), c: g.pick(['r', 'b', 'g']) }] };
    },
    fit({ g, prev }) { return { cards: [prev ? { ...prev.cards[0] } : { t: 'm', v: g.int(0, 3), c: 'r' }] }; },
    check(s, prev) {
      const a = s.cards[0], b = prev && prev.cards[0];
      return b && a.v === b.v && a.c === b.c ? { ok: true, why: '바로 전 카드와 똑같아요!', hl: [0] } : { ok: false };
    },
  },
  sumSame: {
    g: 'memory', icon: '🧠', n: [3, 4], slow: 1.35, memo: true,
    text: () => '<b>바로 전 화면과 숫자 합이 같으면</b> 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L, prev }) {
      const target = prev ? bellSum(bellNums(prev)) : 15;
      const parts = bellParts(g, target, L);
      return parts ? bellScreen(g, parts.map((v) => ({ t: 'n', v }))) : this.rand({ g, L });
    },
    check(s, prev) {
      if (!prev) return { ok: false };
      const a = bellSum(bellNums(s)), b = bellSum(bellNums(prev));
      return a === b ? { ok: true, why: `전 화면 합 ${b} = 지금 합 ${bellNums(s).join(' + ')} = ${a}`, hl: s.cards.map((_, i) => i) } : { ok: false };
    },
  },
  total20: {
    g: 'rule', icon: '🔍', n: [4, 5], slow: 1.4,
    text: () => '숫자를 모두 더해서 <b>20</b>이면 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L }) { return bellScreen(g, (bellParts(g, 20, L) || [9, 9, 2]).map((v) => ({ t: 'n', v }))); },
    check(s) { const a = bellNums(s); return bellSum(a) === 20 ? { ok: true, why: `${a.join(' + ')} = 20`, hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  oddMore: {
    g: 'rule', icon: '🔍', n: [6, 8], slow: 1.2,
    text: () => '<b>홀수</b>가 짝수보다 많으면 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L }) {
      const odd = g.int(Math.floor(L / 2) + 1, Math.min(L, Math.floor(L / 2) + 2));
      return bellScreen(g, Array.from({ length: L }, (_, i) => ({ t: 'n', v: i < odd ? g.pick([1, 3, 5, 7, 9]) : g.pick([2, 4, 6, 8]) })));
    },
    check(s) {
      const a = bellNums(s), o = a.filter((v) => v % 2).length, e = a.length - o;
      return o > e ? { ok: true, why: `홀수 ${o}개 > 짝수 ${e}개`, hl: s.cards.map((c, i) => (c.v % 2 ? i : -1)).filter((i) => i >= 0) } : { ok: false };
    },
  },
  triple: {
    g: 'rule', icon: '🔍', n: [6, 9], slow: 1.15,
    text: () => '같은 숫자가 <b>딱 3개</b>면 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L }) {
      const x = g.int(1, 9);
      const cards = [1, 2, 3].map(() => ({ t: 'n', v: x }));
      while (cards.length < L) { const v = g.int(1, 9); if (v !== x) cards.push({ t: 'n', v }); }
      return bellScreen(g, cards);
    },
    check(s) {
      for (const [v, idx] of Object.entries(bellCount(s.cards, (c) => c.v))) if (idx.length === 3) return { ok: true, why: `숫자 ${v}가 3개!`, hl: idx };
      return { ok: false };
    },
  },
  diff5: {
    g: 'rule', icon: '🔍', n: [4, 6], slow: 1.3,
    text: () => '가장 큰 수 − 가장 작은 수 = <b>5</b>면 땡!',
    rand({ g, L }) { return bellScreen(g, Array.from({ length: L }, () => ({ t: 'n', v: g.int(1, 9) }))); },
    fit({ g, L }) {
      const lo = g.int(1, 4), hi = lo + 5;
      const cards = [{ t: 'n', v: lo }, { t: 'n', v: hi }];
      while (cards.length < L) cards.push({ t: 'n', v: g.int(lo, hi) });
      return bellScreen(g, cards);
    },
    check(s) {
      const a = bellNums(s), hi = Math.max(...a), lo = Math.min(...a);
      return hi - lo === 5 ? { ok: true, why: `${hi} − ${lo} = 5`, hl: s.cards.map((c, i) => (c.v === hi || c.v === lo ? i : -1)).filter((i) => i >= 0) } : { ok: false };
    },
  },
  order: {
    g: 'rule', icon: '🔍', n: [3, 4], slow: 1.15,
    text: () => '숫자가 <b>작은 수부터 차례대로</b> 놓여 있으면 땡!',
    rand({ g, L }) {
      const a = g.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, L).sort((x, y) => x - y);
      if (g.rnd() < 0.65) { const i = g.int(0, L - 2); [a[i], a[i + 1]] = [a[i + 1], a[i]]; }   // 딱 한 군데만 뒤바뀐 헷갈리는 화면
      else a.reverse();
      return { cards: a.map((v) => ({ t: 'n', v })) };
    },
    fit({ g, L }) { return { cards: g.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, L).sort((x, y) => x - y).map((v) => ({ t: 'n', v })) }; },
    check(s) {
      const a = bellNums(s);
      return a.every((v, i) => i === 0 || a[i - 1] < v) ? { ok: true, why: `${a.join(' < ')} 차례대로!`, hl: s.cards.map((_, i) => i) } : { ok: false };
    },
  },
  maxRed: {
    g: 'num', icon: '🔢', n: [4, 7], slow: 1.2,
    text: () => '<b>가장 큰 수</b>가 🔴 빨간색이면 땡!',
    rand({ g, L }) { return { cards: g.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, L).map((v) => ({ t: 'n', v, c: g.pick(['r', 'r', 'b', 'g', 'y']) })) }; },
    fit({ g, L }) {
      const vs = g.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, L), mx = Math.max(...vs);
      return { cards: vs.map((v) => ({ t: 'n', v, c: v === mx ? 'r' : g.pick(['r', 'b', 'g', 'y']) })) };
    },
    check(s) {
      const a = bellNums(s), mx = Math.max(...a), i = s.cards.findIndex((c) => c.v === mx);
      return s.cards[i].c === 'r' ? { ok: true, why: `가장 큰 수 ${mx}가 🔴 빨간색!`, hl: [i] } : { ok: false };
    },
  },
  dice10: {
    g: 'dice', icon: '🎲', n: [2, 3], slow: 1.25,
    text: () => '주사위 눈을 모두 더해서 <b>10</b>이면 땡!',
    rand({ g, L }) { return { cards: Array.from({ length: L }, () => ({ t: 'd', v: g.int(1, 6) })) }; },
    fit({ g, L }) { return bellScreen(g, (bellParts(g, 10, L, 6) || [4, 6]).map((v) => ({ t: 'd', v }))); },
    check(s) {
      const a = s.cards.map((c) => c.v);
      return bellSum(a) === 10 ? { ok: true, why: `${a.join(' + ')} = 10`, hl: s.cards.map((_, i) => i) } : { ok: false };
    },
  },
  diceSame: {
    g: 'dice', icon: '🎲', n: [3, 5], slow: 1,
    text: () => '주사위 눈이 <b>모두 같으면</b> 땡!',
    rand({ g, L }) {
      const x = g.int(1, 6);
      if (g.rnd() < 0.7) { const cards = Array.from({ length: L }, () => ({ t: 'd', v: x })); cards[g.int(0, L - 1)] = { t: 'd', v: g.pick([1, 2, 3, 4, 5, 6].filter((v) => v !== x)) }; return { cards }; }
      return { cards: Array.from({ length: L }, () => ({ t: 'd', v: g.int(1, 6) })) };
    },
    fit({ g, L }) { const x = g.int(1, 6); return { cards: Array.from({ length: L }, () => ({ t: 'd', v: x })) }; },
    check(s) { return new Set(s.cards.map((c) => c.v)).size === 1 ? { ok: true, why: `모두 ${s.cards[0].v}!`, hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  coinSum: {
    g: 'coin', icon: '🪙', n: [3, 5], slow: 1.5,
    text: (r) => `동전을 모두 더해서 <b>${r.tg}원</b>이면 땡!`,
    rand({ g, L, tg }) {
      const sets = tg ? bellCoinSets(tg, L) : [];
      if (sets.length && g.rnd() < 0.6) {   // 정답과 동전 하나만 다른 헷갈리는 화면
        const a = g.pick(sets).slice(), i = g.int(0, L - 1);
        a[i] = g.pick(BELL_COINS.filter((v) => v !== a[i]));
        return bellScreen(g, bellCoinCards(a));
      }
      return { cards: bellCoinCards(Array.from({ length: L }, () => g.pick([10, 50, 100, 100, 500]))) };
    },
    fit({ g, L, tg }) { const sets = bellCoinSets(tg, L); return bellScreen(g, bellCoinCards(sets.length ? g.pick(sets) : Array(L).fill(10))); },
    check(s, prev, tg) {
      const a = s.cards.map((c) => c.v);
      return bellCoinSum(s) === tg ? { ok: true, why: `${a.join(' + ')} = ${tg}원`, hl: s.cards.map((_, i) => i) } : { ok: false };
    },
  },
  arrowSame: {
    g: 'arrow', icon: '➡️', n: [4, 7], slow: 1.05,
    text: () => '화살표가 <b>모두 같은 방향</b>이면 땡!',
    rand({ g, L }) {
      const d = g.int(0, 3);
      const cards = Array.from({ length: L }, () => ({ t: 'a', v: d, c: g.pick(BELL_COL_CLEAR) }));
      for (let k = g.rnd() < 0.7 ? 1 : 2; k > 0; k--) cards[g.int(0, L - 1)].v = g.pick([0, 1, 2, 3].filter((v) => v !== d));
      return { cards };
    },
    fit({ g, L }) { const d = g.int(0, 3); return { cards: Array.from({ length: L }, () => ({ t: 'a', v: d, c: g.pick(BELL_COL_CLEAR) })) }; },
    check(s) { return new Set(s.cards.map((c) => c.v)).size === 1 ? { ok: true, why: '화살표가 모두 같은 방향!', hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  arrow4: {
    g: 'arrow', icon: '➡️', n: [4, 6], slow: 1.15,
    text: () => '<b>위·아래·왼쪽·오른쪽</b> 화살표가 모두 있으면 땡!',
    rand({ g, L }) { const ds = g.shuffle([0, 1, 2, 3]).slice(0, 3); return { cards: Array.from({ length: L }, () => ({ t: 'a', v: g.pick(ds), c: g.pick(BELL_COL_CLEAR) })) }; },
    fit({ g, L }) {
      const cards = [0, 1, 2, 3].map((v) => ({ t: 'a', v, c: g.pick(BELL_COL_CLEAR) }));
      while (cards.length < L) cards.push({ t: 'a', v: g.int(0, 3), c: g.pick(BELL_COL_CLEAR) });
      return bellScreen(g, cards);
    },
    check(s) { return new Set(s.cards.map((c) => c.v)).size === 4 ? { ok: true, why: '네 방향이 모두 있어요!', hl: s.cards.map((_, i) => i) } : { ok: false }; },
  },
  animalPair: {
    g: 'animal', icon: '🐼', n: [6, 12], slow: 1.3,
    text: () => '<b>똑같은 동물 2마리</b>가 있으면 땡!',
    rand({ g, L }) { return { cards: g.shuffle(BELL_ANIMALS.map((_, i) => i)).slice(0, L).map((v) => ({ t: 'e', v })) }; },
    fit({ g, L }) {
      const vs = g.shuffle(BELL_ANIMALS.map((_, i) => i)).slice(0, L - 1);
      return bellScreen(g, [...vs, vs[0]].map((v) => ({ t: 'e', v })));
    },
    check(s) {
      for (const [v, idx] of Object.entries(bellCount(s.cards, (c) => c.v))) if (idx.length >= 2) return { ok: true, why: `${BELL_ANIMALS[v]} ${idx.length}마리!`, hl: idx };
      return { ok: false };
    },
  },
  animalMore: {
    g: 'animal', icon: '🐼', n: [5, 9], slow: 1.15,
    text: () => '<b>동물</b>이 과일보다 많으면 땡!',
    rand({ g, L }) {
      const a = g.int(Math.max(1, Math.floor(L / 2) - 1), Math.floor(L / 2));
      return bellScreen(g, Array.from({ length: L }, (_, i) => (i < a ? { t: 'e', v: g.int(0, BELL_ANIMALS.length - 1) } : { t: 'f', v: g.int(0, BELL_FRUITS.length - 1) })));
    },
    fit({ g, L }) {
      const a = Math.floor(L / 2) + 1;
      return bellScreen(g, Array.from({ length: L }, (_, i) => (i < a ? { t: 'e', v: g.int(0, BELL_ANIMALS.length - 1) } : { t: 'f', v: g.int(0, BELL_FRUITS.length - 1) })));
    },
    check(s) {
      const an = s.cards.filter((c) => c.t === 'e').length, fr = s.cards.length - an;
      return an > fr ? { ok: true, why: `동물 ${an} > 과일 ${fr}`, hl: s.cards.map((c, i) => (c.t === 'e' ? i : -1)).filter((i) => i >= 0) } : { ok: false };
    },
  },
  clockAt: {
    g: 'clock', icon: '🕐', n: [2, 4], slow: 1.45,
    text: (r) => `<b>${r.tg}시 정각</b>을 가리키는 시계가 있으면 땡!`,
    rand({ g, L, tg }) {
      const one = () => {
        const k = g.rnd();
        if (k < 0.25) return { t: 'q', h: tg, m: 30 };                                    // 같은 시, 30분
        if (k < 0.45 && tg * 5 < 60) return { t: 'q', h: 12, m: tg * 5 };                 // 긴바늘이 그 숫자를 가리킴
        return { t: 'q', h: g.int(1, 12), m: g.pick([0, 0, 30]) };
      };
      return { cards: Array.from({ length: L }, one) };
    },
    fit({ g, L, tg }) {
      const cards = [{ t: 'q', h: tg, m: 0 }];
      while (cards.length < L) { const h = g.pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((x) => x !== tg)); cards.push({ t: 'q', h, m: g.pick([0, 30]) }); }
      return bellScreen(g, cards);
    },
    check(s, prev, tg) {
      const i = s.cards.findIndex((c) => c.h === tg && c.m === 0);
      return i >= 0 ? { ok: true, why: `${tg}시 정각!`, hl: [i] } : { ok: false };
    },
  },
  stroop: {
    g: 'stroop', icon: '🎨', n: [3, 6], slow: 1.25,
    text: () => '글자와 <b>글자 색깔이 같은</b> 카드가 있으면 땡!',
    rand({ g, L }) { return { cards: Array.from({ length: L }, () => { const v = g.pick(BELL_COL_CLEAR); return { t: 'w', v, c: g.pick(BELL_COL_CLEAR.filter((c) => c !== v)) }; }) }; },
    fit({ g, L }) {
      const v0 = g.pick(BELL_COL_CLEAR);
      const cards = [{ t: 'w', v: v0, c: v0 }];
      while (cards.length < L) { const v = g.pick(BELL_COL_CLEAR); cards.push({ t: 'w', v, c: g.pick(BELL_COL_CLEAR.filter((c) => c !== v)) }); }
      return bellScreen(g, cards);
    },
    check(s) {
      const idx = s.cards.map((c, i) => (c.v === c.c ? i : -1)).filter((i) => i >= 0);
      return idx.length ? { ok: true, why: `'${BELL_COL[s.cards[idx[0]].v].name}' 글자가 ${BELL_COL[s.cards[idx[0]].c].name}색!`, hl: idx } : { ok: false };
    },
  },
};
/** 🚨 함정: 조건이 맞아도 💣가 있으면 누르면 안 돼요 */
function bellTrap(baseId, icon) {
  const base = BELL_MISSIONS[baseId];
  return {
    g: 'trap', icon, n: base.n, slow: base.slow + 0.15, base: baseId,
    text: (r) => `${base.text(r)} <span class="bl-trap">단, 💣가 있으면 누르면 안 돼요!</span>`,
    gen(ctx) {
      const want = ctx.want;
      const s = bellMake(base, { ...ctx, want: want === 'no' ? 'no' : 'hit' });
      const cards = s.cards.slice();
      if (want === 'decoy' || (want === 'no' && ctx.g.rnd() < 0.4)) cards.splice(ctx.g.int(0, cards.length), 0, { t: 'b' });
      return { cards };
    },
    check(s, prev, tg) {
      const bomb = s.cards.findIndex((c) => c.t === 'b');
      if (bomb >= 0) return { ok: false, bomb: true, hl: [bomb] };
      return base.check({ cards: s.cards }, prev, tg);
    },
  };
}
BELL_MISSIONS.trapFruit = bellTrap('fruit5', '🚨');
BELL_MISSIONS.trapSum = bellTrap('sum10', '🚨');
BELL_MISSIONS.trapShape = bellTrap('shape4', '🚨');

/** 모드 (설정에서 골라요) */
const BELL_MODES = {
  mix: ['🌟', '미션 체인지'],
  fruit: ['🍓', '과일'], num: ['🔢', '숫자'], shape: ['🔷', '도형'], mult: ['✖️', '곱셈'],
  color: ['🌈', '컬러'], memory: ['🧠', '기억'], rule: ['🔍', '규칙'], trap: ['🚨', '함정'],
  dice: ['🎲', '주사위'], coin: ['🪙', '동전'], arrow: ['➡️', '화살표'], animal: ['🐼', '동물'], clock: ['🕐', '시계'], stroop: ['🎨', '글자색'],
};
function bellMissionsOf(mode) {
  const all = Object.keys(BELL_MISSIONS);
  if (!mode || mode === 'mix' || !BELL_MODES[mode]) return all;
  return all.filter((id) => BELL_MISSIONS[id].g === mode);
}

/** 조건에 맞는(want: hit) / 안 맞는(no) / 함정(decoy) 화면 만들기 */
function bellMake(m, ctx) {
  if (m.gen) return m.gen(ctx);
  const want = ctx.want === 'hit';
  let s = null;
  for (let i = 0; i < 400; i++) {
    s = want && m.fit && i < 40 ? m.fit(ctx) : m.rand(ctx);
    if (!!m.check(s, ctx.prev, ctx.tg).ok === want) return s;
  }
  return s;
}

/** 난이도(lv 0~1)에 따른 카드 수 */
const bellLen = (m, lv) => Math.round(m.n[0] + (m.n[1] - m.n[0]) * Math.max(0, Math.min(1, Number(lv) || 0)));
/** 라운드의 모든 화면 (모두의 기기에서 똑같이) */
const bellCache = new Map();
function bellScreens(round) {
  const key = `${round.rk}|${round.ms}|${round.seed}`;
  if (bellCache.has(key)) return bellCache.get(key);
  if (bellCache.size > 20) bellCache.clear();
  const m = BELL_MISSIONS[round.ms] || BELL_MISSIONS.sum10;
  const L = bellLen(m, round.lv);
  const dec = Object.values(round.dec || {}).map(Number);
  const list = [];
  for (let i = 0; i <= bellLast(round); i++) {
    const g = bellRng(mulberry32((round.seed ^ Math.imul(i + 1, 0x85EBCA6B)) | 0));
    const want = i === round.hit ? 'hit' : dec.includes(i) ? 'decoy' : 'no';
    list.push(bellMake(m, { g, L, want, prev: list[i - 1] || null, tg: round.tg }));
  }
  bellCache.set(key, list);
  return list;
}
function bellCheck(round, i) {
  const m = BELL_MISSIONS[round.ms];
  const sc = bellScreens(round);
  return m.check(sc[i], sc[i - 1] || null, round.tg);
}

/* ---------------- 시간표 ---------------- */
const BELL_INTRO_MS = 4500, BELL_GRACE_MS = 1800, BELL_REVEAL_MS = 6500;
const BELL_STEP = { 1: 4200, 2: 3300, 3: 2500 };
/* 화면 0 … hit(정답 화면) … last. 정답 화면 뒤에도 보통 화면이 이어져서 '화면이 안 바뀌네?'로 눈치채지 못해요 */
const bellLast = (round) => round.hit + (round.tail || 0);
/** 화면마다 보이는 시간(ds)이 있으면 그걸로, 없으면(예전 방식) 일정한 간격으로 */
const bellDs = (round) => (round.ds ? Object.values(round.ds).map(Number) : null);
function bellScreenStart(round, i) {
  const ds = bellDs(round);
  if (ds) { let t = round.startAt; for (let k = 0; k < i && k < ds.length; k++) t += ds[k]; return t; }
  return i <= round.hit ? round.startAt + i * round.step : round.hitEnd + (i - round.hit - 1) * round.step;
}
function bellScreenEnd(round, i) {
  if (bellDs(round)) return i >= bellLast(round) ? round.endAt : bellScreenStart(round, i + 1);
  return i === round.hit ? round.hitEnd : i >= bellLast(round) ? round.endAt : bellScreenStart(round, i + 1);
}
/** 지금 무엇을 보여 줄지: intro(미션 안내) · play(화면 i) · wait(판정 중) · reveal */
function bellNow(round, now) {
  if (!round || !round.rk) return { phase: 'none' };
  if (round.phase === 'reveal') return { phase: 'reveal', i: round.hit };
  if (now < round.startAt) return { phase: 'intro', until: round.startAt };
  if (now >= round.endAt) return { phase: 'wait', i: bellLast(round) };
  let i = 0;
  while (i < bellLast(round) && now >= bellScreenEnd(round, i)) i++;
  return { phase: 'play', i, from: bellScreenStart(round, i), until: bellScreenEnd(round, i) };
}

/** 새 라운드 만들기 (선생님 화면) */
function bellNewRound(n, total, settings, prevMs) {
  const list = bellMissionsOf(settings.bellMode);
  let ms = list[Math.floor(Math.random() * list.length)];
  if (list.length > 1 && ms === prevMs) ms = list[(list.indexOf(ms) + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length];
  const m = BELL_MISSIONS[ms];
  const lv = total > 1 ? Math.min(1, Math.round(((n - 1) / (total - 1)) * 100) / 100) : 0;
  const step = Math.round((BELL_STEP[settings.bellSpeed] || BELL_STEP[2]) * m.slow * (1 - 0.22 * lv));
  // 정답 화면: 2~8번째 카드 중 아무 때나 (기억 미션은 앞 카드가 필요해서 3~9번째)
  const hit = (m.memo ? 2 : 1) + Math.floor(Math.random() * 7);
  const tail = Math.random() < 0.5 ? 1 : 2;
  // 카드마다 보이는 시간도 0.75~1.35배로 들쭉날쭉 (정답 카드만 길면 눈치채니까 정답 카드도 같은 범위에서, 너무 짧지만 않게)
  const ds = Array.from({ length: hit + tail + 1 }, (_, i) => {
    const d = Math.round(step * (0.75 + Math.random() * 0.6));
    return i === hit ? Math.max(d, 2600, Math.round(step * 0.95)) : d;
  });
  let dec = null;
  if (m.g === 'trap') {
    const k = hit >= 3 && Math.random() < 0.5 ? 2 : 1;
    dec = Array.from({ length: hit }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, k).sort((a, b) => a - b);
  }
  let tg = null;
  if (ms === 'mult') { const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8); tg = a * b; }
  if (ms === 'clockAt') tg = 1 + Math.floor(Math.random() * 12);
  if (ms === 'coinSum') {
    const L = bellLen(m, lv), pool = [10, 50, 50, 100, 100, 100, 500];
    tg = Array.from({ length: L }, () => pool[Math.floor(Math.random() * pool.length)]).reduce((x, y) => x + y, 0);
  }
  return { ms, lv, step, hit, dec, tg, tail, ds, seed: (Math.random() * 2 ** 31) | 0 };
}
/** 라운드 시간표 채우기 (선생님 화면) */
function bellSchedule(r, now) {
  const startAt = Math.round(now + BELL_INTRO_MS);
  if (r.ds) {
    let t = startAt, hitEnd = 0;
    r.ds.forEach((d, i) => { t += d; if (i === r.hit) hitEnd = t; });
    return { ...r, startAt, hitEnd, endAt: t };
  }
  const hitEnd = startAt + r.hit * r.step + r.hitWin;
  return { ...r, startAt, hitEnd, endAt: hitEnd + r.tail * r.step };
}

/** 정답 처리: 화면마다 한 번 누른 기록 → { 학생: { p 점수, rt, o 순서, bad: 1 (잘못 눌러서 쉼) } }
    한 라운드에서는 '처음 누른 것'만 쳐요. 처음에 잘못 누르면 그 라운드는 끝 (감점은 없어요) */
function bellJudge(round, presses, players) {
  const first = {};
  for (const [pid, x] of Object.entries(presses || {})) {
    const cut = pid.lastIndexOf('_');
    const uid = pid.slice(0, cut), i = Number(pid.slice(cut + 1));
    if (!players[uid] || !x || !Number.isFinite(i) || i < 0 || i > bellLast(round)) continue;
    const t = Number(x.t) || 0;
    if (t < bellScreenStart(round, i) - 400 || t > bellScreenEnd(round, i) + BELL_GRACE_MS + 800) continue;   // 그 화면이 나와 있지 않던 때
    if (!first[uid] || i < first[uid].i) first[uid] = { uid, i, t, rt: Math.max(0, Math.min(60000, Number(x.rt) || 0)) };
  }
  const ok = [], res = {};
  for (const x of Object.values(first)) {
    if (bellCheck(round, x.i).ok) ok.push(x);
    else res[x.uid] = { p: 0, bad: 1 };
  }
  ok.sort((a, b) => a.rt - b.rt || a.t - b.t);
  ok.forEach((x, k) => { res[x.uid] = { p: BELL_PTS[k] || 0, rt: Math.round(x.rt), o: k + 1 }; });
  return res;
}

/* ---------------- 그리기 ---------------- */
function bellCardHtml(c, hl) {
  const cls = `bl-card ${hl ? 'hl' : ''}`;
  const col = c.c && BELL_COL[c.c] ? BELL_COL[c.c].hex : null;
  switch (c.t) {
    case 'n': return `<div class="${cls} bl-n ${col ? 'col' : ''}" ${col ? `style="--c:${col}"` : ''}><span>${c.v}</span></div>`;
    case 'f': return `<div class="${cls} bl-f"><span>${BELL_FRUITS[c.v][0]}</span></div>`;
    case 's': return `<div class="${cls} bl-s" style="--c:${col}"><svg viewBox="0 0 100 100">${BELL_SHAPES[c.v].svg}</svg></div>`;
    case 'c': return `<div class="${cls} bl-c" style="--c:${col}"></div>`;
    case 'm': return `<div class="${cls} bl-m" style="--c:${col}"><span>${BELL_PETS[c.v]}</span></div>`;
    case 'b': return `<div class="${cls} bl-b"><span>💣</span></div>`;
    case 'e': return `<div class="${cls} bl-f"><span>${BELL_ANIMALS[c.v] || '🐶'}</span></div>`;
    case 'd': return `<div class="${cls} bl-d"><svg viewBox="0 0 100 100">${(BELL_PIPS[c.v] || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${c.v === 1 ? 14 : 9.5}"${c.v === 1 ? ' class="one"' : ''}/>`).join('')}</svg></div>`;
    case 'o': return `<div class="${cls} bl-o"><span class="coin c${c.v}"><b>${c.v}</b></span></div>`;
    case 'a': return `<div class="${cls} bl-a" style="--c:${col}"><svg viewBox="0 0 100 100" style="transform:rotate(${(c.v || 0) * 90}deg)"><path d="M50 8 86 48H62v44H38V48H14z"/></svg></div>`;
    case 'q': {
      const ha = ((c.h % 12) + c.m / 60) * 30, ma = c.m * 6;
      const ticks = Array.from({ length: 12 }, (_, k) => `<line x1="50" y1="${k % 3 ? 9 : 8}" x2="50" y2="${k % 3 ? 14 : 18}" transform="rotate(${k * 30} 50 50)"/>`).join('');
      const nums = [[12, 50, 27], [3, 75, 54], [6, 50, 80], [9, 25, 54]].map(([n, x, y]) => `<text x="${x}" y="${y}">${n}</text>`).join('');
      return `<div class="${cls} bl-q"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" class="face"/>${ticks}${nums}
        <line x1="50" y1="50" x2="50" y2="27" class="hh" transform="rotate(${ha} 50 50)"/><line x1="50" y1="50" x2="50" y2="14" class="mh" transform="rotate(${ma} 50 50)"/><circle cx="50" cy="50" r="4"/></svg></div>`;
    }
    case 'w': return `<div class="${cls} bl-w"><span style="color:${BELL_COL[c.c] ? BELL_COL[c.c].hex : '#000'}">${BELL_COL[c.v] ? BELL_COL[c.v].name : ''}</span></div>`;
    default: return '';
  }
}
function bellCardsHtml(screen, hl = []) {
  const n = screen.cards.length;
  const cols = n <= 1 ? 1 : n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 12 ? 4 : 5;
  return `<div class="bl-grid n${Math.min(n, 15)}" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">${screen.cards.map((c, i) => bellCardHtml(c, hl.includes(i))).join('')}</div>`;
}
function bellMissionHtml(round) {
  const m = BELL_MISSIONS[round.ms];
  return m ? `<span class="bl-mico">${m.icon}</span> ${m.text(round)}` : '';
}
const bellSec = (ms) => `${(ms / 1000).toFixed(2)}초`;
const bellPts = (p) => (p > 0 ? `+${p}` : p < 0 ? `−${-p}` : '0');
