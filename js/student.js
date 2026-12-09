/* 학생 화면 (Firebase 버전) */
import * as F from './fb.js';

const store = F.TEST ? sessionStorage : localStorage;
let uid = null;
let me = null;                 // { playerId, name, code }
let R = null;                  // DB 원본 데이터 { meta, players, presence, stats, matches }
let room = null;               // 화면용으로 가공한 방 상태
let unsubs = [];
const moveSubs = new Map();    // matchId -> unsubscribe
const movesCache = {};         // matchId -> moves 객체
let spectatingId = null;
let lastRound = -1;
let presenceUnsub = null;

const board = new Board($('board'), {
  interactive: true,
  onMove: (idx) => playMove(idx),
  onPending: () => $('touchHint').classList.remove('hidden'),
});

/* ---------- 시작 ---------- */
async function init() {
  if (!F.isConfigured()) return F.showConfigError();
  try {
    uid = await F.signIn(F.TEST);
  } catch (e) {
    $('vLoading').textContent = '접속 실패: ' + F.friendlyError(e);
    return;
  }
  const params = new URLSearchParams(location.search);
  if (params.get('code')) $('inCode').value = params.get('code');
  const saved = store.getItem('omok.room');
  if (saved) {
    try {
      const snap = await F.get(F.r(`rooms/${saved}/players/${uid}`));
      if (snap.exists()) return enterRoom(saved, snap.val().name);
    } catch (e) { /* 방이 사라졌으면 무시 */ }
    store.removeItem('omok.room');
  }
  render();
}

