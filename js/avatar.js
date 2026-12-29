/* ===========================================================
   🐣 내 캐릭터 "별별이" — 이기면 코인, 코인으로 꾸미기, 쌓인 코인(경험치)으로 성장
   avatars/{hid}/{아이디}   { name, at, earned(받은 코인 합계 = 경험치), spent, owned:{아이템:true}, eq:{c,e,h,a,b}, log:{기록키: 코인} }
   avatarPins/{hid}/{아이디}  비밀번호 4자리 (선생님 컴퓨터만 읽을 수 있어요)
   avatarClaim/{hid}/{아이디}/{uid}  학생이 넣은 비밀번호 (맞으면 자기 캐릭터를 바꿀 수 있어요)
   방 안의 players/{uid}/av 에는 지금 모습 {c,e,h,a,b,lv} 을 복사해 둬요 (상대·TV가 서버 1에 안 붙어도 보이게)
   =========================================================== */

const AV_SLOTS = [
  { k: 'c', n: '색깔' }, { k: 'e', n: '얼굴' }, { k: 'h', n: '모자' }, { k: 'a', n: '소품' }, { k: 'b', n: '배경' },
];
/* p: 코인, lv: 이 레벨부터 살 수 있어요 */
const AV_ITEMS = {
  c: [
    { id: 'sun', n: '햇살', p: 0, v: '#ffc93c' }, { id: 'pink', n: '딸기우유', p: 0, v: '#ff8fb3' }, { id: 'sky', n: '하늘', p: 0, v: '#6fd0ff' },
    { id: 'lime', n: '라임', p: 30, v: '#b6f23a' }, { id: 'mint', n: '민트', p: 40, v: '#55e0b9' }, { id: 'grape', n: '포도', p: 40, v: '#b494ff' },
    { id: 'peach', n: '복숭아', p: 50, v: '#ffa772' }, { id: 'snow', n: '눈송이', p: 60, v: '#ffffff' }, { id: 'coral', n: '산호', p: 60, v: '#ff6b6b' },
    { id: 'night', n: '밤하늘', p: 120, lv: 4, v: '#5a5ab8' }, { id: 'gold', n: '황금', p: 300, lv: 7, v: 'gold' }, { id: 'rainbow', n: '무지개', p: 400, lv: 9, v: 'rainbow' },
  ],
  e: [
    { id: 'dot', n: '동글눈', p: 0 }, { id: 'happy', n: '웃는눈', p: 0 }, { id: 'sleepy', n: '졸린눈', p: 30 },
    { id: 'sparkle', n: '반짝눈', p: 50 }, { id: 'wink', n: '윙크', p: 60 }, { id: 'heart', n: '하트눈', p: 90 },
    { id: 'star', n: '별눈', p: 120, lv: 3 }, { id: 'fire', n: '불꽃눈', p: 200, lv: 6 },
  ],
  h: [
    { id: 'none', n: '없음', p: 0 }, { id: 'sprout', n: '새싹', p: 0 }, { id: 'ribbon', n: '리본', p: 50 },
    { id: 'cap', n: '야구모자', p: 60 }, { id: 'beanie', n: '털모자', p: 80 }, { id: 'party', n: '고깔모자', p: 90 },
    { id: 'phones', n: '헤드폰', p: 120, lv: 3 }, { id: 'wizard', n: '마법사 모자', p: 180, lv: 4 },
    { id: 'halo', n: '천사 링', p: 250, lv: 6 }, { id: 'crown', n: '왕관', p: 400, lv: 8 },
  ],
  a: [
    { id: 'none', n: '없음', p: 0 }, { id: 'bow', n: '나비넥타이', p: 40 }, { id: 'glasses', n: '동글 안경', p: 60 },
    { id: 'scarf', n: '목도리', p: 80 }, { id: 'shades', n: '선글라스', p: 100 }, { id: 'medal', n: '금메달', p: 150, lv: 3 },
    { id: 'cape', n: '영웅 망토', p: 220, lv: 5 }, { id: 'wings', n: '날개', p: 350, lv: 8 },
  ],
  b: [
    { id: 'none', n: '없음', p: 0 }, { id: 'dots', n: '물방울', p: 30 }, { id: 'grass', n: '잔디밭', p: 60 },
    { id: 'sunset', n: '노을', p: 100 }, { id: 'stars', n: '밤하늘', p: 150, lv: 3 }, { id: 'space', n: '우주', p: 250, lv: 6 },
    { id: 'rainbow', n: '무지개', p: 350, lv: 9 },
  ],
};
const AV_FREE_COLORS = ['sun', 'pink', 'sky'];
const AV_DEFAULT = { c: 'sun', e: 'dot', h: 'none', a: 'none', b: 'none' };
function avItem(slot, id) { return (AV_ITEMS[slot] || []).find((x) => x.id === id) || null; }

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

