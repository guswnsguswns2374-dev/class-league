/* 학생 화면 (Firebase 버전) */
import * as F from './fb.js';

const store = F.TEST ? sessionStorage : localStorage;
let uid = null;
let me = null;                 // { playerId, name, code }
let R = null;                  // DB 원본 데이터 { meta, players, presence, stats, matches }
let room = null;               // 화면용으로 가공한 방 상태
let unsubs = [];
const matchSubs = new Map();   // matchId -> unsubscribe (오목: moves, 타자: typing)
const movesCache = {};         // matchId -> moves 객체
const typingCache = {};        // matchId -> { uid: 타자 상태 }
const subLoaded = new Set();   // 첫 데이터가 도착한 경기
let spectatingId = null;
let lastRoundKey = '';
let presenceUnsub = null;
let tg = null;                 // 진행 중인 내 타자 게임 { id, game }

const board = new Board($('board'), {
  interactive: true,
  onMove: (idx) => playMove(idx),
  onPending: () => $('touchHint').classList.remove('hidden'),
});

const isLive = (state) => state === 'playing' || state === 'final';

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
  R = { meta: null, players: {}, presence: {}, stats: {}, matches: {}, resign: {}, loaded: 0 };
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
  sub('resign', 'resign');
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
  for (const u of matchSubs.values()) u();
  matchSubs.clear();
  subLoaded.clear();
  stopTyping();
  if (presenceUnsub) { presenceUnsub(); presenceUnsub = null; }
  if (me) {
    const presRef = F.r(`rooms/${me.code}/presence/${uid}`);
    F.onDisconnect(presRef).cancel().catch(() => {});
    F.remove(presRef).catch(() => {});
  }
  store.removeItem('omok.room');
  me = null; R = null; room = null; spectatingId = null; lastRoundKey = '';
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
      initial: (typingCache[m.id] || {})[me.playerId],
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

/* ---------- 데이터 처리 ---------- */
function onData() {
  if (!me || !R) return;
  if (R.metaLoaded && !R.meta) return leaveRoom('리그가 삭제됐어요.');
  if (!R.meta) return;
  if (me.leaving) return;
  if (!R.players[uid] && R.metaLoaded && R.loadedPlayersOnce) return leaveRoom('선생님이 방에서 내보냈어요.');
  if (R.players[uid]) R.loadedPlayersOnce = true;
  room = buildRoom();
  const key = `${room.round}|${R.matches && R.matches.final ? 'F' : ''}`;
  if (key !== lastRoundKey) {
    lastRoundKey = key;
    spectatingId = null;
    $('touchHint').classList.add('hidden');
  }
  // 결승전: 결승에 나가지 않는 학생은 자동으로 결승전 관전
  if (room.state === 'final' && !myMatchSummary() && R.matches.final) spectatingId = 'final';
  syncMatchSubs();
  render();
}

