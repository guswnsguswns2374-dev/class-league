/* 학생 화면 (Firebase 버전) */
import * as F from './fb.js';

const store = F.TEST ? sessionStorage : localStorage;
let uid = null;
let me = null;                 // { playerId, name, code }
let R = null;                  // DB 원본 데이터 { meta, players, presence, stats, matches }
let room = null;               // 화면용으로 가공한 방 상태
let unsubs = [];
const matchSubs = new Map();   // matchId -> unsubscribe (종목별 진행 기록: moves, typing, flips, quiz)
const dataCache = {};          // matchId -> 진행 기록
const subLoaded = new Set();   // 첫 데이터가 도착한 경기
let spectatingId = null;
let lastRoundKey = '';
let presenceUnsub = null;
let tg = null;                 // 진행 중인 내 타자 게임 { id, game }
let ge = null;                 // 짝맞추기·초성퀴즈·틀린그림찾기 화면 { key, inst }
/* 효과음: 같은 일에 한 번만 */
const sounded = new Set();
const soundOnce = (k, n) => { if (!sounded.has(k)) { sounded.add(k); sfx(n); } };
const omokSeen = {};
/** 시작 전 3·2·1 삑삑, 시작하면 출발 소리 */
function scheduleCountdown(m) {
  if (sounded.has('cd-' + m.id)) return;
  sounded.add('cd-' + m.id);
  const wait = m.startAt - serverNow();
  if (wait <= 0) return;
  [3000, 2000, 1000].forEach((b) => { if (wait > b) setTimeout(() => sfx('tick'), wait - b); });
  setTimeout(() => sfx('go'), wait);
}

const board = new Board($('board'), {
  interactive: true,
  onMove: (idx) => playMove(idx),
  onPending: () => $('touchHint').classList.remove('hidden'),
});

const isLive = (state) => state === 'playing' || state === 'final';
const MSG_KICKED = '선생님이 방에서 내보냈어요. 실수라면 선생님께 말씀드리면 다시 들어올 수 있게 해 주실 수 있어요.';
const MSG_MOVED = '다른 기기(새 접속)에서 이어서 하고 있어요. 이 화면은 닫아도 돼요.';

/* ---------- 시작 ---------- */
async function init() {
  if (!F.isConfigured()) return F.showConfigError();
  // 서버(Firebase)에는 참가 코드를 알고 나서 연결해요 (코드 첫 자리로 서버가 정해져요)
  F.setSessionOnly(F.TEST);
  const params = new URLSearchParams(location.search);
  if (params.get('code')) { $('inCode').value = params.get('code'); checkJoinHall(); }
  const saved = store.getItem('omok.room');
  // 주소에 다른 방 코드가 있으면 예전 방으로 자동 입장하지 않아요
  if (saved && params.get('code') && params.get('code') !== saved) store.removeItem('omok.room');
  else if (saved) {
    try {
      uid = await F.use(F.serverOfCode(saved));
    } catch (e) {
      $('vLoading').textContent = '접속 실패: ' + F.friendlyError(e);
      return;
    }
    try {
      const snap = await F.get(F.r(`rooms/${saved}/players/${uid}`));
      if (snap.exists()) return enterRoom(saved, snap.val().name);
    } catch (e) { /* 방이 사라졌으면 무시 */ }
    store.removeItem('omok.room');
  }
  render();
}

// 연결 상태 띠: 끊기면 '다시 연결하는 중', 다시 붙으면 '다시 연결됐어요'
connBar(F, { role: 'student', active: () => !!me });