/* ---------- 코인 규칙 ---------- */
const COIN = { W: 10, D: 6, L: 4, B: 6, party: [30, 25, 20], partyElse: 12, top: [20, 12, 8], champ: 15 };
const COIN_SVG = '<svg class="coin-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="#ffc93c" stroke="#1b1b3a" stroke-width="2"/><circle cx="10" cy="10" r="5.2" fill="none" stroke="#c98a00" stroke-width="1.4"/><path d="M10 6.6l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" fill="#fff4c7"/></svg>';
function coinHtml(n) { return `<span class="coin">${COIN_SVG}<b>${Number(n) || 0}</b></span>`; }

/* 프로필 → 방에 올릴 모습 */
function avLook(profile) {
  const eq = { ...AV_DEFAULT, ...((profile && profile.eq) || {}) };
  return { c: eq.c, e: eq.e, h: eq.h, a: eq.a, b: eq.b, lv: avLevel(profile && profile.earned).lv };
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
const AV_BODY = starPath(50, 58, 39, 24.5);
function sparkle(x, y, s, fill) {
  return `<path d="M${x} ${y - s}Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y}Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s}Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y}Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}Z" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

function avBg(id, u) {
  const box = (fill, extra = '') => `<rect x="0" y="0" width="100" height="100" rx="18" fill="${fill}"/>${extra}`;
  switch (id) {
    case 'dots': return box('#e3f3ff', [[14, 16], [82, 14], [88, 74], [10, 80], [30, 92], [70, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#a9d8ff"/>`).join(''));
    case 'grass': return box('#d8f5ff', `<path d="M0 78Q25 66 50 76T100 72V100H0Z" fill="#7bd95a"/><path d="M0 86Q30 78 60 86T100 84V100H0Z" fill="#4fbf3f"/><circle cx="84" cy="16" r="8" fill="#ffe066"/>`);
    case 'sunset': return `<defs><linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8fb3"/><stop offset=".6" stop-color="#ffc06b"/><stop offset="1" stop-color="#ffe59a"/></linearGradient></defs>${box(`url(#${u}s)`, '<circle cx="50" cy="88" r="20" fill="#fff1b8" opacity=".9"/>')}`;
    case 'stars': return box('#2a2a6e', [[14, 14, 4], [84, 18, 5], [88, 70, 3.5], [12, 72, 3.5], [30, 90, 3], [76, 92, 3]].map(([x, y, s]) => `<path d="M${x} ${y - s}L${x + s * 0.3} ${y - s * 0.3}L${x + s} ${y}L${x + s * 0.3} ${y + s * 0.3}L${x} ${y + s}L${x - s * 0.3} ${y + s * 0.3}L${x - s} ${y}L${x - s * 0.3} ${y - s * 0.3}Z" fill="#fff3a6"/>`).join(''));
    case 'space': return box('#1d1640', `<circle cx="16" cy="20" r="9" fill="#ff8fb3"/><ellipse cx="16" cy="20" rx="14" ry="3.5" fill="none" stroke="#ffc93c" stroke-width="2"/><circle cx="86" cy="80" r="6" fill="#6fd0ff"/><circle cx="80" cy="14" r="1.6" fill="#fff"/><circle cx="12" cy="66" r="1.4" fill="#fff"/><circle cx="58" cy="8" r="1.2" fill="#fff"/><circle cx="92" cy="44" r="1.4" fill="#fff"/>`);
    case 'rainbow': return box('#fff8e1', ['#ff6b6b', '#ffa94d', '#ffd43b', '#8ce99a', '#74c0fc', '#b197fc'].map((c, i) => `<path d="M${2 + i * 5} 100A${48 - i * 5} ${48 - i * 5} 0 0 1 ${98 - i * 5} 100" fill="none" stroke="${c}" stroke-width="5"/>`).join(''));
    default: return '';
  }
}

