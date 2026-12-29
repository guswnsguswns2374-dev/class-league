/* ===========================================================
   🐣 내 캐릭터 "별별이" — 이기면 코인, 코인으로 꾸미기, 쌓인 코인(경험치)으로 성장
   avatars/{hid}/{아이디}   { name, at, earned(받은 코인 합계 = 경험치), spent, owned:{칸_아이템:true}, eq:{c,e,h,a,f,b}, log:{기록키: 코인} }
   avatarPins/{hid}/{아이디}  비밀번호 4자리 (선생님 컴퓨터만 읽을 수 있어요)
   avatarClaim/{hid}/{아이디}/{uid}  학생이 넣은 비밀번호 (맞으면 자기 캐릭터를 바꿀 수 있어요)
   방 안의 players/{uid}/av 에는 지금 모습 {c,e,h,a,f,b,lv} 을 복사해 둬요 (상대·TV가 서버 1에 안 붙어도 보이게)
   아이템 등급 r: 0 일반 · 1 희귀 · 2 영웅 · 3 전설 (전설은 움직이고 반짝여요)
   =========================================================== */

const AV_SLOTS = [
  { k: 'c', n: '색깔' }, { k: 'e', n: '얼굴' }, { k: 'h', n: '모자' }, { k: 'a', n: '소품' }, { k: 'f', n: '효과' }, { k: 'b', n: '배경' },
];
const AV_TIERS = [
  { n: '일반', c: '#7a7a99' }, { n: '희귀', c: '#2f7bff' }, { n: '영웅', c: '#a239ff' }, { n: '전설', c: '#ffae00' },
];
/* p: 코인, lv: 이 레벨부터 살 수 있어요, r: 등급 */
const AV_ITEMS = {
  c: [
    { id: 'sun', n: '햇살', p: 0, v: '#ffc93c' }, { id: 'pink', n: '딸기우유', p: 0, v: '#ff9cc0' }, { id: 'sky', n: '하늘', p: 0, v: '#6fd0ff' },
    { id: 'lime', n: '라임', p: 30, v: '#b6f23a' }, { id: 'mint', n: '민트', p: 40, v: '#55e0b9' }, { id: 'grape', n: '포도', p: 40, v: '#b494ff' },
    { id: 'peach', n: '복숭아', p: 50, v: '#ffa772' }, { id: 'snow', n: '눈송이', p: 60, v: '#ffffff' }, { id: 'coral', n: '산호', p: 60, v: '#ff6b6b' },
    { id: 'mintchoco', n: '민트초코', p: 110, r: 1, v: '#7ff0d0' },
    { id: 'jelly', n: '말랑 젤리', p: 140, r: 1, lv: 2, v: '#ff8fc8' },
    { id: 'night', n: '밤하늘', p: 160, r: 1, lv: 3, v: '#4b4bb0', dark: 1 },
    { id: 'ice', n: '얼음 크리스탈', p: 280, r: 2, lv: 5, v: '#bff0ff' },
    { id: 'lava', n: '용암', p: 320, r: 2, lv: 6, v: '#e8431f', dark: 1 },
    { id: 'gold', n: '번쩍 황금', p: 550, r: 3, lv: 7, v: '#ffcf3c' },
    { id: 'rainbow', n: '무지개', p: 650, r: 3, lv: 9, v: '#ffd43b' },
    { id: 'galaxy', n: '은하수', p: 800, r: 3, lv: 11, v: '#3a1f7a', dark: 1 },
    { id: 'cookie', n: '초코칩 쿠키', p: 80, v: '#e0a96d' }, { id: 'checker', n: '체크무늬', p: 90, v: '#ffe4f0' },
    { id: 'strawberry', n: '딸기', p: 100, r: 1, v: '#ff4f6d' },
    { id: 'cotton', n: '솜사탕', p: 130, r: 1, lv: 2, v: '#ffc6e6' },
    { id: 'slime', n: '말랑 슬라임', p: 180, r: 1, lv: 3, v: '#6ee87a' },
    { id: 'tanghulu', n: '탕후루', p: 240, r: 2, lv: 4, v: '#ff2d55' },
    { id: 'pixel', n: '8비트 픽셀', p: 260, r: 2, lv: 5, v: '#5fd0ff' },
    { id: 'holo', n: '홀로그램', p: 450, r: 2, lv: 6, v: '#e9e4ff' },
    { id: 'chameleon', n: '카멜레온', p: 700, r: 3, lv: 10, v: '#7bd95a' },
  ],
  e: [
    { id: 'dot', n: '초롱눈', p: 0 }, { id: 'happy', n: '방긋', p: 0 }, { id: 'sleepy', n: '졸린눈', p: 30 },
    { id: 'wink', n: '메롱 윙크', p: 50 }, { id: 'cat', n: '고양이', p: 70 },
    { id: 'sparkle', n: '반짝눈', p: 110, r: 1 }, { id: 'heart', n: '하트눈', p: 130, r: 1 }, { id: 'tear', n: '감동눈', p: 160, r: 1, lv: 3 },
    { id: 'star', n: '별눈', p: 240, r: 2, lv: 4 }, { id: 'cool', n: '시크', p: 280, r: 2, lv: 5 },
    { id: 'fire', n: '불꽃눈', p: 450, r: 3, lv: 7 }, { id: 'coin', n: '코인눈', p: 600, r: 3, lv: 9 },
    { id: 'xd', n: '꺄르륵', p: 40 }, { id: 'shy', n: '부끄부끄', p: 60 }, { id: 'dizzy', n: '뱅글뱅글', p: 90 },
    { id: 'lol', n: '빵 터짐', p: 120, r: 1 }, { id: 'kiss', n: '뽀뽀 쪽', p: 140, r: 1, lv: 2 }, { id: 'pixel', n: '픽셀눈', p: 150, r: 1, lv: 3 },
    { id: 'robot', n: '로봇 바이저', p: 300, r: 2, lv: 5 }, { id: 'prism', n: '무지개 눈', p: 550, r: 3, lv: 8 },
  ],
  h: [
    { id: 'none', n: '없음', p: 0 }, { id: 'sprout', n: '새싹', p: 0 }, { id: 'ribbon', n: '리본', p: 50 },
    { id: 'cap', n: '야구모자', p: 60 }, { id: 'beanie', n: '털모자', p: 80 }, { id: 'party', n: '고깔모자', p: 90 },
    { id: 'cat', n: '고양이 귀', p: 120, r: 1 }, { id: 'bunny', n: '토끼 귀', p: 140, r: 1 },
    { id: 'phones', n: '헤드폰', p: 160, r: 1, lv: 3 }, { id: 'flower', n: '꽃 화관', p: 180, r: 1, lv: 3 },
    { id: 'pirate', n: '해적 선장', p: 260, r: 2, lv: 4 }, { id: 'wizard', n: '마법사 모자', p: 300, r: 2, lv: 5 },
    { id: 'halo', n: '천사 링', p: 340, r: 2, lv: 6 },
    { id: 'crown', n: '황금 왕관', p: 600, r: 3, lv: 8 }, { id: 'unicorn', n: '유니콘 뿔', p: 800, r: 3, lv: 10 },
    { id: 'bear', n: '곰돌이 귀', p: 90 }, { id: 'chef', n: '요리사 모자', p: 100 }, { id: 'berry', n: '딸기 모자', p: 110 },
    { id: 'cowboy', n: '카우보이', p: 130 }, { id: 'frog', n: '개구리 모자', p: 150, r: 1 },
    { id: 'headset', n: '게이밍 헤드셋', p: 200, r: 1, lv: 3 }, { id: 'dino', n: '공룡 가시', p: 260, r: 2, lv: 4 },
    { id: 'devil', n: '꼬마 악마 뿔', p: 280, r: 2, lv: 5 }, { id: 'astro', n: '우주 헬멧', p: 420, r: 2, lv: 7 },
    { id: 'tiara', n: '보석 티아라', p: 750, r: 3, lv: 9 },
  ],
  a: [
    { id: 'none', n: '없음', p: 0 }, { id: 'bow', n: '나비넥타이', p: 40 }, { id: 'glasses', n: '동글 안경', p: 60 },
    { id: 'scarf', n: '목도리', p: 80 },
    { id: 'shades', n: '선글라스', p: 110, r: 1 }, { id: 'balloon', n: '하트 풍선', p: 130, r: 1 }, { id: 'medal', n: '금메달', p: 160, r: 1, lv: 3 },
    { id: 'cape', n: '영웅 망토', p: 300, r: 2, lv: 5 }, { id: 'jet', n: '로켓 배낭', p: 380, r: 2, lv: 6 },
    { id: 'wings', n: '천사 날개', p: 650, r: 3, lv: 8 }, { id: 'dwings', n: '드래곤 날개', p: 850, r: 3, lv: 11 },
    { id: 'ball', n: '축구공', p: 60 }, { id: 'boba', n: '버블티', p: 80 }, { id: 'skewer', n: '탕후루 꼬치', p: 90 }, { id: 'mic', n: '노래방 마이크', p: 100 },
    { id: 'console', n: '휴대용 게임기', p: 120, r: 1 }, { id: 'hglass', n: '하트 선글라스', p: 130, r: 1 },
    { id: 'stick', n: '응원봉', p: 160, r: 1, lv: 2 }, { id: 'guitar', n: '일렉 기타', p: 280, r: 2, lv: 4 },
    { id: 'saber', n: '빛의 검', p: 350, r: 2, lv: 6 }, { id: 'fairy', n: '요정 날개', p: 700, r: 3, lv: 9 },
  ],
  f: [
    { id: 'none', n: '없음', p: 0 }, { id: 'bubble', n: '비눗방울', p: 60 }, { id: 'notes', n: '음표', p: 80 },
    { id: 'hearts', n: '하트 퐁퐁', p: 120, r: 1 }, { id: 'butterfly', n: '나비 친구', p: 150, r: 1, lv: 3 }, { id: 'glitter', n: '반짝 가루', p: 180, r: 1, lv: 3 },
    { id: 'fire', n: '불꽃 오라', p: 320, r: 2, lv: 5 }, { id: 'thunder', n: '번개 오라', p: 360, r: 2, lv: 6 }, { id: 'orbit', n: '별 궤도', p: 400, r: 2, lv: 6 },
    { id: 'rainbow', n: '무지개 오라', p: 650, r: 3, lv: 8 }, { id: 'gold', n: '황금 오라', p: 900, r: 3, lv: 12 },
    { id: 'snow', n: '눈송이', p: 90 }, { id: 'confetti', n: '꽃가루 팡팡', p: 100 }, { id: 'like', n: '좋아요 폭탄', p: 120 },
    { id: 'pxheart', n: '픽셀 하트', p: 140, r: 1 }, { id: 'lucky', n: '럭키 클로버', p: 160, r: 1, lv: 3 },
    { id: 'ghost', n: '꼬마 유령', p: 260, r: 2, lv: 4 }, { id: 'firework', n: '불꽃놀이', p: 320, r: 2, lv: 5 },
    { id: 'diamond', n: '다이아 비', p: 800, r: 3, lv: 11 },
  ],
  b: [
    { id: 'none', n: '없음', p: 0 }, { id: 'dots', n: '보글보글', p: 30 }, { id: 'grass', n: '구름 언덕', p: 60 }, { id: 'sunset', n: '노을', p: 90 },
    { id: 'sea', n: '바닷속', p: 140, r: 1 }, { id: 'sakura', n: '벚꽃 비', p: 160, r: 1 }, { id: 'snow', n: '눈 오는 밤', p: 160, r: 1, lv: 3 },
    { id: 'stars', n: '별똥별', p: 260, r: 2, lv: 4 }, { id: 'aurora', n: '오로라', p: 320, r: 2, lv: 5 }, { id: 'space', n: '우주 여행', p: 380, r: 2, lv: 6 },
    { id: 'neon', n: '네온 아케이드', p: 600, r: 3, lv: 8 }, { id: 'rainbow', n: '무지개 하늘', p: 650, r: 3, lv: 9 }, { id: 'treasure', n: '황금 보물창고', p: 900, r: 3, lv: 12 },
    { id: 'room', n: '내 방', p: 70 }, { id: 'class', n: '우리 교실', p: 80 },
    { id: 'soccer', n: '축구장', p: 120, r: 1 }, { id: 'candy', n: '사탕 나라', p: 130, r: 1 }, { id: 'pool', n: '수영장', p: 140, r: 1, lv: 2 },
    { id: 'game', n: '픽셀 게임', p: 300, r: 2, lv: 5 }, { id: 'park', n: '놀이공원', p: 360, r: 2, lv: 6 }, { id: 'stage', n: '콘서트 무대', p: 420, r: 2, lv: 7 },
    { id: 'castle', n: '구름 위 성', p: 750, r: 3, lv: 10 }, { id: 'cyber', n: '사이버 시티', p: 850, r: 3, lv: 11 },
  ],
};
// 가게에서는 싼 것부터 (같은 값이면 등급 순)
for (const k of Object.keys(AV_ITEMS)) AV_ITEMS[k].sort((x, y) => x.p - y.p || (x.r || 0) - (y.r || 0));
const AV_FREE_COLORS = ['sun', 'pink', 'sky'];
const AV_DEFAULT = { c: 'sun', e: 'dot', h: 'none', a: 'none', f: 'none', b: 'none' };
function avItem(slot, id) { return (AV_ITEMS[slot] || []).find((x) => x.id === id) || null; }
function avTierOfItem(it) { return (it && it.r) || 0; }

/* ---------- 레벨 (받은 코인 합계 = 경험치) ---------- */
const AV_MAX_LV = 30;
/** 레벨 L 이 되는 데 필요한 누적 코인: 30, 70, 120, 180, 250 … */
function avNeed(L) { return 5 * (L - 1) * (L + 4); }
function avLevel(xp) {
  xp = Math.max(0, Number(xp) || 0);
  let lv = 1;
  while (lv < AV_MAX_LV && xp >= avNeed(lv + 1)) lv++;
  const base = avNeed(lv), next = lv < AV_MAX_LV ? avNeed(lv + 1) : base;
  return { lv, xp, base, next, pct: next > base ? (xp - base) / (next - base) : 1 };
}
const AV_STAGES = [
  { from: 1, n: '아기별' }, { from: 3, n: '꼬마별' }, { from: 6, n: '반짝별' }, { from: 10, n: '슈퍼별' },
];
function avStage(lv) { let s = 0; AV_STAGES.forEach((x, i) => { if (lv >= x.from) s = i; }); return s; }
function avStageName(lv) { return AV_STAGES[avStage(lv)].n; }

/* ---------- 꾸미기 점수 · 칭호 (입은 아이템 값의 합) ---------- */
const AV_TITLES = [
  { min: 1, n: '꾸미기 새내기' }, { min: 150, n: '멋쟁이' }, { min: 450, n: '패셔니스타' },
  { min: 1000, n: '스타일 고수' }, { min: 2000, n: '꾸미기 달인' }, { min: 3500, n: '전설의 별' },
];
function avLookItems(look) {
  const L = { ...AV_DEFAULT, ...(look || {}) };
  return AV_SLOTS.map((s) => avItem(s.k, L[s.k])).filter(Boolean);
}
function avScore(look) { return avLookItems(look).reduce((t, it) => t + it.p, 0); }
function avTier(look) { return avLookItems(look).reduce((t, it) => Math.max(t, avTierOfItem(it)), 0); }
function avTitle(look) { const sc = avScore(look); let t = null; AV_TITLES.forEach((x) => { if (sc >= x.min) t = x; }); return t; }
function avTitleHtml(look) {
  if (!look || look.guest) return '';
  const t = avTitle(look);
  return t ? `<span class="av-title t${avTier(look)}">${esc(t.n)}</span>` : '';
}
/** 도감: [가진 것, 전체] (기본 아이템 포함) */
function avCollection(profile) {
  let own = 0, all = 0;
  AV_SLOTS.forEach((s) => AV_ITEMS[s.k].forEach((it) => { if (it.id === 'none') return; all++; if (avOwns(profile, s.k, it.id)) own++; }));
  return [own, all];
}