/* ---------- 입장 ---------- */
$('btnJoin').onclick = () => joinRoom($('inCode').value.trim(), $('inName').value);
async function joinRoom(code, rawName) {
  const name = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!code || !name) { $('joinErr').textContent = '참가 코드와 이름을 모두 입력해 주세요.'; return; }
  if (!/^\d{4}$/.test(code)) { $('joinErr').textContent = '참가 코드는 숫자 4자리예요.'; return; }
  $('btnJoin').disabled = true;
  try {
    const sv = F.serverOfCode(code);
    uid = await F.use(sv);
    const meta = (await F.get(F.r(`rooms/${code}/meta`))).val();
    if (!meta) throw new Error('참가 코드를 찾을 수 없어요. 다시 확인해 주세요.');
    if (meta.state === 'finished') throw new Error('이미 끝난 리그예요.');
    const kicked = (await F.get(F.r(`rooms/${code}/kicked/${uid}`))).val();
    if (kicked) throw new Error(kicked === 'moved' ? MSG_MOVED : '선생님이 내보낸 상태예요. 선생님께 [학생 관리 → 다시 들어올 수 있게]를 눌러 달라고 말씀드려요.');
    const players = (await F.get(F.r(`rooms/${code}/players`))).val() || {};
    // 🐣 캐릭터 아이디를 쓴 경우: 비밀번호 확인 (처음 쓰는 아이디면 한 번 더 눌러서 만들기)
    const av = await joinAvatar(meta, players, name);
    // 이 브라우저(같은 접속)가 이미 이 방에 들어와 있으면: 같은 이름은 그대로 이어서, 다른 이름은 막아요
    // (덮어쓰면 고른 반·기록이 지워지고, 다른 탭의 학생과 한 사람으로 섞여요)
    const mine = players[uid];
    if (mine && mine.name === name) {
      if (av) await F.update(F.r(`rooms/${code}/players/${uid}`), { pid: av.pid, av: avLook(av.prof) });
      $('joinErr').textContent = ''; F.keepOnly([sv]); return enterRoom(code, name);
    }
    if (mine && !F.TEST) throw new Error(`이 기기(브라우저)는 이미 '${mine.name}'(으)로 들어와 있어요. 한 기기에서는 한 학생만 들어갈 수 있어요. (혼자서 여러 학생을 시험해 보려면 주소 끝에 ?test 를 붙여 새 탭을 여세요)`);
    const same = Object.entries(players).find(([id, p]) => id !== uid && p.name === name && !p.rejoinOf);
    if (Object.entries(players).some(([id, p]) => id !== uid && p.name === name && p.rejoinOf)) throw new Error('같은 이름으로 이미 다시 들어온 친구가 있어요. 선생님께 말씀드리세요.');
    // 같은 이름이 이미 있으면 '다시 들어온 학생'으로 입장 → 선생님이 [예전 기록 이어 주기] 또는 [다른 학생이에요]를 골라요.
    // (와이파이가 갑자기 끊기면 서버가 '끊김'을 알아채는 데 1분쯤 걸려서, 접속 중으로 보여도 막지 않아요)
    if (Object.keys(players).length >= 60) throw new Error('인원이 가득 찼어요.');
    const data = { name, joinedAt: F.serverTimestamp() };
    if (same) data.rejoinOf = same[0];
    if (av) { data.pid = av.pid; data.av = avLook(av.prof); }
    await F.set(F.r(`rooms/${code}/players/${uid}`), data);
    $('joinErr').textContent = '';
    F.keepOnly([sv]);      // 예전 방이 다른 서버였으면 그 연결은 끊어요
    enterRoom(code, name);
  } catch (e) {
    $('joinErr').textContent = e.code ? F.friendlyError(e) : e.message;
  } finally {
    $('btnJoin').disabled = false;
  }
}
/** 선생님이 새 방을 만들면 같은 이름으로 새 방에 자동 입장 */
let movingTo = null;
function followNextRoom(next) {
  if (!me || movingTo || !/^\d{4}$/.test(String(next)) || next === me.code) return;
  movingTo = next;
  const name = me.name;
  toast(`선생님이 새 방(${next})을 열었어요. 새 방으로 이동해요!`, 3000);
  setTimeout(async () => {
    if (!me) { movingTo = null; return; }
    leaveRoom('');
    $('inCode').value = next;
    $('inName').value = name;
    await joinRoom(next, name);
    movingTo = null;
  }, 1800);
}
/** 끝난 리그 화면 등에서 나가서 다른 방 코드를 입력 */
function exitToJoin() {
  const name = me ? me.name : '';
  leaveRoom('');
  $('inCode').value = '';
  $('inName').value = name;
  $('inCode').focus();
}
$('inName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

/* ---------- 🏛 명예의 전당 ---------- */
let hallUnsub = null, hallData = null, hallGame = 'all', hallOpenId = null, joinHallId = null;
/* 입장 전: 참가 코드 4자리를 쓰면 그 반의 명예의 전당 버튼이 나와요 */
let codeCheckSeq = 0;
async function checkJoinHall() {
  const c = $('inCode').value.trim();
  const seq = ++codeCheckSeq;
  joinHallId = null;
  $('btnHallJoin').classList.add('hidden');
  $('avJoin').classList.add('hidden');
  if (!/^\d{4}$/.test(c) || me) return;
  try {
    uid = await F.use(F.serverOfCode(c));
    if (seq !== codeCheckSeq) return;
    const hid = (await F.get(F.r(`rooms/${c}/meta/hallId`))).val();
    if (seq !== codeCheckSeq || !hid) return;
    joinHallId = hid;
    $('btnHallJoin').classList.remove('hidden');
    showAvJoin(hid);
  } catch (e) { /* 무시 */ }
}
$('inCode').addEventListener('input', checkJoinHall);
$('btnHallJoin').onclick = () => { if (joinHallId) openHall(joinHallId, 'all'); };
$('btnHallLobby').onclick = () => { if (R && R.meta && R.meta.hallId) openHall(R.meta.hallId, room ? room.settings.game : 'all'); };

/* 🏫 학급 순위 보기 */
let hallView = 'person', classData = null, classUnsub = null, classFilter = null;
let avHallUnsub = null, avHallData = null;
function setHallView(v) {
  hallView = v;
  if (v === 'avatar' && !avHallUnsub && F.uidOf(0) && hallOpenId) {
    avHallData = null;
    avHallUnsub = F.onValue(F.r(`avatars/${hallOpenId}`), (s) => { avHallData = s.val() || {}; renderHallModal(); }, () => { avHallData = {}; renderHallModal(); });
  }
  if (v === 'class' && !classUnsub && F.uidOf(0)) {
    classData = null;
    classUnsub = F.onValue(F.r('classHall'), (s) => { classData = s.val() || {}; renderHallModal(); }, () => { classData = {}; renderHallModal(); });
  }
  renderHallModal();
}
async function openHall(hid, game) {
  hallOpenId = hid; hallGame = game || 'all'; hallData = null;
  $('hallModal').classList.remove('hidden');
  const s = room && room.settings;
  hallView = s && isTeamMode(s) ? 'class' : 'person';
  const myT = s && isTeamMode(s) && myTeam();
  const myC = myT ? teamInfoOf(myT, s) : null;
  classFilter = { school: (myC ? myC.sc : s && s.school) || 'all', grade: (myC ? myC.g : s && Number(s.grade)) || 0 };
  renderHallModal();
  if (hallUnsub) { hallUnsub(); hallUnsub = null; }
  // 명예의 전당은 서버 1에 있어요
  try { await F.ready(0); F.setServerOnline(0, true); } catch (e) { /* 아래에서 오류 표시 */ }
  if (hallOpenId !== hid || $('hallModal').classList.contains('hidden')) return;
  setHallView(hallView);
  hallUnsub = F.onValue(F.r(`halls/${hid}`), (snap) => { hallData = snap.val() || { info: {}, leagues: {} }; renderHallModal(); },
    () => { $('hallBody').innerHTML = '<p class="muted center">명예의 전당을 불러오지 못했어요.</p>'; });
}
function closeHall() {
  $('hallModal').classList.add('hidden');
  if (hallUnsub) { hallUnsub(); hallUnsub = null; }
  if (classUnsub) { classUnsub(); classUnsub = null; }
  if (avHallUnsub) { avHallUnsub(); avHallUnsub = null; }
  if (me) F.keepOnly([F.serverOfCode(me.code)]);   // 서버 1 연결은 다시 끊어요 (방이 다른 서버일 때)
}
function renderHallModal() {
  if ($('hallModal').classList.contains('hidden')) return;
  if (hallView === 'avatar') {
    renderAvatarHall($('hallBody'), avHallData, { meId: AVS.pid, onView: setHallView });
    $('hallAdmin').innerHTML = '';
    return;
  }
  if (hallView === 'class') {
    const s = room && room.settings, t = myTeam();
    const f = { ...classFilter };
    if (classData && f.school !== 'all' && !Object.values(classData).some((L) => L && L.school && classSchoolsOf(L).includes(f.school))) f.school = 'all';
    renderClassHall($('hallBody'), classData, {
      filter: f, myKeys: s && t ? [classKeyOf(s, t)] : [],
      onFilter: (nf) => { classFilter = nf; renderHallModal(); }, onView: setHallView,
    });
    return;
  }
  const meName = me ? me.name : ($('inName').value.trim() || null);
  renderHall($('hallBody'), hallData, { game: hallGame, meName, onTab: (g) => { hallGame = g; renderHallModal(); }, onView: setHallView });
}
$('btnCloseHall').onclick = closeHall;
$('hallModal').onclick = (e) => { if (e.target.id === 'hallModal') closeHall(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeHall(); });
$('inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('inName').focus(); });

function enterRoom(code, name) {
  me = { playerId: uid, name, code };
  keepAwake(true);     // 방에 있는 동안 화면이 꺼지지 않게 (꺼지면 연결이 끊겨요)
  store.setItem('omok.room', code);
  R = { meta: null, players: {}, presence: {}, stats: {}, matches: {}, resign: {}, coins: {}, loaded: 0 };
  const base = `rooms/${code}`;
  const sub = (path, key) => unsubs.push(F.onValue(F.r(`${base}/${path}`), (s) => {
    R[key] = s.val() || (key === 'meta' || key === 'dturn' || key === 'bround' ? null : {});
    if (key === 'meta') R.metaLoaded = true;
    onData();
  }));
  sub('meta', 'meta');
  sub('players', 'players');
  sub('presence', 'presence');
  sub('stats', 'stats');
  sub('matches', 'matches');
  sub('resign', 'resign');
  sub('coins', 'coins');
  R.dturn = null; R.dfeed = {};
  sub('draw/turn', 'dturn');
  sub('draw/feed', 'dfeed');
  R.bround = null;
  sub('bell/round', 'bround');
  unsubs.push(F.onValue(F.r(`${base}/kicked/${uid}`), (s) => {
    if (R) R.kickedVal = s.val();
    if (s.val()) leaveRoom(s.val() === 'moved' ? MSG_MOVED : MSG_KICKED);
  }));

  // 접속 상태 표시 (창을 닫거나 인터넷이 끊기면 자동으로 지워짐)
  const presRef = F.r(`${base}/presence/${uid}`);
  presenceUnsub = F.onValue(F.r('.info/connected'), async (s) => {
    if (s.val() !== true || !me) return;
    await F.onDisconnect(presRef).remove();
    F.set(presRef, true).catch(() => {});
  });
}

function leaveRoom(message) {
  if (!me) { if (message) $('joinErr').textContent = message; return; }
  unsubs.forEach((u) => u()); unsubs = [];
  for (const u of matchSubs.values()) u();
  matchSubs.clear();
  subLoaded.clear();
  stopTyping();
  stopEngine();
  stopDrawStudent();
  stopBellStudent();
  if (presenceUnsub) { presenceUnsub(); presenceUnsub = null; }
  if (me) {
    const presRef = F.r(`rooms/${me.code}/presence/${uid}`);
    F.onDisconnect(presRef).cancel().catch(() => {});
    F.remove(presRef).catch(() => {});
  }
  store.removeItem('omok.room');
  closeHall();
  keepAwake(false);
  me = null; R = null; room = null; spectatingId = null; lastRoundKey = '';
  AVS.pid = null; AVS.prof = null; avSig = '';
  if (AVS.open) closeAvModal();
  hideVs(false);
  render();
  $('joinErr').textContent = message || '';
}

$('btnLeave').onclick = async () => {
  if (!confirm('대기실에서 나갈까요?')) return;
  const code = me.code;
  me.leaving = true;
  try { await F.remove(F.r(`rooms/${code}/players/${uid}`)); } catch (e) { /* 무시 */ }
  leaveRoom('');
};

/* 기권: 브라우저 확인창(confirm)은 일부 앱 안 브라우저에서 막히므로, 버튼을 두 번 눌러 확인 */
let resignArmedAt = 0;
let resignTimer = null;
function resetResignBtn() {
  resignArmedAt = 0;
  clearTimeout(resignTimer);
  $('btnResign').textContent = '기권';
  $('btnResign').classList.remove('armed');
}
$('btnResign').onclick = async () => {
  const m = viewMatch();
  if (!m || spectatingId || m.status !== 'playing') return;
  if (Date.now() - resignArmedAt > 4000) {
    resignArmedAt = Date.now();
    $('btnResign').textContent = '정말 기권할까요? 한 번 더 누르면 기권 (패배)';
    $('btnResign').classList.add('armed');
    clearTimeout(resignTimer);
    resignTimer = setTimeout(resetResignBtn, 4000);
    return;
  }
  resetResignBtn();
  $('btnResign').disabled = true;
  try {
    await F.set(F.r(`rooms/${me.code}/resign/${m.id}`), uid);
    toast('기권했어요.');
  } catch (e) {
    toast('기권하지 못했어요: ' + F.friendlyError(e), 4000);
  } finally {
    $('btnResign').disabled = false;
  }
};

const stopWatching = () => { spectatingId = null; syncMatchSubs(); render(); };
$('btnBackList').onclick = stopWatching;
$('tgBack').onclick = stopWatching;
$('gcBack').onclick = stopWatching;

async function playMove(idx) {
  const m = viewMatch();
  if (!m || m.game !== 'omok' || spectatingId || m.status !== 'playing' || m.pendingWin) return;
  if (myColor(m) !== m.turn) return toast('상대 차례예요.');
  if (Number(m.board[idx])) return;
  try {
    await F.set(F.r(`rooms/${me.code}/moves/${m.id}/${pad3(m.moveCount)}`), { i: idx, t: F.serverTimestamp() });
  } catch (e) {
    toast('지금은 둘 수 없어요.');
  }
}

/* ---------- 타자 대결 ---------- */
$('tgEnter').onclick = () => {
  if (tg) tg.game.submit($('tgInput').value);
  $('tgInput').focus();
};
$('tgField').onclick = () => $('tgInput').focus();

function stopTyping() {
  if (tg) { tg.game.destroy(); tg = null; }
}

/** 내 타자 경기 화면(떨어지는 단어)을 준비/정리 */
function syncTyping(m) {
  const mine = m && !spectatingId && m.game === 'typing' && (m.black.id === me.playerId || m.white.id === me.playerId);
  if (!mine) { stopTyping(); return; }
  if (tg && tg.id !== m.id) stopTyping();
  if (!tg && m.status === 'playing' && subLoaded.has(m.id)) {
    const game = new TypingGame({
      field: $('tgField'), input: $('tgInput'), countdown: $('tgCountdown'),
      seed: m.seed, startAt: m.startAt, duration: m.endAt - m.startAt, level: m.level,
      initial: (dataCache[m.id] || {})[me.playerId],
      onReport: (st) => {
        F.set(F.r(`rooms/${me.code}/typing/${m.id}/${uid}`), st).catch(() => {});
      },
      onFinish: () => renderGame(),
    });
    tg = { id: m.id, game };
    if (!game.finished) setTimeout(() => $('tgInput').focus(), 50);
    const wait = m.startAt - serverNow();
    if (wait > 0) setTimeout(() => renderGame(), wait + 60);   // "곧 시작" → "시작!" 안내 바꾸기
  }
  if (tg) {
    const opp = m.black.id === me.playerId ? m.b : m.a;
    tg.game.setOppAttacks(opp.attacks);
    if (m.status !== 'playing' && !tg.game.finished) tg.game.finish();
  }
}

/* ---------- 짝맞추기 · 초성퀴즈 · 틀린그림찾기 ---------- */
function stopEngine() {
  if (ge) { ge.inst.destroy(); ge = null; }
}
function syncEngine(m) {
  if (!m || !['memory', 'chosung', 'flag', 'order', 'ten'].includes(m.game)) { stopEngine(); return; }
  const mine = !spectatingId && (m.black.id === me.playerId || m.white.id === me.playerId);
  const key = `${m.id}|${mine ? 'play' : 'watch'}`;
  if (ge && ge.key !== key) stopEngine();
  if (!ge) {
    const el = $('gcBody');
    let inst;
    if (m.game === 'memory') inst = new MemoryBoard(el, { onFlip: (c, n) => sendFlip(m.id, c, n), onWake: () => renderGame() });
    else if (m.game === 'order' || m.game === 'ten') {
      const onReport = (st, done) => F.set(F.r(`rooms/${me.code}/typing/${m.id}/${uid}`), done ? { ...st, done: F.serverTimestamp() } : st).catch(() => {});
      inst = m.game === 'ten' ? new TenPlay(el, { onReport }) : new OrderPlay(el, { onReport, stamp: () => F.serverTimestamp() });
    }
    else inst = new QuizPlay(el, { onAnswer: (w, it) => sendAnswer(m.id, w, it) });
    ge = { key, inst, id: m.id };
    const wait = m.startAt - serverNow();
    if (wait > 0) setTimeout(() => renderGame(), wait + 60);   // "곧 시작" 안내 바꾸기
  }
  ge.inst.update(m, mine ? me.playerId : null);
  // 넘버러쉬: 판 사이 쉬는 시간이 끝나면 위쪽 안내도 바꿔요
  if (m.game === 'order' && m.curStart > serverNow() && ge.nextAt !== m.curStart) {
    ge.nextAt = m.curStart;
    setTimeout(() => { if (room && isLive(room.state)) renderGame(); }, m.curStart - serverNow() + 60);
  }
}
async function sendFlip(mid, c, n) {
  try {
    await F.set(F.r(`rooms/${me.code}/flips/${mid}/${pad3(n)}`), { c, t: F.serverTimestamp(), by: uid });
  } catch (e) { toast('지금은 뒤집을 수 없어요.'); }
}
async function sendAnswer(mid, w, it) {
  try {
    await F.set(F.r(`rooms/${me.code}/quiz/${mid}/${it.key}`), { by: uid, t: F.serverTimestamp(), w });
    toast('⭕ 정답!', 1200);
    return true;
  } catch (e) { return false; }
}
/* 찾았을 때만 저장 (헛손질 수는 다음에 찾을 때 같이). t = 마지막으로 찾은 서버 시각 */

/* ---------- 새 버전이면 새로고침 ----------
   선생님 화면이 더 새 버전이면(학생 창을 오래 열어 둔 경우 등) 옛 화면은 반 이름 등을 다르게 처리할 수 있어요.
   주소에 _r 을 붙여 캐시를 피해서 한 번만 새로고침해요 (같은 버전으로 두 번 넘게는 안 해요) */
function reloadForNewVersion(v) {
  const key = 'byeol.reloadFor';
  let n = 0;
  try { const o = JSON.parse(sessionStorage.getItem(key) || '{}'); n = o.v === v ? o.n || 0 : 0; } catch (e) { /* 무시 */ }
  if (n >= 2) {
    if (!reloadForNewVersion.warned) { reloadForNewVersion.warned = true; toast('새 버전이 나왔어요. 화면을 새로고침(⟳)해 주세요.', 8000); }
    return false;
  }
  try { sessionStorage.setItem(key, JSON.stringify({ v, n: n + 1 })); } catch (e) { /* 무시 */ }
  const u = new URL(location.href);
  u.searchParams.set('_r', String(Date.now()).slice(-6));
  location.replace(u.toString());
  return true;
}

/* ---------- 데이터 처리 ---------- */
function onData() {
  if (!me || !R) return;
  if (R.metaLoaded && !R.meta) return leaveRoom('리그가 삭제됐어요.');
  if (!R.meta) return;
  if (me.leaving) return;
  if (Number(R.meta.appVer) > APP_VER && reloadForNewVersion(Number(R.meta.appVer))) return;
  if (R.meta.nextCode) followNextRoom(String(R.meta.nextCode));
  if (!R.players[uid] && R.metaLoaded && R.loadedPlayersOnce) {
    // 내보내졌는지, 다른 기기로 옮겨졌는지 확인 후 안내
    // (내보내기/기기 이동 표시가 곧 도착하므로 잠깐 기다렸다가 알맞은 안내)
    const c = me.code;
    me.leaving = true;
    setTimeout(() => { if (me && me.code === c) leaveRoom(R && R.kickedVal === 'moved' ? MSG_MOVED : MSG_KICKED); }, 1500);
    return;
  }
  if (R.players[uid]) {
    R.loadedPlayersOnce = true;
    me.name = R.players[uid].name;      // 선생님이 이름을 바꾸거나 기록을 이어 주면 새 이름으로
  }
  room = buildRoom();
  const key = `${room.round}|${Object.keys(R.matches || {}).sort().join(',')}`;
  if (key !== lastRoundKey) {
    lastRoundKey = key;
    spectatingId = null;
    $('touchHint').classList.add('hidden');
  }
  // 결승전·4강전: 경기에 나가지 않는 학생은 자동으로 관전 (4강은 두 경기 중 골라 볼 수 있어요)
  if (room.state === 'final' && !myMatchSummary() && room.matches.length && !(spectatingId && R.matches[spectatingId])) {
    spectatingId = (room.matches.find((x) => x.status === 'playing') || room.matches[0]).id;
  }
  syncMatchSubs();
  syncDrawStudent();
  avOnData();
  render();
  maybeShowVs();
}

function buildRoom() {
  const meta = R.meta;
  const matches = Object.entries(R.matches || {})
    .map(([id, m]) => ({
      id, no: m.no, blackId: m.black, whiteId: m.white, game: m.game || 'omok', isFinal: !!m.isFinal, stage: m.stage || null,
      star: !!m.star, gold: !!m.gold,
      blackName: R.players[m.black] ? R.players[m.black].name : m.blackName,
      whiteName: R.players[m.white] ? R.players[m.white].name : m.whiteName,
      status: m.status, winner: m.winner || null, reason: m.reason || '', duration: m.duration ?? null,
    }))
    .sort((a, b) => a.no - b.no);
  return {
    code: me.code,
    state: meta.state,
    round: meta.round || 0,
    settings: sanitizeSettings(meta.settings),
    hostOnline: meta.hostOnline !== false,
    players: Object.entries(R.players || {}).map(([id, p]) => ({ id, name: p.name, connected: !!R.presence[id] }))
      .sort((a, b) => (a.name > b.name ? 1 : -1)),
    matches,
    byeId: meta.byeId || null,
    standings: computeStandings(R.players, R.stats, R.presence, meta.prevRanks, sanitizeSettings(meta.settings)),
    teamStandings: isTeamMode(meta.settings) ? computeTeamStandings(R.players, R.stats, sanitizeSettings(meta.settings), meta) : null,
    restIds: meta.restIds ? Object.keys(meta.restIds) : [],
    autoNextAt: meta.state === 'roundEnd' ? meta.autoNextAt || null : null,
    roundEndsAt: isLive(meta.state) ? meta.roundEndsAt || null : null,
    final: meta.final || null,
    bracket: meta.bracket || null,
    oly: meta.oly || null,
  };
}

/** 내 경기 + 관전 중인 경기의 수/점수만 구독 */
function syncMatchSubs() {
  const want = new Set();
  const mm = myMatchSummary();
  if (mm) want.add(mm.id);
  if (spectatingId) want.add(spectatingId);
  for (const [id, u] of matchSubs) {
    if (!want.has(id)) { u(); matchSubs.delete(id); delete dataCache[id]; subLoaded.delete(id); }
  }
  for (const id of want) {
    if (matchSubs.has(id) || !R.matches[id]) continue;
    const game = R.matches[id].game || 'omok';
    matchSubs.set(id, F.onValue(F.r(`rooms/${me.code}/${GAME_PATH[game]}/${id}`), (s) => {
      const prev = dataCache[id];
      dataCache[id] = s.val() || {};
      if (game === 'omok' && mm && id === mm.id && prev && navigator.vibrate) {
        const v = viewMatch();
        if (v && v.status === 'playing' && myColor(v) === v.turn) navigator.vibrate(60);
      }
      subLoaded.add(id);
      if (room && isLive(room.state)) renderGame();
    }));
  }
}

/* ---------- 도우미 ---------- */
function myMatchSummary() {
  if (!room || !me) return null;
  return room.matches.find((m) => m.blackId === me.playerId || m.whiteId === me.playerId) || null;
}
function matchView(id) {
  const m = R && R.matches && R.matches[id];
  if (!m) return null;
  return buildGameView(id, m, dataCache[id], R.players, R.presence, room.settings);
}
function myColor(m) { return m.black.id === me.playerId ? 1 : m.white.id === me.playerId ? 2 : 0; }
function viewMatch() {
  if (spectatingId) return matchView(spectatingId);
  const mm = myMatchSummary();
  return mm ? matchView(mm.id) : null;
}
function myStanding() { return room && me ? room.standings.find((s) => s.id === me.playerId) : null; }

function show(id) {
  for (const v of ['vLoading', 'vJoin', 'vLobby', 'vGame', 'vDraw', 'vBell', 'vStand']) $(v).classList.toggle('hidden', v !== id);
}

/* ---------- 화면 그리기 ---------- */
function render() {
  if (!me) {
    show('vJoin');
    $('topInfo').innerHTML = '';
    $('hostNotice').classList.add('hidden');
    setGameTag(null);
    return;
  }
  if (!room) { show('vLoading'); return; }
  maybeGameSpin(R.meta.spin);
  setGameTag(room.settings.game);
  const st = myStanding();
  $('topInfo').innerHTML = `<span class="who">${esc(me.name)}</span>`
    + (room.round && !isParty(room.settings.game) ? `<span class="pill">${room.state === 'final' ? (room.bracket ? '🏅 4강 토너먼트' : '🏆 결승전') : `${room.round}/${room.settings.rounds} 라운드`}</span>` : '')
    + (st && room.round ? `<span class="pill gold">${st.rank}위 · ${scoreText(st)}</span>` : '')
    + (R.meta.hallId ? '<button id="btnHallTop" class="btn ghost small" title="명예의 전당">🏛</button>' : '');
  if ($('btnHallTop')) $('btnHallTop').onclick = () => openHall(R.meta.hallId, room.settings.game);
  $('btnHallLobby').classList.toggle('hidden', !R.meta.hallId);
  $('hostNotice').classList.toggle('hidden', !((isLive(room.state) || room.state === 'draw' || room.state === 'bell') && !room.hostOnline));
  const rejoining = R.players[uid] && R.players[uid].rejoinOf;
  $('rejoinNotice').classList.toggle('hidden', !rejoining);

  renderAvCards();
  if (room.state === 'lobby') { stopTyping(); stopEngine(); return renderLobby(); }
  if (room.state === 'draw') { stopTyping(); stopEngine(); return renderDraw(); }
  if (room.state === 'bell') { stopTyping(); stopEngine(); return renderBell(); }
  if (isLive(room.state)) return renderGame();
  stopTyping();
  stopEngine();
  return renderStand();
}

/* ---------- 반 대항: 우리 반 고르기 ---------- */
function myTeam() { return room && me ? teamOfPlayer(R.players[me.playerId], room.settings) : null; }
/** 반 고르기가 필요한지 (리그 시작 전에는 바꿀 수도 있음) */
function teamPickHtml() {
  if (!room || !isTeamMode(room.settings) || !R.players[me.playerId]) return '';
  const cur = myTeam();
  if (cur && room.round > 0) return '';
  return `<div class="tp-title">${cur ? `우리 반: <b>${esc(cur)}</b> <small>(시작 전에는 바꿀 수 있어요)</small>` : '<b>우리 반을 골라 주세요!</b> <small>반 대항전이에요</small>'}</div>
    <div class="tp-btns">${room.settings.teams.map((t, i) => `<button class="tp-btn ${t === cur ? 'on' : ''}" data-team="${esc(t)}" style="--tc:${TEAM_COLORS[i % TEAM_COLORS.length]}">${esc(t)}</button>`).join('')}</div>`;
}
function bindTeamPick(el) {
  el.querySelectorAll('.tp-btn').forEach((b) => {
    b.onclick = async () => {
      if (b.classList.contains('on')) return;
      sfx('click');
      try { await F.update(F.r(`rooms/${me.code}/players/${me.playerId}`), { team: b.dataset.team }); } catch (e) { toast(F.friendlyError(e)); }
    };
  });
}
function renderTeamBoard(el, opts) {
  el.classList.toggle('hidden', !room.teamStandings);
  if (room.teamStandings) el.innerHTML = teamBoardHtml(room.teamStandings, { myTeam: myTeam(), ...opts });
}

function setGameTag(game) {
  $('gameTag').innerHTML = game ? `${gIco(game)} ${esc(GAMES[game])}` : '게임 리그';
}

function renderLobby() {
  show('vLobby');
  soundOnce('lobby-' + room.code, 'join');
  const g = room.settings.game;
  $('lobbyHello').textContent = `${me.name}님, 입장 완료!`;
  const ob = olyBannerHtml(room.settings, room.oly);
  if ($('olyLobby').dataset.html !== ob) { $('olyLobby').dataset.html = ob; $('olyLobby').innerHTML = ob; }
  $('olyLobby').classList.toggle('hidden', !ob);
  $('lobbyGame').innerHTML = `<span class="game-ico gi-${g}">${GAME_SVG[g]}</span><span class="gc-txt"><small>오늘의 종목</small><b>${GAMES[g]}</b><small>${GAME_DESC[g]}</small></span>`
    + (g === 'typing' ? `<div class="lobby-rule">☔ 하늘에서 단어가 떨어져요. 땅에 닿기 전에 <b>똑같이 입력하고 Enter</b>!<br>
        💖 놓치면 하트가 줄어요 · 🔥 5콤보마다 상대에게 ⚡공격 단어!<br>하트가 먼저 다 떨어지면 지고, 시간이 끝나면 점수가 높은 사람이 이겨요.</div>` : '')
    + (g === 'memory' ? `<div class="lobby-rule">🃏 친구와 번갈아 카드 <b>2장</b>을 뒤집어요.<br>
        같은 그림이면 1점 + <b>한 번 더!</b> 다르면 친구 차례예요.<br>카드가 다 맞춰지면 짝을 더 많이 찾은 사람이 이겨요. 친구가 뒤집는 카드도 잘 기억해 두세요 🧠</div>` : '')
    + (g === 'order' ? `<div class="lobby-rule">🔢 섞여 있는 숫자를 <b>1부터 순서대로</b> 빨리 눌러요! (1 → 2 → 3 …)<br>
        틀린 숫자를 누르면 잠깐 멈춰요 ⏸ 서두르기보다 <b>정확하게!</b><br>${room.settings.orderBoards > 1 ? `판마다 먼저 다 찾은 사람이 <b>1승</b>! ${room.settings.orderBoards}판 중 <b>${Math.floor(room.settings.orderBoards / 2) + 1}판을 먼저 이기면</b> 승리 🏆<br>시간이 끝나면 이긴 판 수가 많은 사람이 이겨요.` : '숫자판을 먼저 다 찾으면 승리! 시간이 끝나면 더 많이 찾은 사람이 이겨요.'}</div>` : '')
    + (g === 'ten' ? `<div class="lobby-rule">💧 둥둥 떠 있는 물방울을 손가락·마우스로 <b>끌어서 이어요</b>. 합이 <b>10</b>이 되면 펑! 터져요.<br>
        2개(3+7)든 3개(2+3+5)든 4개든 괜찮아요! 되돌아가면 마지막 물방울이 빠져요.<br>합이 10이 아니면 잠깐 멈춰요 · 물방울을 먼저 다 터뜨리면 승리!</div>` : '')
    + (g === 'chosung' ? `<div class="lobby-rule">ㄱㄴ 초성을 보고 낱말을 맞혀요! (예: <b>ㄱㅇㅇ</b> → 고양이)<br>
        친구보다 <b>먼저</b> 쓰고 Enter 하면 1점! 틀려도 괜찮아요, 계속 써 보세요.<br>시간이 반쯤 지나면 💡첫 글자 힌트가 나와요.</div>` : '')
    + (g === 'draw' ? `<div class="lobby-rule">🎨 한 명이 그리고, 모두가 맞혀요! 내 차례가 되면 <b>제시어가 나에게만</b> 보여요. 글자는 쓰면 안 돼요 ✋<br>
        맞히는 친구는 <b>○○ ○○○</b>처럼 글자 수와 띄어쓰기를 보고 정답을 써서 외쳐요. 빨리 맞힐수록 점수가 커요!<br>
        ${Number(room.settings.drawMiss) ? `🕵️ 탐정은 신중하게! <b>틀린 답을 내면 −${Number(room.settings.drawMiss)}점</b>이에요. 대충 찍지 말고 잘 보고 써요.<br>` : ''}
        그린 친구도 많은 친구가 맞힐수록 점수를 받아요. 알아보기 쉽게 그려 주세요 🖌</div>` : '')
    + (g === 'bell' ? `<div class="lobby-rule">🔔 모두에게 똑같은 카드가 나오고, 몇 초마다 바뀌어요. 라운드마다 <b>미션</b>이 나와요 (예: 같은 색 숫자의 합이 10이면 땡!)<br>
        조건이 맞는 순간 <b>🔔 종</b>을 눌러요! 맞게 누른 친구 중 <b>빨리 누른 순서로 1등 5점 · 2등 4점 · 3등 3점 · 4등 2점 · 5등 1점</b>.<br>
        조건이 안 맞는데 누르면 <b>그 라운드는 더 못 눌러요</b> 😱 마구 누르지 말고 잘 보고 누르세요! (컴퓨터는 스페이스바로도 눌러요)</div>` : '')
    + (g === 'flag' ? `<div class="lobby-rule">🏳️ 국기를 보고 <b>나라 이름</b>을 맞혀요! (예: 🇰🇷 → 대한민국)<br>
        친구보다 <b>먼저</b> 쓰고 Enter 하면 1점! 띄어쓰기는 상관없어요.<br>대륙과 글자 수를 알려 주고, 시간이 반쯤 지나면 💡초성 힌트가 나와요.</div>` : '')
;
  const tp = teamPickHtml();
  $('teamPick').classList.toggle('hidden', !tp);
  $('teamPick').classList.toggle('need', !!tp && !myTeam());
  if ($('teamPick').dataset.html !== tp) { $('teamPick').dataset.html = tp; $('teamPick').innerHTML = tp; bindTeamPick($('teamPick')); }
  const help = `<div class="rh-title">🔁 혹시 튕기면? <small>(창이 닫히거나 인터넷이 끊겼을 때)</small></div>
    <div class="rh-me">내 참가 코드 <b>${esc(room.code)}</b> · 내 이름 <b>${esc(me.name)}</b> <small>꼭 기억해 두세요!</small></div>
    <ol class="rh-steps">
      <li><b>같은 기기</b>라면 이 사이트를 <b>다시 열기만</b> 하면 돼요. 자동으로 다시 들어와지고, 점수와 하던 경기도 그대로예요.</li>
      <li><b>다른 기기</b>로 바꿨다면 참가 코드 <b>${esc(room.code)}</b>와 <b>지금과 똑같은 이름(${esc(me.name)})</b>으로 들어온 뒤, 선생님께 <b>"다시 들어왔어요"</b> 하고 말씀드리세요. 선생님이 이어 주면 그대로 계속해요.</li>
      <li>인터넷만 잠깐 끊긴 거라면 화면을 닫지 말고 조금 기다려 보세요. 다시 연결되면 저절로 이어져요.</li>
    </ol>`;
  if ($('rejoinHelp').dataset.html !== help) { $('rejoinHelp').dataset.html = help; $('rejoinHelp').innerHTML = help; }
  $('lobbyCount').textContent = `${room.players.length}명`;
  const tm = isTeamMode(room.settings);
  $('lobbyPlayers').innerHTML = room.players
    .map((p) => {
      const t = tm ? teamOfPlayer(R.players[p.id], room.settings) : null;
      return `<span class="chip av-chip ${p.id === me.playerId ? 'me' : ''} ${p.connected ? '' : 'off'}">${avatarHtml(playerLook(R.players[p.id]), { size: 30 })}${t ? teamTag(t, room.settings.teams.indexOf(t)) : ''}${esc(p.name)}</span>`;
    }).join('');
}

function playerPlate(m, color) {
  const p = color === 1 ? m.black : m.white;
  const isTurn = m.status === 'playing' && !m.pendingWin && m.turn === color;
  const isMe = p.id === me.playerId;
  const won = m.status === 'done' && m.winner === p.id;
  return `<div class="plate ${isTurn ? 'turn' : ''} ${won ? 'won' : ''}">
    <span class="stone-icon ${color === 1 ? 'b' : 'w'}"></span>
    <span class="pname">${esc(p.name)}${isMe ? ' <small>(나)</small>' : ''}${p.connected ? '' : ' <small class="off">끊김</small>'}</span>
    ${isTurn && m.turnDeadline ? `<span class="timer" data-deadline="${m.turnDeadline}" data-format="sec"></span>` : ''}
    ${won ? '<span class="crown">👑</span>' : ''}
  </div>`;
}

/** 경기가 끝났을 때 내 결과 배너 */
function resultBanner(full) {
  const pts = full.points ? full.points[me.playerId] || 0 : 0;
  const bonusTxt = full.bonus ? ` · ⚡보너스 ${full.bonus}` : '';
  if (full.stage === 'semi') {
    if (full.winner === me.playerId) {
      celebrateOnce('semi-' + full.id + '-' + room.code, 90);
      soundOnce('res-' + full.id, 'win');
      return { html: `🎉 <b>4강 승리! 결승 진출!</b> ${esc(full.reason)} <span class="muted">— 다른 4강 경기가 끝나면 결승전이 열려요</span>`, cls: ' win' };
    }
    soundOnce('res-' + full.id, 'lose');
    return { html: `😢 4강에서 아쉽게 졌어요 (${esc(full.reason.replace(/^상대 /, ''))}) · 결승전을 응원해 주세요!`, cls: ' lose' };
  }
  if (full.isFinal) {
    if (full.winner === me.playerId) {
      celebrateOnce('champ-' + full.id + '-' + room.code, 160);
      soundOnce('res-' + full.id, 'fanfare');
      return { html: `👑 <b>최종 우승!</b> ${esc(full.reason)}`, cls: ' win' };
    }
    soundOnce('res-' + full.id, 'win');
    return { html: `🥈 <b>준우승!</b> 정말 잘했어요 (${esc(full.reason)})`, cls: ' lose' };
  }
  if (full.winner === me.playerId) {
    celebrateOnce('win-' + full.id);
    soundOnce('res-' + full.id, 'win');
    return { html: `🎉 <b>승리!</b> ${esc(full.reason)} · +${pts}점${bonusTxt}`, cls: ' win' };
  }
  soundOnce('res-' + full.id, full.winner ? 'lose' : 'draw');
  if (full.winner) return { html: `😢 아쉽게 졌어요 (${esc(full.reason.replace(/^상대 /, ''))}) · +${pts}점`, cls: ' lose' };
  return { html: `🤝 ${esc(full.reason)} · +${pts}점`, cls: '' };
}

function renderGame() {
  if (!room || !isLive(room.state)) return;
  show('vGame');
  const isFinalState = room.state === 'final';
  const mm = myMatchSummary();
  const isBye = room.byeId === me.playerId;
  const isRest = room.restIds.includes(me.playerId);
  const m = viewMatch();
  const banner = $('gameBanner');
  const roundTimer = room.roundEndsAt && ['omok', 'memory'].includes(room.settings.game)
    ? ` <span class="pill">${isFinalState ? (room.matches[0] && room.matches[0].stage === 'semi' ? '4강' : '결승') : '라운드'} 남은시간 <b data-deadline="${room.roundEndsAt}"></b></span>` : '';
  syncTyping(mm ? matchView(mm.id) : null);
  syncEngine(m);
  if (m && m.game !== 'omok' && m.status === 'playing' && m.startAt) scheduleCountdown(m);

  let bannerHtml = '', bannerCls = 'banner';
  if (spectatingId) {
    if (isFinalState) {
      const f = room.matches.find((x) => x.id === spectatingId) || room.matches[0];
      bannerHtml = `📣 <b>${f && f.stage === 'semi' ? `4강 ${f.no}경기` : '결승전'}</b> 응원 중! ${f ? `${esc(f.blackName)} vs ${esc(f.whiteName)}` : ''}${roundTimer}`;
      bannerCls += ' final';
    } else {
      bannerHtml = `👀 관전 중이에요${roundTimer}`;
      bannerCls += ' watch';
    }
  } else if (mm) {
    const full = matchView(mm.id);
    const rawM = R.matches && R.matches[mm.id];
    const pre = full && full.isFinal ? `${matchLabel(full)} · `
      : `${rawM && rawM.gold ? '⭐ <b>골든 라운드</b> · ' : ''}${rawM && rawM.star ? '🌟 <b>보너스 매치</b>(반 점수 2배) · ' : ''}`;
    const resignedBy = full && full.status === 'playing' && R.resign ? R.resign[full.id] : null;
    if (!full) bannerHtml = '경기 불러오는 중...';
    else if (resignedBy) {
      bannerHtml = resignedBy === me.playerId
        ? '🏳️ 기권했어요. 선생님 화면에서 결과를 정리하는 중이에요...'
        : `🏳️ <b>상대가 기권했어요!</b> 선생님 화면에서 승리 점수(+${room.settings.winPts}점)를 넣는 중이에요...`;
      bannerHtml += room.hostOnline ? '' : ' <small>(선생님 화면이 열리면 바로 반영돼요)</small>';
    } else if (full.status === 'done') {
      const r = resultBanner(full);
      bannerHtml = r.html + (full.isFinal ? '' : ' <span class="muted">— 다른 친구들 경기를 관전해 보세요!</span>');
      bannerCls += r.cls;
    } else if (full.game === 'typing') {
      if (tg && tg.game.finished) bannerHtml = `${pre}⏱ 끝! 판정 중이에요...`;
      else if (serverNow() < full.startAt) { bannerHtml = `${pre}☔ 곧 시작해요! 입력칸을 누르고 준비하세요`; bannerCls += ' myturn'; }
      else { bannerHtml = `${pre}☔ <b>단어 소나기!</b> 땅에 닿기 전에 입력하고 Enter <span class="timer big" data-deadline="${full.endAt}" data-format="sec"></span>`; bannerCls += ' myturn'; }
    } else if (full.game !== 'omok' && serverNow() < full.startAt) {
      bannerHtml = `${pre}${gIco(full.game)} 곧 시작해요! 준비하세요`; bannerCls += ' myturn';
    } else if (full.game === 'memory') {
      if (full.pendingDone) bannerHtml = `${pre}🃏 카드를 다 맞췄어요! 판정 중...`;
      else if (full.turnId === me.playerId) {
        const wait = serverNow() < full.missUntil;
        bannerHtml = `${pre}🟢 <b>내 차례!</b> ${wait ? '잠깐만요...' : '카드 2장을 뒤집어요'} ${full.turnDeadline ? `<span class="timer big" data-deadline="${full.turnDeadline}" data-format="sec"></span>` : ''}${roundTimer}`;
        bannerCls += ' myturn';
      } else bannerHtml = `${pre}⏳ ${esc(full.turnId === full.black.id ? full.black.name : full.white.name)}님 차례 · 뒤집는 카드를 잘 기억해 두세요 🧠${roundTimer}`;
    } else if (full.game === 'order') {
      const me1 = myColor(full) === 1, my = me1 ? full.sa : full.sb, op = me1 ? full.sb : full.sa;
      const sc = full.boards > 1 ? ` · <b>${my} : ${op}</b> (${full.need}선승)` : '';
      if (full.over) bannerHtml = `${pre}🏁 승부가 났어요! 판정 중이에요...${sc}`;
      else if (serverNow() < full.curStart) bannerHtml = `${pre}✨ ${full.cur + 1}판째 곧 시작해요! 준비하세요${sc}`;
      else bannerHtml = `${pre}🔢 <b>1부터 순서대로!</b> ${full.boards > 1 ? `${full.cur + 1}판째` : '틀리면 잠깐 멈춰요'}${sc} <span class="timer big" data-deadline="${full.endAt}" data-format="sec"></span>`;
      bannerCls += ' myturn';
    } else if (full.game === 'ten') {
      const mineSt = myColor(full) === 1 ? full.a : full.b;
      if (mineSt.score >= full.total) bannerHtml = `${pre}🏁 물방울을 다 터뜨렸어요! 판정 중이에요...`;
      else bannerHtml = `${pre}💧 <b>버블텐!</b> 물방울을 끌어서 이어 합 10을 만들어요 <span class="timer big" data-deadline="${full.endAt}" data-format="sec"></span>`;
      bannerCls += ' myturn';
    } else if (full.game === 'chosung' || full.game === 'flag') {
      bannerHtml = `${pre}${full.game === 'flag' ? '🏳️ <b>국기 퀴즈!</b> 나라 이름을' : 'ㄱㄴ <b>초성퀴즈!</b> 낱말을'} 먼저 쓰고 Enter · 맞힌 개수 ${myColor(full) === 1 ? full.sa : full.sb} : ${myColor(full) === 1 ? full.sb : full.sa}`;
      bannerCls += ' myturn';
    } else if (full.pendingWin) {
      bannerHtml = `${pre}🎯 오목 완성! 판정 중...`;
    } else {
      const mine = myColor(full) === full.turn;
      const oppName = myColor(full) === 1 ? full.white.name : full.black.name;
      bannerHtml = pre + (mine
        ? `🟢 <b>내 차례예요!</b> 돌을 놓으세요 ${full.turnDeadline ? `<span class="timer big" data-deadline="${full.turnDeadline}" data-format="sec"></span>` : ''}${roundTimer}`
        : `⏳ ${esc(oppName)}님이 생각 중...${roundTimer}`);
      bannerCls += mine ? ' myturn' : '';
    }
  } else if (isRest) {
    bannerHtml = `☕ 이번 라운드는 <b>쉬어요</b> — 다른 반 친구 수가 모자라서 짝이 없어요. 다음 라운드에 꼭 경기해요! 친구들 경기를 응원해 주세요.${roundTimer}`;
    bannerCls += ' bye';
  } else if (isBye) {
    bannerHtml = `☕ 이번 라운드는 <b>부전승</b>이에요 (+${room.settings.byePts}점)! 친구들 경기를 관전해 보세요.${roundTimer}`;
    bannerCls += ' bye';
  } else if (R.players[uid] && R.players[uid].rejoinOf) {
    bannerHtml = `🔁 선생님이 예전 기록을 이어 주기를 기다리는 중이에요. 그동안 친구들 경기를 관전할 수 있어요.${roundTimer}`;
    bannerCls += ' bye';
  } else {
    bannerHtml = `🙋 이번 라운드가 끝나면 다음 라운드부터 참여해요. 지금은 관전할 수 있어요.${roundTimer}`;
    const tp = isFinalState ? '' : teamPickHtml();
    if (tp) bannerHtml += `<div class="team-pick need">${tp}</div>`;
  }
  banner.className = bannerCls;
  if (banner.dataset.html !== bannerHtml) { banner.dataset.html = bannerHtml; banner.innerHTML = bannerHtml; bindTeamPick(banner); }

  const typing = !!m && m.game === 'typing';
  const other = !!m && ['memory', 'chosung', 'flag', 'order', 'ten'].includes(m.game);
  $('boardCol').classList.toggle('hidden', !m || typing || other);
  $('typingCol').classList.toggle('hidden', !typing);
  $('gameCol').classList.toggle('hidden', !other);
  $('gameCol').dataset.game = other ? m.game : '';
  const rawT = m && R.matches ? R.matches[m.id] : null;
  const title = m ? `${m.isFinal ? matchLabel(m) : `${rawT && rawT.gold ? '⭐ ' : ''}${m.round}라운드 · ${m.no}경기${rawT && rawT.star ? ' 🌟 보너스 매치' : ''}`}${spectatingId ? ' (관전)' : ''}` : '';
  const canLeaveWatch = !!spectatingId && !isFinalState;
  if (other) {
    const status = m.status === 'playing' && m.game !== 'chosung' && m.game !== 'flag' ? ` · ${gameStatusHtml(m)}` : '';
    $('gcHead').innerHTML = `<div class="match-title">${title} · ${gIco(m.game)} ${GAMES[m.game]}${status}</div>${gamePanelsHtml(m, spectatingId ? null : me.playerId)}
      ${m.status === 'done' ? `<div class="result-line">${m.winner ? `${esc(m.winner === m.black.id ? m.black.name : m.white.name)} 승리` : '무승부'} · ${esc(m.reason)}</div>` : ''}`;
    $('gcBack').classList.toggle('hidden', !canLeaveWatch);
  } else if (typing) {
    const playingMine = !spectatingId && tg && tg.id === m.id;
    const timeLeft = m.status === 'playing' && serverNow() >= m.startAt
      ? ` · 남은 <span class="timer" data-deadline="${m.endAt}" data-format="sec"></span>` : '';
    $('tgHead').innerHTML = `<div class="match-title">${title} · ☔ 단어 소나기${timeLeft}</div>${typingPanelsHtml(m, spectatingId ? null : me.playerId)}
      ${m.status === 'done' ? `<div class="result-line">${m.winner ? `${esc(m.winner === m.black.id ? m.black.name : m.white.name)} 승리` : '무승부'} · ${esc(m.reason)}</div>` : ''}`;
    $('tgPlay').classList.toggle('hidden', !playingMine && !(!spectatingId && m.status === 'done'));
    $('tgSpect').classList.toggle('hidden', !spectatingId);
    if (!tg && !spectatingId && m.status === 'done') {
      $('tgCountdown').textContent = '경기 끝!';
      $('tgCountdown').className = 'tg-countdown show end';
    }
    $('tgBack').classList.toggle('hidden', !canLeaveWatch);
  } else if (m) {
    const color = spectatingId ? 0 : myColor(m);
    if (omokSeen[m.id] != null && m.moveCount > omokSeen[m.id]) sfx('stone');
    else if (omokSeen[m.id] == null && m.status === 'playing' && m.moveCount === 0 && color) sfx('go');
    omokSeen[m.id] = m.moveCount;
    $('matchHead').innerHTML = `<div class="match-title">${title} · ${m.moveCount}수</div>
      <div class="plates">${playerPlate(m, 1)}<span class="vs">VS</span>${playerPlate(m, 2)}</div>
      ${m.status === 'done' ? `<div class="result-line">${m.winner ? `${esc(m.winner === m.black.id ? m.black.name : m.white.name)} 승리` : '무승부'} · ${esc(m.reason)} · ${fmtTime(m.duration)}</div>` : ''}`;
    const resigned = !!(R.resign && R.resign[m.id]);
    board.setState({
      board: m.board, lastMove: m.lastMove, winLine: m.winLine,
      canMove: !spectatingId && m.status === 'playing' && !m.pendingWin && !resigned && color === m.turn && !(rawT && rawT.vsAt > serverNow()),
      myColor: color,
    });
    $('btnResign').classList.toggle('hidden', !!spectatingId || m.status !== 'playing' || resigned);
    if (spectatingId || m.status !== 'playing' || resigned) resetResignBtn();
    $('btnBackList').classList.toggle('hidden', !canLeaveWatch);
  }

  const myDone = mm && R.matches[mm.id] && R.matches[mm.id].status === 'done';
  const canWatch = (!isFinalState || room.matches.length > 1) && (!mm || myDone || spectatingId);
  $('watchList').classList.toggle('hidden', !canWatch);
  if (canWatch) {
    const list = room.matches.filter((x) => !mm || x.id !== mm.id);
    const nm = (x, c) => (x.game === 'omok' ? c : '') + esc(c === '⚫' ? x.blackName : x.whiteName);
    $('watchList').innerHTML = `<h3>관전하기</h3>` + (list.length
      ? list.map((x) => `<button class="watch-item ${x.id === spectatingId ? 'active' : ''}" data-id="${x.id}">
          <span class="wno">${matchLabel(x, true)}</span>
          <span class="wnames">${nm(x, '⚫')} vs ${nm(x, '⚪')}</span>
          <span class="wstat ${x.status}">${x.status === 'playing' ? '진행 중' : (x.winner ? `${esc(x.winner === x.blackId ? x.blackName : x.whiteName)} 승` : '무승부')}</span>
        </button>`).join('')
      : '<p class="muted">관전할 다른 경기가 없어요.</p>')
      + (spectatingId && mm ? `<button class="btn ghost small" id="btnMyGame">내 경기 보기</button>` : '');
    $('watchList').querySelectorAll('.watch-item').forEach((b) => {
      b.onclick = () => { spectatingId = b.dataset.id; syncMatchSubs(); render(); };
    });
    const my = $('btnMyGame');
    if (my) my.onclick = stopWatching;
  }

  $('bracketBox').classList.toggle('hidden', !(isFinalState && room.bracket));
  if (isFinalState && room.bracket) $('bracketBox').innerHTML = `<h3>4강 토너먼트</h3>${bracketHtml(room.bracket, room.final, me.playerId)}`;
  $('liveStandings').innerHTML = standingsTable(room.standings, { meId: me.playerId, round: room.round, showResults: false, compact: true });
  renderTeamBoard($('teamBoard'), { title: isFinalState ? '반 대항 최종 점수' : '반 대항 점수' });
  tickDeadlines();
}

function renderStand() {
  show('vStand');
  const st = myStanding();
  const finished = room.state === 'finished';
  const fin = room.final;
  const party = isParty(room.settings.game) ? room.settings.game : false;
  const lastRes = st && st.results.length ? st.results[st.results.length - 1] : null;
  const resText = lastRes && lastRes.round === room.round
    ? { W: `🎉 ${room.round}라운드 승리! (+${lastRes.pts}점${lastRes.b ? ` · ⚡보너스 ${lastRes.b}` : ''})`, L: `😢 ${room.round}라운드 패배 (+${lastRes.pts}점)`, D: `🤝 ${room.round}라운드 무승부 (+${lastRes.pts}점)`, B: `☕ ${room.round}라운드 부전승 (+${lastRes.pts}점)`, R: `☕ ${room.round}라운드는 쉬었어요 (짝 없음)`, '-': `${room.round}라운드 미참여` }[lastRes.type]
    : '';
  if (finished) {
    celebrateOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), fin ? 160 : 120);
    soundOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), 'fanfare');
    const myFinal = fin && fin.championId === me.playerId ? ' · 👑 <b>최종 우승!</b>'
      : fin && fin.runnerUpId === me.playerId ? ' · 🥈 <b>준우승</b>' : '';
    const tw = room.teamStandings ? teamWinner(room.teamStandings) : null;
    const mt = myTeam();
    const teamHead = room.teamStandings && isTeamOly(room.settings) ? olyEventHeadHtml(room.settings, room.oly, mt) : room.teamStandings ? `<h1 class="team-win-h">${tw ? `🏆 ${esc(tw)} 우승!` : '🤝 반 대항 공동 1위!'}</h1>
      ${mt ? `<p class="my-final">${tw === mt ? '🎉 <b>우리 반이 이겼어요!</b>' : `우리 반(${esc(mt)})은 <b>${room.teamStandings.find((t) => t.name === mt).rank}위</b>`} · 모두 수고했어요!</p>` : ''}` : '';
    const oly = isOly(room.settings);
    if (oly && olyFinished(room.settings, room.oly)) celebrateOnce('oly-' + room.code + '-' + JSON.stringify(room.oly.res).length, 200);
    $('standHead').innerHTML = `${teamHead}${oly ? olyPanelHtml(room.settings, room.oly, { myTeam: room.settings.teamMode ? mt : uid }) : ''}${fin ? championHtml(fin) : room.teamStandings ? '<h2>개인 순위</h2>' : party === 'bell' ? '<h1>🔔 브레인벨 끝!</h1>' : party ? '<h1>🎨 낙서 탐정 끝!</h1>' : '<h1>🏁 리그 종료!</h1>'}
      ${fin && room.bracket ? bracketHtml(room.bracket, fin, me.playerId) : podium(room.standings)}
      ${st ? (party ? `<p class="my-final">나는 <b>${st.rank}위</b> · ${st.score}점 · ${party === 'bell' ? `✅ ${st.wins}번 정답 · ❌ ${st.losses}번 실수` : `✅ ${st.wins}번 맞힘 · 🖌 ${st.drew || 0}번 그림`}</p>`
        : `<p class="my-final">리그 성적: 나는 <b>${st.rank}위</b> · ${scoreText(st)}${st.pg != null ? ` (총 ${st.score}점)` : ''} · ${st.wins}승 ${st.draws}무 ${st.losses}패${myFinal}</p>`) : ''}
      ${oly ? '' : fin || party ? '' : '<p class="muted">선생님이 <b>결승전</b>이나 <b>4강 토너먼트</b>를 열면 자동으로 경기 화면으로 바뀌어요 🏆</p>'}
      <p class="muted small">선생님이 새 방을 만들면 자동으로 새 방으로 이동해요.</p>
      <button id="btnExitRoom" class="btn ghost small">다른 방 코드로 들어가기</button>`;
    $('btnExitRoom').onclick = exitToJoin;
  } else {
    $('standHead').innerHTML = `<h1>${room.round}라운드 종료</h1>
      <p class="round-res">${resText}</p>
      ${st ? `<p class="my-rank">현재 <b>${st.rank}위</b> · ${scoreText(st)} ${rankDelta(st, room.round)}</p>` : ''}
      ${room.autoNextAt ? `<div class="auto-count">⏭ <b data-deadline="${room.autoNextAt}" data-format="sec"></b> 뒤 ${room.round + 1}라운드가 자동으로 시작돼요! 준비하세요</div>`
        : `<p class="muted">선생님이 ${room.round + 1}라운드를 시작할 때까지 기다려 주세요 (총 ${room.settings.rounds}라운드)</p>`}
      ${teamPickHtml() ? `<div class="team-pick need">${teamPickHtml()}</div>` : ''}`;
    bindTeamPick($('standHead'));
  }
  renderTeamBoard($('teamBoardStand'), { title: finished ? (isTeamOly(room.settings) ? `이번 종목(${GAMES[room.settings.game]}) 반 점수` : '반 대항 최종 결과') : `${room.round}라운드까지 반 대항 점수`, finished: finished && !isTeamOly(room.settings), party });
  const animKey = `st-${room.code}-${room.round}`;
  $('standTable').innerHTML = standingsTable(room.standings, { meId: me.playerId, round: room.round, showDelta: !finished && !party, party, anim: !rankAnimSeen.has(animKey) });
  rankAnimSeen.add(animKey);
  $('myHistory').classList.toggle('hidden', party);
  if (party) return;
  const hist = st ? st.results : [];
  $('myHistory').innerHTML = `<h3>내 경기 기록</h3>` + (hist.length
    ? `<ul class="history">${hist.map((r) => `<li><span class="r r-${r.type === '-' ? 'x' : r.type}">${RESULT_LABEL[r.type]}</span> ${r.round}라운드 ${r.opp ? `vs ${esc(r.opp)}` : (r.type === 'B' ? '부전승' : r.type === 'R' ? '쉼 (짝 없음)' : '')} <b>+${r.pts}</b>${r.b ? ` <small>⚡${r.b}</small>` : ''}</li>`).join('')}</ul>`
    : '<p class="muted">아직 기록이 없어요.</p>');
}