function avBodyFill(c, u) {
  const it = avItem('c', c) || AV_ITEMS.c[0];
  if (it.v === 'gold') return { defs: `<linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".45" stop-color="#ffcf3c"/><stop offset="1" stop-color="#e09a00"/></linearGradient>`, fill: `url(#${u}g)` };
  if (it.v === 'rainbow') return { defs: `<linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8fb3"/><stop offset=".3" stop-color="#ffd43b"/><stop offset=".6" stop-color="#8ce99a"/><stop offset="1" stop-color="#9aa8ff"/></linearGradient>`, fill: `url(#${u}r)` };
  return { defs: '', fill: it.v };
}

function avEyes(id, dark) {
  const ink = dark ? '#fff' : INK;
  const L = 41.5, Rx = 58.5, Y = 57;
  const dot = (x, r = 3.4) => `<circle cx="${x}" cy="${Y}" r="${r}" fill="${ink}"/><circle cx="${x + 1.1}" cy="${Y - 1.2}" r="${r * 0.32}" fill="${dark ? INK : '#fff'}"/>`;
  const arc = (x, up) => `<path d="M${x - 4} ${Y + (up ? 1.5 : -1)}Q${x} ${Y + (up ? -4 : 3)} ${x + 4} ${Y + (up ? 1.5 : -1)}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  switch (id) {
    case 'happy': return arc(L, true) + arc(Rx, true);
    case 'sleepy': return arc(L, false) + arc(Rx, false);
    case 'sparkle': return [L, Rx].map((x) => `<circle cx="${x}" cy="${Y}" r="4.6" fill="${ink}"/><circle cx="${x + 1.4}" cy="${Y - 1.6}" r="1.7" fill="#fff"/><circle cx="${x - 1.5}" cy="${Y + 1.6}" r=".9" fill="#fff"/>`).join('');
    case 'wink': return dot(L) + `<path d="M${Rx - 4} ${Y - 3}L${Rx + 3} ${Y}L${Rx - 4} ${Y + 3}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'heart': return [L, Rx].map((x) => `<path d="M${x} ${Y + 4}C${x - 6} ${Y - 0.5} ${x - 4} ${Y - 6} ${x} ${Y - 2.6}C${x + 4} ${Y - 6} ${x + 6} ${Y - 0.5} ${x} ${Y + 4}Z" fill="#ff3d6e" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`).join('');
    case 'star': return [L, Rx].map((x) => `<path d="${starPath(x, Y, 5, 2.2)}" fill="${ink}"/>`).join('');
    case 'fire': return [L, Rx].map((x) => `<circle cx="${x}" cy="${Y}" r="4.4" fill="${ink}"/><path d="M${x - 1.6} ${Y + 1.4}Q${x - 2} ${Y - 1.5} ${x} ${Y - 3}Q${x + 0.2} ${Y - 1} ${x + 1.8} ${Y - 0.4}Q${x + 2} ${Y + 1.6} ${x} ${Y + 2}Z" fill="#ff8a3d"/>`).join('') + `<path d="M${L - 5} ${Y - 7}L${L + 4} ${Y - 5}M${Rx + 5} ${Y - 7}L${Rx - 4} ${Y - 5}" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
    default: return dot(L) + dot(Rx);
  }
}

function avHat(id) {
  const s = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`;
  switch (id) {
    case 'sprout': return `<path d="M50 20V10" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M50 12C44 4 36 6 37 11C40 15 46 14 50 12Z" fill="#7bd95a" ${s}/><path d="M50 10C55 2 63 4 62 9C59 13 54 12 50 10Z" fill="#9be86d" ${s}/>`;
    case 'ribbon': return `<path d="M50 15L37 7V23Z" fill="#ff5c8a" ${s}/><path d="M50 15L63 7V23Z" fill="#ff5c8a" ${s}/><circle cx="50" cy="15" r="4" fill="#ff8fb3" ${s}/>`;
    case 'cap': return `<path d="M35 25Q35 7 50 7Q65 7 65 25Z" fill="#3d5afe" ${s}/><path d="M60 24H80Q82 24 80 28H58Z" fill="#2336c9" ${s}/><circle cx="50" cy="7.5" r="2.2" fill="#ffc93c" ${s}/><path d="M45 17H55" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'beanie': return `<path d="M34 26Q34 6 50 6Q66 6 66 26Z" fill="#ff6b6b" ${s}/><rect x="32" y="21" width="36" height="8" rx="3" fill="#fff4e0" ${s}/><circle cx="50" cy="5" r="4.2" fill="#fff4e0" ${s}/><path d="M42 12V20M50 10V20M58 12V20" stroke="#d6265a" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'party': return `<path d="M39 25L52 0L63 25Z" fill="#b6f23a" ${s}/><path d="M44 15L58 13M41 21L61 19" stroke="#ff5c8a" stroke-width="2.6"/><circle cx="52" cy="1.5" r="3" fill="#ffc93c" ${s}/>`;
    case 'phones': return `<path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="M16 50Q16 6 50 6Q84 6 84 50" fill="none" stroke="#b494ff" stroke-width="2.4" stroke-linecap="round"/><rect x="7" y="40" width="12" height="18" rx="5" fill="#ff5c8a" ${s}/><rect x="81" y="40" width="12" height="18" rx="5" fill="#ff5c8a" ${s}/>`;
    case 'wizard': return `<path d="M30 27Q50 19 70 27Q50 33 30 27Z" fill="#5a3fd6" ${s}/><path d="M37 26L56 0L63 25Z" fill="#7b5cff" ${s}/><path d="${starPath(51, 15, 4, 1.8)}" fill="#ffe066"/>`;
    case 'halo': return `<ellipse cx="50" cy="6" rx="15" ry="4.2" fill="none" stroke="${INK}" stroke-width="5.4"/><ellipse cx="50" cy="6" rx="15" ry="4.2" fill="none" stroke="#ffe066" stroke-width="2.6"/>`;
    case 'crown': return `<path d="M35 24L34 7L42 14L50 3L58 14L66 7L65 24Z" fill="#ffc93c" ${s}/><circle cx="50" cy="17" r="2.8" fill="#ff5c8a" ${s}/><circle cx="41" cy="19" r="1.8" fill="#3d5afe"/><circle cx="59" cy="19" r="1.8" fill="#3d5afe"/>`;
    default: return '';
  }
}