/* ---------- 코인 규칙 ---------- */
const COIN = { W: 10, D: 6, L: 4, B: 6, party: [30, 25, 20], partyElse: 12, top: [20, 12, 8], champ: 15 };
const COIN_SVG = '<svg class="coin-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="#ffc93c" stroke="#1b1b3a" stroke-width="2"/><circle cx="10" cy="10" r="5.2" fill="none" stroke="#c98a00" stroke-width="1.4"/><path d="M10 6.6l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" fill="#fff4c7"/></svg>';
function coinHtml(n) { return `<span class="coin">${COIN_SVG}<b>${Number(n) || 0}</b></span>`; }

/* 프로필 → 방에 올릴 모습 */
function avLook(profile) {
  const eq = { ...AV_DEFAULT, ...((profile && profile.eq) || {}) };
  return { c: eq.c, e: eq.e, h: eq.h, a: eq.a, f: eq.f, b: eq.b, lv: avLevel(profile && profile.earned).lv };
}
function avCoins(profile) { return Math.max(0, (Number(profile && profile.earned) || 0) - (Number(profile && profile.spent) || 0)); }
function avOwns(profile, slot, id) {
  const it = avItem(slot, id);
  return !!it && (it.p === 0 || !!(profile && profile.owned && profile.owned[slot + '_' + id]));
}
/** 캐릭터가 없는 친구: 이름으로 색만 정해서 아기별 */
function avGuest(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { ...AV_DEFAULT, c: AV_FREE_COLORS[h % AV_FREE_COLORS.length], lv: 1, guest: 1 };
}
/** 아이디: 한글·영문·숫자 2~10자 */
function avNormId(s) {
  const v = String(s || '').trim().toLowerCase();
  return /^[0-9a-z가-힣]{2,10}$/.test(v) ? v : '';
}