/* ---------- 🔔 브레인벨 ---------- */
const SB = { anim: null, key: '', rk: null, shownAt: {}, pressed: {}, done: false, fb: null, sending: false };
function stopBellStudent() {
  if (SB.anim) { clearInterval(SB.anim); SB.anim = null; }
  SB.key = '';
}
/** 화면(카드)은 시간에 따라 바뀌어요: 0.05초마다 확인 */
function bellFrameS() {
  if (!room || room.state !== 'bell' || !R || !R.bround) { stopBellStudent(); return; }
  const b = R.bround;
  if (b.rk !== SB.rk) { SB.rk = b.rk; SB.shownAt = {}; SB.pressed = {}; SB.done = false; SB.fb = null; }
  const st = bellNow(b, serverNow());
  const key = `${b.rk}|${st.phase}|${st.i}`;
  if (key === SB.key) return;
  SB.key = key;
  const box = $('sbCards');
  const sc = bellScreens(b);
  if (st.phase === 'intro') {
    box.innerHTML = `<div class="bl-intro"><div class="bl-intro-n">${b.n}라운드</div><div class="bl-intro-m">${bellMissionHtml(b)}</div>
      <div class="bl-intro-c"><b data-deadline="${b.startAt}" data-format="sec"></b></div></div>`;
    soundOnce('sb-in-' + b.rk, 'roundStart');
  } else if (st.phase === 'play') {
    box.innerHTML = bellCardsHtml(sc[st.i]);
    // 빠르기는 내 화면에 이 카드가 나온 순간부터 재요 (인터넷 속도와 상관없이 공평하게)
    SB.shownAt[st.i] = performance.now();
  } else if (st.phase === 'wait') {
    box.innerHTML = `${bellCardsHtml(sc[st.i])}<div class="bl-judging">⏳ 채점 중…</div>`;
  } else if (st.phase === 'reveal') {
    box.innerHTML = bellCardsHtml(sc[b.hit], bellCheck(b, b.hit).hl || []);
    const mine = (b.res || {})[uid];
    soundOnce('sb-rev-' + b.rk, mine && mine.o && mine.o <= 3 ? 'win' : mine && mine.bad ? 'lose' : mine && mine.o ? 'correct' : 'timeout');
  }
  bellButtonS(st);
  renderBellMsg(st);
  tickDeadlines();
}
function bellButtonS(st) {
  const can = st.phase === 'play' && !SB.done && !SB.pressed[st.i];
  const btn = $('sbBell');
  btn.disabled = !can;
  btn.classList.toggle('used', st.phase === 'play' && !can);
}
function renderBellMsg(st) {
  const b = R.bround;
  const el = $('sbMsg');
  if (st.phase === 'reveal') {
    const c = bellCheck(b, b.hit);
    const x = (b.res || {})[uid];
    let mine = '😅 이번 라운드는 못 눌렀어요';
    if (x && x.o) mine = `${x.o <= 5 ? `${bellMedal(x.o)} ${x.o}등!` : `✅ ${x.o}번째로 맞혔어요`} <small>${bellSec(x.rt)}</small>`;
    if (x && x.bad) mine = '❌ 잘못 눌러서 이번 라운드는 쉬었어요';
    if (x && x.p > 0) mine += ` <b class="pos">${bellPts(x.p)}점</b>`;
    el.className = 'sb-msg rev';
    el.innerHTML = `<div class="sb-why">🔔 ${esc(c.why || '')}</div><div class="sb-mine">${mine}</div>`;
    return;
  }
  el.className = 'sb-msg' + (SB.fb ? (SB.fb.ok ? ' ok' : ' bad') : '');
  if (SB.fb && SB.fb.ok) el.innerHTML = `✅ 맞았어요! <small>${bellSec(SB.fb.rt)}</small> · 순위는 라운드가 끝나면 나와요`;
  else if (SB.fb) el.innerHTML = `❌ ${SB.fb.bomb ? '💣 폭탄이 있었어요!' : '조건이 안 맞아요!'} 이번 라운드는 여기까지 · 다음 라운드에서 다시 도전!`;
  else if (st.phase === 'intro') el.innerHTML = '미션을 잘 읽어 두세요! 곧 카드가 나와요';
  else if (st.phase === 'wait') el.innerHTML = '';
  else el.innerHTML = '<span class="muted">조건이 맞는 순간 🔔 종을 눌러요! (스페이스바도 돼요)</span>';
}
async function pressBell() {
  const b = R && R.bround;
  if (!b || !room || room.state !== 'bell' || !me) return;
  const st = bellNow(b, serverNow());
  const i = st.i;
  if (st.phase !== 'play' || SB.done || SB.pressed[i] || SB.shownAt[i] == null) return;
  const rt = Math.round(performance.now() - SB.shownAt[i]);
  SB.pressed[i] = true;
  const c = bellCheck(b, i);
  const ok = !!c.ok;
  SB.done = true;                    // 한 라운드에 한 번만: 맞혔으면 끝, 틀려도 이번 라운드는 쉬어요
  SB.fb = { i, ok, rt, bomb: !!c.bomb };
  sfx(ok ? 'bell' : 'wrong');
  if (navigator.vibrate) navigator.vibrate(ok ? 30 : [40, 40, 40]);
  const btn = $('sbBell');
  btn.classList.remove('ring', 'buzz'); void btn.offsetWidth; btn.classList.add(ok ? 'ring' : 'buzz');
  bellButtonS(st);
  renderBellMsg(st);
  try {
    await F.set(F.r(`rooms/${me.code}/bell/press/${b.rk}/${uid}_${i}`), { rt, t: F.serverTimestamp() });
  } catch (e) {
    toast('조금 늦었어요! 이번 카드는 기록되지 않았어요');
  }
}
$('sbBell').addEventListener('pointerdown', (e) => { e.preventDefault(); pressBell(); });
$('sbBell').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pressBell(); } });
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || e.repeat || $('vBell').classList.contains('hidden')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
  e.preventDefault();
  pressBell();
});
function renderBell() {
  show('vBell');
  const b = R.bround || {};
  const st = myStanding();
  const goal = (R.meta && R.meta.bellGoal) || room.settings.bellRounds;
  $('sbHead').innerHTML = `<span class="sb-round">🔔 ${b.n || 1} / ${goal} 라운드</span>${st ? `<span class="sb-me">${st.rank}위 · <b>${st.score}</b>점</span>` : ''}`;
  $('sbMission').innerHTML = b.ms ? bellMissionHtml(b) : '';
  renderTeamBoard($('sbTeam'), { title: '반 대항 점수', party: true });
  $('sbRank').innerHTML = standingsTable(room.standings, { meId: me.playerId, compact: true, party: 'bell' });
  if (b.phase === 'reveal' && !SB.key.endsWith('|reveal|' + b.hit)) SB.key = '';
  bellFrameS();
  if (!SB.anim) SB.anim = setInterval(bellFrameS, 50);
}