/* ---------- 입장 ---------- */
$('btnJoin').onclick = async () => {
  const code = $('inCode').value.trim();
  const name = $('inName').value.replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!code || !name) { $('joinErr').textContent = '참가 코드와 이름을 모두 입력해 주세요.'; return; }
  if (!/^\d{4}$/.test(code)) { $('joinErr').textContent = '참가 코드는 숫자 4자리예요.'; return; }
  $('btnJoin').disabled = true;
  try {
    const meta = (await F.get(F.r(`rooms/${code}/meta`))).val();
    if (!meta) throw new Error('참가 코드를 찾을 수 없어요. 다시 확인해 주세요.');
    if (meta.state === 'finished') throw new Error('이미 끝난 리그예요.');
    if ((await F.get(F.r(`rooms/${code}/kicked/${uid}`))).exists()) throw new Error('선생님이 내보낸 상태예요.');
    const players = (await F.get(F.r(`rooms/${code}/players`))).val() || {};
    if (Object.entries(players).some(([id, p]) => id !== uid && p.name === name)) throw new Error('이미 사용 중인 이름이에요. 다른 이름을 써 주세요.');
    if (Object.keys(players).length >= 60) throw new Error('인원이 가득 찼어요.');
    await F.set(F.r(`rooms/${code}/players/${uid}`), { name, joinedAt: F.serverTimestamp() });
    $('joinErr').textContent = '';
    enterRoom(code, name);
  } catch (e) {
    $('joinErr').textContent = e.code ? F.friendlyError(e) : e.message;
  } finally {
    $('btnJoin').disabled = false;
  }
};
$('inName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
$('inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('inName').focus(); });

function enterRoom(code, name) {
  me = { playerId: uid, name, code };
  store.setItem('omok.room', code);
  R = { meta: null, players: {}, presence: {}, stats: {}, matches: {}, loaded: 0 };
  const base = `rooms/${code}`;
  const sub = (path, key) => unsubs.push(F.onValue(F.r(`${base}/${path}`), (s) => {
    R[key] = s.val() || (key === 'meta' ? null : {});
    if (key === 'meta') R.metaLoaded = true;
    onData();
  }));
  sub('meta', 'meta');
  sub('players', 'players');
  sub('presence', 'presence');
  sub('stats', 'stats');
  sub('matches', 'matches');
  unsubs.push(F.onValue(F.r(`${base}/kicked/${uid}`), (s) => { if (s.val()) leaveRoom('선생님이 방에서 내보냈어요.'); }));

  // 접속 상태 표시 (창을 닫거나 인터넷이 끊기면 자동으로 지워짐)
  const presRef = F.r(`${base}/presence/${uid}`);
  presenceUnsub = F.onValue(F.r('.info/connected'), async (s) => {
    if (s.val() !== true || !me) return;
    await F.onDisconnect(presRef).remove();
    F.set(presRef, true).catch(() => {});
  });
}

function leaveRoom(message) {
  unsubs.forEach((u) => u()); unsubs = [];
  for (const u of moveSubs.values()) u();
  moveSubs.clear();
  if (presenceUnsub) { presenceUnsub(); presenceUnsub = null; }
  if (me) {
    const presRef = F.r(`rooms/${me.code}/presence/${uid}`);
    F.onDisconnect(presRef).cancel().catch(() => {});
    F.remove(presRef).catch(() => {});
  }
  store.removeItem('omok.room');
  me = null; R = null; room = null; spectatingId = null; lastRound = -1;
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

$('btnResign').onclick = async () => {
  const m = viewMatch();
  if (!m || spectatingId) return;
  if (!confirm('정말 기권할까요? 이번 경기는 패배가 돼요.')) return;
  try { await F.set(F.r(`rooms/${me.code}/resign/${m.id}`), uid); toast('기권했어요.'); } catch (e) { toast(F.friendlyError(e)); }
};

$('btnBackList').onclick = () => { spectatingId = null; syncMoveSubs(); render(); };

async function playMove(idx) {
  const m = viewMatch();
  if (!m || spectatingId || m.status !== 'playing' || m.pendingWin) return;
  if (myColor(m) !== m.turn) return toast('상대 차례예요.');
  if (Number(m.board[idx])) return;
  try {
    await F.set(F.r(`rooms/${me.code}/moves/${m.id}/${pad3(m.moveCount)}`), { i: idx, t: F.serverTimestamp() });
  } catch (e) {
    toast('지금은 둘 수 없어요.');
  }
}

/* ---------- 데이터 처리 ---------- */
function onData() {
  if (!me || !R) return;
  if (R.metaLoaded && !R.meta) return leaveRoom('리그가 삭제됐어요.');
  if (!R.meta) return;
  if (me.leaving) return;
  if (!R.players[uid] && R.metaLoaded && R.loadedPlayersOnce) return leaveRoom('선생님이 방에서 내보냈어요.');
  if (R.players[uid]) R.loadedPlayersOnce = true;
  room = buildRoom();
  if (room.round !== lastRound) {
    lastRound = room.round;
    spectatingId = null;
    $('touchHint').classList.add('hidden');
  }
  syncMoveSubs();
  render();
}

function buildRoom() {
  const meta = R.meta;
  const matches = Object.entries(R.matches || {})
    .map(([id, m]) => ({
      id, no: m.no, blackId: m.black, whiteId: m.white,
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
    standings: computeStandings(R.players, R.stats, R.presence, meta.prevRanks),
    roundEndsAt: meta.state === 'playing' ? meta.roundEndsAt || null : null,
  };
}

function syncMoveSubs() {
  const want = new Set();
  const mm = myMatchSummary();
  if (mm) want.add(mm.id);
  if (spectatingId) want.add(spectatingId);
  for (const [id, u] of moveSubs) if (!want.has(id)) { u(); moveSubs.delete(id); delete movesCache[id]; }
  for (const id of want) {
    if (moveSubs.has(id)) continue;
    moveSubs.set(id, F.onValue(F.r(`rooms/${me.code}/moves/${id}`), (s) => {
      const prev = movesCache[id];
      movesCache[id] = s.val() || {};
      if (mm && id === mm.id && prev && navigator.vibrate) {
        const v = viewMatch();
        if (v && v.status === 'playing' && myColor(v) === v.turn) navigator.vibrate(60);
      }
      if (room && room.state === 'playing') renderGame();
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
  return buildMatchView(id, m, movesCache[id], R.players, R.presence, room.settings);
}
function myColor(m) { return m.black.id === me.playerId ? 1 : m.white.id === me.playerId ? 2 : 0; }
function viewMatch() {
  if (spectatingId) return matchView(spectatingId);
  const mm = myMatchSummary();
  return mm ? matchView(mm.id) : null;
}
function myStanding() { return room && me ? room.standings.find((s) => s.id === me.playerId) : null; }

function show(id) {
  for (const v of ['vLoading', 'vJoin', 'vLobby', 'vGame', 'vStand']) $(v).classList.toggle('hidden', v !== id);
}

/* ---------- 화면 그리기 ---------- */
function render() {
  if (!me) {
    show('vJoin');
    $('topInfo').innerHTML = '';
    $('hostNotice').classList.add('hidden');
    return;
  }
  if (!room) { show('vLoading'); return; }
  const st = myStanding();
  $('topInfo').innerHTML = `<span class="who">${esc(me.name)}</span>`
    + (room.round ? `<span class="pill">${room.round}/${room.settings.rounds} 라운드</span>` : '')
    + (st && room.round ? `<span class="pill gold">${st.rank}위 · ${st.score}점</span>` : '');
  $('hostNotice').classList.toggle('hidden', !(room.state === 'playing' && !room.hostOnline));

  if (room.state === 'lobby') return renderLobby();
  if (room.state === 'playing') return renderGame();
  return renderStand();
}

function renderLobby() {
  show('vLobby');
  $('lobbyHello').textContent = `${me.name}님, 입장 완료!`;
  $('lobbyCount').textContent = `${room.players.length}명`;
  $('lobbyPlayers').innerHTML = room.players
    .map((p) => `<span class="chip ${p.id === me.playerId ? 'me' : ''} ${p.connected ? '' : 'off'}">${esc(p.name)}</span>`).join('');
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

function renderGame() {
  if (!room || room.state !== 'playing') return;
  show('vGame');
  const mm = myMatchSummary();
  const isBye = room.byeId === me.playerId;
  const m = viewMatch();
  const banner = $('gameBanner');
  const roundTimer = room.roundEndsAt ? ` <span class="pill">라운드 남은시간 <b data-deadline="${room.roundEndsAt}"></b></span>` : '';

  let bannerHtml = '', bannerCls = 'banner';
  if (spectatingId) {
    bannerHtml = `👀 관전 중이에요${roundTimer}`;
    bannerCls += ' watch';
  } else if (mm) {
    const full = matchView(mm.id);
    if (!full) bannerHtml = '경기 불러오는 중...';
    else if (full.status === 'playing' && full.pendingWin) {
      bannerHtml = '🎯 오목 완성! 판정 중...';
    } else if (full.status === 'playing') {
      const mine = myColor(full) === full.turn;
      const oppName = myColor(full) === 1 ? full.white.name : full.black.name;
      bannerHtml = mine
        ? `🟢 <b>내 차례예요!</b> 돌을 놓으세요 ${full.turnDeadline ? `<span class="timer big" data-deadline="${full.turnDeadline}" data-format="sec"></span>` : ''}${roundTimer}`
        : `⏳ ${esc(oppName)}님이 생각 중...${roundTimer}`;
      bannerCls += mine ? ' myturn' : '';
    } else {
      const pts = full.points ? full.points[me.playerId] || 0 : 0;
      if (full.winner === me.playerId) {
        celebrateOnce('win-' + full.id);
        bannerHtml = `🎉 <b>승리!</b> ${esc(full.reason)} · +${pts}점${full.bonus ? ` (빠른 승리 보너스 ${full.bonus}점 포함)` : ''}`;
        bannerCls += ' win';
      } else if (full.winner) {
        bannerHtml = `😢 아쉽게 졌어요 (${esc(full.reason)}) · +${pts}점`;
        bannerCls += ' lose';
      } else {
        bannerHtml = `🤝 ${esc(full.reason)} · +${pts}점`;
      }
      bannerHtml += ' <span class="muted">— 다른 친구들 경기를 관전해 보세요!</span>';
    }
  } else if (isBye) {
    bannerHtml = `☕ 이번 라운드는 <b>부전승</b>이에요 (+${room.settings.byePts}점)! 친구들 경기를 관전해 보세요.${roundTimer}`;
    bannerCls += ' bye';
  } else {
    bannerHtml = `🙋 이번 라운드가 끝나면 다음 라운드부터 참여해요. 지금은 관전할 수 있어요.${roundTimer}`;
  }
  banner.className = bannerCls;
  banner.innerHTML = bannerHtml;

  $('boardCol').classList.toggle('hidden', !m);
  if (m) {
    const color = spectatingId ? 0 : myColor(m);
    $('matchHead').innerHTML = `<div class="match-title">${m.round}라운드 · ${m.no}경기${spectatingId ? ' (관전)' : ''} · ${m.moveCount}수</div>
      <div class="plates">${playerPlate(m, 1)}<span class="vs">VS</span>${playerPlate(m, 2)}</div>
      ${m.status === 'done' ? `<div class="result-line">${m.winner ? `${esc(m.winner === m.black.id ? m.black.name : m.white.name)} 승리` : '무승부'} · ${esc(m.reason)} · ${fmtTime(m.duration)}</div>` : ''}`;
    board.setState({
      board: m.board, lastMove: m.lastMove, winLine: m.winLine,
      canMove: !spectatingId && m.status === 'playing' && !m.pendingWin && color === m.turn,
      myColor: color,
    });
    $('btnResign').classList.toggle('hidden', !!spectatingId || m.status !== 'playing');
    $('btnBackList').classList.toggle('hidden', !spectatingId);
  }

  const myDone = mm && R.matches[mm.id] && R.matches[mm.id].status === 'done';
  const canWatch = !mm || myDone || spectatingId;
  $('watchList').classList.toggle('hidden', !canWatch);
  if (canWatch) {
    const list = room.matches.filter((x) => !mm || x.id !== mm.id);
    $('watchList').innerHTML = `<h3>관전하기</h3>` + (list.length
      ? list.map((x) => `<button class="watch-item ${x.id === spectatingId ? 'active' : ''}" data-id="${x.id}">
          <span class="wno">${x.no}경기</span>
          <span class="wnames">⚫${esc(x.blackName)} vs ⚪${esc(x.whiteName)}</span>
          <span class="wstat ${x.status}">${x.status === 'playing' ? '진행 중' : (x.winner ? `${esc(x.winner === x.blackId ? x.blackName : x.whiteName)} 승` : '무승부')}</span>
        </button>`).join('')
      : '<p class="muted">관전할 다른 경기가 없어요.</p>')
      + (spectatingId && mm ? `<button class="btn ghost small" id="btnMyGame">내 경기 보기</button>` : '');
    $('watchList').querySelectorAll('.watch-item').forEach((b) => {
      b.onclick = () => { spectatingId = b.dataset.id; syncMoveSubs(); render(); };
    });
    const my = $('btnMyGame');
    if (my) my.onclick = () => $('btnBackList').click();
  }

  $('liveStandings').innerHTML = standingsTable(room.standings, { meId: me.playerId, round: room.round, showResults: false, compact: true });
  tickDeadlines();
}

function renderStand() {
  show('vStand');
  const st = myStanding();
  const finished = room.state === 'finished';
  const lastRes = st && st.results.length ? st.results[st.results.length - 1] : null;
  const resText = lastRes && lastRes.round === room.round
    ? { W: `🎉 ${room.round}라운드 승리! (+${lastRes.pts}점)`, L: `😢 ${room.round}라운드 패배 (+${lastRes.pts}점)`, D: `🤝 ${room.round}라운드 무승부 (+${lastRes.pts}점)`, B: `☕ ${room.round}라운드 부전승 (+${lastRes.pts}점)`, '-': `${room.round}라운드 미참여` }[lastRes.type]
    : '';
  if (finished) {
    celebrateOnce('final-' + room.code + '-' + room.round, 120);
    $('standHead').innerHTML = `<h1>🏁 리그 종료!</h1>
      ${podium(room.standings)}
      ${st ? `<p class="my-final">나는 <b>${st.rank}위</b> · ${st.score}점 · ${st.wins}승 ${st.draws}무 ${st.losses}패</p>` : ''}`;
  } else {
    $('standHead').innerHTML = `<h1>${room.round}라운드 종료</h1>
      <p class="round-res">${resText}</p>
      ${st ? `<p class="my-rank">현재 <b>${st.rank}위</b> · ${st.score}점 ${rankDelta(st, room.round)}</p>` : ''}
      <p class="muted">선생님이 ${room.round + 1}라운드를 시작할 때까지 기다려 주세요 (총 ${room.settings.rounds}라운드)</p>`;
  }
  $('standTable').innerHTML = standingsTable(room.standings, { meId: me.playerId, round: room.round, showDelta: !finished });
  const hist = st ? st.results : [];
  $('myHistory').innerHTML = `<h3>내 경기 기록</h3>` + (hist.length
    ? `<ul class="history">${hist.map((r) => `<li><span class="r r-${r.type === '-' ? 'x' : r.type}">${RESULT_LABEL[r.type]}</span> ${r.round}라운드 ${r.opp ? `vs ${esc(r.opp)}` : (r.type === 'B' ? '부전승' : '')} <b>+${r.pts}</b></li>`).join('')}</ul>`
    : '<p class="muted">아직 기록이 없어요.</p>');
}

init();