/** 소품: [몸 뒤, 몸 앞] */
function avAcc(id, dark) {
  const s = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`;
  switch (id) {
    case 'bow': return ['', `<path d="M50 76L40 70V82Z" fill="#ff5c5c" ${s}/><path d="M50 76L60 70V82Z" fill="#ff5c5c" ${s}/><rect x="47" y="73" width="6" height="6" rx="2" fill="#d6265a" ${s}/>`];
    case 'glasses': return ['', `<circle cx="41.5" cy="57" r="7" fill="#fff" fill-opacity=".25" ${s}/><circle cx="58.5" cy="57" r="7" fill="#fff" fill-opacity=".25" ${s}/><path d="M48.5 56Q50 54.5 51.5 56" fill="none" ${s}/>`];
    case 'scarf': return ['', `<path d="M31 69Q50 77 69 69L70 76Q50 85 30 76Z" fill="#3d5afe" ${s}/><path d="M58 76L62 92L69 90L65 74Z" fill="#3d5afe" ${s}/><path d="M35 72L37 78M43 74L44 80M51 75V81M59 73L58 79" stroke="#9fb0ff" stroke-width="1.6"/>`];
    case 'shades': return ['', `<path d="M33 52H67L66 56Q65 63 58 63Q52 63 51.5 57H48.5Q48 63 42 63Q35 63 34 56Z" fill="${INK}" stroke="${dark ? '#fff' : INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M37 55L41 55" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M55 55L59 55" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`];
    case 'medal': return ['', `<path d="M43 66L50 76L57 66" fill="none" stroke="#3d5afe" stroke-width="3.4"/><circle cx="50" cy="80" r="6.5" fill="#ffc93c" ${s}/><path d="${starPath(50, 80.5, 3.4, 1.5)}" fill="#fff4c7"/>`];
    case 'cape': return [`<path d="M28 50Q50 58 72 50L88 96Q50 88 12 96Z" fill="#e0284f" ${s}/>`, `<circle cx="34" cy="66" r="3.2" fill="#ffc93c" ${s}/><circle cx="66" cy="66" r="3.2" fill="#ffc93c" ${s}/>`];
    case 'wings': return [`<path d="M34 40Q22 8 4 14Q2 30 14 36Q4 40 8 50Q20 54 30 48Z" fill="#fff" ${s}/><path d="M66 40Q78 8 96 14Q98 30 86 36Q96 40 92 50Q80 54 70 48Z" fill="#fff" ${s}/><path d="M10 22Q18 26 26 36M90 22Q82 26 74 36M12 44Q20 44 28 44M88 44Q80 44 72 44" fill="none" stroke="#9aa8ff" stroke-width="1.6" stroke-linecap="round"/>`, ''];
    default: return ['', ''];
  }
}