/* ---------- 🎨 낙서 탐정 ---------- */
const SD = {
  key: null, tid: null, subs: [], board: null, boardTid: null, secret: null, nextKey: 0,
  lastSend: 0, pending: null, pendT: null, toolsFor: null, feedSeen: new Set(),
  tool: { c: DRAW_COLORS[0], w: DRAW_SIZES[1][0] },
};
const maxKeyOf = (o) => Object.keys(o || {}).reduce((m, k) => Math.max(m, Number(k) || 0), -1);
/** 지금 차례의 그림 (+ 내가 그리는 차례면 제시어)만 받아요 */
function syncDrawStudent() {
  const t = R && R.meta && R.meta.state === 'draw' ? R.dturn : null;
  const tid = (t && t.tid) || null;
  const amD = !!(t && t.drawer === uid);
  const key = tid ? `${tid}|${amD ? 'D' : 'G'}` : null;
  if (key === SD.key) return;
  SD.subs.forEach((u) => u()); SD.subs = [];
  if (tid !== SD.tid) { R.dstrokes = {}; SD.secret = null; SD.nextKey = 0; }
  SD.key = key; SD.tid = tid;
  if (!tid) return;
  const base = `rooms/${me.code}/draw`;
  SD.subs.push(F.onValue(F.r(`${base}/strokes/${tid}`), (s) => {
    if (SD.tid !== tid || !R) return;
    R.dstrokes = s.val() || {};
    SD.nextKey = Math.max(SD.nextKey, maxKeyOf(R.dstrokes) + 1);
    if (SD.board && SD.boardTid === tid) SD.board.load(R.dstrokes);
  }));
  if (amD) SD.subs.push(F.onValue(F.r(`${base}/secret/${tid}`), (s) => {
    if (SD.tid !== tid || !R) return;
    SD.secret = s.val();
    if (room && room.state === 'draw') renderDraw();
  }));
}
function stopDrawStudent() {
  SD.subs.forEach((u) => u()); SD.subs = [];
  SD.key = null; SD.tid = null; SD.toolsFor = null; SD.pending = null;
  if (SD.board) { SD.board.destroy(); SD.board = null; SD.boardTid = null; }
}
/** 그린 조각 보내기 (그리는 사람) → 저장 key */
function sendChunk(chunk) {
  const t = R && R.dturn;
  if (!t || t.tid !== SD.tid || t.phase !== 'draw' || t.drawer !== uid || SD.nextKey > 9999) return null;
  const key = String(SD.nextKey++).padStart(4, '0');
  F.set(F.r(`rooms/${me.code}/draw/strokes/${t.tid}/${key}`), chunk).catch(() => {});
  return key;
}
async function sendGuess() {
  const t = R && R.dturn;
  const inp = $('sdInput');
  const w = inp.value.replace(/\s+/g, ' ').trim().slice(0, 30);
  if (!w || !t || t.phase !== 'draw' || t.drawer === uid || (t.solved || {})[uid]) return;
  const now = Date.now();
  if (now - SD.lastSend < 600) return;
  SD.lastSend = now;
  inp.value = '';
  inp.focus();
  const gid = now.toString(36) + Math.random().toString(36).slice(2, 6);
  SD.pending = { w, at: now, tid: t.tid, gid };
  renderDrawMsg();
  clearTimeout(SD.pendT);
  SD.pendT = setTimeout(() => { if (room && room.state === 'draw') renderDrawMsg(); }, 2200);
  try {
    await F.set(F.r(`rooms/${me.code}/draw/guess/${t.tid}/${gid}`), { by: uid, w, t: F.serverTimestamp() });
  } catch (e) {
    SD.pending = null;
    toast('답을 보내지 못했어요. 시간이 끝났거나 인터넷이 끊겼어요.');
  }
}
$('sdGuess').addEventListener('submit', (e) => { e.preventDefault(); sendGuess(); });