function buildRoom() {
  const meta = R.meta;
  const matches = Object.entries(R.matches || {})
    .map(([id, m]) => ({
      id, no: m.no, blackId: m.black, whiteId: m.white, game: m.game || 'omok', isFinal: !!m.isFinal,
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
    roundEndsAt: isLive(meta.state) ? meta.roundEndsAt || null : null,
    final: meta.final || null,
  };
}

/** 내 경기 + 관전 중인 경기의 수/점수만 구독 */
function syncMatchSubs() {
  const want = new Set();
  const mm = myMatchSummary();
  if (mm) want.add(mm.id);
  if (spectatingId) want.add(spectatingId);
  for (const [id, u] of matchSubs) {
    if (!want.has(id)) { u(); matchSubs.delete(id); delete movesCache[id]; delete typingCache[id]; subLoaded.delete(id); }
  }
  for (const id of want) {
    if (matchSubs.has(id) || !R.matches[id]) continue;
    const typing = R.matches[id].game === 'typing';
    matchSubs.set(id, F.onValue(F.r(`rooms/${me.code}/${typing ? 'typing' : 'moves'}/${id}`), (s) => {
      if (typing) {
        typingCache[id] = s.val() || {};
      } else {
        const prev = movesCache[id];
        movesCache[id] = s.val() || {};
        if (mm && id === mm.id && prev && navigator.vibrate) {
          const v = viewMatch();
          if (v && v.status === 'playing' && myColor(v) === v.turn) navigator.vibrate(60);
        }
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
  return buildGameView(id, m, movesCache[id], typingCache[id], R.players, R.presence, room.settings);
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
    setGameTag(null);
    return;
  }
  if (!room) { show('vLoading'); return; }
  setGameTag(room.settings.game);
  const st = myStanding();
  $('topInfo').innerHTML = `<span class="who">${esc(me.name)}</span>`
    + (room.round ? `<span class="pill">${room.state === 'final' ? '🏆 결승전' : `${room.round}/${room.settings.rounds} 라운드`}</span>` : '')
    + (st && room.round ? `<span class="pill gold">${st.rank}위 · ${st.score}점</span>` : '');
  $('hostNotice').classList.toggle('hidden', !(isLive(room.state) && !room.hostOnline));

  if (room.state === 'lobby') { stopTyping(); return renderLobby(); }
  if (isLive(room.state)) return renderGame();
  stopTyping();
  return renderStand();
}

function setGameTag(game) {
  $('gameTag').textContent = game ? `${GAME_ICON[game]} ${GAMES[game]}` : '오목 · 타자';
}

function renderLobby() {
  show('vLobby');
  const g = room.settings.game;
  $('lobbyHello').textContent = `${me.name}님, 입장 완료!`;
  $('lobbyGame').innerHTML = `<span class="game-ico">${GAME_ICON[g]}</span> 오늘의 종목: <b>${GAMES[g]}</b><br><small>${GAME_DESC[g]}</small>`
    + (g === 'typing' ? `<div class="lobby-rule">☔ 하늘에서 단어가 떨어져요. 땅에 닿기 전에 <b>똑같이 입력하고 Enter</b>!<br>
        💖 놓치면 하트가 줄어요 · 🔥 5콤보마다 상대에게 ⚡공격 단어!<br>하트가 먼저 다 떨어지면 지고, 시간이 끝나면 점수가 높은 사람이 이겨요.</div>` : '');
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

/** 경기가 끝났을 때 내 결과 배너 */
function resultBanner(full) {
  const pts = full.points ? full.points[me.playerId] || 0 : 0;
  const bonusTxt = full.bonus ? ` (보너스 ${full.bonus}점 포함)` : '';
  if (full.isFinal) {
    if (full.winner === me.playerId) {
      celebrateOnce('champ-' + full.id + '-' + room.code, 160);
      return { html: `👑 <b>최종 우승!</b> ${esc(full.reason)}`, cls: ' win' };
    }
    return { html: `🥈 <b>준우승!</b> 정말 잘했어요 (${esc(full.reason)})`, cls: ' lose' };
  }
  if (full.winner === me.playerId) {
    celebrateOnce('win-' + full.id);
    return { html: `🎉 <b>승리!</b> ${esc(full.reason)} · +${pts}점${bonusTxt}`, cls: ' win' };
  }
  if (full.winner) return { html: `😢 아쉽게 졌어요 (${esc(full.reason.replace(/^상대 /, ''))}) · +${pts}점`, cls: ' lose' };
  return { html: `🤝 ${esc(full.reason)} · +${pts}점`, cls: '' };
}

function renderGame() {
  if (!room || !isLive(room.state)) return;
  show('vGame');
  const isFinalState = room.state === 'final';
  const mm = myMatchSummary();
  const isBye = room.byeId === me.playerId;
  const m = viewMatch();
  const banner = $('gameBanner');
  const roundTimer = room.roundEndsAt && !(m && m.game === 'typing')
    ? ` <span class="pill">${isFinalState ? '결승' : '라운드'} 남은시간 <b data-deadline="${room.roundEndsAt}"></b></span>` : '';
  syncTyping(mm ? matchView(mm.id) : null);

  let bannerHtml = '', bannerCls = 'banner';
  if (spectatingId) {
    if (isFinalState) {
      const f = room.matches[0];
      bannerHtml = `📣 <b>결승전</b> 응원 중! ${f ? `${esc(f.blackName)} vs ${esc(f.whiteName)}` : ''}${roundTimer}`;
      bannerCls += ' final';
    } else {
      bannerHtml = `👀 관전 중이에요${roundTimer}`;
      bannerCls += ' watch';
    }
  } else if (mm) {
    const full = matchView(mm.id);
    const pre = full && full.isFinal ? '🏆 결승전 · ' : '';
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
  } else if (isBye) {
    bannerHtml = `☕ 이번 라운드는 <b>부전승</b>이에요 (+${room.settings.byePts}점)! 친구들 경기를 관전해 보세요.${roundTimer}`;
    bannerCls += ' bye';
  } else {
    bannerHtml = `🙋 이번 라운드가 끝나면 다음 라운드부터 참여해요. 지금은 관전할 수 있어요.${roundTimer}`;
  }
  banner.className = bannerCls;
  banner.innerHTML = bannerHtml;

  const typing = !!m && m.game === 'typing';
  $('boardCol').classList.toggle('hidden', !m || typing);
  $('typingCol').classList.toggle('hidden', !typing);
  const title = m ? `${m.isFinal ? '🏆 결승전' : `${m.round}라운드 · ${m.no}경기`}${spectatingId ? ' (관전)' : ''}` : '';
  const canLeaveWatch = !!spectatingId && !isFinalState;
  if (typing) {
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
    $('matchHead').innerHTML = `<div class="match-title">${title} · ${m.moveCount}수</div>
      <div class="plates">${playerPlate(m, 1)}<span class="vs">VS</span>${playerPlate(m, 2)}</div>
      ${m.status === 'done' ? `<div class="result-line">${m.winner ? `${esc(m.winner === m.black.id ? m.black.name : m.white.name)} 승리` : '무승부'} · ${esc(m.reason)} · ${fmtTime(m.duration)}</div>` : ''}`;
    const resigned = !!(R.resign && R.resign[m.id]);
    board.setState({
      board: m.board, lastMove: m.lastMove, winLine: m.winLine,
      canMove: !spectatingId && m.status === 'playing' && !m.pendingWin && !resigned && color === m.turn,
      myColor: color,
    });
    $('btnResign').classList.toggle('hidden', !!spectatingId || m.status !== 'playing' || resigned);
    if (spectatingId || m.status !== 'playing' || resigned) resetResignBtn();
    $('btnBackList').classList.toggle('hidden', !canLeaveWatch);
  }

  const myDone = mm && R.matches[mm.id] && R.matches[mm.id].status === 'done';
  const canWatch = !isFinalState && (!mm || myDone || spectatingId);
  $('watchList').classList.toggle('hidden', !canWatch);
  if (canWatch) {
    const list = room.matches.filter((x) => !mm || x.id !== mm.id);
    const nm = (x, c) => (x.game === 'typing' ? '' : c) + esc(c === '⚫' ? x.blackName : x.whiteName);
    $('watchList').innerHTML = `<h3>관전하기</h3>` + (list.length
      ? list.map((x) => `<button class="watch-item ${x.id === spectatingId ? 'active' : ''}" data-id="${x.id}">
          <span class="wno">${x.no}경기</span>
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

  $('liveStandings').innerHTML = standingsTable(room.standings, { meId: me.playerId, round: room.round, showResults: false, compact: true });
  tickDeadlines();
}

function renderStand() {
  show('vStand');
  const st = myStanding();
  const finished = room.state === 'finished';
  const fin = room.final;
  const lastRes = st && st.results.length ? st.results[st.results.length - 1] : null;
  const resText = lastRes && lastRes.round === room.round
    ? { W: `🎉 ${room.round}라운드 승리! (+${lastRes.pts}점)`, L: `😢 ${room.round}라운드 패배 (+${lastRes.pts}점)`, D: `🤝 ${room.round}라운드 무승부 (+${lastRes.pts}점)`, B: `☕ ${room.round}라운드 부전승 (+${lastRes.pts}점)`, '-': `${room.round}라운드 미참여` }[lastRes.type]
    : '';
  if (finished) {
    celebrateOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), fin ? 160 : 120);
    const myFinal = fin && fin.championId === me.playerId ? ' · 👑 <b>최종 우승!</b>'
      : fin && fin.runnerUpId === me.playerId ? ' · 🥈 <b>준우승</b>' : '';
    $('standHead').innerHTML = `${fin ? championHtml(fin) : '<h1>🏁 리그 종료!</h1>'}
      ${podium(room.standings)}
      ${st ? `<p class="my-final">리그 성적: 나는 <b>${st.rank}위</b> · ${st.score}점 · ${st.wins}승 ${st.draws}무 ${st.losses}패${myFinal}</p>` : ''}
      ${fin ? '' : '<p class="muted">선생님이 1·2위 <b>결승전</b>을 열면 자동으로 결승전 화면으로 바뀌어요 🏆</p>'}`;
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