/* ---------- 그리기 ---------- */
let avSeq = 0;
const INK = '#1b1b3a';
function starPath(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + i * 36) * Math.PI / 180, rad = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
  }
  return d + 'Z';
}
const AV_BODY = starPath(50, 58, 39, 25.5);
const SK = (w = 2.4) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
function sparkle(x, y, s, fill, line = true) {
  return `<path d="M${x} ${y - s}Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"` : ''}/>`;
}
/** 움직이는 조각: (x,y) 자리에 두고 cls 애니메이션 (d 초, w 초 먼저 시작) */
function mv(cls, x, y, inner, d, w = 0, vars = '') {
  return `<g transform="translate(${x} ${y})"><g class="${cls}" style="--akd:${d}s;--akw:${-w}s${vars ? ';' + vars : ''}">${inner}</g></g>`;
}
const heartD = (s) => `M0 ${s * 0.9}C${-s * 1.5} ${-s * 0.15} ${-s * 0.95} ${-s * 1.35} 0 ${-s * 0.5}C${s * 0.95} ${-s * 1.35} ${s * 1.5} ${-s * 0.15} 0 ${s * 0.9}Z`;
const tw = (x, y, s, fill, d, w, line = false) => mv('k-tw', x, y, sparkle(0, 0, s, fill, line), d, w);
const cloud = (s, fill = '#fff') => `<g transform="scale(${s})" fill="${fill}"><ellipse cx="0" cy="0" rx="11" ry="5"/><circle cx="-4" cy="-3" r="5.5"/><circle cx="4" cy="-3.5" r="4.5"/></g>`;
const coinS = (r = 4) => `<circle r="${r}" fill="#ffd23c" stroke="#a86a00" stroke-width="1.2"/><path d="${starPath(0, 0.2, r * 0.55, r * 0.24)}" fill="#fff3a6"/>`;
const grad = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const rgrad = (id, stops, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;
const rays = (n, cx, cy, len, w, fill, op) => Array.from({ length: n }, (_, i) => `<path d="M${cx} ${cy}L${cx - w} ${cy - len}H${cx + w}Z" fill="${fill}" opacity="${op}" transform="rotate(${(360 / n) * i} ${cx} ${cy})"/>`).join('');

/* ----- 배경 (움직여요) ----- */
function avBg(id, u) {
  const box = (fill) => `<rect x="0" y="0" width="100" height="100" fill="${fill}"/>`;
  let defs = '', s = '';
  switch (id) {
    case 'dots':
      s = box('#dff1ff') + [[16, 18, 7], [84, 24, 5], [10, 70, 5], [90, 82, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c4e6ff"/>`).join('')
        + [[12, 3.6, 5, 0], [30, 2.4, 4, 2], [52, 4.2, 6, 1], [72, 3, 4.6, 3.2], [90, 2.6, 5.4, 0.6], [22, 2, 3.4, 4], [80, 3.4, 5.8, 2.6]]
          .map(([x, r, d, w]) => mv('k-rise', x, 108, `<circle r="${r}" fill="#fff" fill-opacity=".6" stroke="#7cc4ff" stroke-width="1.1"/><circle cx="${-r * 0.35}" cy="${-r * 0.35}" r="${r * 0.28}" fill="#fff"/>`, d, w, '--akx:5px')).join('');
      break;
    case 'grass':
      defs = grad(u + 'k', [[0, '#9fdcff'], [1, '#e6f7ff']]);
      s = box(`url(#${u}k)`) + `<g class="k-spin" style="transform-origin:84px 16px;--akd:16s">${rays(8, 84, 16, 14, 2.2, '#ffe066', 0.8)}</g><circle cx="84" cy="16" r="7" fill="#ffe066" stroke="#ffc400" stroke-width="1.4"/>`
        + mv('k-drift', -30, 22, cloud(1), 16, 4, '--akx:160px') + mv('k-drift', -30, 40, cloud(0.7), 22, 15, '--akx:160px')
        + `<path d="M0 78Q25 64 52 75T100 70V100H0Z" fill="#7bd95a"/><path d="M0 88Q30 78 62 87T100 84V100H0Z" fill="#4fbf3f"/>`
        + [[14, 84], [82, 80], [40, 94]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="1.6" fill="#ffe066"/><circle cx="-1.8" r="1.3" fill="#fff"/><circle cx="1.8" r="1.3" fill="#fff"/><circle cy="-1.8" r="1.3" fill="#fff"/><circle cy="1.8" r="1.3" fill="#fff"/><circle r="1.1" fill="#ffc93c"/></g>`).join('');
      break;
    case 'sunset':
      defs = grad(u + 'k', [[0, '#7b6cff'], [0.45, '#ff8fb3'], [0.8, '#ffc06b'], [1, '#ffe59a']]);
      s = box(`url(#${u}k)`) + mv('k-pulse', 50, 80, '<circle r="18" fill="#fff1b8" opacity=".9"/><circle r="24" fill="#fff1b8" opacity=".25"/>', 3)
        + `<rect x="0" y="82" width="100" height="18" fill="#ff7aa2" opacity=".55"/>` + [86, 90, 94].map((y, i) => `<rect x="${38 + i * 3}" y="${y}" width="${24 - i * 6}" height="1.6" rx=".8" fill="#fff4c4" opacity=".8"/>`).join('')
        + [[18, 14, 0], [10, 30, 7]].map(([y, d, w]) => mv('k-drift', -12, y, `<path d="M-4 0Q-2 -2.5 0 0Q2 -2.5 4 0" fill="none" ${SK(1.4)}/>`, d, w, '--akx:125px')).join('');
      break;
    case 'sea':
      defs = grad(u + 'k', [[0, '#7fe3ff'], [1, '#1d62c9']]);
      s = box(`url(#${u}k)`) + [[20, 10], [48, 14], [76, 10]].map(([x, w]) => `<path d="M${x} 0L${x + w} 0L${x + w * 2.2} 100L${x - w * 0.6} 100Z" fill="#fff" opacity=".1"/>`).join('')
        + mv('k-wave', 0, 0, '<path d="M-10 6Q-2 2 6 6T22 6T38 6T54 6T70 6T86 6T102 6T118 6V0H-10Z" fill="#c6f4ff" opacity=".7"/>', 3, 0, '--akx:-8px')
        + `<path d="M0 90Q30 84 60 90T100 88V100H0Z" fill="#ffe3a3"/>`
        + [[10, 92, 0], [88, 90, 1.2], [20, 94, 2]].map(([x, y, w]) => `<g class="k-sway" style="transform-origin:${x}px ${y}px;--akd:3s;--akw:${-w}s"><path d="M${x} ${y}Q${x - 4} ${y - 8} ${x} ${y - 14}Q${x + 4} ${y - 20} ${x} ${y - 26}" fill="none" stroke="#2fbf71" stroke-width="3" stroke-linecap="round"/></g>`).join('')
        + [[30, 9, 0, '#ffb84d'], [62, 12, 5, '#ff6f9c'], [18, 14, 9, '#ffe066']].map(([y, d, w, c]) => mv('k-drift', -14, y, `<path d="M-10 0L-14 -4V4Z" fill="${c}" ${SK(1.1)}/><ellipse rx="7" ry="4.4" fill="${c}" ${SK(1.2)}/><circle cx="3.6" cy="-1" r="1.1" fill="${INK}"/>`, d, w, '--akx:130px')).join('')
        + [[34, 2, 4, 0], [70, 2.6, 5, 2], [84, 1.8, 3.6, 1]].map(([x, r, d, w]) => mv('k-rise', x, 100, `<circle r="${r}" fill="none" stroke="#e6fbff" stroke-width="1"/>`, d, w)).join('');
      break;
    case 'sakura':
      defs = grad(u + 'k', [[0, '#ffe1ec'], [1, '#f3f7ff']]);
      s = box(`url(#${u}k)`) + `<path d="M-2 10Q20 14 34 4M14 12Q18 22 28 24" fill="none" stroke="#8a5a44" stroke-width="3" stroke-linecap="round"/>`
        + [[8, 8], [22, 6], [30, 6], [26, 22], [16, 15]].map(([x, y]) => `<g transform="translate(${x} ${y})" fill="#ffb3cf">${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="0" cy="-2.4" rx="1.8" ry="2.6" transform="rotate(${r})"/>`).join('')}<circle r="1.2" fill="#ff6f9c"/></g>`).join('')
        + [[20, 6, 0, 10], [40, 7, 2, -8], [60, 5.5, 4, 12], [78, 6.5, 1, -10], [92, 7.5, 3.4, -6], [8, 6.8, 5, 8], [50, 8, 6, 6]]
          .map(([x, d, w, dx]) => mv('k-fall', x, -6, '<path d="M0 -3.6C2.8 -3.4 3.6 0.4 0 3.6C-3.6 0.4 -2.8 -3.4 0 -3.6Z" fill="#ffb7d0" stroke="#ff8db6" stroke-width=".6"/>', d, w, `--akx:${dx}px;--akr:300deg`)).join('');
      break;
    case 'snow':
      defs = grad(u + 'k', [[0, '#1a2660'], [1, '#4258a8']]);
      s = box(`url(#${u}k)`) + `<circle cx="80" cy="18" r="9" fill="#fff6c8"/><circle cx="84" cy="15" r="8" fill="#1f2d6c"/>`
        + `<path d="M0 84Q25 74 50 82T100 78V100H0Z" fill="#eef6ff"/><path d="M0 92Q30 86 60 92T100 90V100H0Z" fill="#d6e6ff"/>`
        + [[10, 7, 0, 2.2], [26, 9, 3, 1.6], [42, 6.5, 1, 2], [58, 8, 5, 1.5], [72, 7.2, 2, 2.4], [88, 9.5, 4, 1.8], [34, 8.4, 6, 1.4], [64, 6.8, 7, 1.7], [94, 7.6, 1.5, 1.4]]
          .map(([x, d, w, r]) => mv('k-fall', x, -5, `<circle r="${r}" fill="#fff"/>`, d, w, `--akx:${(x % 3) * 4 - 4}px`)).join('');
      break;
    case 'stars':
      defs = grad(u + 'k', [[0, '#10104a'], [1, '#33338a']]);
      s = box(`url(#${u}k)`) + [[8, 12], [30, 6], [68, 10], [92, 30], [6, 46], [94, 62], [14, 88], [86, 92], [50, 4], [40, 94]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r=".9" fill="#fff" opacity=".8"/>`).join('')
        + [[14, 14, 4.5, 2.2, 0], [86, 18, 5, 2.6, 1], [88, 74, 3.6, 2, 0.6], [10, 72, 3.6, 2.4, 1.6], [30, 90, 3, 1.8, 0.3], [74, 92, 3, 2.2, 1.2]].map(([x, y, sz, d, w]) => tw(x, y, sz, '#fff3a6', d, w)).join('')
        + [[100, 2, 0], [80, -4, 2.2]].map(([x, y, w]) => mv('k-shoot', x, y, `<path d="M0 0L16 -11" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>${sparkle(0, 0, 3.4, '#fff', false)}`, 4.4, w)).join('');
      break;
    case 'aurora':
      defs = grad(u + 'k', [[0, '#04122e'], [1, '#0f3c55']]) + grad(u + 'a', [[0, '#5dffb0', 0], [0.5, '#5dffb0', 0.75], [1, '#5dffb0', 0]], 1, 0) + grad(u + 'b', [[0, '#c77dff', 0], [0.5, '#c77dff', 0.7], [1, '#c77dff', 0]], 1, 0);
      s = box(`url(#${u}k)`) + [[10, 8], [30, 18], [60, 6], [88, 14], [76, 30], [20, 36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#fff"/>`).join('')
        + mv('k-wave', 0, 0, `<path d="M-10 40Q15 10 40 30T90 22T120 26V44Q95 34 70 42T20 46T-10 56Z" fill="url(#${u}a)"/>`, 5, 0, '--akx:-10px')
        + mv('k-wave', 0, 0, `<path d="M-10 26Q20 4 50 20T110 12V24Q80 20 50 32T-10 40Z" fill="url(#${u}b)"/>`, 6.5, 2, '--akx:10px')
        + `<path d="M0 100V80L14 66L26 78L42 60L58 80L72 64L86 76L100 68V100Z" fill="#081a2c"/><path d="M42 60L36 67L42 65L47 67Z M72 64L67 70L72 68L77 70Z" fill="#dff6ff"/>`;
      break;
    case 'space':
      defs = rgrad(u + 'k', [[0, '#3b2a8a'], [1, '#120b33']], 0.3, 0.3, 0.9) + grad(u + 'p', [[0, '#ff9ccf'], [1, '#b05cff']], 1, 1);
      s = box(`url(#${u}k)`) + mv('k-drift', 0, 0, [[10, 20], [40, 10], [70, 30], [90, 8], [20, 60], [60, 70], [86, 50], [30, 88], [96, 92], [5, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#fff"/><circle cx="${x - 100}" cy="${y}" r=".8" fill="#fff"/>`).join(''), 14, 0, '--akx:100px')
        + mv('k-float', 18, 22, `<circle r="10" fill="url(#${u}p)" ${SK(1.6)}/><path d="M-6 -4Q0 -7 6 -3" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/><ellipse rx="17" ry="4" fill="none" stroke="#ffd23c" stroke-width="2.2" transform="rotate(-16)"/>`, 4)
        + `<g class="k-spin" style="transform-origin:18px 22px;--akd:6s"><circle cx="18" cy="2" r="2.4" fill="#d9e4ff" ${SK(1)}/></g>`
        + tw(84, 80, 4, '#fff3a6', 2, 0) + tw(80, 14, 3, '#9fe6ff', 2.4, 1)
        + mv('k-shoot', 104, 40, `<path d="M0 0L14 -10" stroke="#9fe6ff" stroke-width="2.4" stroke-linecap="round"/><circle r="2.2" fill="#fff"/>`, 5, 1);
      break;
    case 'neon':
      defs = grad(u + 'k', [[0, '#14062e'], [0.55, '#5a1478'], [0.72, '#ff3fa4']]) + grad(u + 's', [[0, '#fff36b'], [1, '#ff4fa3']]) + `<clipPath id="${u}f"><rect x="0" y="70" width="100" height="30"/></clipPath>`;
      s = box(`url(#${u}k)`) + [[10, 10], [24, 24], [84, 8], [92, 30], [60, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#fff"/>`).join('')
        + mv('k-pulse', 50, 56, `<circle r="20" fill="url(#${u}s)"/>${[2, 7, 11, 14.5, 17.5].map((y, i) => `<rect x="-21" y="${y}" width="42" height="${1 + i * 0.5}" fill="#5a1478"/>`).join('')}`, 2.6)
        + `<rect x="0" y="70" width="100" height="30" fill="#14062e"/><g clip-path="url(#${u}f)">`
        + [-60, -36, -16, 0, 16, 36, 60].map((dx) => `<path d="M50 70L${50 + dx * 2.6} 100" stroke="#ff4fd8" stroke-width="1.1"/>`).join('')
        + `<g class="k-slidey" style="--akd:1.2s;--aky:8px">${[62, 70, 78, 86, 94, 102].map((y) => `<path d="M0 ${y}H100" stroke="#3ff3ff" stroke-width="1"/>`).join('')}</g></g>`
        + `<path d="M0 70H100" stroke="#ff4fd8" stroke-width="2"/><g class="k-glint" style="--akd:1.6s"><path d="M0 70H100" stroke="#fff" stroke-width="1"/></g>`;
      break;
    case 'rainbow':
      defs = grad(u + 'k', [[0, '#a9e2ff'], [1, '#fff4d6']]);
      s = box(`url(#${u}k)`) + `<g class="k-spin" style="transform-origin:50px 100px;--akd:24s">${rays(16, 50, 100, 140, 9, '#fff', 0.35)}</g>`
        + ['#ff6b6b', '#ffa94d', '#ffd43b', '#8ce99a', '#74c0fc', '#b197fc'].map((c, i) => `<path d="M${4 + i * 5} 100A${46 - i * 5} ${46 - i * 5} 0 0 1 ${96 - i * 5} 100" fill="none" stroke="${c}" stroke-width="5.2"/>`).join('')
        + mv('k-float', 10, 92, cloud(1.1), 3) + mv('k-float', 90, 92, cloud(1.1), 3, 1.5) + tw(20, 18, 4, '#fff', 2, 0) + tw(82, 22, 3.4, '#fff', 2.4, 1);
      break;
    case 'treasure':
      defs = rgrad(u + 'k', [[0, '#ffe58a'], [0.55, '#c77a00'], [1, '#3a1d00']], 0.5, 0.55, 0.75);
      s = box(`url(#${u}k)`) + `<g class="k-spin" style="transform-origin:50px 58px;--akd:14s">${rays(12, 50, 58, 90, 7, '#fff3b0', 0.28)}</g>`
        + [[12, 3.6, 0], [30, 4.2, 1.4], [70, 3.8, 0.6], [88, 4.4, 2.2], [48, 4.6, 3], [20, 4, 2.7], [80, 3.4, 3.6]]
          .map(([x, d, w], i) => mv('k-fall', x, -8, `<g class="k-flip" style="--akd:${0.7 + (i % 3) * 0.2}s">${coinS(3.6)}</g>`, d, w, '--akx:0px')).join('')
        + `<path d="M-2 100Q6 86 18 88Q26 80 36 88Q50 82 64 88Q74 80 84 88Q94 86 102 100Z" fill="#ffc93c" stroke="#a86a00" stroke-width="1.4"/>`
        + [[10, 92], [22, 90], [34, 94], [70, 93], [82, 90], [92, 95], [58, 96]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="2" fill="#ffe27a" stroke="#a86a00" stroke-width=".9"/>`).join('')
        + `<path d="M44 92L48 86H54L58 92L51 98Z" fill="#4fd2ff" stroke="#1b5f9e" stroke-width="1.2"/><path d="M26 96L29 92H33L36 96L31 99Z" fill="#ff4f7b" stroke="#8a1238" stroke-width="1"/>`
        + tw(51, 89, 3, '#fff', 1.6, 0) + tw(14, 16, 4, '#fff6c8', 2, 0.8) + tw(88, 22, 3.4, '#fff6c8', 1.8, 0.2);
      break;
    case 'room':
      s = box('#ffe9d6') + `<rect x="0" y="76" width="100" height="24" fill="#d9a77a"/><path d="M0 82H100M0 90H100" stroke="#c48d5e" stroke-width=".8"/>`
        + `<rect x="58" y="10" width="32" height="28" rx="3" fill="#bfe8ff" stroke="#fff" stroke-width="3"/><path d="M74 10V38M58 24H90" stroke="#fff" stroke-width="2"/>`
        + `<g clip-path="url(#${u}w)">${mv('k-drift', 40, 18, cloud(0.5), 9, 2, '--akx:60px')}</g>`
        + `<path d="M2 8Q25 18 50 8" fill="none" stroke="#6b4b3a" stroke-width=".8"/>` + [[8, 10.6, '#ffd23c'], [18, 13.4, '#ff8fb3'], [28, 14, '#7cc8ff'], [38, 12.6, '#b6f23a'], [47, 9.4, '#ffd23c']].map(([x, y, c], i) => `<g class="k-glow" style="--akd:1.2s;--akw:${-i * 0.3}s"><circle cx="${x}" cy="${y + 2}" r="2" fill="${c}"/></g>`).join('')
        + `<rect x="6" y="60" width="18" height="16" rx="2" fill="#ffb3c9"/><path d="M9 60V52Q15 47 21 52V60" fill="#9be86d"/>`;
      defs = `<clipPath id="${u}w"><rect x="58" y="10" width="32" height="28"/></clipPath>`;
      break;
    case 'class':
      s = box('#fff3d6') + `<rect x="6" y="8" width="88" height="46" rx="3" fill="#2f6b4f" stroke="#a8693a" stroke-width="3"/><rect x="6" y="54" width="88" height="3" fill="#a8693a"/>`
        + `<g fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".85"><path d="M14 20H20M17 17V23M26 20H32M38 18H44M38 22H44"/><path d="M68 18Q72 14 76 18T84 18"/></g><text x="14" y="44" font-size="8" fill="#ffe066" font-family="sans-serif" opacity=".9">A+</text>`
        + mv('k-sway', 82, 34, `<path d="${starPath(0, 0, 5, 2.2)}" fill="none" stroke="#ffe066" stroke-width="1.2"/>`, 2)
        + `<rect x="0" y="80" width="100" height="20" fill="#e0b583"/><rect x="10" y="74" width="30" height="6" rx="1" fill="#c98a4b"/><rect x="60" y="74" width="30" height="6" rx="1" fill="#c98a4b"/>`;
      break;
    case 'soccer':
      s = box('#4fbf3f') + Array.from({ length: 6 }, (_, i) => (i % 2 ? `<rect x="0" y="${i * 18}" width="100" height="18" fill="#5fd04a"/>` : '')).join('')
        + `<path d="M0 50H100" stroke="#fff" stroke-width="1.6" opacity=".8"/><circle cx="50" cy="50" r="14" fill="none" stroke="#fff" stroke-width="1.6" opacity=".8"/>`
        + `<rect x="30" y="2" width="40" height="14" fill="none" stroke="#fff" stroke-width="2"/><path d="M32 4H68M32 8H68M32 12H68M36 2V16M44 2V16M52 2V16M60 2V16" stroke="#fff" stroke-width=".5" opacity=".7"/>`
        + mv('k-drift', -10, 88, `<g class="k-spin0" style="--akd:1s"><circle r="4.4" fill="#fff" stroke="${INK}" stroke-width="1"/><path d="M0 -1.6L1.5 -.5L1 1.4H-1L-1.5 -.5Z" fill="${INK}"/></g>`, 4, 0, '--akx:120px');
      break;
    case 'candy':
      defs = grad(u + 'k', [[0, '#ffd1ea'], [1, '#fff2c7']]);
      s = box(`url(#${u}k)`) + [[16, 30, 9, '#ff5c8a', 0], [84, 24, 8, '#3fd0c9', 1], [80, 76, 7, '#b494ff', 0.5]].map(([x, y, r, c, w]) => `<path d="M${x} ${y + r}V${y + r + 30}" stroke="#fff" stroke-width="2.4"/>` + mv('k-spin', x, y, `<circle r="${r}" fill="#fff" stroke="${c}" stroke-width="1.4"/><path d="M0 0Q${r * 0.5} ${-r * 0.5} 0 ${-r * 0.8}Q${-r * 0.9} ${-r * 0.5} ${-r * 0.6} ${r * 0.3}Q0 ${r} ${r * 0.7} ${r * 0.4}" fill="none" stroke="${c}" stroke-width="2.2"/>`, 4, w)).join('')
        + [[30, 5, 0, '#ff5c8a'], [56, 6, 2, '#ffd23c'], [70, 5.4, 1, '#3fd0c9'], [8, 6.4, 3, '#b494ff'], [44, 5.8, 4, '#ff8a3d']].map(([x, d, w, c]) => mv('k-fall', x, -6, `<ellipse rx="3" ry="2.2" fill="${c}"/><path d="M-3 0L-5.4 -2V2ZM3 0L5.4 -2V2Z" fill="${c}"/>`, d, w, '--akr:200deg')).join('')
        + `<path d="M0 90Q12 84 25 90T50 90T75 90T100 90V100H0Z" fill="#ff9cc0"/>`;
      break;
    case 'pool':
      defs = grad(u + 'k', [[0, '#7fe3ff'], [1, '#2a9de8']]);
      s = box(`url(#${u}k)`) + Array.from({ length: 6 }, (_, i) => `<path d="M${i * 20} 0V100" stroke="#fff" stroke-width=".6" opacity=".3"/><path d="M0 ${i * 20}H100" stroke="#fff" stroke-width=".6" opacity=".3"/>`).join('')
        + mv('k-wave', 0, 0, Array.from({ length: 5 }, (_, i) => `<path d="M-10 ${12 + i * 20}Q0 ${8 + i * 20} 10 ${12 + i * 20}T30 ${12 + i * 20}T50 ${12 + i * 20}T70 ${12 + i * 20}T90 ${12 + i * 20}T110 ${12 + i * 20}" fill="none" stroke="#e6fbff" stroke-width="1.4" opacity=".7"/>`).join(''), 2.6, 0, '--akx:8px')
        + `<path d="M0 0H100V8H0Z" fill="#fff"/><path d="M0 8H100" stroke="#3d8bff" stroke-width="2"/>`
        + mv('k-float', 16, 84, `<circle r="9" fill="none" stroke="#ff5c5c" stroke-width="5"/><path d="M-9 0A9 9 0 0 1 0 -9" fill="none" stroke="#fff" stroke-width="5"/><path d="M9 0A9 9 0 0 1 0 9" fill="none" stroke="#fff" stroke-width="5"/>`, 2.6)
        + mv('k-float', 86, 22, `<ellipse rx="6" ry="4.4" fill="#ffd23c" ${SK(1.1)}/><circle cx="4" cy="-4" r="3" fill="#ffd23c" ${SK(1.1)}/><path d="M6.4 -4L8.6 -3.4L6.4 -2.6Z" fill="#ff8a3d"/><circle cx="4.6" cy="-4.6" r=".6" fill="${INK}"/>`, 2, 1);
      break;
    case 'game':
      s = box('#6fb8ff') + mv('k-drift', -20, 16, `<g fill="#fff"><rect x="0" y="0" width="16" height="4"/><rect x="4" y="-4" width="8" height="4"/></g>`, 12, 3, '--akx:130px') + mv('k-drift', -20, 30, `<g fill="#fff"><rect x="0" y="0" width="12" height="4"/><rect x="3" y="-3" width="6" height="3"/></g>`, 16, 10, '--akx:130px')
        + [[24, 50], [32, 50], [40, 50]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="8" fill="#d0632a" stroke="#6b2a0a" stroke-width="1"/><path d="M${x} ${y + 4}H${x + 8}M${x + 4} ${y}V${y + 4}" stroke="#6b2a0a" stroke-width=".8"/>`).join('')
        + `<rect x="62" y="50" width="8" height="8" fill="#ffc400" stroke="#8a5a00" stroke-width="1"/><text x="64.4" y="57" font-size="6.4" font-weight="700" fill="#8a5a00" font-family="monospace">?</text>`
        + mv('k-float', 66, 42, coinS(2.6), 1, 0) + `<rect x="0" y="84" width="100" height="16" fill="#c96a2a"/>`
        + `<g class="k-slide" style="--akd:1.6s;--akx:-16px">${Array.from({ length: 8 }, (_, i) => `<rect x="${i * 16}" y="80" width="16" height="4" fill="#5fd04a"/><rect x="${i * 16}" y="84" width="8" height="8" fill="#b3561f"/>`).join('')}</g>`;
      break;
    case 'park':
      defs = grad(u + 'k', [[0, '#ffb3d1'], [1, '#ffe7a3']]);
      s = box(`url(#${u}k)`) + `<path d="M50 50L40 92M50 50L60 92" stroke="#7a5cff" stroke-width="2.4"/>`
        + `<g class="k-spin" style="transform-origin:50px 50px;--akd:14s"><circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="2.4"/>${Array.from({ length: 8 }, (_, i) => { const a = i * 45 * Math.PI / 180, x = 50 + 32 * Math.cos(a), y = 50 + 32 * Math.sin(a); return `<path d="M50 50L${x.toFixed(1)} ${y.toFixed(1)}" stroke="#fff" stroke-width="1"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.4" fill="${['#ff5c8a', '#3fd0c9', '#ffd23c', '#b494ff'][i % 4]}" stroke="#fff" stroke-width="1.2"/>`; }).join('')}</g><circle cx="50" cy="50" r="3.4" fill="#fff"/>`
        + mv('k-float', 12, 20, `<ellipse rx="5" ry="6" fill="#ff5c8a"/><path d="M0 6V18" stroke="#fff" stroke-width=".8"/>`, 2.6) + mv('k-float', 88, 26, `<ellipse rx="4.4" ry="5.4" fill="#3fd0c9"/><path d="M0 5.4V16" stroke="#fff" stroke-width=".8"/>`, 3, 1)
        + `<rect x="0" y="90" width="100" height="10" fill="#7bd95a"/>`;
      break;
    case 'stage':
      defs = grad(u + 'k', [[0, '#1a0b3a'], [1, '#3b1670']]) + grad(u + 'l', [[0, '#fff', 0.7], [1, '#fff', 0]]);
      s = box(`url(#${u}k)`) + [[20, '-8deg', 0], [80, '8deg', 1.2], [50, '0deg', 0.6]].map(([x, r, w]) => `<g class="k-sway" style="transform-origin:${x}px 0px;--akd:3s;--akw:${-w}s"><path d="M${x - 3} 0L${x - 16} 100H${x + 16}L${x + 3} 0Z" fill="url(#${u}l)" opacity=".45"/></g>`).join('')
        + `<rect x="0" y="70" width="100" height="6" fill="#ff3fd8" opacity=".5"/>`
        + Array.from({ length: 9 }, (_, i) => mv('k-float', 6 + i * 11, 88, `<rect x="-1" y="0" width="2" height="8" fill="#fff"/><g class="k-hue" style="--akd:2s;--akw:${-i * 0.2}s"><circle r="3.4" fill="#ff5cc8"/></g><circle r="5.4" fill="#ff9cf0" opacity=".3"/>`, 0.8, i * 0.12)).join('')
        + tw(14, 14, 3, '#fff', 1.4, 0) + tw(86, 12, 2.6, '#fff', 1.8, 0.7);
      break;
    case 'castle':
      defs = grad(u + 'k', [[0, '#b9d6ff'], [0.6, '#ffd6ec'], [1, '#fff3c7']]);
      s = box(`url(#${u}k)`) + `<g class="k-spin" style="transform-origin:50px 30px;--akd:20s">${rays(12, 50, 30, 80, 6, '#fff', 0.3)}</g>`
        + mv('k-float', 0, 0, `<g fill="#fff6fb" stroke="#d9a8ff" stroke-width="1.2"><rect x="30" y="34" width="40" height="34"/><rect x="24" y="22" width="12" height="46"/><rect x="64" y="22" width="12" height="46"/><rect x="44" y="18" width="12" height="20"/></g>`
          + `<path d="M22 23L30 8L38 23Z M62 23L70 8L78 23Z M42 19L50 2L58 19Z" fill="#ff8fc8" stroke="#d9a8ff" stroke-width="1.2"/><path d="M44 68V56Q50 50 56 56V68Z" fill="#b494ff"/>`
          + [[30, 36], [70, 36], [50, 28]].map(([x, y]) => `<rect x="${x - 2}" y="${y}" width="4" height="6" rx="2" fill="#ffe066"/>`).join('')
          + `<g transform="translate(50 76)">${cloud(2.6)}</g><g transform="translate(22 80)">${cloud(1.6)}</g><g transform="translate(80 80)">${cloud(1.8)}</g>`, 3.4)
        + tw(12, 16, 3.4, '#fff', 1.8, 0, true) + tw(88, 14, 3, '#fff', 2.2, 1, true) + mv('k-drift', -24, 50, cloud(0.8), 14, 4, '--akx:150px');
      break;
    case 'cyber':
      defs = grad(u + 'k', [[0, '#05051e'], [1, '#1a1060']]);
      s = box(`url(#${u}k)`) + `<circle cx="78" cy="18" r="10" fill="#ff3fd8" opacity=".8"/><circle cx="78" cy="18" r="14" fill="#ff3fd8" opacity=".2"/>`
        + [[0, 46, 16], [18, 30, 14], [34, 52, 12], [48, 38, 16], [66, 26, 14], [82, 44, 18]].map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${100 - y}" fill="#0c0c34" stroke="${i % 2 ? '#3ff3ff' : '#ff3fd8'}" stroke-width=".9"/>`
          + Array.from({ length: 5 }, (_, j) => `<g class="k-glint" style="--akd:${1.4 + ((i + j) % 3) * 0.5}s;--akw:${-(i * 0.3 + j * 0.2)}s"><rect x="${x + 3 + (j % 2) * (w / 2 - 1)}" y="${y + 6 + j * 8}" width="3" height="2" fill="${j % 2 ? '#ffe066' : '#3ff3ff'}"/></g>`).join('')).join('')
        + mv('k-drift', -16, 22, `<path d="M-6 0H6L8 -2.6H-4Z" fill="#3ff3ff"/><rect x="-7" y="0" width="14" height="3" rx="1.4" fill="#ff3fd8"/><path d="M-7 1.4H-16" stroke="#3ff3ff" stroke-width="1.2" opacity=".6"/>`, 5, 0, '--akx:130px')
        + `<rect x="0" y="94" width="100" height="6" fill="#ff3fd8" opacity=".5"/>`;
      break;
    default: return '';
  }
  return `<defs><clipPath id="${u}c"><rect x="0" y="0" width="100" height="100" rx="18"/></clipPath>${defs}</defs><g clip-path="url(#${u}c)">${s}</g>`;
}

/* ----- 몸 색 (특별한 색은 몸 안에 무늬가 움직여요) ----- */
function avBodyPaint(c, u) {
  const it = avItem('c', c) || AV_ITEMS.c[0];
  let defs = '', fill = it.v, decor = '';
  switch (it.id) {
    case 'mintchoco':
      decor = [[36, 46, 20], [58, 40, -30], [66, 62, 10], [42, 72, 40], [28, 62, -10], [54, 80, 0], [72, 50, 60], [50, 30, 0]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="1.6" fill="#6b3d22" transform="rotate(${r} ${x} ${y})"/>`).join('');
      break;
    case 'jelly':
      defs = grad(u + 'g', [[0, '#ffc2e2'], [1, '#ff6fb5']], 1, 1); fill = `url(#${u}g)`;
      decor = `<ellipse cx="62" cy="76" rx="14" ry="7" fill="#fff" opacity=".22"/>` + [[36, 1.8, 3.4, 0], [56, 1.3, 4, 1.4], [66, 2, 3, 2.2], [46, 1.1, 4.4, 0.7]].map(([x, r, d, w]) => mv('k-rise', x, 92, `<circle r="${r}" fill="#fff" opacity=".7"/>`, d, w, '--aky:-60px')).join('');
      break;
    case 'night':
      decor = [[36, 40, 2.4, 2, 0], [62, 46, 2, 2.4, 1], [44, 76, 1.8, 1.8, 0.5], [70, 68, 2.4, 2.2, 1.5], [24, 62, 1.6, 2, 0.8]].map(([x, y, s, d, w]) => tw(x, y, s, '#fff3a6', d, w)).join('')
        + [[52, 28], [30, 50], [58, 84], [78, 56]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8" fill="#fff"/>`).join('');
      break;
    case 'ice':
      defs = grad(u + 'g', [[0, '#ffffff'], [0.5, '#bff0ff'], [1, '#7cc8ff']], 1, 1); fill = `url(#${u}g)`;
      decor = `<path d="M50 22V38M16 47L30 52M84 47L70 52M28 88L38 77M72 88L62 77M50 84V78" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`
        + `<g transform="rotate(22 50 58)"><rect class="k-sweep" x="-30" y="0" width="10" height="120" fill="#fff" opacity=".65" style="--akd:3.4s"/></g>`;
      break;
    case 'lava':
      defs = grad(u + 'g', [[0, '#ff8a3d'], [0.6, '#d8331a'], [1, '#7a1408']], 0, 1); fill = `url(#${u}g)`;
      decor = `<g class="k-glow" style="--akd:1.8s"><path d="M50 24L47 32L52 38M14 48L22 50L26 56M86 48L78 51L76 57M34 84L38 78L44 80M66 84L62 78L56 80" fill="none" stroke="#ffe066" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      break;
    case 'gold':
      defs = grad(u + 'g', [[0, '#fff6b8'], [0.45, '#ffcf3c'], [1, '#d98a00']], 1, 1); fill = `url(#${u}g)`;
      decor = `<path d="M50 22V38M16 47L30 52M84 47L70 52M28 88L38 77M72 88L62 77M50 84V78" fill="none" stroke="#fff6c8" stroke-width="1.4" stroke-linecap="round" opacity=".8"/><g transform="rotate(22 50 58)"><rect class="k-sweep" x="-34" y="0" width="14" height="120" fill="#fff" opacity=".75" style="--akd:2.6s"/><rect class="k-sweep" x="-42" y="0" width="4" height="120" fill="#fff" opacity=".6" style="--akd:2.6s"/></g>`;
      break;
    case 'rainbow':
      decor = `<g transform="rotate(-35 50 58)"><g class="k-slide" style="--akd:2.4s;--akx:-36px">${Array.from({ length: 10 }, (_, i) => ['#ff7b7b', '#ffb056', '#ffe066', '#9df08a', '#7cc8ff', '#c19bff'].map((col, j) => `<rect x="${-30 + i * 36 + j * 6}" y="-20" width="6.2" height="160" fill="${col}"/>`).join('')).join('')}</g></g>`;
      break;
    case 'galaxy':
      defs = rgrad(u + 'g', [[0, '#7a5cff'], [0.6, '#3a1f7a'], [1, '#140a3a']], 0.4, 0.4, 0.7); fill = `url(#${u}g)`;
      decor = `<ellipse cx="58" cy="78" rx="22" ry="7" fill="#ff6fcf" opacity=".35" transform="rotate(-20 58 78)"/><ellipse cx="40" cy="36" rx="14" ry="5" fill="#5fd8ff" opacity=".35" transform="rotate(-25 40 36)"/>`
        + [[40, 40, 2.2, 1.8, 0], [62, 50, 2.6, 2.2, 0.8], [46, 74, 2, 1.6, 0.4], [70, 70, 1.8, 2, 1.2], [28, 60, 1.6, 2.4, 1.6], [56, 30, 1.6, 1.8, 0.2]].map(([x, y, s, d, w]) => tw(x, y, s, '#fff', d, w)).join('')
        + [[52, 60], [34, 50], [60, 80], [76, 54], [44, 64], [64, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".7" fill="#fff"/>`).join('');
      break;
    case 'cookie':
      decor = [[34, 44, 3.4, 20], [60, 38, 2.8, -30], [66, 64, 3.6, 10], [40, 74, 3, 40], [24, 58, 2.4, -10], [54, 84, 2.8, 0], [76, 50, 2.6, 60], [48, 28, 2.4, 0], [50, 56, 0, 0]]
        .filter((a) => a[2]).map(([x, y, r, a]) => `<path d="M${x - r} ${y}Q${x - r * 0.6} ${y - r} ${x} ${y - r * 0.8}Q${x + r} ${y - r * 0.6} ${x + r * 0.8} ${y + r * 0.3}Q${x} ${y + r} ${x - r} ${y}Z" fill="#5a2e14" transform="rotate(${a} ${x} ${y})"/>`).join('')
        + [[44, 40], [70, 74], [30, 66], [58, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#f6cf98"/>`).join('');
      break;
    case 'checker':
      decor = Array.from({ length: 13 }, (_, i) => Array.from({ length: 13 }, (_, j) => ((i + j) % 2 ? `<rect x="${i * 8}" y="${j * 8}" width="8" height="8" fill="#ff9cc0" opacity=".75"/>` : '')).join('')).join('');
      break;
    case 'strawberry':
      defs = grad(u + 'g', [[0, '#ff7a8f'], [1, '#e6203f']], 0, 1); fill = `url(#${u}g)`;
      decor = [[50, 28], [38, 40], [62, 40], [26, 50], [50, 46], [74, 50], [38, 58], [62, 58], [30, 74], [50, 68], [70, 74], [42, 84], [58, 84], [22, 60], [78, 60]]
        .map(([x, y]) => `<path d="M${x} ${y - 1.8}Q${x + 1.3} ${y} ${x} ${y + 1.8}Q${x - 1.3} ${y} ${x} ${y - 1.8}Z" fill="#ffe27a"/>`).join('');
      break;
    case 'cotton':
      defs = grad(u + 'g', [[0, '#ffc6e6'], [0.5, '#e3c9ff'], [1, '#b9e6ff']], 1, 1); fill = `url(#${u}g)`;
      decor = [[30, 40, 9], [64, 36, 8], [70, 70, 10], [36, 78, 9], [50, 56, 6]].map(([x, y, r], i) => mv('k-wave', x, y, `<circle r="${r}" fill="#fff" opacity=".45"/><circle cx="${r * 0.7}" cy="${r * 0.3}" r="${r * 0.7}" fill="#fff" opacity=".35"/>`, 3 + i * 0.4, i * 0.5, `--akx:${i % 2 ? 4 : -4}px`)).join('');
      break;
    case 'slime':
      defs = grad(u + 'g', [[0, '#b4ffb0'], [0.6, '#4fe06a'], [1, '#1fae4a']], 0, 1); fill = `url(#${u}g)`;
      decor = `<ellipse cx="40" cy="38" rx="9" ry="5" fill="#fff" opacity=".55" transform="rotate(-25 40 38)"/><circle cx="54" cy="32" r="2" fill="#fff" opacity=".6"/>`
        + [[36, 2.2, 3.6, 0], [60, 3, 4.4, 1.2], [70, 1.6, 3.2, 2.3], [46, 1.8, 4, 3]].map(([x, r, d, w]) => mv('k-rise', x, 90, `<circle r="${r}" fill="#e6ffe0" opacity=".8"/>`, d, w, '--aky:-55px')).join('')
        + `<g class="k-pulse" style="--akd:2.2s"><ellipse cx="64" cy="78" rx="10" ry="6" fill="#fff" opacity=".18"/></g>`;
      break;
    case 'tanghulu':
      defs = rgrad(u + 'g', [[0, '#ff8a9c'], [0.55, '#ff2d55'], [1, '#a8002a']], 0.38, 0.35, 0.7); fill = `url(#${u}g)`;
      decor = `<path d="M30 44Q32 30 46 26" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/><ellipse cx="66" cy="76" rx="9" ry="4" fill="#fff" opacity=".25" transform="rotate(-30 66 76)"/>`
        + [[38, 48], [60, 44], [72, 56], [30, 64], [50, 80], [66, 84]].map(([x, y]) => `<path d="M${x} ${y - 1.6}Q${x + 1.1} ${y} ${x} ${y + 1.6}Q${x - 1.1} ${y} ${x} ${y - 1.6}Z" fill="#ffd27a" opacity=".9"/>`).join('')
        + `<g transform="rotate(25 50 58)"><rect class="k-sweep" x="-30" y="0" width="8" height="120" fill="#fff" opacity=".55" style="--akd:2.8s"/></g>`
        + tw(70, 40, 2.6, '#fff', 1.8, 0) + tw(34, 76, 2, '#fff', 2.2, 0.9);
      break;
    case 'pixel':
      decor = Array.from({ length: 13 }, (_, i) => Array.from({ length: 13 }, (_, j) => { const k = (i * 7 + j * 3) % 5; return k < 2 ? `<rect x="${i * 8}" y="${j * 8}" width="8" height="8" fill="${k ? '#3fb4ff' : '#8fe2ff'}"/>` : ''; }).join('')).join('')
        + `<rect x="32" y="32" width="8" height="8" fill="#fff" opacity=".8"/><rect x="40" y="24" width="8" height="8" fill="#fff" opacity=".8"/>`;
      break;
    case 'holo':
      defs = grad(u + 'h', [[0, '#ffd1f2'], [0.2, '#c7d2ff'], [0.4, '#b8fff0'], [0.6, '#fff6b8'], [0.8, '#ffd1f2'], [1, '#c7d2ff']], 1, 0);
      decor = `<g transform="rotate(-30 50 58)"><g class="k-slide" style="--akd:3s;--akx:-100px"><rect x="-60" y="-30" width="300" height="180" fill="url(#${u}h)"/></g></g>`
        + `<g transform="rotate(25 50 58)"><rect class="k-sweep" x="-30" y="0" width="6" height="120" fill="#fff" opacity=".8" style="--akd:2.2s"/></g>`
        + tw(36, 40, 2.6, '#fff', 1.6, 0) + tw(66, 70, 2.2, '#fff', 2, 0.7) + tw(60, 34, 1.8, '#fff', 1.4, 1.2);
      break;
    case 'chameleon':
      defs = grad(u + 'h', [[0, '#7bd95a'], [0.5, '#3fd0c9'], [1, '#ffd23c']], 1, 1);
      decor = `<g class="k-hue" style="--akd:5s"><rect x="0" y="0" width="100" height="100" fill="url(#${u}h)"/>`
        + [[30, 44, 5], [62, 38, 4], [70, 66, 6], [40, 76, 5], [24, 62, 3], [52, 56, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ff6fcf" opacity=".45"/>`).join('') + '</g>'
        + tw(40, 36, 2.4, '#fff', 1.8, 0) + tw(68, 78, 2.2, '#fff', 2.2, 1);
      break;
  }
  return { defs, fill, decor, dark: !!it.dark };
}

/* ----- 얼굴 (눈 + 입) ----- */
function avFace(id, dark) {
  const ink = dark ? '#fff' : INK, hi = dark ? INK : '#fff';
  const L = 40.5, R = 59.5, Y = 56;
  const eye = (x, rx = 3.9, ry = 4.9) => `<ellipse cx="${x}" cy="${Y}" rx="${rx}" ry="${ry}" fill="${ink}"/><circle cx="${(x + rx * 0.33).toFixed(1)}" cy="${(Y - ry * 0.36).toFixed(1)}" r="${(rx * 0.42).toFixed(2)}" fill="${hi}"/><circle cx="${(x - rx * 0.36).toFixed(1)}" cy="${(Y + ry * 0.44).toFixed(1)}" r="${(rx * 0.2).toFixed(2)}" fill="${hi}"/>`;
  const blink = (s) => `<g class="k-blink">${s}</g>`;
  const ln = (d, w = 2.4, c = ink) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const mW = ln('M45.4 63.4Q47.7 66.6 50 63.8Q52.3 66.6 54.6 63.4', 2.2);
  const mOpen = `<path d="M45.4 62.8Q50 62.2 54.6 62.8Q54.2 69.8 50 69.8Q45.8 69.8 45.4 62.8Z" fill="${INK}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/><path d="M46.9 67.6Q50 65.6 53.1 67.6Q52 69.3 50 69.3Q48 69.3 46.9 67.6Z" fill="#ff7a9c"/>`;
  const mGrin = `<path d="M43.6 62.4Q50 61.8 56.4 62.4Q55.6 70.2 50 70.2Q44.4 70.2 43.6 62.4Z" fill="${INK}" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/><path d="M44.6 63H55.4L55 65H45Z" fill="#fff"/><path d="M47 68.2Q50 66.4 53 68.2Q51.8 69.6 50 69.6Q48.2 69.6 47 68.2Z" fill="#ff7a9c"/>`;
  switch (id) {
    case 'happy': return ln(`M${L - 4.4} ${Y + 1.4}Q${L} ${Y - 5} ${L + 4.4} ${Y + 1.4}`, 3) + ln(`M${R - 4.4} ${Y + 1.4}Q${R} ${Y - 5} ${R + 4.4} ${Y + 1.4}`, 3) + mOpen;
    case 'sleepy': return ln(`M${L - 4} ${Y}Q${L} ${Y + 3.6} ${L + 4} ${Y}`, 2.8) + ln(`M${R - 4} ${Y}Q${R} ${Y + 3.6} ${R + 4} ${Y}`, 2.8)
      + `<ellipse cx="50" cy="65.4" rx="2.1" ry="2.5" fill="${ink}"/>` + mv('k-zz', 70, 34, `<path d="M0 0H5L0 5H5" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`, 2.4) + mv('k-zz', 76, 26, `<path d="M0 0H3.6L0 3.6H3.6" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`, 2.4, 1.2);
    case 'wink': return blink(eye(L)) + ln(`M${R + 3.6} ${Y - 3.6}L${R - 3} ${Y}L${R + 3.6} ${Y + 3.6}`, 2.8)
      + `<path d="M48.2 65.2Q48 70 50.8 70Q53.4 70 52.8 65Z" fill="#ff6f91" stroke="${ink}" stroke-width="1.3"/>` + ln('M45.6 64Q50 67 54.4 63.6', 2.3);
    case 'cat': return blink(eye(L, 3.6, 4.6) + eye(R, 3.6, 4.6)) + mW + `<path d="M48.6 61L51.4 61L50 62.6Z" fill="#ff6f91" stroke="${ink}" stroke-width=".9" stroke-linejoin="round"/>`
      + ln('M25 59.5L34 61M25 64.5L34 63.4M75 59.5L66 61M75 64.5L66 63.4', 1.5);
    case 'sparkle': return blink([L, R].map((x) => `<ellipse cx="${x}" cy="${Y}" rx="4.9" ry="6" fill="${ink}"/><ellipse cx="${x}" cy="${Y + 2.2}" rx="3.6" ry="3" fill="${dark ? '#ffd23c' : '#6c5cff'}"/><circle cx="${x - 1.6}" cy="${Y + 2.8}" r="1" fill="${hi}"/>`).join(''))
      + tw(L + 1.4, Y - 2, 2.6, '#fff', 1.6, 0) + tw(R + 1.4, Y - 2, 2.6, '#fff', 1.6, 0.8) + `<ellipse cx="50" cy="65.2" rx="2.2" ry="2" fill="${INK}" stroke="${ink}" stroke-width="1.2"/>`;
    case 'heart': return [L, R].map((x, i) => mv('k-pulse', x, Y, `<path d="${heartD(4.6)}" fill="#ff3d6e" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="-1.8" cy="-1.6" r="1" fill="#fff"/>`, 0.9, i * 0.1)).join('') + mOpen;
    case 'tear': return [L, R].map((x) => `<ellipse cx="${x}" cy="${Y}" rx="4.6" ry="5.6" fill="${ink}"/><path d="M${x - 4.4} ${Y + 1}Q${x} ${Y + 4} ${x + 4.4} ${Y + 1}Q${x + 3.6} ${Y + 5.6} ${x} ${Y + 5.6}Q${x - 3.6} ${Y + 5.6} ${x - 4.4} ${Y + 1}Z" fill="#7fd4ff"/><circle cx="${x + 1.6}" cy="${Y - 2}" r="2" fill="${hi}"/><circle cx="${x - 1.6}" cy="${Y - 0.4}" r="1" fill="${hi}"/>`).join('')
      + mv('k-drip', L - 3.4, Y + 5, '<path d="M0 -2Q2 1 0 2.6Q-2 1 0 -2Z" fill="#7fd4ff" stroke="#3aa0e0" stroke-width=".6"/>', 1.6) + mv('k-drip', R + 3.4, Y + 5, '<path d="M0 -2Q2 1 0 2.6Q-2 1 0 -2Z" fill="#7fd4ff" stroke="#3aa0e0" stroke-width=".6"/>', 1.6, 0.8)
      + ln('M45 65.4Q47.5 63.2 50 65.4Q52.5 67.6 55 65.4', 2.2);
    case 'star': return [L, R].map((x) => mv('k-spin0', x, Y, `<path d="${starPath(0, 0, 5.8, 2.7)}" fill="#ffe066" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`, 6)).join('') + mOpen;
    case 'cool': return [L, R].map((x) => `<path d="M${x - 4} ${Y - 0.6}A4 4.6 0 0 0 ${x + 4} ${Y - 0.6}Z" fill="${ink}"/><circle cx="${x + 1.4}" cy="${Y + 1.2}" r="1.2" fill="${hi}"/>` + ln(`M${x - 5} ${Y - 1}H${x + 5}`, 2.6)).join('')
      + ln(`M${R - 4} ${Y - 8.6}Q${R} ${Y - 11.6} ${R + 4.6} ${Y - 9}`, 2.2) + ln(`M${L - 4.4} ${Y - 7.6}H${L + 4}`, 2.2) + ln('M45.6 65Q50 66.6 54.6 62.6', 2.4);
    case 'fire': return [L, R].map((x) => `<ellipse cx="${x}" cy="${Y + 0.6}" rx="4.4" ry="5" fill="${ink}"/>` + mv('k-flame', x, Y + 3.4, '<path d="M-2.6 0Q-3.4 -3.6 0 -6.6Q0.6 -4 2.4 -3.4Q3.2 -1 2.6 0Z" fill="#ff8a3d"/><path d="M-1.2 0Q-1.4 -2 0 -3.4Q1.4 -2 1.2 0Z" fill="#ffe066"/>', 0.5)).join('')
      + ln(`M${L - 5.4} ${Y - 9}L${L + 4} ${Y - 6.4}M${R + 5.4} ${Y - 9}L${R - 4} ${Y - 6.4}`, 2.8) + mGrin;
    case 'coin': return [L, R].map((x, i) => mv('k-flip', x, Y, `<circle r="5.4" fill="#ffd23c" stroke="${INK}" stroke-width="1.6"/><circle r="3.4" fill="none" stroke="#c98a00" stroke-width="1.1"/><path d="${starPath(0, 0.2, 2.4, 1)}" fill="#fff6c2"/>`, 1.4, i * 0.2)).join('') + mGrin;
    case 'xd': return ln(`M${L - 4} ${Y - 4}L${L + 3.6} ${Y}L${L - 4} ${Y + 4}`, 3) + ln(`M${R + 4} ${Y - 4}L${R - 3.6} ${Y}L${R + 4} ${Y + 4}`, 3) + mOpen;
    case 'shy': return [L, R].map((x) => `<ellipse cx="${x}" cy="${Y + 1.6}" rx="2.6" ry="2.2" fill="${ink}"/>`).join('')
      + ln('M27 62L29.4 59M31 62.6L33.4 59.6M35 63L37.4 60M63 63L65.4 60M67 62.6L69.4 59.6M71 62L73.4 59', 1.5, '#ff4f7b') + ln('M46.6 65Q48.3 63.6 50 65Q51.7 66.4 53.4 65', 2)
      + mv('k-drip', 70, 44, '<path d="M0 -2.4Q2.4 1.2 0 3Q-2.4 1.2 0 -2.4Z" fill="#8fd8ff" stroke="#3aa0e0" stroke-width=".7"/>', 2.4);
    case 'dizzy': return [L, R].map((x, i) => mv('k-spin0', x, Y, `<path d="M0 0.6Q1.6 0.6 1.6 -1Q1.6 -3 -0.6 -3Q-3.4 -3 -3.4 0Q-3.4 3.6 0.4 3.6Q4.8 3.6 4.8 -0.6Q4.8 -5.6 -0.6 -5.6" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>`, 1.4 + i * 0.2)).join('')
      + ln('M44.6 65.4Q46.4 63.6 48.2 65.4T51.8 65.4T55.4 65.4', 2.2) + tw(30, 40, 2.4, '#ffe066', 1.2, 0, true) + tw(70, 38, 2, '#ffe066', 1.2, 0.6, true);
    case 'lol': return ln(`M${L - 4.4} ${Y + 0.6}Q${L} ${Y - 5.4} ${L + 4.4} ${Y + 0.6}`, 3) + ln(`M${R - 4.4} ${Y + 0.6}Q${R} ${Y - 5.4} ${R + 4.4} ${Y + 0.6}`, 3) + mGrin
      + [[L - 6, 0], [R + 6, 0.5]].map(([x, w]) => mv('k-drip', x, Y + 1, '<path d="M0 -2.4Q2.4 1.2 0 3Q-2.4 1.2 0 -2.4Z" fill="#7fd4ff" stroke="#3aa0e0" stroke-width=".6"/>', 1.1, w)).join('');
    case 'kiss': return blink(eye(L)) + ln(`M${R + 3.6} ${Y - 3.6}L${R - 3} ${Y}L${R + 3.6} ${Y + 3.6}`, 2.8)
      + ln('M48.4 62.6Q51.6 63.6 49.6 65.2Q51.8 66.4 48.6 67.6', 2.2) + mv('k-rise', 56, 64, `<path d="${heartD(2.8)}" fill="#ff4f7b" stroke="${INK}" stroke-width=".9"/>`, 2, 0, '--akx:8px;--aky:-26px');
    case 'pixel': return blink([L, R].map((x) => `<rect x="${x - 4}" y="${Y - 5}" width="8" height="10" fill="${ink}"/><rect x="${x}" y="${Y - 5}" width="4" height="4" fill="${hi}"/>`).join(''))
      + `<path d="M44 62H47V65H53V62H56V65H53V68H47V65H44Z" fill="${ink}"/>`;
    case 'robot': return `<rect x="30" y="50" width="40" height="12" rx="6" fill="#1b1b3a" stroke="${dark ? '#fff' : INK}" stroke-width="1.6"/><rect x="32" y="52" width="36" height="8" rx="4" fill="#26305e"/>`
      + mv('k-wave', 38, 56, '<rect x="-4" y="-2.4" width="8" height="4.8" rx="2.4" fill="#3ff3ff"/><rect x="-6" y="-3.4" width="12" height="6.8" rx="3.4" fill="#3ff3ff" opacity=".3"/>', 1.4, 0, '--akx:24px')
      + `<rect x="44" y="64" width="12" height="4.4" rx="1.4" fill="${INK}" stroke="${ink}" stroke-width="1"/><path d="M47 64V68.4M50 64V68.4M53 64V68.4" stroke="#7cc8ff" stroke-width=".9"/>`;
    case 'prism': return `<defs>${grad('pr' + L + Y + 'x', [[0, '#ff6b6b'], [0.25, '#ffd43b'], [0.5, '#8ce99a'], [0.75, '#74c0fc'], [1, '#b197fc']], 0, 1)}</defs>`
      + blink([L, R].map((x) => `<ellipse cx="${x}" cy="${Y}" rx="5" ry="6.2" fill="${INK}" stroke="${ink}" stroke-width=".8"/><ellipse cx="${x}" cy="${Y + 0.6}" rx="3.8" ry="4.8" fill="url(#pr${L}${Y}x)"/><circle cx="${x + 1.6}" cy="${Y - 2.2}" r="1.8" fill="#fff"/><circle cx="${x - 1.4}" cy="${Y + 2.4}" r=".9" fill="#fff"/>`).join(''))
      + tw(L - 6, Y - 7, 2.4, '#fff', 1.4, 0, true) + tw(R + 6, Y - 6, 2.2, '#ffe066', 1.6, 0.7, true) + mOpen;
    default: return blink(eye(L) + eye(R)) + mW;
  }
}

/* ----- 모자: [몸 뒤, 몸 앞] ----- */
function avHat(id, u, bodyFill) {
  const s = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`;
  const flower = (x, y, c) => `<g transform="translate(${x} ${y}) scale(1.3)">${[0, 72, 144, 216, 288].map((r) => `<circle cx="0" cy="-2.5" r="2.2" fill="${c}" stroke="${INK}" stroke-width=".9" transform="rotate(${r})"/>`).join('')}<circle r="1.7" fill="#ffd23c" stroke="${INK}" stroke-width=".9"/></g>`;
  switch (id) {
    case 'sprout': return ['', `<g class="k-sway" style="transform-origin:50px 20px;--akd:2.6s"><path d="M50 20V10" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M50 12C44 4 36 6 37 11C40 15 46 14 50 12Z" fill="#7bd95a" ${s}/><path d="M50 10C55 2 63 4 62 9C59 13 54 12 50 10Z" fill="#9be86d" ${s}/></g>`];
    case 'ribbon': return ['', `<path d="M50 15L37 7V23Z" fill="#ff5c8a" ${s}/><path d="M50 15L63 7V23Z" fill="#ff5c8a" ${s}/><circle cx="50" cy="15" r="4" fill="#ff8fb3" ${s}/>`];
    case 'cap': return ['', `<path d="M35 25Q35 7 50 7Q65 7 65 25Z" fill="#3d5afe" ${s}/><path d="M60 24H80Q82 24 80 28H58Z" fill="#2336c9" ${s}/><circle cx="50" cy="7.5" r="2.2" fill="#ffc93c" ${s}/><path d="M45 17H55" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`];
    case 'beanie': return ['', `<path d="M34 26Q34 6 50 6Q66 6 66 26Z" fill="#ff6b6b" ${s}/><rect x="32" y="21" width="36" height="8" rx="3" fill="#fff4e0" ${s}/><circle cx="50" cy="5" r="4.2" fill="#fff4e0" ${s}/><path d="M42 12V20M50 10V20M58 12V20" stroke="#d6265a" stroke-width="1.8" stroke-linecap="round"/>`];
    case 'party': return ['', `<path d="M39 25L52 0L63 25Z" fill="#b6f23a" ${s}/><path d="M44 15L58 13M41 21L61 19" stroke="#ff5c8a" stroke-width="2.6"/><circle cx="52" cy="1.5" r="3" fill="#ffc93c" ${s}/>`];
    case 'cat': return [`<path d="M22 38L24 3L47 24Z" fill="${bodyFill}" ${s}/><path d="M78 38L76 3L53 24Z" fill="${bodyFill}" ${s}/><path d="M27 30L28 12L40 23Z" fill="#ff9cc0"/><path d="M73 30L72 12L60 23Z" fill="#ff9cc0"/>`, ''];
    case 'bunny': return [`<g transform="rotate(-12 42 24)"><ellipse cx="42" cy="4" rx="6.4" ry="17" fill="#fff" ${s}/><ellipse cx="42" cy="6" rx="3" ry="12" fill="#ffb3c9"/></g><g transform="rotate(16 58 24)"><ellipse cx="58" cy="4" rx="6.4" ry="17" fill="#fff" ${s}/><ellipse cx="58" cy="6" rx="3" ry="12" fill="#ffb3c9"/></g>`, ''];
    case 'phones': return ['', `<path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="#b494ff" stroke-width="2.4" stroke-linecap="round"/><rect x="7" y="40" width="12" height="18" rx="5" fill="#ff5c8a" ${s}/><rect x="81" y="40" width="12" height="18" rx="5" fill="#ff5c8a" ${s}/>`];
    case 'flower': return ['', `<path d="M28 34Q36 18 50 16Q64 18 72 34" fill="none" stroke="#4fbf3f" stroke-width="2.4"/>` + [[29, 32, '#ff8fb3'], [35, 23.5, '#fff'], [42.5, 18.5, '#ffd23c'], [50, 16.5, '#ff8fb3'], [57.5, 18.5, '#b494ff'], [65, 23.5, '#fff'], [71, 32, '#ff8fb3']].map(([x, y, c]) => flower(x, y, c)).join('')];
    case 'pirate': return ['', `<g transform="translate(0 5)"><path d="M22 28Q50 -4 78 28Q64 20 50 22Q36 20 22 28Z" fill="#2a2440" ${s}/><path d="M25 26Q50 16 75 26" fill="none" stroke="#ffc93c" stroke-width="2"/><circle cx="50" cy="13" r="4.6" fill="#fff" stroke="${INK}" stroke-width="1.4"/><circle cx="48.4" cy="12.4" r="1" fill="${INK}"/><circle cx="51.6" cy="12.4" r="1" fill="${INK}"/><path d="M47 18.6L53 18.6M50 17.2V20" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M72 10Q86 2 90 12Q82 10 76 16Z" fill="#ff5c5c" ${SK(1.6)}/></g>`];
    case 'wizard': return ['', `<path d="M28 27Q50 18 72 27Q50 34 28 27Z" fill="#5a3fd6" ${s}/><path d="M36 26L57 -2L64 25Z" fill="#7b5cff" ${s}/><path d="M40 20Q52 16 62 18" fill="none" stroke="#ffd23c" stroke-width="2.4"/>` + tw(52, 10, 4, '#ffe066', 1.8, 0, true) + tw(44, 6, 2.2, '#fff', 1.4, 0.6)];
    case 'halo': return ['', mv('k-float', 50, 6, `<ellipse rx="17" ry="5" fill="none" stroke="#fff6a6" stroke-width="7" opacity=".55"/><ellipse rx="15" ry="4.2" fill="none" stroke="${INK}" stroke-width="5.4"/><ellipse rx="15" ry="4.2" fill="none" stroke="#ffe066" stroke-width="2.6"/>`, 2.2)];
    case 'crown': return ['', `<defs>${grad(u + 'cr', [[0, '#fff6b8'], [0.5, '#ffcf3c'], [1, '#d98a00']], 0, 1)}</defs><path d="M31 26L29 4L40 13L50 -1L60 13L71 4L69 26Z" fill="url(#${u}cr)" ${s}/><rect x="30" y="20" width="40" height="7" rx="2" fill="#ffb800" ${s}/>`
      + [[29, 4], [50, -1], [71, 4]].map(([x, y]) => `<circle cx="${x}" cy="${y + 1}" r="2.6" fill="#fff6c8" ${SK(1.4)}/>`).join('')
      + `<path d="M50 9L54 14L50 19L46 14Z" fill="#ff3d6e" ${SK(1.4)}/><circle cx="39" cy="17" r="2.2" fill="#3d8bff" ${SK(1.2)}/><circle cx="61" cy="17" r="2.2" fill="#2fdc8c" ${SK(1.2)}/>`
      + tw(51, 12, 2.4, '#fff', 1.6, 0) + tw(22, 8, 3.6, '#ffe066', 1.8, 0.6, true) + tw(80, 14, 3, '#fff', 2.2, 1.2, true)];
    case 'unicorn': return ['', `<defs>${grad(u + 'un', [[0, '#ffe066'], [0.35, '#ff9cc0'], [0.7, '#b494ff'], [1, '#7cc8ff']], 0, 1)}</defs><path d="M40 25L51 -8L60 25Z" fill="url(#${u}un)" ${s}/><path d="M42 18L57.6 13M44 10.4L55.6 6.4M46.2 3L53.4 .6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`
      + `<path d="M36 24Q40 16 46 22Q46 28 40 28Z" fill="#ff9cc0" ${SK(1.6)}/><path d="M64 24Q60 16 54 22Q54 28 60 28Z" fill="#b494ff" ${SK(1.6)}/>`
      + tw(62, 0, 3.4, '#fff', 1.6, 0, true) + tw(38, 6, 2.6, '#ffe066', 1.9, 0.7, true) + tw(68, 12, 2, '#ff9cc0', 1.4, 0.3)];
    case 'bear': return [`<circle cx="29" cy="24" r="10" fill="#b07a4f" ${s}/><circle cx="71" cy="24" r="10" fill="#b07a4f" ${s}/><circle cx="29" cy="24" r="5" fill="#f2c9a0"/><circle cx="71" cy="24" r="5" fill="#f2c9a0"/>`, ''];
    case 'chef': return ['', `<g transform="translate(50 26) scale(.86) translate(-50 -26)"><path d="M37 26V16Q28 16 29 8Q31 0 40 3Q43 -4 50 -3Q57 -4 60 3Q69 0 71 8Q72 16 63 16V26Z" fill="#fff" ${s}/><rect x="36" y="20" width="28" height="7" rx="2" fill="#fff" ${s}/><path d="M44 16V8M50 16V6M56 16V8" stroke="#d9dbe8" stroke-width="1.6" stroke-linecap="round"/></g>`];
    case 'berry': return ['', `<g transform="translate(0 3)"><path d="M33 26Q31 8 50 6Q69 8 67 26Z" fill="#ff4f6d" ${s}/>` + [[42, 14], [50, 11], [58, 14], [38, 21], [46, 19], [54, 19], [62, 21]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1" ry="1.5" fill="#ffe27a"/>`).join('')
      + `<path d="M50 7L42 1L47 4L44 -2L50 3L56 -2L53 4L58 1Z" fill="#3fbf4a" ${SK(1.6)}/><path d="M50 3V-1" stroke="#2a8a2f" stroke-width="2" stroke-linecap="round"/></g>`];
    case 'cowboy': return ['', `<path d="M16 23Q20 30 50 29Q80 30 84 23Q80 20 70 22Q68 6 60 6Q55 9 50 6Q45 9 40 6Q32 6 30 22Q20 20 16 23Z" fill="#c98a4b" ${s}/><path d="M31 19Q50 23 69 19L69.6 22.6Q50 26 30.4 22.6Z" fill="#7a3f17"/><path d="${starPath(50, 21, 3, 1.4)}" fill="#ffd23c" ${SK(.9)}/>`];
    case 'frog': return ['', `<path d="M30 27Q30 9 50 9Q70 9 70 27Z" fill="#6ed35a" ${s}/>` + [36, 64].map((x) => `<circle cx="${x}" cy="10" r="7.6" fill="#6ed35a" ${s}/><circle cx="${x}" cy="10" r="4.6" fill="#fff" ${SK(1.2)}/><g class="k-blink" style="--akd:3.6s"><circle cx="${x + 0.6}" cy="10.6" r="2.6" fill="${INK}"/></g>`).join('')
      + `<path d="M43 20Q50 24 57 20" fill="none" ${SK(1.8)}/><ellipse cx="38" cy="22" rx="2.6" ry="1.4" fill="#ff8fb3" opacity=".7"/><ellipse cx="62" cy="22" rx="2.6" ry="1.4" fill="#ff8fb3" opacity=".7"/>`];
    case 'headset': return ['', `<path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="#3a3a5e" stroke-width="2.6" stroke-linecap="round"/>`
      + [12, 88].map((x) => `<rect x="${x - 7}" y="38" width="14" height="22" rx="6" fill="#2a2a48" ${s}/><g class="k-hue" style="--akd:3s"><rect x="${x - 4}" y="42" width="8" height="14" rx="4" fill="#ff3fd8"/></g>`).join('')
      + `<path d="M12 58Q14 74 34 70" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><circle cx="35" cy="70" r="3" fill="#2a2a48" ${SK(1.4)}/>`];
    case 'dino': return [[[28, 26, -40], [36, 18, -22], [46, 12, -6], [56, 12, 8], [65, 17, 24], [73, 25, 42]].map(([x, y, r]) => `<path d="M${x - 6} ${y + 4}L${x} ${y - 9}L${x + 6} ${y + 4}Z" fill="#7bd95a" ${s} transform="rotate(${r} ${x} ${y})"/>`).join(''), ''];
    case 'devil': return ['', [[34, 24, -1], [66, 24, 1]].map(([x, y, d]) => `<path d="M${x - 6 * d} ${y}Q${x - 8 * d} ${y - 12} ${x + 2 * d} ${y - 18}Q${x - 1 * d} ${y - 8} ${x + 6 * d} ${y - 2}Z" fill="#ff3d5a" ${s}/><path d="M${x - 3 * d} ${y - 6}Q${x - 3 * d} ${y - 12} ${x + 1 * d} ${y - 14}" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>`).join('')
      + mv('k-pulse', 50, 8, `<path d="${heartD(3)}" fill="#ff3d5a" ${SK(1)}/>`, 1.2)];
    case 'astro': return ['', `<circle cx="50" cy="54" r="42" fill="#cfefff" fill-opacity=".18" stroke="${INK}" stroke-width="2.6"/><circle cx="50" cy="54" r="42" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8"/><path d="M22 36Q30 20 46 16" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".75"/><circle cx="26" cy="46" r="2" fill="#fff" opacity=".8"/>`
      + `<path d="M76 18L84 4" stroke="${INK}" stroke-width="2.2"/><g class="k-glint" style="--akd:1.2s"><circle cx="84" cy="4" r="3.6" fill="#ff4f7b" ${SK(1.2)}/></g><circle cx="84" cy="4" r="3.6" fill="none" ${SK(1.2)}/>`];
    case 'tiara': return ['', `<defs>${grad(u + 'ti', [[0, '#ffffff'], [0.5, '#d9e6ff'], [1, '#9fb3dd']], 0, 1)}</defs><path d="M30 26Q34 14 40 18Q44 6 50 4Q56 6 60 18Q66 14 70 26Q50 20 30 26Z" fill="url(#${u}ti)" ${s}/>`
      + `<path d="M50 6L54 12L50 18L46 12Z" fill="#ff5cc8" ${SK(1.3)}/><circle cx="40" cy="20" r="2.4" fill="#5fd8ff" ${SK(1.1)}/><circle cx="60" cy="20" r="2.4" fill="#5fd8ff" ${SK(1.1)}/><circle cx="33" cy="24" r="1.6" fill="#ff9cc0" ${SK(.9)}/><circle cx="67" cy="24" r="1.6" fill="#ff9cc0" ${SK(.9)}/>`
      + tw(51, 10, 2.8, '#fff', 1.4, 0) + tw(24, 12, 3.4, '#fff', 1.8, 0.5, true) + tw(78, 10, 3, '#ffd1f2', 2, 1.1, true)];
    default: return ['', ''];
  }
}

/* ----- 소품: [몸 뒤, 몸 앞] ----- */
function avAcc(id, dark, u = "ac") {
  const s = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`;
  switch (id) {
    case 'bow': return ['', `<path d="M50 77L40 71V83Z" fill="#ff5c5c" ${s}/><path d="M50 77L60 71V83Z" fill="#ff5c5c" ${s}/><rect x="47" y="74" width="6" height="6" rx="2" fill="#d6265a" ${s}/>`];
    case 'glasses': return ['', `<circle cx="40.5" cy="56" r="7.4" fill="#fff" fill-opacity=".25" ${s}/><circle cx="59.5" cy="56" r="7.4" fill="#fff" fill-opacity=".25" ${s}/><path d="M48 55Q50 53.5 52 55" fill="none" ${s}/>`];
    case 'scarf': return ['', `<path d="M30 70Q50 78 70 70L71 77Q50 86 29 77Z" fill="#3d5afe" ${s}/><path d="M58 77L62 93L69 91L65 75Z" fill="#3d5afe" ${s}/><path d="M34 73L36 79M42 75L43 81M51 76V82M59 74L58 80" stroke="#9fb0ff" stroke-width="1.6"/>`];
    case 'shades': return ['', `<path d="M31 51H69L68 55Q67 63 59 63Q52 63 51.5 56H48.5Q48 63 41 63Q33 63 32 55Z" fill="${INK}" stroke="${dark ? '#fff' : INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M35 54.4L40 54.4M54 54.4L59 54.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`];
    case 'balloon': return ['', mv('k-float', 0, 0, `<path d="M84 48Q80 38 86 30" fill="none" stroke="${INK}" stroke-width="1.4"/><g transform="translate(87 20)"><path d="${heartD(8.6)}" fill="#ff4f7b" ${SK(2)}/><path d="M-4.6 -5Q-6 -2 -5 0" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></g>`, 2.6)];
    case 'medal': return ['', `<path d="M43 67L50 77L57 67" fill="none" stroke="#3d5afe" stroke-width="3.4"/><circle cx="50" cy="81" r="6.5" fill="#ffc93c" ${s}/><path d="${starPath(50, 81.5, 3.4, 1.5)}" fill="#fff4c7"/>`];
    case 'cape': return [`<g class="k-flutter" style="transform-origin:50px 52px;--akd:1.8s"><path d="M28 50Q50 58 72 50L88 97Q70 92 50 97Q30 92 12 97Z" fill="#e0284f" ${s}/><path d="M50 58L50 94" stroke="#a8173a" stroke-width="1.4" opacity=".6"/></g>`, `<circle cx="34" cy="66" r="3.4" fill="#ffc93c" ${s}/><circle cx="66" cy="66" r="3.4" fill="#ffc93c" ${s}/>`];
    case 'jet': return [`<rect x="6" y="52" width="14" height="26" rx="6.5" fill="#d7dcef" ${s}/><rect x="80" y="52" width="14" height="26" rx="6.5" fill="#d7dcef" ${s}/><rect x="6" y="60" width="14" height="5" fill="#ff5c5c"/><rect x="80" y="60" width="14" height="5" fill="#ff5c5c"/>`
      + [13, 87].map((x) => mv('k-flame', x, 80, '<path d="M-5 0Q-5 10 0 18Q5 10 5 0Z" fill="#ff8a3d"/><path d="M-2.6 0Q-2.6 6 0 11Q2.6 6 2.6 0Z" fill="#ffe066"/>', 0.25)).join(''), ''];
    case 'wings': return [`<g class="k-flapL" style="transform-origin:36px 46px;--akd:1.2s"><path d="M36 44Q24 8 3 14Q0 30 13 36Q2 40 6 51Q19 56 32 50Z" fill="#fff" ${s}/><path d="M9 22Q18 26 27 36M10 44Q19 44 29 45" fill="none" stroke="#9aa8ff" stroke-width="1.6" stroke-linecap="round"/></g>`
      + `<g class="k-flapR" style="transform-origin:64px 46px;--akd:1.2s"><path d="M64 44Q76 8 97 14Q100 30 87 36Q98 40 94 51Q81 56 68 50Z" fill="#fff" ${s}/><path d="M91 22Q82 26 73 36M90 44Q81 44 71 45" fill="none" stroke="#9aa8ff" stroke-width="1.6" stroke-linecap="round"/></g>`
      + tw(8, 10, 3, '#ffe066', 1.6, 0, true) + tw(93, 8, 2.6, '#fff', 2, 0.8, true), ''];
    case 'dwings': return [`<g class="k-flapL" style="transform-origin:36px 46px;--akd:1.6s"><path d="M36 46Q22 6 2 10Q8 18 5 26Q12 25 12 33Q18 31 19 40Q26 38 26 46Q31 45 34 52Z" fill="#7a3cff" ${s}/><path d="M34 46Q18 22 4 12M30 48Q16 32 8 26M28 50Q20 40 14 34" fill="none" stroke="#4a1ca8" stroke-width="1.4"/></g>`
      + `<g class="k-flapR" style="transform-origin:64px 46px;--akd:1.6s"><path d="M64 46Q78 6 98 10Q92 18 95 26Q88 25 88 33Q82 31 81 40Q74 38 74 46Q69 45 66 52Z" fill="#7a3cff" ${s}/><path d="M66 46Q82 22 96 12M70 48Q84 32 92 26M72 50Q80 40 86 34" fill="none" stroke="#4a1ca8" stroke-width="1.4"/></g>`, ''];
    case 'ball': return ['', `<g transform="translate(86 86)"><circle r="9" fill="#fff" ${s}/><path d="M0 -3.4L3.2 -1L2 2.8H-2L-3.2 -1Z" fill="${INK}"/><path d="M0 -3.4V-9M3.2 -1L8.6 -2.6M2 2.8L5 7.4M-2 2.8L-5 7.4M-3.2 -1L-8.6 -2.6" stroke="${INK}" stroke-width="1.2"/></g>`];
    case 'boba': return ['', mv('k-float', 0, 0, `<g transform="translate(85 68) rotate(8)"><path d="M3 -24L7 -36" stroke="#ff5c8a" stroke-width="3" stroke-linecap="round"/><path d="M-10 -20H10L8 10Q0 13 -8 10Z" fill="#f3d5b5" ${s}/><path d="M-9.6 -10H9.6" stroke="#fff" stroke-width="2"/>${[[-5, 6], [0, 7.4], [5, 6], [-3, 2.4], [3, 2.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#3a2414"/>`).join('')}<rect x="-11" y="-23" width="22" height="4.6" rx="2" fill="#fff" ${SK(1.6)}/></g>`, 2.4)];
    case 'skewer': return ['', `<g transform="rotate(-18 14 66)"><path d="M14 92V26" stroke="#c98a4b" stroke-width="2.4" stroke-linecap="round"/>${[[34, '#ff2d55'], [46, '#ff2d55'], [58, '#6ad04a'], [70, '#ffb800']].map(([y, c]) => `<circle cx="14" cy="${y}" r="6.4" fill="${c}" ${SK(1.8)}/><circle cx="12" cy="${y - 2.4}" r="1.8" fill="#fff" opacity=".85"/>`).join('')}</g>` + tw(8, 26, 2.4, '#fff', 1.4, 0)];
    case 'mic': return ['', `<g transform="rotate(-28 80 72)"><rect x="77" y="66" width="6" height="22" rx="2.4" fill="#3a3a5e" ${s}/><circle cx="80" cy="62" r="7.6" fill="#d9dcef" ${s}/><path d="M74 60H86M74.6 64H85.4M76 57H84" stroke="#9aa0c4" stroke-width="1.2"/><rect x="76" y="70" width="8" height="2.4" fill="#ff5cc8"/></g>` + mv('k-rise', 86, 46, `<path d="M1.6 0V-8L6.4 -9.4V-1.4" fill="none" stroke="${INK}" stroke-width="1.4"/><ellipse rx="2" ry="1.5" fill="#ff5c8a"/><ellipse cx="4.8" cy="-1.4" rx="2" ry="1.5" fill="#ff5c8a"/>`, 2.4, 0, '--akx:5px;--aky:-30px')];
    case 'console': return ['', `<g transform="translate(50 82)"><rect x="-17" y="-8" width="34" height="16" rx="7" fill="#ff5c8a" ${s}/><rect x="-7.6" y="-5" width="15.2" height="10" rx="2" fill="#1b1b3a"/><g class="k-glint" style="--akd:1.4s"><rect x="-5.6" y="-3" width="4" height="3" fill="#3ff3ff"/><rect x="1" y="0" width="4" height="3" fill="#b6f23a"/></g><path d="M-13 0H-9M-11 -2V2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><circle cx="11" cy="-2" r="1.6" fill="#ffe066"/><circle cx="13" cy="2" r="1.6" fill="#3d8bff"/></g>`];
    case 'hglass': return ['', `<path d="M37 52H63" stroke="${dark ? '#fff' : INK}" stroke-width="2"/>` + [40.5, 59.5].map((x) => `<g transform="translate(${x} 56)"><path d="${heartD(7)}" fill="#ff3d8a" fill-opacity=".85" stroke="${dark ? '#fff' : INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M-4 -3Q-3 -5 -1 -5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></g>`).join('')];
    case 'stick': return ['', `<g class="k-sway" style="transform-origin:84px 92px;--akd:1s"><rect x="82" y="56" width="5" height="36" rx="2.4" fill="#fff" ${s}/><rect x="81.4" y="66" width="6.2" height="4" fill="#ff5cc8"/>`
      + `<g class="k-pulse" style="--akd:.9s"><circle cx="84.5" cy="44" r="15" fill="#ffd6f6" opacity=".35"/></g><circle cx="84.5" cy="46" r="10" fill="#fff" fill-opacity=".7" ${s}/><g class="k-hue" style="--akd:2.4s"><path d="${heartD(5)}" transform="translate(84.5 46)" fill="#ff3fd8"/></g></g>`];
    case 'guitar': return ['', `<g transform="translate(24 80) rotate(-25)"><rect x="-3" y="-46" width="6" height="34" fill="#c98a4b" ${s}/><rect x="-5.4" y="-55" width="10.8" height="10" rx="2" fill="#1b1b3a" ${s}/>${[-40, -33, -26, -19].map((y) => `<path d="M-3 ${y}H3" stroke="#ffe066" stroke-width="1"/>`).join('')}`
      + `<path d="M-11 -12Q-15 -2 -8 2Q-15 12 -4 16Q9 19 13 8Q17 0 9 -4Q13 -12 6 -14Q0 -16 -4 -10Q-6 -16 -11 -12Z" fill="#ff3d5a" ${s}/><rect x="-5" y="2" width="10" height="3" rx="1" fill="#1b1b3a"/><circle cx="7" cy="7" r="1.6" fill="#fff"/><path d="M-1.4 -44V4M1.4 -44V4" stroke="#fff" stroke-width=".5" opacity=".8"/></g>`];
    case 'saber': return ['', `<g transform="translate(82 90) rotate(-14)"><g class="k-glow" style="--akd:.7s"><rect x="-4.4" y="-64" width="8.8" height="58" rx="4.4" fill="#3ff3ff" opacity=".45"/></g><rect x="-2" y="-62" width="4" height="56" rx="2" fill="#e8ffff" stroke="#3ff3ff" stroke-width="1.6"/><rect x="-3" y="-8" width="6" height="14" rx="1.6" fill="#b4b9d4" ${s}/><path d="M-3 -2H3" stroke="${INK}" stroke-width="1"/></g>`];
    case 'fairy': return [`<defs>${grad(u + 'fy', [[0, '#ffd1f2', 0.95], [0.5, '#c7f0ff', 0.85], [1, '#e9d1ff', 0.9]], 1, 1)}</defs>`
      + `<g class="k-flapL" style="transform-origin:36px 50px;--akd:.9s"><path d="M36 48Q16 10 4 22Q0 38 32 50Z" fill="url(#${u}fy)" ${s}/><path d="M34 54Q14 58 10 74Q22 80 36 58Z" fill="url(#${u}fy)" ${s}/><path d="M30 46Q16 30 10 24" fill="none" stroke="#fff" stroke-width="1.4"/></g>`
      + `<g class="k-flapR" style="transform-origin:64px 50px;--akd:.9s"><path d="M64 48Q84 10 96 22Q100 38 68 50Z" fill="url(#${u}fy)" ${s}/><path d="M66 54Q86 58 90 74Q78 80 64 58Z" fill="url(#${u}fy)" ${s}/><path d="M70 46Q84 30 90 24" fill="none" stroke="#fff" stroke-width="1.4"/></g>`
      + tw(8, 16, 2.8, '#fff', 1.4, 0, true) + tw(92, 70, 2.4, '#ffd1f2', 1.8, 0.6, true) + tw(6, 66, 2, '#c7f0ff', 1.6, 1, true), ''];
    default: return ['', ''];
  }
}

/* ----- 효과: [몸 뒤, 몸 앞] ----- */
function avFx(id, u) {
  switch (id) {
    case 'bubble': return ['', [[14, 3.4, 3.6, 0], [30, 2.4, 4.2, 1.6], [70, 3, 3.8, 0.8], [86, 4, 4.4, 2.4], [50, 2.2, 3.4, 2.9]].map(([x, r, d, w]) => mv('k-rise', x, 100, `<circle r="${r}" fill="#fff" fill-opacity=".3" stroke="#8fd8ff" stroke-width="1.2"/><path d="M${-r * 0.5} ${-r * 0.3}Q${-r * 0.4} ${-r * 0.6} ${-r * 0.1} ${-r * 0.6}" fill="none" stroke="#ff9cf0" stroke-width=".9"/>`, d, w, '--akx:6px')).join('')];
    case 'notes': return ['', [[14, 70, '#ff5c8a', 0], [84, 64, '#3d8bff', 1.1], [24, 50, '#7bd95a', 2.2], [78, 44, '#ffb800', 0.6]].map(([x, y, c, w]) => mv('k-rise', x, y, `<path d="M1.6 0V-9L7.4 -10.6V-1.6" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><ellipse rx="2.4" ry="1.8" fill="${c}" ${SK(1.1)}/><ellipse cx="5.8" cy="-1.6" rx="2.4" ry="1.8" fill="${c}" ${SK(1.1)}/>`, 3.2, w, '--akx:6px;--aky:-46px')).join('')];
    case 'hearts': return ['', [[16, 72, 3.4, 0], [84, 68, 3, 0.8], [28, 46, 2.4, 1.6], [74, 40, 2.8, 2.2], [50, 30, 2.2, 1.1]].map(([x, y, sz, w]) => mv('k-rise', x, y, `<path d="${heartD(sz)}" fill="#ff4f7b" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`, 2.6, w, '--akx:3px;--aky:-30px')).join('')];
    case 'butterfly': return ['', [[16, 30, '#ff9cc0', 0], [84, 40, '#7cc8ff', 1.4]].map(([x, y, c, w]) => mv('k-fly', x, y, `<g transform="scale(1.6)"><g class="k-flapX" style="--akd:.35s"><ellipse cx="-3" cy="-1.6" rx="3.2" ry="3.8" fill="${c}" ${SK(1)}/><ellipse cx="3" cy="-1.6" rx="3.2" ry="3.8" fill="${c}" ${SK(1)}/><ellipse cx="-2.4" cy="2.4" rx="2.2" ry="2.4" fill="#ffe066" ${SK(1)}/><ellipse cx="2.4" cy="2.4" rx="2.2" ry="2.4" fill="#ffe066" ${SK(1)}/></g><rect x="-.7" y="-3" width="1.4" height="7" rx=".7" fill="${INK}"/></g>`, 4, w)).join('')];
    case 'glitter': return ['', [[10, 30, 3.4, '#ff9cc0'], [90, 36, 3, '#7cc8ff'], [16, 64, 2.6, '#ffe066'], [86, 72, 3.4, '#b494ff'], [30, 12, 2.4, '#fff'], [70, 10, 2.8, '#ffe066'], [6, 86, 2.2, '#7cc8ff'], [94, 90, 2.2, '#ff9cc0']].map(([x, y, sz, c], i) => tw(x, y, sz, c, 1.4 + (i % 3) * 0.4, i * 0.3, true)).join('')];
    case 'fire': return [`<g class="k-flame" style="--akd:.9s"><path d="M14 97Q2 70 16 50Q16 63 24 66Q18 38 34 26Q34 40 40 43Q38 18 50 3Q62 18 60 43Q66 40 66 26Q82 38 76 66Q84 63 84 50Q98 70 86 97Z" fill="#ff5a1f" opacity=".9"/></g><g class="k-flame" style="--akd:.6s;--akw:-.3s"><path d="M22 97Q12 76 24 60Q26 70 31 70Q28 48 40 38Q42 50 46 50Q46 30 50 18Q56 30 54 50Q58 50 60 38Q72 48 69 70Q74 70 76 60Q88 76 78 97Z" fill="#ffb02e"/></g>`,
      [[22, 80, 0], [78, 76, 0.7], [40, 30, 1.3], [64, 26, 0.4]].map(([x, y, w]) => mv('k-rise', x, y, '<circle r="1.4" fill="#ffd23c"/>', 1.4, w, '--aky:-26px')).join('')];
    case 'thunder': return [`<defs>${rgrad(u + 'th', [[0, '#9ff6ff', 0.9], [0.6, '#3fb4ff', 0.35], [1, '#3fb4ff', 0]])}</defs>` + mv('k-pulse', 50, 56, `<circle r="46" fill="url(#${u}th)"/>`, 0.8),
      [[12, 26, 0], [88, 30, 0.35], [14, 76, 0.6], [86, 74, 0.15]].map(([x, y, w], i) => `<g transform="translate(${x} ${y}) scale(${i % 2 ? -1 : 1} 1)"><g class="k-glint" style="--akd:1s;--akw:${-w}s"><path d="M2 -10L-4 1H1L-2 10L6 -2H1L4 -10Z" fill="#fff36b" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/></g></g>`).join('')];
    case 'orbit': return ['', `<ellipse cx="50" cy="60" rx="46" ry="16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1" stroke-dasharray="3 3"/><g transform="translate(50 60) scale(1 .35)"><g class="k-spin" style="--akd:4.5s">${[0, 120, 240].map((a, i) => `<g transform="rotate(${a}) translate(46 0) scale(1 2.86)"><path d="${starPath(0, 0, 4.4, 2)}" fill="${['#ffe066', '#ff9cc0', '#7cc8ff'][i]}" ${SK(1.1)}/></g>`).join('')}</g></g>`];
    case 'rainbow': return [`<g class="k-spin" style="transform-origin:50px 56px;--akd:6s">${['#ff6b6b', '#ffa94d', '#ffd43b', '#8ce99a', '#74c0fc', '#b197fc', '#ff6b6b', '#ffa94d', '#ffd43b', '#8ce99a', '#74c0fc', '#b197fc'].map((c, i) => `<path d="M50 56L42 4H58Z" fill="${c}" opacity=".7" transform="rotate(${i * 30} 50 56)"/>`).join('')}</g><circle cx="50" cy="56" r="30" fill="#fff" opacity=".55"/>`,
      [[10, 20, '#ff6b6b'], [90, 24, '#74c0fc'], [8, 70, '#8ce99a'], [92, 76, '#b197fc'], [50, 6, '#ffd43b']].map(([x, y, c], i) => tw(x, y, 3.4, c, 1.6, i * 0.3, true)).join('')];
    case 'gold': return [`<defs>${rgrad(u + 'go', [[0, '#fff6b8', 0.95], [0.6, '#ffcf3c', 0.5], [1, '#ffcf3c', 0]])}</defs>` + mv('k-pulse', 50, 56, `<circle r="48" fill="url(#${u}go)"/>`, 1.6)
      + `<g class="k-spin" style="transform-origin:50px 56px;--akd:9s">${rays(12, 50, 56, 52, 5, '#ffd84a', 0.8)}</g>`,
      [[16, 90, 0], [84, 88, 0.9], [30, 96, 1.6], [70, 96, 0.4]].map(([x, y, w]) => mv('k-rise', x, y, `<g class="k-flip" style="--akd:.8s">${coinS(3.2)}</g>`, 2.2, w, '--aky:-70px')).join('')
      + [[12, 30, 0], [88, 40, 0.6], [24, 12, 1.1], [78, 14, 0.3]].map(([x, y, w]) => tw(x, y, 3.2, '#fff6b8', 1.4, w, true)).join('')];
    case 'snow': return ['', [[10, 6, 0, 3], [28, 7.4, 2.4, 2.4], [72, 6.6, 1.2, 2.8], [90, 8, 3.4, 2.2], [50, 7, 4.4, 2], [18, 8.4, 5.4, 2.6], [82, 6.2, 4.8, 2.2]].map(([x, d, w, r]) => mv('k-fall', x, -6, `<g stroke="#fff" stroke-width="1.3" stroke-linecap="round"><path d="M0 ${-r}V${r}M${-r * 0.87} ${-r / 2}L${r * 0.87} ${r / 2}M${-r * 0.87} ${r / 2}L${r * 0.87} ${-r / 2}"/></g><circle r="${r * 0.35}" fill="#bfe8ff"/>`, d, w, '--akx:6px;--akr:180deg')).join('')];
    case 'confetti': return ['', [[8, 4.4, 0, '#ff5c8a'], [22, 5, 1.4, '#ffd23c'], [36, 4, 2.8, '#3d8bff'], [64, 4.8, 0.7, '#b6f23a'], [78, 4.2, 2.1, '#b494ff'], [92, 5.4, 3.4, '#3fd0c9'], [50, 4.6, 3.9, '#ff8a3d'], [14, 5.2, 3, '#3d8bff'], [86, 4.6, 1, '#ff5c8a']].map(([x, d, w, c], i) => mv('k-fall', x, -6, i % 3 ? `<rect x="-3" y="-1.6" width="6" height="3.2" rx=".6" fill="${c}" stroke="${INK}" stroke-width=".5"/>` : `<circle r="2.2" fill="${c}" stroke="${INK}" stroke-width=".5"/>`, d, w, `--akx:${i % 2 ? 8 : -8}px;--akr:${i % 2 ? 540 : -480}deg`)).join('')];
    case 'like': return ['', [[16, 80, 0], [84, 74, 1.1], [30, 60, 2], [72, 54, 0.6]].map(([x, y, w]) => mv('k-rise', x, y, `<rect x="-5.4" y="-5" width="10.8" height="10" rx="3" fill="#ff3d6e" ${SK(1.1)}/><path d="${heartD(2.6)}" transform="translate(0 -.4)" fill="#fff"/><path d="M-1 5L0 7.4L1.2 5" fill="#ff3d6e"/>`, 2.4, w, '--akx:3px;--aky:-40px')).join('')];
    case 'pxheart': return ['', [[14, 78, 0, '#ff3d6e'], [86, 70, 1, '#ff3fd8'], [24, 48, 1.8, '#ff8a3d'], [78, 42, 0.5, '#ff3d6e']].map(([x, y, w, c]) => mv('k-rise', x, y, `<path d="M-4 -3H-1V-2H1V-3H4V0H3V1H2V2H1V3H-1V2H-2V1H-3V0H-4Z" fill="${c}" stroke="${INK}" stroke-width=".7"/><rect x="-3" y="-2" width="1" height="1" fill="#fff"/>`, 2.6, w, '--akx:2px;--aky:-36px')).join('')];
    case 'lucky': return ['', [[14, 30, 0], [86, 36, 1.2], [18, 74, 2], [84, 78, 0.6]].map(([x, y, w]) => mv('k-float', x, y, `<g class="k-spin0" style="--akd:6s">${[0, 90, 180, 270].map((r) => `<path d="${heartD(3.2)}" fill="#3fbf4a" ${SK(.9)} transform="rotate(${r}) translate(0 -3.4) rotate(180)"/>`).join('')}<circle r="1.2" fill="#ffe066"/></g>`, 2.4, w)).join('')
      + tw(50, 8, 3, '#ffe066', 1.6, 0, true)];
    case 'ghost': return ['', [[14, 34, 0, 1], [86, 46, 1.6, -1]].map(([x, y, w, d]) => mv('k-fly', x, y, `<g transform="scale(${d} 1)" opacity=".92"><path d="M-7 8V-1Q-7 -9 0 -9Q7 -9 7 -1V8L4.6 5.6L2.3 8L0 5.6L-2.3 8L-4.6 5.6Z" fill="#fff" ${SK(1.3)}/><circle cx="-2.4" cy="-2" r="1.2" fill="${INK}"/><circle cx="2.4" cy="-2" r="1.2" fill="${INK}"/><ellipse cy="2" rx="1.4" ry="1.8" fill="${INK}"/><ellipse cx="-4" cy="0.6" rx="1.4" ry=".8" fill="#ff9cc0"/><ellipse cx="4" cy="0.6" rx="1.4" ry=".8" fill="#ff9cc0"/></g>`, 3.4, w)).join('')];
    case 'firework': return [[[18, 20, '#ff5cc8', 0], [82, 18, '#ffd23c', 0.7], [84, 66, '#3ff3ff', 1.3], [14, 62, '#b6f23a', 1.9]].map(([x, y, c, w]) => mv('k-boom', x, y, `${Array.from({ length: 10 }, (_, i) => `<path d="M0 -5V-11" stroke="${c}" stroke-width="1.6" stroke-linecap="round" transform="rotate(${i * 36})"/>`).join('')}<circle r="2" fill="#fff"/>`, 2.4, w)).join(''), ''];
    case 'diamond': return [`<defs>${rgrad(u + 'dm', [[0, '#e6fbff', 0.9], [0.6, '#9fe6ff', 0.4], [1, '#9fe6ff', 0]])}</defs>` + mv('k-pulse', 50, 56, `<circle r="46" fill="url(#${u}dm)"/>`, 1.8),
      [[12, 4, 0], [30, 4.6, 1.4], [70, 4.2, 0.6], [88, 4.8, 2.2], [50, 5, 3], [20, 4.4, 2.6], [80, 3.8, 3.6]].map(([x, d, w]) => mv('k-fall', x, -8, `<path d="M-4 -2L-2 -4.4H2L4 -2L0 4.4Z" fill="#bff4ff" stroke="#3a8fd8" stroke-width=".9" stroke-linejoin="round"/><path d="M-4 -2H4M-2 -4.4L0 -2L2 -4.4M0 -2V4.4" stroke="#3a8fd8" stroke-width=".5"/>`, d, w, '--akx:0px;--akr:200deg')).join('')
      + [[10, 30, 0], [90, 36, 0.6], [22, 10, 1.1], [80, 12, 0.3]].map(([x, y, w]) => tw(x, y, 3.2, '#fff', 1.4, w, true)).join('')];
    default: return ['', ''];
  }
}

/**
 * 캐릭터 SVG
 * look: { c, e, h, a, f, b, lv }   opts: { bg: false 이면 배경 빼기 }
 */
function avatarSvg(look, opts = {}) {
  const L = { ...AV_DEFAULT, lv: 1, ...(look || {}) };
  const u = 'av' + (++avSeq);
  const stage = avStage(Number(L.lv) || 1);
  const body = avBodyPaint(L.c, u);
  const dark = body.dark;
  const [accBack, accFront] = avAcc(L.a, dark, u);
  const [hatBack, hatFront] = avHat(L.h, u, body.fill);
  const [fxBack, fxFront] = avFx(L.f, u);
  let s = `<svg class="av-svg" viewBox="0 0 100 100" aria-hidden="true">`;
  s += `<defs>${body.defs}<mask id="${u}m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="${AV_BODY}" fill="#fff" stroke="#fff" stroke-width="7.4" stroke-linejoin="round"/></mask></defs>`;
  if (opts.bg !== false) s += avBg(L.b, u);
  // 뒤쪽 효과·후광은 네모 칸 안에서만
  const behind = fxBack + (stage >= 3 ? `<g class="k-spin" style="transform-origin:50px 56px;--akd:30s">${rays(12, 50, 56, 44, 4.5, '#ffd84a', 0.75)}</g>` : '');
  if (behind) s += `<defs><clipPath id="${u}k"><rect x="0" y="0" width="100" height="100" rx="18"/></clipPath></defs><g clip-path="url(#${u}k)">${behind}</g>`;
  s += '<g class="k-bob">';
  // 성장 4단계: 슈퍼별 후광
  if (stage >= 3) s += `<circle cx="50" cy="56" r="33" fill="#fff6c2" stroke="#ffc93c" stroke-width="2"/>`;
  s += accBack + hatBack;
  // 몸 (둥근 별: 굵은 선을 두 번 그려 모서리를 둥글게)
  s += `<path d="${AV_BODY}" fill="${INK}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>`;
  s += `<path d="${AV_BODY}" fill="${body.fill}" stroke="${body.fill}" stroke-width="7.4" stroke-linejoin="round"/>`;
  if (body.decor) s += `<g mask="url(#${u}m)">${body.decor}</g>`;
  s += `<path d="M35 41Q39 33 47 30" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3.4" stroke-linecap="round"/><circle cx="32.5" cy="46" r="1.8" fill="#fff" fill-opacity=".8"/>`;
  // 얼굴
  s += `<ellipse cx="32.5" cy="64" rx="5" ry="3.2" fill="#ff6f9c" opacity=".5"/><ellipse cx="67.5" cy="64" rx="5" ry="3.2" fill="#ff6f9c" opacity=".5"/>`;
  s += avFace(L.e, dark);
  // 성장 2단계부터 신발
  if (stage >= 1) s += `<path d="M17 92Q17 85 26 85Q34 85 34 92Q34 96 26 96Q17 96 17 92Z" fill="#ff5c8a" stroke="${INK}" stroke-width="2.4"/><path d="M66 92Q66 85 74 85Q83 85 83 92Q83 96 74 96Q66 96 66 92Z" fill="#ff5c8a" stroke="${INK}" stroke-width="2.4"/><path d="M21 88.5H28M70 88.5H77" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
  s += accFront;
  // 성장 1단계: 알껍데기
  if (stage === 0) s += `<path d="M15 77L23 70L30 77L38 70L46 77L54 70L62 77L70 70L77 77L85 70L83 88Q50 104 17 88Z" fill="#fffdf4" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M28 86Q30 90 35 91" fill="none" stroke="#e7dcc0" stroke-width="2" stroke-linecap="round"/>`;
  s += hatFront;
  // 성장 3단계부터 반짝이
  if (stage >= 2) s += tw(13, 22, 6, '#fff', 2.2, 0, true) + tw(88, 26, 4.5, '#ffe066', 2.6, 1, true);
  s += '</g>';
  s += fxFront;
  return s + '</svg>';
}

/** 캐릭터 + (선택) 레벨 배지. 56px 보다 작으면 움직이지 않아요 */
function avatarHtml(look, { size = 56, lvBadge = false, cls = '', still = null } = {}) {
  const L = look || avGuest('');
  const st = still == null ? size < 56 : still;
  const t = L.guest ? 0 : avTier(L);
  return `<span class="av ${st ? 'still' : ''} ${t >= 2 && size >= 40 ? 't' + t : ''} ${cls}" style="--av:${size}px">${avatarSvg(L)}${lvBadge && !L.guest ? `<b class="av-lv">Lv.${Number(L.lv) || 1}</b>` : ''}</span>`;
}
/** 방 안의 학생 모습 (없으면 이름으로 만든 손님 캐릭터) */
function playerLook(p) { return p && p.av && p.av.c ? p.av : avGuest(p && p.name); }

/**
 * 🐣 명예의 전당 → 우리 반 캐릭터
 * opt: { teacher, meId, onView(view), onReset(아이디), onDel(아이디) }
 */
function renderAvatarHall(el, data, opt = {}) {
  if (data == null) { el.innerHTML = hallViewSwitch('avatar') + '<p class="muted center">불러오는 중…</p>'; bindHallViewSwitch(el, opt); return; }
  const list = Object.entries(data || {}).filter(([, p]) => p && typeof p === 'object')
    .map(([pid, p]) => ({ pid, name: p.name || '', L: avLevel(p.earned), look: avLook(p), coins: avCoins(p) }))
    .sort((a, b) => b.L.xp - a.L.xp || a.pid.localeCompare(b.pid, 'ko'));
  el.innerHTML = `${hallViewSwitch('avatar')}
    <div class="hall-head"><h2>🐣 우리 반 캐릭터 <span class="badge">${list.length}명</span></h2>
    <p class="muted small">경기할 때마다 코인이 쌓이고, 모은 코인만큼 캐릭터가 자라요 · 아기별 → 꼬마별(Lv.3) → 반짝별(Lv.6) → 슈퍼별(Lv.10)</p></div>
    ${list.length ? `<div class="avh-grid">${list.map((x, i) => `<div class="avh-card ${opt.meId === x.pid ? 'me' : ''}">
        <span class="avh-rank">${i + 1}</span>
        ${avatarHtml(x.look, { size: 96 })}
        <b class="avh-id">${esc(x.pid)}</b>
        <small class="avh-name">${esc(x.name)}</small>
        <span class="avc-lv">Lv.${x.L.lv} ${avStageName(x.L.lv)}</span>
        ${avTitleHtml(x.look)}
        <div class="xp-bar"><i style="width:${Math.round(x.L.pct * 100)}%"></i></div>
        <small class="muted">모은 코인 ${x.L.xp}</small>
        ${opt.teacher ? `<div class="avh-admin">${coinHtml(x.coins)}<button class="btn ghost small" data-avreset="${esc(x.pid)}" title="학생이 새 비밀번호를 정할 수 있게 지워요">비밀번호 지우기</button><button class="btn ghost small danger" data-avdel="${esc(x.pid)}">삭제</button></div>` : ''}
      </div>`).join('')}</div>`
    : '<p class="muted center">아직 캐릭터가 없어요. 학생이 입장할 때 <b>캐릭터 아이디</b>와 <b>비밀번호</b>를 쓰면 만들어져요.</p>'}
    ${opt.teacher ? '<p class="muted small">비밀번호를 잊은 학생은 [비밀번호 지우기]를 누른 뒤, 같은 아이디로 새 비밀번호를 정해서 들어오면 코인과 꾸미기가 그대로예요.</p>' : ''}`;
  bindHallViewSwitch(el, opt);
  el.querySelectorAll('[data-avreset]').forEach((b) => { b.onclick = () => opt.onReset && opt.onReset(b.dataset.avreset); });
  el.querySelectorAll('[data-avdel]').forEach((b) => { b.onclick = () => opt.onDel && opt.onDel(b.dataset.avdel); });
}