/** 내 답 결과 한 줄 */
function renderDrawMsg() {
  const t = R.dturn || {};
  const el = $('sdMsg');
  const mine = (t.solved || {})[uid];
  if (t.drawer === uid) {
    const n = Object.keys(t.solved || {}).length;
    el.innerHTML = t.phase === 'draw' ? `✋ 글자나 숫자는 쓰면 안 돼요! · <b>${n}명</b> 맞혔어요` : '';
    return;
  }
  if (mine) { el.innerHTML = `<span class="sd-ok">🎉 정답! <b>+${mine.p}점</b> ${mine.o <= 3 ? ['🥇', '🥈', '🥉'][mine.o - 1] : ''} 친구들이 맞힐 때까지 기다려요</span>`; return; }
  const p = SD.pending;
  if (p && p.tid === t.tid && t.phase === 'draw') {
    if (Date.now() - p.at < 2000) el.innerHTML = `“${esc(p.w)}” 외쳤어요… 🤔`;
    else {
      const pen = (t.pen || {})[p.gid] ? Number(room.settings.drawMiss) || 0 : 0;
      el.innerHTML = `<span class="sd-no">❌ “${esc(p.w)}”는 아니에요${pen ? ` <b>−${pen}점</b>` : ''}. 잘 보고 다시 해 봐요!</span>`;
      if (!p.told) { p.told = true; sfx('wrong'); }
    }
    return;
  }
  const miss = Number(room.settings.drawMiss) || 0;
  el.innerHTML = t.phase === 'draw' ? `<span class="muted">글자 수와 띄어쓰기를 보고 맞혀 봐요${miss ? ` · 틀리면 −${miss}점이니 대충 찍지 마세요!` : ''}</span>` : '';
}