/**
 * 캐릭터 SVG
 * look: { c, e, h, a, b, lv }   opts: { bg: false 이면 배경 빼기 }
 */
function avatarSvg(look, opts = {}) {
  const L = { ...AV_DEFAULT, lv: 1, ...(look || {}) };
  const u = 'av' + (++avSeq);
  const stage = avStage(Number(L.lv) || 1);
  const body = avBodyFill(L.c, u);
  const dark = L.c === 'night';
  const [accBack, accFront] = avAcc(L.a, dark);
  let s = `<svg class="av-svg" viewBox="0 0 100 100" aria-hidden="true">`;
  if (body.defs) s += `<defs>${body.defs}</defs>`;
  if (opts.bg !== false) s += avBg(L.b, u);
  // 성장 4단계: 슈퍼별 후광
  if (stage >= 3) s += `<g>${[0, 30, 60, 90, 120, 150].map((r) => `<path d="M50 56L46 4H54Z" fill="#ffd84a" opacity=".75" transform="rotate(${r} 50 56)"/><path d="M50 56L46 4H54Z" fill="#ffd84a" opacity=".75" transform="rotate(${r + 180} 50 56)"/>`).join('')}<circle cx="50" cy="56" r="33" fill="#fff6c2" stroke="#ffc93c" stroke-width="2"/></g>`;
  s += accBack;
  // 몸 (둥근 별: 굵은 선을 두 번 그려 모서리를 둥글게)
  s += `<path d="${AV_BODY}" fill="${INK}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>`;
  s += `<path d="${AV_BODY}" fill="${body.fill}" stroke="${body.fill}" stroke-width="7.4" stroke-linejoin="round"/>`;
  s += `<path d="M36 40Q40 33 47 31" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3.2" stroke-linecap="round"/>`;
  // 얼굴
  s += `<ellipse cx="34.5" cy="64" rx="4.6" ry="2.9" fill="#ff6f9c" opacity=".55"/><ellipse cx="65.5" cy="64" rx="4.6" ry="2.9" fill="#ff6f9c" opacity=".55"/>`;
  s += avEyes(L.e, dark);
  s += stage >= 3
    ? `<path d="M44.5 63.5Q50 71 55.5 63.5Z" fill="${dark ? '#fff' : INK}" stroke="${dark ? '#fff' : INK}" stroke-width="1.6" stroke-linejoin="round"/>`
    : `<path d="M45.5 64Q50 68.5 54.5 64" fill="none" stroke="${dark ? '#fff' : INK}" stroke-width="2.6" stroke-linecap="round"/>`;
  // 성장 2단계부터 신발
  if (stage >= 1) s += `<path d="M17 92Q17 85 26 85Q34 85 34 92Q34 96 26 96Q17 96 17 92Z" fill="#ff5c8a" stroke="${INK}" stroke-width="2.4"/><path d="M66 92Q66 85 74 85Q83 85 83 92Q83 96 74 96Q66 96 66 92Z" fill="#ff5c8a" stroke="${INK}" stroke-width="2.4"/><path d="M21 88.5H28M70 88.5H77" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
  s += accFront;
  // 성장 1단계: 알껍데기
  if (stage === 0) s += `<path d="M15 76L23 69L30 76L38 69L46 76L54 69L62 76L70 69L77 76L85 69L83 88Q50 104 17 88Z" fill="#fffdf4" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M28 86Q30 90 35 91" fill="none" stroke="#e7dcc0" stroke-width="2" stroke-linecap="round"/>`;
  s += avHat(L.h);
  // 성장 3단계부터 반짝이
  if (stage >= 2) s += sparkle(13, 22, 6, '#fff') + sparkle(88, 26, 4.5, '#ffe066');
  return s + '</svg>';
}

/** 캐릭터 + (선택) 레벨 배지 */
function avatarHtml(look, { size = 56, lvBadge = false, cls = '' } = {}) {
  const L = look || avGuest('');
  return `<span class="av ${cls}" style="--av:${size}px">${avatarSvg(L)}${lvBadge && !L.guest ? `<b class="av-lv">Lv.${Number(L.lv) || 1}</b>` : ''}</span>`;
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
        ${avatarHtml(x.look, { size: 84 })}
        <b class="avh-id">${esc(x.pid)}</b>
        <small class="avh-name">${esc(x.name)}</small>
        <span class="avc-lv">Lv.${x.L.lv} ${avStageName(x.L.lv)}</span>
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