function bindDrawTools(t) {
  const box = $('sdTools');
  box.innerHTML = drawToolsHtml(SD.tool) + `<div class="sd-skip">${t.skipUsed ? '' : '<button type="button" id="sdSkip" class="btn ghost small">🔄 문제 바꾸기 (한 번만)</button>'}</div>`;
  const mark = () => {
    box.querySelectorAll('.dw-color, .dw-eraser').forEach((b) => b.classList.toggle('on', b.dataset.c === SD.tool.c));
    box.querySelectorAll('.dw-size').forEach((b) => b.classList.toggle('on', Number(b.dataset.w) === SD.tool.w));
  };
  box.querySelectorAll('.dw-color, .dw-eraser').forEach((b) => { b.onclick = () => { SD.tool.c = b.dataset.c; if (SD.tool.c === DRAW_ERASER && SD.tool.w < 14) SD.tool.w = DRAW_SIZES[2][0]; mark(); }; });
  box.querySelectorAll('.dw-size').forEach((b) => { b.onclick = () => { SD.tool.w = Number(b.dataset.w); mark(); }; });
  box.querySelectorAll('[data-cmd]').forEach((b) => { b.onclick = () => { if (SD.board) SD.board.command(b.dataset.cmd); }; });
  const sk = $('sdSkip');
  if (sk) sk.onclick = async () => {
    const tt = R.dturn;
    if (!tt || tt.drawer !== uid || tt.skipUsed) return;
    sk.disabled = true;
    try { await F.set(F.r(`rooms/${me.code}/draw/skip/${tt.tid}`), true); } catch (e) { toast('바꾸지 못했어요'); sk.disabled = false; }
  };
}

function renderDraw() {
  show('vDraw');
  const t = R.dturn || {};
  const amD = t.drawer === uid;
  const mine = (t.solved || {})[uid];
  if (!SD.board) SD.board = new DrawBoard($('sdBoard'), { editable: false, onChunk: sendChunk, tool: SD.tool });
  if (SD.boardTid !== t.tid) {
    SD.board.reset();
    SD.boardTid = t.tid;
    SD.board.load(R.dstrokes || {});
    SD.pending = null;
    SD.toolsFor = null;
    $('sdInput').value = '';
    SD.feedSeen = new Set(Object.keys(R.dfeed || {}));
  }
  SD.board.setEditable(amD && t.phase === 'draw');
  $('sdBoard').classList.toggle('dw-mine', amD);
  const timer = t.phase === 'draw' ? `<span class="sd-timer">⏱ <b data-deadline="${t.endAt}" data-format="sec"></b></span>` : '';
  const mask = t.hint || t.mask || '';
  const word = SD.secret && SD.secret.w;
  $('sdHead').innerHTML = amD
    ? `<div class="sd-role me">🖌 내가 그릴 차례! <span class="dw-topic">${esc(drawTopicLabel(t.topic))}</span>${timer}</div>
       <div class="sd-word">제시어 <b>${word ? esc(word) : '…'}</b></div>`
    : `<div class="sd-role">🖌 <b>${esc(t.drawerName || '')}</b> 친구의 그림 <span class="dw-topic">${esc(drawTopicLabel(t.topic))}</span>${timer}</div>
       <div class="dw-maskrow">${t.phase === 'reveal' ? '' : drawMaskHtml(mask)} ${t.phase === 'reveal' ? '' : `<span class="dw-count">${drawLetterCount(mask)}글자${t.hint ? ' · 💡힌트' : ''}</span>`}</div>`;
  // 도구 (그리는 사람)
  const tools = amD && (t.phase === 'draw' || t.phase === 'ready');
  $('sdTools').classList.toggle('hidden', !tools);
  if (tools && SD.toolsFor !== `${t.tid}|${!!t.skipUsed}`) { SD.toolsFor = `${t.tid}|${!!t.skipUsed}`; bindDrawTools(t); }
  // 답 입력 (맞히는 사람)
  const canGuess = !amD && !mine && t.phase === 'draw';
  const wasHidden = $('sdGuess').classList.contains('hidden');
  $('sdGuess').classList.toggle('hidden', !canGuess);
  if (canGuess && wasHidden && !matchMedia('(pointer: coarse)').matches) $('sdInput').focus();
  // 가운데 안내
  const ov = $('sdOverlay');
  if (t.phase === 'ready') {
    ov.innerHTML = amD
      ? `<div class="dw-ready"><div class="dw-ready-who">🖌 내 차례예요!</div><div class="sd-word big">${word ? esc(word) : '…'}</div>
          <div class="muted">글자는 쓰지 말고 그림으로만! 곧 시작해요</div><div class="dw-ready-count"><b data-deadline="${t.startAt}" data-format="sec"></b></div></div>`
      : `<div class="dw-ready"><div class="dw-ready-who">🖌 <b>${esc(t.drawerName || '')}</b> 친구가 그려요!</div>
          <div class="dw-ready-topic">${esc(drawTopicLabel(t.topic))} · ${drawLetterCount(t.mask)}글자</div><div class="dw-ready-count"><b data-deadline="${t.startAt}" data-format="sec"></b></div></div>`;
    ov.classList.remove('hidden');
  } else if (t.phase === 'reveal' || t.phase === 'over') {
    const solved = Object.entries(t.solved || {}).sort((a, b) => a[1].o - b[1].o);
    const nm = (id) => esc(R.players[id] ? R.players[id].name : '?');
    ov.innerHTML = `<div class="dw-reveal">
      <div class="dw-why">${{ time: '⏰ 시간 끝!', all: '🎉 모두 맞혔어요!', teacher: '⏭ 다음으로 넘어가요', off: '📵 그리는 친구의 연결이 끊겼어요' }[t.why] || ''}</div>
      <div class="dw-answer-label">정답</div><div class="dw-answer">${esc(t.answer || '')}</div>
      ${amD ? `<div class="sd-ok">🖌 내 그림 점수 <b>+${t.drawerPts || 0}점</b> (${solved.length}명 맞힘)</div>` : mine ? `<div class="sd-ok">🎉 나도 맞혔어요! +${mine.p}점</div>` : ''}
      <div class="dw-solvers">${solved.length ? solved.map(([id, x]) => `<span class="dw-solver ${id === uid ? 'me' : ''}">${['🥇', '🥈', '🥉'][x.o - 1] || '✅'} ${nm(id)}</span>`).join('') : '<span class="muted">아무도 못 맞혔어요 😅</span>'}</div>
      ${t.nextAt ? `<div class="muted small">다음 그림 <b data-deadline="${t.nextAt}" data-format="sec"></b></div>` : ''}</div>`;
    ov.classList.remove('hidden');
  } else ov.classList.add('hidden');
  renderDrawMsg();
  $('sdFeed').innerHTML = drawFeedHtmlS(R.dfeed);
  $('sdFeed').scrollTop = $('sdFeed').scrollHeight;
  renderTeamBoard($('sdTeam'), { title: '반 대항 점수', party: true });
  $('sdRank').innerHTML = standingsTable(room.standings, { meId: me.playerId, compact: true, party: 'draw' });
  // 소리 · 진동
  if (t.tid) {
    if (t.phase === 'ready' && amD) { soundOnce('sd-my-' + t.tid, 'incoming'); if (navigator.vibrate && !sounded.has('sd-vib-' + t.tid)) { sounded.add('sd-vib-' + t.tid); navigator.vibrate([80, 60, 80]); } }
    if (t.phase === 'draw') soundOnce('sd-go-' + t.tid, 'go');
    if (t.hint && !amD) soundOnce('sd-hint-' + t.tid, 'hint');
    if (mine) soundOnce('sd-ok-' + t.tid, 'correct');
    if (t.phase === 'reveal') soundOnce('sd-rev-' + t.tid, amD || mine ? 'win' : 'timeout');
  }
  const fresh = Object.entries(R.dfeed || {}).filter(([k]) => !SD.feedSeen.has(k));
  for (const [k] of fresh) SD.feedSeen.add(k);
  if (fresh.some(([, f]) => f && f.ok && f.u !== uid)) sfx(amD ? 'pop' : 'oppFound');
  tickDeadlines();
}
function drawFeedHtmlS(feed) {
  const list = Object.values(feed || {}).filter(Boolean).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-30);
  if (!list.length) return '<p class="muted small">정답을 외치면 여기에 나와요</p>';
  return list.map((f) => `<div class="dw-f ${f.ok ? 'ok' : f.near ? 'near' : ''} ${f.u === uid ? 'me' : ''}">${f.ok ? `✅ <b>${esc(f.n)}</b> 정답!` : f.near ? `🔥 <b>${esc(f.n)}</b> 아깝다!` : `<b>${esc(f.n)}</b> ${esc(f.w || (f.m ? '❌' : ''))}${f.m ? ` <small class="neg">−${f.m}</small>` : ''}`}</div>`).join('');
}

/* ===========================================================
   🐣 내 캐릭터: 아이디·비밀번호로 연결 → 경기할 때마다 코인 → 꾸미기·성장
   캐릭터 기록은 서버 1(명예의 전당 옆)에, 방 안에는 지금 모습만 복사해 둬요
   =========================================================== */
const AVS = { hid: null, pid: null, prof: null, open: false, mode: 'shop', slot: 'c', pick: null, loading: false, pendingNew: '', busy: false };
const AV_SAVE = 'byeol.av';
function avSaved() { try { return JSON.parse(store.getItem(AV_SAVE) || 'null'); } catch (e) { return null; } }

/** 서버 1에서 잠깐 일하고, 방이 다른 서버면 다시 끊어요 */
async function onServer1(fn) {
  await F.ready(0);
  F.setServerOnline(0, true);
  try { return await fn(F.uidOf(0)); }
  finally {
    if (me && !AVS.open && $('hallModal').classList.contains('hidden')) F.keepOnly([F.serverOfCode(me.code)]);
  }
}

/** 아이디·비밀번호 확인. 처음 보는 아이디면 allowNew 일 때만 새로 만들어요 */
async function avLogin(hid, pid, pin, name, allowNew) {
  return onServer1(async (u0) => {
    const base = `avatars/${hid}/${pid}`;
    let prof = (await F.get(F.r(base))).val();
    if (!prof && !allowNew) return { needNew: true };
    const WRONG = '비밀번호가 맞지 않아요. 기억이 안 나면 선생님께 [명예의 전당 → 캐릭터]에서 비밀번호를 지워 달라고 말씀드려요.';
    await F.set(F.r(`avatarClaim/${hid}/${pid}/${u0}`), pin);
    const touch = () => F.update(F.r(base), { at: F.serverTimestamp(), name });
    try { await touch(); }
    catch (e) {
      if (prof) throw new Error(WRONG);
      try { await F.set(F.r(`avatarPins/${hid}/${pid}`), pin); } catch (e2) { throw new Error(WRONG); }
      await touch();
    }
    prof = (await F.get(F.r(base))).val() || {};
    return { prof };
  });
}

function showAvJoin(hid) {
  $('avJoin').classList.remove('hidden');
  const sv = avSaved();
  if (sv && sv.hid === hid && !$('inAvId').value) { $('inAvId').value = sv.pid || ''; $('inAvPin').value = sv.pin || ''; }
  $('avJoinIco').innerHTML = avatarHtml(avGuest($('inName').value || 'a'), { size: 44 });
}
function resetPendingNew() {
  if (!AVS.pendingNew) return;
  AVS.pendingNew = '';
  $('btnJoin').textContent = '입장하기';
}
$('inAvId').addEventListener('input', resetPendingNew);
$('inAvPin').addEventListener('input', resetPendingNew);
$('inAvPin').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

/** 입장할 때 캐릭터 연결 (아이디를 안 쓰면 null) */
async function joinAvatar(meta, players, name) {
  const rawId = $('inAvId').value.trim(), pin = $('inAvPin').value.trim();
  if (!meta.hallId || $('avJoin').classList.contains('hidden') || (!rawId && !pin)) return null;
  const pid = avNormId(rawId);
  if (!pid) throw new Error('캐릭터 아이디는 한글·영문·숫자로 2~10자예요 (띄어쓰기·기호 없이).');
  if (!/^\d{4}$/.test(pin)) throw new Error('캐릭터 비밀번호는 숫자 4자리예요.');
  if (Object.entries(players).some(([id, p]) => id !== uid && p.pid === pid && p.name !== name)) throw new Error('이 캐릭터 아이디로 이미 다른 친구가 들어와 있어요.');
  const res = await avLogin(meta.hallId, pid, pin, name, AVS.pendingNew === pid);
  if (res.needNew) {
    AVS.pendingNew = pid;
    $('btnJoin').textContent = '새 캐릭터 만들고 입장';
    throw new Error(`${jo(pid, '은', '는')} 처음 쓰는 아이디예요. 이 아이디로 새 캐릭터를 만들려면 [새 캐릭터 만들고 입장]을 눌러요. 비밀번호 4자리는 꼭 기억해 둬요!`);
  }
  resetPendingNew();
  store.setItem(AV_SAVE, JSON.stringify({ hid: meta.hallId, pid, pin }));
  AVS.hid = meta.hallId; AVS.pid = pid; AVS.prof = res.prof;
  avNoteLevel(res.prof, true);
  return { pid, prof: res.prof };
}

/* 방 데이터가 바뀔 때: 내 캐릭터 정보 맞추기 */
let avSig = '';
function avOnData() {
  const pr = R.players[uid];
  const hid = R.meta && R.meta.hallId;
  if (!pr || !hid || !pr.pid) { if (AVS.pid && pr && !pr.pid) { AVS.pid = null; AVS.prof = null; } return; }
  if (AVS.pid !== pr.pid || AVS.hid !== hid) { AVS.pid = pr.pid; AVS.hid = hid; AVS.prof = null; }
  if (isLive(R.meta.state) || R.meta.state === 'draw' || R.meta.state === 'bell') return;
  const sig = `${R.meta.state}|${R.meta.round}|${myCoinTotal()}`;
  if (sig === avSig && AVS.prof) return;
  avSig = sig;
  avRefresh();
}
async function avRefresh() {
  if (!AVS.pid || AVS.loading) return;
  AVS.loading = true;
  try {
    const snap = await onServer1(() => F.get(F.r(`avatars/${AVS.hid}/${AVS.pid}`)));
    AVS.prof = snap.val() || {};
    avNoteLevel(AVS.prof);
    avSyncLook();
    if (me) render();
    if (AVS.open) renderAvModal();
  } catch (e) { /* 다음에 다시 */ } finally { AVS.loading = false; }
}
/** 방에 올려 둔 내 모습이 다르면 고쳐요 (레벨이 오르면 상대 화면에도 바로) */
function avSyncLook() {
  if (!me || !AVS.prof || !R || !R.players[uid]) return;
  const look = avLook(AVS.prof), cur = R.players[uid].av || {};
  if (['c', 'e', 'h', 'a', 'f', 'b', 'lv'].some((k) => cur[k] !== look[k])) F.update(F.r(`rooms/${me.code}/players/${uid}`), { av: look }).catch(() => {});
}
/** 레벨 업 축하 (기기마다 마지막으로 본 레벨을 기억) */
function avNoteLevel(prof, silent) {
  if (!AVS.pid) return;
  const key = `byeol.avlv.${AVS.hid}.${AVS.pid}`;
  const lv = avLevel(prof && prof.earned).lv, before = Number(store.getItem(key)) || 0;
  store.setItem(key, String(lv));
  if (silent || !before || lv <= before) return;
  const grew = avStage(lv) > avStage(before);
  sfx('levelup');
  celebrateOnce('lv-' + AVS.pid + '-' + lv, grew ? 140 : 70);
  toast(grew ? `🎉 레벨 업! Lv.${lv} — ${avStageName(lv)}로 자랐어요!` : `🎉 레벨 업! 이제 Lv.${lv}예요`, 4000);
}
/** 이 방에서 받은 코인 */
function myCoinTotal() { return Object.values((R && R.coins) || {}).reduce((t, v) => t + (Number(v && v[uid]) || 0), 0); }
function lastCoinGain() {
  if (!R || !R.coins || !R.meta) return 0;
  const k = R.meta.state === 'finished' ? 'end' : 'r' + R.meta.round;
  const fromRound = R.coins['r' + R.meta.round] ? Number(R.coins['r' + R.meta.round][uid]) || 0 : 0;
  return k === 'end' ? fromRound + (R.coins.end ? Number(R.coins.end[uid]) || 0 : 0) : fromRound;
}

/** 지금 코인·레벨로 살 수 있는데 아직 없는 아이템 */
function avBuyable(p, slot) {
  const L = avLevel(p.earned), coins = avCoins(p);
  return AV_SLOTS.filter((x) => !slot || x.k === slot).flatMap((x) => AV_ITEMS[x.k].filter((it) => it.p > 0 && !avOwns(p, x.k, it.id) && (it.lv || 1) <= L.lv && it.p <= coins));
}
/** 다음 목표: 레벨은 되는데 코인이 모자란 가장 싼 아이템, 없으면 레벨이 모자란 가장 가까운 아이템 */
function avGoal(p) {
  const L = avLevel(p.earned), coins = avCoins(p);
  const all = AV_SLOTS.flatMap((x) => AV_ITEMS[x.k].filter((it) => it.p > 0 && !avOwns(p, x.k, it.id)).map((it) => ({ ...it, slot: x.k })));
  const money = all.filter((it) => (it.lv || 1) <= L.lv && it.p > coins).sort((a, b) => a.p - b.p)[0];
  if (money) return `🎯 다음 목표: <b>${esc(money.n)}</b>까지 코인 <b>${money.p - coins}개</b> 더!`;
  const lock = all.filter((it) => (it.lv || 1) > L.lv).sort((a, b) => a.lv - b.lv || b.r - a.r)[0];
  if (lock) return `🔒 <b>Lv.${lock.lv}</b>부터 <b>${jo(lock.n, '을', '를')}</b> 살 수 있어요!`;
  return '';
}
function tierTag(it) { const r = avTierOfItem(it); return r ? `<i class="it-tier r${r}">${AV_TIERS[r].n}</i>` : ''; }

function avCardHtml() {
  if (!me || !R || !R.meta || !R.meta.hallId) return '';
  if (!AVS.pid) {
    return `<div class="av-card empty">${avatarHtml(avGuest(me.name), { size: 64 })}
      <div class="avc-txt"><b>내 캐릭터를 만들어 봐요</b><small>캐릭터 아이디를 연결하면 경기할 때마다 코인이 쌓여요. 코인으로 꾸미고, 많이 모을수록 캐릭터가 자라요!</small></div>
      <button class="btn small" type="button" data-av="connect">캐릭터 연결</button></div>`;
  }
  const p = AVS.prof;
  if (!p) return `<div class="av-card">${avatarHtml(playerLook(R.players[uid]), { size: 64 })}<div class="avc-txt"><b>${esc(AVS.pid)}</b><small>캐릭터 불러오는 중…</small></div></div>`;
  const L = avLevel(p.earned), look = avLook(p), got = lastCoinGain();
  const nextSt = AV_STAGES[avStage(L.lv) + 1];
  const can = avBuyable(p).length;
  return `<div class="av-card">${avatarHtml(look, { size: 92 })}
    <div class="avc-txt">
      <div class="avc-name"><b>${esc(AVS.pid)}</b><span class="avc-lv">Lv.${L.lv} ${avStageName(L.lv)}</span>${avTitleHtml(look)}</div>
      <div class="xp-bar" title="경험치 ${L.xp}"><i style="width:${Math.round(L.pct * 100)}%"></i></div>
      <small>${L.lv >= AV_MAX_LV ? '최고 레벨!' : `다음 레벨까지 코인 ${L.next - L.xp}개`}${nextSt ? ` · Lv.${nextSt.from}에 ${nextSt.n}로 자라요` : ''}</small>
      <div class="avc-coins">${coinHtml(avCoins(p))}${got ? `<span class="coin-gain">+${got} 받았어요!</span>` : ''}${can ? `<span class="can-buy">🛍 지금 살 수 있는 아이템 ${can}개!</span>` : ''}</div>
    </div>
    <button class="btn go small ${can ? 'has-new' : ''}" type="button" data-av="shop">꾸미기${can ? `<i class="buy-n">${can}</i>` : ''}</button></div>`;
}
function renderAvCards() {
  const h = avCardHtml();
  ['avCardLobby', 'avCardStand'].forEach((id) => {
    const el = $(id);
    if (el.dataset.html !== h) { el.dataset.html = h; el.innerHTML = h; }
    el.classList.toggle('hidden', !h);
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-av]');
  if (!b) return;
  const a = b.dataset.av;
  if (a === 'connect') openAvModal('login');
  else if (a === 'shop') openAvModal('shop');
  else if (a === 'slot') { AVS.slot = b.dataset.slot; AVS.pick = null; renderAvModal(); }
  else if (a === 'item') avTapItem(AVS.slot, b.dataset.id);
  else if (a === 'buy') avBuy();
  else if (a === 'login') avConnect();
});

function openAvModal(mode) {
  AVS.open = true; AVS.mode = mode; AVS.pick = null;
  $('avModal').classList.remove('hidden');
  renderAvModal();
  if (mode === 'shop') avRefresh();
}
function closeAvModal() {
  AVS.open = false;
  $('avModal').classList.add('hidden');
  if (me) F.keepOnly([F.serverOfCode(me.code)]);
}
$('btnCloseAv').onclick = closeAvModal;
$('avModal').addEventListener('click', (e) => { if (e.target === $('avModal')) closeAvModal(); });

function renderAvModal() {
  if (!AVS.open) return;
  if (AVS.mode === 'login' || !AVS.pid) {
    const sv = avSaved();
    $('avBody').innerHTML = `<div class="av-login">
      <h2>캐릭터 연결하기</h2>
      <p class="muted">처음이면 <b>새 아이디</b>와 <b>비밀번호 4자리</b>를 정해요. 다음부터는 같은 아이디·비밀번호로 들어오면 코인과 캐릭터가 그대로예요.</p>
      <label class="field">캐릭터 아이디<input id="avLId" maxlength="10" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="한글·영문·숫자 2~10자" value="${esc(sv && sv.hid === AVS.hid ? sv.pid : '')}"></label>
      <label class="field">비밀번호<input id="avLPin" inputmode="numeric" maxlength="4" type="password" autocomplete="off" placeholder="숫자 4자리"></label>
      <button class="btn go big" type="button" data-av="login">${AVS.pendingNew ? '새 캐릭터 만들기' : '연결하기'}</button>
      <p id="avLErr" class="err"></p></div>`;
    $('avLId').oninput = () => { AVS.pendingNew = ''; };
    return;
  }
  const p = AVS.prof;
  if (!p) { $('avBody').innerHTML = '<p class="muted center">캐릭터 불러오는 중…</p>'; return; }
  const L = avLevel(p.earned), coins = avCoins(p);
  const eq = { ...AV_DEFAULT, ...(p.eq || {}) };
  const pick = AVS.pick;
  const preview = { ...eq, ...(pick ? { [pick.slot]: pick.id } : {}), lv: L.lv };
  const slot = AVS.slot;
  const st = avStage(L.lv);
  const road = AV_STAGES.map((x, i) => `<span class="road-st ${i === st ? 'now' : i < st ? 'done' : ''}">${avatarHtml({ ...eq, b: 'none', f: 'none', lv: x.from }, { size: 40 })}<small>Lv.${x.from}<br>${x.n}</small></span>`).join('<i class="road-ar"></i>');
  const items = AV_ITEMS[slot].map((it) => {
    const own = avOwns(p, slot, it.id), on = eq[slot] === it.id, locked = (it.lv || 1) > L.lv;
    const can = !own && !locked && it.p <= coins;
    const look = { ...eq, [slot]: it.id, lv: L.lv };
    if (slot !== 'b' && slot !== 'f') { look.b = 'none'; look.f = 'none'; }
    if (slot === 'f' && look.b === 'none') look.b = 'stars';
    const tag = on ? '<em class="it-on">착용 중</em>' : own ? '<em class="it-own">내 것</em>' : locked ? `<em class="it-lock">🔒 Lv.${it.lv}</em>` : `<em class="it-price">${coinHtml(it.p)}</em>`;
    return `<button class="shop-it r${avTierOfItem(it)} ${on ? 'on' : ''} ${can ? 'can' : ''} ${pick && pick.slot === slot && pick.id === it.id ? 'pick' : ''} ${locked ? 'locked' : ''}" type="button" data-av="item" data-id="${it.id}">
      ${tierTag(it)}${avatarHtml(look, { size: 66, still: avTierOfItem(it) < 2 && slot !== 'b' && slot !== 'f' })}<b>${esc(it.n)}</b>${tag}</button>`;
  }).join('');
  const [dexOwn, dexAll] = avCollection(p);
  const goal = avGoal(p);
  let bar = '<span class="muted">마음에 드는 걸 눌러 보세요. 내 것은 바로 입어요!</span>';
  if (pick) {
    const it = avItem(pick.slot, pick.id);
    if ((it.lv || 1) > L.lv) bar = `<span>🔒 <b>${esc(it.n)}</b>은(는) <b>Lv.${it.lv}</b>부터 살 수 있어요. 경기를 더 하면 레벨이 올라요!</span>`;
    else if (coins < it.p) bar = `<span>코인이 <b>${it.p - coins}개</b> 모자라요. 경기에서 이기면 코인을 더 받아요!</span>`;
    else bar = `<span>${tierTag(it)} <b>${esc(it.n)}</b> 미리 보는 중</span><button class="btn go" type="button" data-av="buy" ${AVS.busy ? 'disabled' : ''}>${coinHtml(it.p)} 사기</button>`;
  }
  $('avBody').innerHTML = `<div class="shop">
    <div class="shop-stage">
      <div class="shop-hero">${avatarHtml(preview, { size: 190 })}</div>
      <div class="shop-who"><b>${esc(AVS.pid)}</b> <span class="avc-lv">Lv.${L.lv} ${avStageName(L.lv)}</span></div>
      <div class="shop-title">${avTitleHtml(preview) || '<span class="muted small">아이템을 입으면 칭호가 생겨요</span>'} <small>꾸미기 점수 <b>${avScore(preview)}</b></small></div>
      <div class="xp-bar"><i style="width:${Math.round(L.pct * 100)}%"></i></div>
      <div class="shop-coins">${coinHtml(coins)} <small>모은 코인 ${L.xp}개</small></div>
      <div class="road">${road}</div>
      <div class="shop-dex"><span>📖 아이템 도감 <b>${dexOwn}</b> / ${dexAll}</span><div class="xp-bar"><i style="width:${Math.round(dexOwn / dexAll * 100)}%"></i></div></div>
    </div>
    <div class="shop-main">
      <div class="shop-tabs">${AV_SLOTS.map((x) => { const n = avBuyable(p, x.k).length; return `<button class="tab ${x.k === slot ? 'on' : ''}" type="button" data-av="slot" data-slot="${x.k}">${x.n}${n ? `<i class="tab-n">${n}</i>` : ''}</button>`; }).join('')}</div>
      ${goal ? `<div class="shop-goal">${goal}</div>` : ''}
      <div class="shop-grid">${items}</div>
      <div class="shop-bar">${bar}</div>
      <p class="muted small shop-rule">코인 받는 법: 이기면 ${COIN.W} · 비기면 ${COIN.D} · 져도 ${COIN.L} · 부전승 ${COIN.B} (⭐골든 라운드는 2배) · 리그 1~3등 보너스 ${COIN.top.join('/')} · 최종 우승 +${COIN.champ}</p>
    </div></div>`;
}

async function avTapItem(slot, id) {
  const p = AVS.prof;
  if (!p || AVS.busy) return;
  if (!avOwns(p, slot, id)) { AVS.pick = { slot, id }; sfx('click'); return renderAvModal(); }
  AVS.pick = null;
  const eq = { ...AV_DEFAULT, ...(p.eq || {}) };
  if (eq[slot] === id) return renderAvModal();
  AVS.busy = true;
  try {
    await onServer1(() => F.update(F.r(`avatars/${AVS.hid}/${AVS.pid}`), { [`eq/${slot}`]: id }));
    p.eq = { ...(p.eq || {}), [slot]: id };
    sfx('pop');
    avSyncLook();
  } catch (e) { toast(F.friendlyError(e)); } finally { AVS.busy = false; renderAvModal(); renderAvCards(); }
}
async function avBuy() {
  const p = AVS.prof, pick = AVS.pick;
  if (!p || !pick || AVS.busy) return;
  const it = avItem(pick.slot, pick.id);
  if (!it || avCoins(p) < it.p || (it.lv || 1) > avLevel(p.earned).lv) return;
  AVS.busy = true; renderAvModal();
  const spent = (Number(p.spent) || 0) + it.p;
  try {
    await onServer1(() => F.update(F.r(`avatars/${AVS.hid}/${AVS.pid}`), { spent, [`owned/${pick.slot}_${pick.id}`]: true, [`eq/${pick.slot}`]: pick.id }));
    p.spent = spent; p.owned = { ...(p.owned || {}), [`${pick.slot}_${pick.id}`]: true }; p.eq = { ...(p.eq || {}), [pick.slot]: pick.id };
    AVS.pick = null;
    sfx('coin');
    toast(`✨ ${jo(it.n, '을', '를')} 샀어요!`);
    if (avTierOfItem(it) >= 2) avGetShow(it, avLook(p));
    avSyncLook();
  } catch (e) {
    toast('사지 못했어요. 코인을 다시 확인해 볼게요.');
    avRefresh();
  } finally { AVS.busy = false; renderAvModal(); renderAvCards(); }
}
/** 영웅·전설 아이템을 사면 크게 자랑해요 */
function avGetShow(it, look) {
  const r = avTierOfItem(it);
  const el = document.createElement('div');
  el.className = `av-get r${r}`;
  el.innerHTML = `<div class="ag-box"><div class="ag-rays"></div>
    <div class="ag-tier">${r >= 3 ? '👑 전설 아이템 획득!' : '💜 영웅 아이템 획득!'}</div>
    ${avatarHtml(look, { size: 210 })}
    <b class="ag-name">${esc(it.n)}</b>
    <div>${avTitleHtml(look)}</div>
    <button class="btn go big" type="button">멋져요!</button></div>`;
  el.onclick = (e) => { if (e.target === el || e.target.closest('button')) el.remove(); };
  document.body.appendChild(el);
  sfx('levelup');
  confetti(r >= 3 ? 160 : 90);
}

/** 대기실에서 캐릭터 연결 */
async function avConnect() {
  const pid = avNormId($('avLId').value), pin = $('avLPin').value.trim();
  const err = (t) => { $('avLErr').textContent = t; };
  if (!pid) return err('아이디는 한글·영문·숫자로 2~10자예요 (띄어쓰기·기호 없이).');
  if (!/^\d{4}$/.test(pin)) return err('비밀번호는 숫자 4자리예요.');
  if (!R || !R.meta || !R.meta.hallId) return err('이 방에서는 캐릭터를 쓸 수 없어요.');
  if (Object.entries(R.players).some(([id, p]) => id !== uid && p.pid === pid)) return err('이 캐릭터 아이디로 이미 다른 친구가 들어와 있어요.');
  try {
    const res = await avLogin(R.meta.hallId, pid, pin, me.name, AVS.pendingNew === pid);
    if (res.needNew) { AVS.pendingNew = pid; renderAvModal(); $('avLPin').value = pin; return $('avLErr').textContent = `${jo(pid, '은', '는')} 처음 쓰는 아이디예요. [새 캐릭터 만들기]를 누르면 만들어져요. 비밀번호를 꼭 기억해 둬요!`; }
    AVS.pendingNew = '';
    store.setItem(AV_SAVE, JSON.stringify({ hid: R.meta.hallId, pid, pin }));
    AVS.hid = R.meta.hallId; AVS.pid = pid; AVS.prof = res.prof;
    avNoteLevel(res.prof, true);
    await F.update(F.r(`rooms/${me.code}/players/${uid}`), { pid, av: avLook(res.prof) });
    sfx('levelup');
    AVS.mode = 'shop'; renderAvModal(); render();
  } catch (e) { err(e.code ? F.friendlyError(e) : e.message); }
}

/* ---------- ⚔️ 매칭 화면: 경기 시작 전에 두 캐릭터를 보여 줘요 ---------- */
let vsShownFor = '', vsTimer = null;
const rankAnimSeen = new Set();
function vsSideHtml(id, fallbackName, cls) {
  const p = R.players[id] || { name: fallbackName };
  const look = playerLook(p);
  const t = isTeamMode(room.settings) ? teamOfPlayer(p, room.settings) : null;
  const st = room.standings.find((s) => s.id === id);
  return `<div class="vs-side ${cls}">
    <div class="vs-av">${avatarHtml(look, { size: 160 })}</div>
    <div class="vs-name">${t ? teamTag(t, room.settings.teams.indexOf(t)) : ''}${esc(p.name || fallbackName)}${cls === 'me' ? ' <small>(나)</small>' : ''}</div>
    <div class="vs-meta">${look.guest ? '캐릭터 없음' : `Lv.${look.lv} ${avStageName(look.lv)}`}${st && room.round > 1 ? ` · 리그 ${st.rank}위` : ''}</div>
    ${avTitleHtml(look) ? `<div class="vs-title">${avTitleHtml(look)}</div>` : ''}</div>`;
}
function maybeShowVs() {
  if (!room || !isLive(room.state) || spectatingId) return;
  const mm = myMatchSummary();
  if (!mm) return;
  const m = R.matches[mm.id];
  if (!m || !m.vsAt || m.status !== 'playing') return;
  const left = m.vsAt - serverNow();
  const key = room.code + '|' + mm.id + '|' + m.vsAt;
  if (left <= 400 || vsShownFor === key) return;
  vsShownFor = key;
  const mine = m.black === me.playerId;
  const [a, an, b, bn] = mine ? [m.black, m.blackName, m.white, m.whiteName] : [m.white, m.whiteName, m.black, m.blackName];
  const label = m.isFinal ? (m.stage === 'semi' ? `4강 ${m.no}경기` : '결승전') : `${m.round}라운드 · ${m.no}경기`;
  const g = m.game || 'omok';
  const foot = g === 'omok' ? (mine ? '⚫ 나는 흑돌! 내가 먼저 둬요' : '⚪ 나는 백돌! 상대가 먼저 둬요') : '곧 3, 2, 1 카운트다운이 시작돼요!';
  const el = $('vsIntro');
  el.innerHTML = `<div class="vs-burst"></div>
    <div class="vs-top"><span class="vs-kicker">${m.isFinal ? 'FINAL MATCH' : m.gold ? 'GOLDEN ROUND' : 'MATCH UP!'}</span>
      <div class="vs-label">${label} · <span class="game-ico gi-${g}">${GAME_SVG[g]}</span> ${GAMES[g]}${m.star ? ' · 🌟 보너스 매치' : ''}</div></div>
    <div class="vs-row">${vsSideHtml(a, an, 'me')}<div class="vs-mid">VS</div>${vsSideHtml(b, bn, 'opp')}</div>
    <div class="vs-foot">${foot}</div>
    <div class="vs-bar"><i style="animation-duration:${Math.round(left)}ms"></i></div>`;
  el.classList.remove('hidden');
  el.classList.remove('out');
  sfx('vs');
  clearTimeout(vsTimer);
  vsTimer = setTimeout(() => hideVs(true), left);
}
function hideVs(rerender) {
  clearTimeout(vsTimer);
  const el = $('vsIntro');
  if (el.classList.contains('hidden')) return;
  el.classList.add('out');
  setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 260);
  if (rerender && me) render();
}

if (F.EMU) window.__ge = () => ge;   // 개발용 테스트에서만

init();
