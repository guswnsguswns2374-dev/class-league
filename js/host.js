/* 선생님(호스트) 화면 (Firebase 버전) — 이 화면이 심판 역할(매칭, 승패 판정, 시간, 점수)을 합니다. */
import * as F from './fb.js';

let uid = null;
let code = null;
let R = null;                 // DB 원본 { meta, players, presence, stats, matches, moves, resign, typing }
let room = null;              // 화면용 가공 데이터
let unsubs = [];
let active = false;           // 이 창이 심판인지 (다른 창에서 진행 중이면 false)
const mySession = Math.random().toString(36).slice(2);
let hostResumedAt = 0;
const ending = new Set();     // 종료 처리 중인 경기
const matchCache = {};
const miniBoards = {};
let gridKey = '';
let watchId = null;
let watchBoard = null;
let tickTimer = null;

/* ---------- 설정 폼 ---------- */
const FIELDS = [
  { k: 'rounds', label: '총 라운드 수', unit: '라운드' },
  { k: 'roundTime', game: 'omok', label: '라운드 제한시간', unit: '분 (0=무제한)', step: 0.5, toUi: (v) => Math.round(v / 60 * 10) / 10, toSrv: (v) => Math.round(Number(v) * 60) },
  { k: 'moveTime', game: 'omok', label: '한 수 제한시간', unit: '초 (0=무제한, 넘기면 패배)' },
  { k: 'typingTime', game: 'typing', label: '한 판 시간', unit: '초 (30~300)' },
  { k: 'typingLevel', game: 'typing', label: '난이도', options: [[1, '🐢 쉬움 (천천히)'], [2, '🐰 보통'], [3, '🐆 어려움 (빠르게)']] },
  { k: 'winPts', label: '승리 점수', unit: '점' },
  { k: 'speedBonus', label: '승리 보너스(최대)', unit: '점' },
  { k: 'drawPts', label: '무승부 점수', unit: '점' },
  { k: 'lossPts', label: '패배(참여) 점수', unit: '점' },
  { k: 'byePts', label: '부전승 점수', unit: '점' },
];
function formHtml(prefix, settings) {
  settings = settings || DEFAULT_SETTINGS;
  const g = settings.game || 'omok';
  const pick = `<div class="game-pick">${Object.keys(GAMES).map((k) => `<label class="game-opt">
      <input type="radio" name="${prefix}_game" value="${k}" ${k === g ? 'checked' : ''}>
      <span class="game-card"><span class="game-ico">${GAME_ICON[k]}</span><b>${GAMES[k]}</b><small>${GAME_DESC[k]}</small></span>
    </label>`).join('')}</div>`;
  const fields = FIELDS.map((f) => {
    const v = f.toUi ? f.toUi(settings[f.k]) : settings[f.k];
    const ctrl = f.options
      ? `<select id="${prefix}_${f.k}">${f.options.map(([val, t]) => `<option value="${val}" ${Number(v) === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      : `<input type="number" min="0" step="${f.step || 1}" id="${prefix}_${f.k}" value="${v}"><small>${f.unit}</small>`;
    return `<label ${f.game ? `data-game="${f.game}"` : ''}>${f.label}<span class="inp">${ctrl}</span></label>`;
  }).join('');
  return `${pick}<div class="form-grid">${fields}</div>
  <p class="muted small" data-game="omok">점수 = 승리 점수 + 보너스(오목을 빨리 완성할수록 큼). 순위는 총점 → 승수 → 평균 승리시간(짧을수록 위) 순으로 정해요.</p>
  <p class="muted small" data-game="typing">☔ <b>단어 소나기</b>: 두 사람에게 같은 단어가 똑같이 떨어져요. 땅에 닿기 전에 입력하고 Enter! 놓치면 하트 💖가 줄고, 5콤보마다 상대에게 ⚡공격 단어를 보내요.
    하트가 먼저 다 떨어지면 패배(KO), 시간이 끝나면 점수가 높은 사람이 이겨요. 보너스 = KO는 빨리 이길수록, 시간 종료는 점수 차가 클수록 커요.</p>`;
}
/** 종목에 따라 필요한 칸만 보이기 */
function bindForm(prefix, box) {
  const apply = () => {
    const g = (box.querySelector(`input[name="${prefix}_game"]:checked`) || {}).value || 'omok';
    box.querySelectorAll('[data-game]').forEach((el) => el.classList.toggle('hidden', el.dataset.game !== g));
  };
  box.querySelectorAll(`input[name="${prefix}_game"]`).forEach((r) => { r.onchange = apply; });
  apply();
}
function readForm(prefix) {
  const out = {};
  const g = document.querySelector(`input[name="${prefix}_game"]:checked`);
  if (g) out.game = g.value;
  for (const f of FIELDS) {
    const el = $(`${prefix}_${f.k}`);
    if (!el || el.value === '') continue;
    out[f.k] = f.toSrv ? f.toSrv(el.value) : Number(el.value);
  }
  return out;
}
function setGameTag(game) {
  const t = $('gameTag');
  if (t) t.textContent = `${GAME_ICON[game] || ''} ${GAMES[game] || ''}`.trim();
}

/* ---------- 시작 ---------- */
async function init() {
  if (!F.isConfigured()) return F.showConfigError();
  try {
    uid = await F.signIn(false);
  } catch (e) {
    $('vLoading').textContent = '접속 실패: ' + F.friendlyError(e);
    return;
  }
  $('setupForm').innerHTML = formHtml('s', null);
  bindForm('s', $('setupForm'));
  const saved = localStorage.getItem('omok.hostRoom');
  if (saved) {
    try {
      const meta = (await F.get(F.r(`rooms/${saved}/meta`))).val();
      if (meta && meta.hostUid === uid) return enterHost(saved);
    } catch (e) { /* 무시 */ }
    localStorage.removeItem('omok.hostRoom');
  }
  render();
}

/* 이 브라우저가 만들었던 오래된 리그(12시간 이상) 기록은 자동 삭제 */
async function cleanupOldRooms() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem('omok.myRooms')) || []; } catch { list = []; }
  const keep = [];
  for (const it of list) {
    if (Date.now() - it.at > 12 * 3600 * 1000) {
      try {
        const meta = (await F.get(F.r(`rooms/${it.code}/meta`))).val();
        if (meta && meta.hostUid === uid) await F.remove(F.r(`rooms/${it.code}`));
      } catch (e) { /* 무시 */ }
    } else keep.push(it);
  }
  localStorage.setItem('omok.myRooms', JSON.stringify(keep));
}

$('btnCreate').onclick = async () => {
  $('btnCreate').disabled = true;
  try {
    await cleanupOldRooms();
    const settings = sanitizeSettings(readForm('s'));
    for (let t = 0; t < 30; t++) {
      const c = String(1000 + Math.floor(Math.random() * 9000));
      const metaRef = F.r(`rooms/${c}/meta`);
      const old = (await F.get(metaRef)).val();
      if (old) {
        if (old.createdAt && old.createdAt < serverNow() - 86400000) {
          try { await F.remove(F.r(`rooms/${c}`)); } catch (e) { continue; }
        } else continue;
      }
      const newMeta = { hostUid: uid, createdAt: Math.round(serverNow()), state: 'lobby', round: 0, settings, hostSession: mySession, hostOnline: true };
      const res = await F.runTransaction(metaRef, (cur) => (cur === null ? newMeta : undefined));
      if (res.committed && res.snapshot.val().hostUid === uid) {
        const list = JSON.parse(localStorage.getItem('omok.myRooms') || '[]');
        list.push({ code: c, at: Date.now() });
        localStorage.setItem('omok.myRooms', JSON.stringify(list));
        return enterHost(c);
      }
    }
    toast('방을 만들지 못했어요. 다시 시도해 주세요.');
  } catch (e) {
    toast(F.friendlyError(e), 5000);
  } finally {
    $('btnCreate').disabled = false;
  }
};

function enterHost(c) {
  code = c;
  localStorage.setItem('omok.hostRoom', c);
  R = { meta: null, players: {}, presence: {}, stats: {}, matches: {}, moves: {}, resign: {}, typing: {} };
  const base = `rooms/${c}`;
  for (const key of ['meta', 'players', 'presence', 'stats', 'matches', 'moves', 'resign', 'typing']) {
    unsubs.push(F.onValue(F.r(`${base}/${key}`), (s) => {
      R[key] = s.val() || (key === 'meta' ? null : {});
      if (key === 'meta') R.metaLoaded = true;
      onData();
    }));
  }
  unsubs.push(F.onValue(F.r('.info/connected'), (s) => {
    if (s.val() === true && active) markOnline();
  }));
  claim();
  clearInterval(tickTimer);
  tickTimer = setInterval(tick, 500);
}

async function markOnline() {
  const ref = F.r(`rooms/${code}/meta/hostOnline`);
  await F.onDisconnect(ref).set(false);
  await F.set(ref, true);
}

/* 이 창을 심판으로 지정 */
async function claim() {
  hostResumedAt = serverNow();
  try {
    await F.update(F.r(`rooms/${code}/meta`), { hostSession: mySession, hostOnline: true });
    await markOnline();
  } catch (e) { toast(F.friendlyError(e)); }
}
$('btnTakeOver').onclick = claim;
// 다른 탭에 있다가 돌아오면, 밀린 판정(기권·시간 초과)을 바로 처리
document.addEventListener('visibilitychange', () => { if (!document.hidden && active) tick(); });

function leaveHost(msg) {
  unsubs.forEach((u) => u()); unsubs = [];
  clearInterval(tickTimer);
  localStorage.removeItem('omok.hostRoom');
  code = null; R = null; room = null; active = false;
  closeWatch();
  render();
  if (msg) toast(msg, 4000);
}

/* ---------- 데이터 → 화면/판정 ---------- */
function onData() {
  if (!R) return;
  if (R.metaLoaded && !R.meta) return leaveHost('리그가 삭제됐어요.');
  if (!R.meta) return;
  const wasActive = active;
  active = R.meta.hostSession === mySession;
  if (wasActive && !active) F.onDisconnect(F.r(`rooms/${code}/meta/hostOnline`)).cancel().catch(() => {});
  room = buildRoom();
  for (const id of Object.keys(matchCache)) if (!R.matches[id]) delete matchCache[id];
  for (const [id, m] of Object.entries(R.matches)) {
    matchCache[id] = buildGameView(id, m, R.moves[id], R.typing[id], R.players, R.presence, room.settings);
  }
  render();
  if (active) process();
}

function buildRoom() {
  const meta = R.meta;
  const nm = (id, fb) => (R.players[id] ? R.players[id].name : fb);
  const matches = Object.entries(R.matches || {}).map(([id, m]) => {
    const t = R.typing[id] || {};
    return {
      id, no: m.no, blackId: m.black, whiteId: m.white, game: m.game || 'omok', isFinal: !!m.isFinal,
      blackName: nm(m.black, m.blackName), whiteName: nm(m.white, m.whiteName),
      status: m.status, winner: m.winner || null, reason: m.reason || '',
      moves: m.game === 'typing' ? 0 : replayMoves(R.moves[id]).list.length, duration: m.duration ?? null,
      scoreA: t[m.black] ? t[m.black].score : 0, scoreB: t[m.white] ? t[m.white].score : 0,
    };
  }).sort((a, b) => a.no - b.no);
  return {
    code, state: meta.state, round: meta.round || 0,
    settings: sanitizeSettings(meta.settings),
    players: Object.entries(R.players || {}).map(([id, p]) => ({ id, name: p.name, connected: !!R.presence[id] }))
      .sort((a, b) => (a.name > b.name ? 1 : -1)),
    matches,
    byeId: meta.byeId || null,
    byeName: meta.byeId ? nm(meta.byeId, '?') : null,
    standings: computeStandings(R.players, R.stats, R.presence, meta.prevRanks),
    roundEndsAt: isLive(meta.state) ? meta.roundEndsAt || null : null,
    final: meta.final || null,
  };
}
function isLive(state) { return state === 'playing' || state === 'final'; }
function typingOf(id, uid) {
  const t = (R.typing[id] || {})[uid] || {};
  return { score: Number(t.score) || 0, hp: t.hp === undefined ? TYPING_HP : Number(t.hp) };
}

/* 수 검사: 오목 완성, 판 가득 참, 기권, 잘못된 수 정리 */
function process() {
  if (!active || !R.meta || !isLive(R.meta.state)) return;
  for (const [id, m] of Object.entries(R.matches)) {
    if (m.status !== 'playing' || ending.has(id)) continue;
    const loser = R.resign[id];
    if (loser && (loser === m.black || loser === m.white)) {
      endMatch(id, loser === m.black ? m.white : m.black, '상대 기권');
      continue;
    }
    if (m.game === 'typing') { processTyping(id, m); continue; }
    const rp = replayMoves(R.moves[id]);
    if (rp.badKey) {
      const up = {};
      for (const k of Object.keys(R.moves[id] || {})) if (k >= rp.badKey) up[`moves/${id}/${k}`] = null;
      F.update(F.r(`rooms/${code}`), up).catch(() => {});
      continue;
    }
    if (rp.winLine) {
      const last = rp.list[rp.list.length - 1];
      const dur = Math.max(0, (last.t - m.startedAt) / 1000);
      const ref = room.settings.roundTime > 0 ? room.settings.roundTime : 600;
      const bonus = Math.round(room.settings.speedBonus * Math.max(0, 1 - dur / ref));
      endMatch(id, rp.winColor === 1 ? m.black : m.white, '오목 완성!', { bonus, recordTime: true, winLine: rp.winLine, endedAt: last.t });
    } else if (rp.list.length >= CELLS) {
      endMatch(id, null, '판이 가득 참 (무승부)');
    }
  }
}

/* 타자 대결: 하트가 0이 되면 KO */
function processTyping(id, m) {
  const A = typingOf(id, m.black), B = typingOf(id, m.white);
  if (A.hp > 0 && B.hp > 0) return;
  let w;
  if (A.hp <= 0 && B.hp <= 0) w = A.score === B.score ? null : (A.score > B.score ? m.black : m.white);
  else w = A.hp <= 0 ? m.white : m.black;
  const dur = Math.max(0, (serverNow() - m.startAt) / 1000);
  const bonus = w ? Math.round(room.settings.speedBonus * Math.max(0, 1 - dur / (m.limit || room.settings.typingTime))) : 0;
  endMatch(id, w, w ? '하트 KO! 💔' : '둘 다 하트 0 · 동점 (무승부)', { bonus, recordTime: !!w });
}
function finishTypingByTime(id, m) {
  const A = typingOf(id, m.black), B = typingOf(id, m.white);
  const w = A.score === B.score ? null : (A.score > B.score ? m.black : m.white);
  const hi = Math.max(A.score, B.score), lo = Math.min(A.score, B.score);
  const bonus = w ? Math.round(room.settings.speedBonus * Math.min(1, (hi - lo) / Math.max(1, hi))) : 0;
  endMatch(id, w, w ? `시간 종료 · ${hi} : ${lo}점` : `시간 종료 · ${hi} : ${lo} 동점 (무승부)`,
    { bonus, endedAt: m.startAt + (m.limit || room.settings.typingTime) * 1000 });
}

/* 시간 검사 (0.5초마다) */
function tick() {
  if (!active || !R || !R.meta || !isLive(R.meta.state)) return;
  process();
  const now = serverNow();
  const s = room.settings;
  for (const [id, m] of Object.entries(R.matches)) {
    if (m.status !== 'playing' || ending.has(id)) continue;
    if (m.game === 'typing') {
      // 학생 화면의 마지막 점수가 도착하도록 2.5초 여유
      if (now >= m.startAt + (m.limit || s.typingTime) * 1000 + 2500) finishTypingByTime(id, m);
      continue;
    }
    if (R.meta.roundEndsAt && now >= R.meta.roundEndsAt) {
      endMatch(id, null, '라운드 시간 종료 (무승부)');
      continue;
    }
    if (s.moveTime > 0) {
      const rp = replayMoves(R.moves[id]);
      const last = rp.list[rp.list.length - 1];
      const base = Math.max(last ? last.t : m.startedAt, hostResumedAt);
      if (now >= base + s.moveTime * 1000 + 300) {
        endMatch(id, rp.list.length % 2 === 0 ? m.white : m.black, '상대 시간 초과');
      }
    }
  }
}

/** 경기 끝내기. opts: { bonus, recordTime, winLine, endedAt, noScore, skipRoundCheck } */
function endMatch(id, winnerId, reason, opts = {}) {
  const m = R.matches[id];
  if (!m || m.status !== 'playing' || ending.has(id)) return Promise.resolve();
  ending.add(id);
  const s = room.settings;
  const endedAt = Math.round(opts.endedAt || serverNow());
  const begin = m.game === 'typing' ? m.startAt : m.startedAt;
  const duration = Math.max(0, Math.round((endedAt - begin) / 1000));
  const bName = R.players[m.black] ? R.players[m.black].name : m.blackName;
  const wName = R.players[m.white] ? R.players[m.white].name : m.whiteName;
  const base = {
    [`matches/${id}/status`]: 'done',
    [`matches/${id}/winner`]: winnerId || null,
    [`matches/${id}/reason`]: reason,
    [`matches/${id}/winLine`]: opts.winLine || null,
    [`matches/${id}/endedAt`]: endedAt,
    [`matches/${id}/duration`]: duration,
  };
  const fail = (e) => { ending.delete(id); toast(F.friendlyError(e)); };

  /* 결승전: 리그 점수는 그대로, 우승자만 기록 */
  if (m.isFinal) {
    let final = null;
    if (!opts.noScore) {
      // 무승부면 리그 순위가 높은 선수(결승 시작 때 black 자리) 우승
      const champ = winnerId || m.black;
      const runner = champ === m.black ? m.white : m.black;
      final = {
        championId: champ, runnerUpId: runner,
        championName: champ === m.black ? bName : wName,
        runnerUpName: champ === m.black ? wName : bName,
        reason: winnerId ? reason : `${reason} → 리그 순위가 높은 선수 우승`,
        game: m.game || 'omok', at: endedAt,
      };
    }
    return F.update(F.r(`rooms/${code}`), {
      ...base,
      [`matches/${id}/winner`]: final ? final.championId : null,
      'meta/final': final, 'meta/state': 'finished', 'meta/roundEndsAt': null,
    }).catch(fail);
  }

  const B = normalizeStats(R.stats[m.black]);
  const W = normalizeStats(R.stats[m.white]);
  let points = {}, bonus = 0;
  if (!opts.noScore) {
    B.opponents[m.white] = (B.opponents[m.white] || 0) + 1;
    W.opponents[m.black] = (W.opponents[m.black] || 0) + 1;
    B.blackCount += 1;
    if (winnerId) {
      const [win, lose, winName, loseName] = winnerId === m.black ? [B, W, bName, wName] : [W, B, wName, bName];
      bonus = Math.max(0, Math.round(opts.bonus || 0));
      if (opts.recordTime) win.winTimes.push(duration);
      win.score += s.winPts + bonus; win.wins += 1;
      lose.score += s.lossPts; lose.losses += 1;
      win.results.push({ round: m.round, type: 'W', opp: loseName, pts: s.winPts + bonus });
      lose.results.push({ round: m.round, type: 'L', opp: winName, pts: s.lossPts });
      points = { [winnerId]: s.winPts + bonus, [winnerId === m.black ? m.white : m.black]: s.lossPts };
    } else {
      B.score += s.drawPts; B.draws += 1; B.results.push({ round: m.round, type: 'D', opp: wName, pts: s.drawPts });
      W.score += s.drawPts; W.draws += 1; W.results.push({ round: m.round, type: 'D', opp: bName, pts: s.drawPts });
      points = { [m.black]: s.drawPts, [m.white]: s.drawPts };
    }
  } else {
    B.results.push({ round: m.round, type: '-', opp: wName, pts: 0 });
    W.results.push({ round: m.round, type: '-', opp: bName, pts: 0 });
    points = { [m.black]: 0, [m.white]: 0 };
  }
  R.stats[m.black] = B;
  R.stats[m.white] = W;
  const up = {
    ...base,
    [`matches/${id}/points`]: points,
    [`matches/${id}/bonus`]: bonus,
    [`stats/${m.black}`]: B,
    [`stats/${m.white}`]: W,
  };
  const allDone = Object.entries(R.matches).every(([mid, x]) => mid === id || x.status !== 'playing' || ending.has(mid));
  if (allDone && !opts.skipRoundCheck) {
    up['meta/state'] = R.meta.round >= s.rounds ? 'finished' : 'roundEnd';
    up['meta/roundEndsAt'] = null;
  }
  return F.update(F.r(`rooms/${code}`), up).catch(fail);
}

/** 경기 하나 만들기 (종목별 추가 정보 포함) */
function newMatch(no, round, b, w, now, s, extra = {}) {
  const m = {
    no, round, black: b, white: w, game: s.game,
    blackName: R.players[b].name, whiteName: R.players[w].name,
    startedAt: now, status: 'playing', ...extra,
  };
  if (s.game === 'typing') {
    m.seed = Math.floor(Math.random() * 2147483647);
    m.startAt = now + 4000;           // 3,2,1 카운트다운
    m.limit = s.typingTime;
    m.level = s.typingLevel;
  }
  return m;
}
function roundEndsAtFor(s, now) {
  if (s.game === 'typing') return now + 4000 + s.typingTime * 1000;
  return s.roundTime > 0 ? now + s.roundTime * 1000 : null;
}

async function startRound() {
  const s = room.settings;
  const allIds = Object.keys(R.players);
  const connected = allIds.filter((id) => R.presence[id]);
  if (connected.length < 2) return toast('접속한 학생이 2명 이상이어야 시작할 수 있어요.');
  const statsMap = Object.fromEntries(allIds.map((id) => [id, normalizeStats(R.stats[id])]));
  const prevRanks = Object.fromEntries(computeStandings(R.players, R.stats, R.presence, null).map((x) => [x.id, x.rank]));
  const round = (R.meta.round || 0) + 1;
  const now = Math.round(serverNow());
  const { pairs, bye } = makePairings(connected, statsMap);
  const matches = {};
  pairs.forEach(([b, w], i) => { matches[`r${round}m${i + 1}`] = newMatch(i + 1, round, b, w, now, s); });
  const up = {
    matches, moves: null, resign: null, typing: null,
    'meta/round': round, 'meta/state': 'playing', 'meta/roundStartedAt': now,
    'meta/roundEndsAt': roundEndsAtFor(s, now),
    'meta/byeId': bye || null, 'meta/prevRanks': prevRanks, 'meta/final': null,
  };
  if (bye) {
    const st = statsMap[bye];
    st.byes += 1; st.score += s.byePts;
    st.results.push({ round, type: 'B', opp: null, pts: s.byePts });
    up[`stats/${bye}`] = st;
  }
  for (const id of allIds) {
    if (!connected.includes(id)) {
      const st = statsMap[id];
      st.results.push({ round, type: '-', opp: null, pts: 0 });
      up[`stats/${id}`] = st;
    }
  }
  ending.clear();
  hostResumedAt = 0;
  closeWatch();
  try { await F.update(F.r(`rooms/${code}`), up); } catch (e) { toast(F.friendlyError(e)); }
}

/** 리그 1위 vs 2위 결승전 (접속해 있는 학생 중 순위가 높은 2명) */
function finalists() {
  return room.standings.filter((p) => p.connected).slice(0, 2);
}
async function startFinal() {
  if (!requireActive()) return;
  const top = finalists();
  if (top.length < 2) return toast('결승전은 접속한 학생이 2명 이상 있어야 해요.');
  const [a, b] = top;
  const note = a.rank === 1 && b.rank === 2 ? '' : '\n(끊긴 학생이 있어서 접속 중인 학생 중 상위 2명으로 정했어요.)';
  if (!confirm(`🏆 결승전\n${a.rank}위 ${a.name}  vs  ${b.rank}위 ${b.name}\n\n시작할까요? 나머지 학생들은 자동으로 결승전을 관전해요.${note}\n(비기면 리그 순위가 높은 ${a.name} 우승)`)) return;
  const s = room.settings;
  const now = Math.round(serverNow());
  const m = newMatch(1, room.round, a.id, b.id, now, s, { isFinal: true });
  ending.clear();
  hostResumedAt = 0;
  closeWatch();
  try {
    await F.update(F.r(`rooms/${code}`), {
      matches: { final: m }, moves: null, resign: null, typing: null,
      'meta/state': 'final', 'meta/final': null, 'meta/byeId': null,
      'meta/roundStartedAt': now, 'meta/roundEndsAt': roundEndsAtFor(s, now),
    });
  } catch (e) { toast(F.friendlyError(e)); }
}

/* ---------- 버튼 ---------- */
function requireActive() {
  if (!active) { toast('이 창은 보기 전용이에요. 위의 "이 창에서 진행하기"를 눌러 주세요.'); return false; }
  return true;
}

$('btnSaveSettings').onclick = async () => {
  if (!requireActive()) return;
  await saveSettings(readForm('l'));
  toast('설정을 저장했어요.');
};
async function saveSettings(input) {
  const settings = sanitizeSettings(input, room.settings, Math.max(1, room.round));
  const up = { 'meta/settings': settings };
  if (room.state === 'finished' && room.round < settings.rounds) up['meta/state'] = 'roundEnd';
  try { await F.update(F.r(`rooms/${code}`), up); } catch (e) { toast(F.friendlyError(e)); }
}

async function startNext() {
  if (!requireActive()) return;
  if (room.state === 'lobby') await saveSettings(readForm('l'));
  if (room.state !== 'lobby' && room.state !== 'roundEnd') return;
  startRound();
}
$('btnStart').onclick = startNext;

async function finishLeague() {
  if (!requireActive()) return;
  const why = room.state === 'final' ? '결승전 취소' : '리그 종료로 중단';
  for (const [id, m] of Object.entries(R.matches)) {
    if (m.status === 'playing') await endMatch(id, null, why, { noScore: true, skipRoundCheck: true });
  }
  try { await F.update(F.r(`rooms/${code}/meta`), { state: 'finished', roundEndsAt: null }); } catch (e) { toast(F.friendlyError(e)); }
}
$('btnFinishLeague').onclick = () => {
  const msg = room.state === 'final' ? '결승전을 취소할까요? (리그 결과는 그대로 남아요)' : '리그를 지금 끝낼까요? 진행 중인 경기는 점수 없이 중단돼요.';
  if (!confirm(msg)) return;
  finishLeague();
};

async function kick(pid) {
  if (!requireActive()) return;
  const m = Object.entries(R.matches).find(([, x]) => x.status === 'playing' && (x.black === pid || x.white === pid));
  if (m) await endMatch(m[0], m[1].black === pid ? m[1].white : m[1].black, '상대 퇴장');
  try {
    await F.update(F.r(`rooms/${code}`), { [`players/${pid}`]: null, [`presence/${pid}`]: null, [`kicked/${pid}`]: true });
  } catch (e) { toast(F.friendlyError(e)); }
}

/* ---------- 그리기 ---------- */
function show(id) {
  for (const v of ['vLoading', 'vSetup', 'vLobby', 'vPlay', 'vStand']) $(v).classList.toggle('hidden', v !== id);
}

function joinBase() {
  return location.origin + location.pathname.replace(/host\.html$/, '');
}

function render() {
  if (!code) {
    show('vSetup');
    setGameTag(null);
    $('topInfo').innerHTML = '';
    $('passiveNotice').classList.add('hidden');
    return;
  }
  if (!room) { show('vLoading'); return; }
  $('passiveNotice').classList.toggle('hidden', active);
  setGameTag(room.settings.game);
  $('topInfo').innerHTML = `<span class="pill">코드 <b>${room.code}</b></span><span class="pill">${stateLabel(room.state)}</span>
    <span class="pill">학생 ${room.players.length}명</span>
    <button id="btnNewRoom" class="btn ghost small">새 방</button>`;
  $('btnNewRoom').onclick = () => {
    if (!confirm('지금 방에서 나가 새 방을 만들까요?\n(지금 리그 기록은 12시간 뒤 자동 삭제돼요. 필요하면 먼저 CSV로 저장하세요.)')) return;
    leaveHost();
  };
  if (room.state === 'lobby') return renderLobby();
  if (isLive(room.state)) return renderPlay();
  renderStand();
}

let lobbyFormFor = null;
function renderLobby() {
  show('vLobby');
  $('bigCode').textContent = room.code;
  $('joinUrl').textContent = joinBase();
  if (lobbyFormFor !== room.code) {
    $('lobbyForm').innerHTML = formHtml('l', room.settings);
    bindForm('l', $('lobbyForm'));
    lobbyFormFor = room.code;
  }
  $('lobbyCount').textContent = `${room.players.length}명`;
  $('lobbyPlayers').innerHTML = room.players.length
    ? room.players.map((p) => `<span class="chip ${p.connected ? '' : 'off'}">${esc(p.name)} <button class="kick" data-id="${p.id}" title="내보내기">✕</button></span>`).join('')
    : '<span class="muted">학생들이 들어오기를 기다리는 중...</span>';
  bindKick($('lobbyPlayers'));
  const n = room.players.filter((p) => p.connected).length;
  $('btnStart').disabled = n < 2;
  $('btnStart').textContent = n < 2 ? '학생이 2명 이상 들어와야 시작할 수 있어요' : `▶ 게임 시작 (${n}명 · ${n % 2 ? '1명 부전승' : '모두 경기'})`;
}

function bindKick(container) {
  container.querySelectorAll('.kick').forEach((b) => {
    b.onclick = () => {
      const p = room.players.find((x) => x.id === b.dataset.id);
      if (!confirm(`${p ? p.name : '학생'}을(를) 내보낼까요?`)) return;
      kick(b.dataset.id);
    };
  });
}

function buildGrid() {
  const grid = $('matchGrid');
  grid.innerHTML = '';
  grid.classList.toggle('final-grid', room.state === 'final');
  for (const k of Object.keys(miniBoards)) delete miniBoards[k];
  for (const s of room.matches) {
    const card = document.createElement('div');
    const typing = s.game === 'typing';
    card.className = 'match-card' + (s.isFinal ? ' final-card' : '') + (typing ? ' typing-card' : '');
    card.innerHTML = `<div class="mc-head"><b>${s.isFinal ? '🏆 결승전' : `${s.no}경기`}</b><span class="mc-stat"></span></div>
      ${typing ? '<div class="mc-typing"></div>' : '<div class="mc-board"></div>'}
      <div class="mc-names"></div>`;
    card.onclick = () => openWatch(s.id);
    grid.appendChild(card);
    miniBoards[s.id] = { card, board: typing ? null : new Board(card.querySelector('.mc-board'), { mini: true }) };
  }
  if (room.byeId) {
    const card = document.createElement('div');
    card.className = 'match-card bye-card';
    card.innerHTML = `<div class="bye-inner"><div class="bye-emoji">☕</div><div><b>${esc(room.byeName)}</b></div><div class="muted">부전승 (+${room.settings.byePts}점)<br>다른 경기 관전 중</div></div>`;
    grid.appendChild(card);
  }
  gridKey = gridKeyNow();
}
function gridKeyNow() {
  return `${room.code}|${room.state}|${room.round}|${room.matches.map((m) => m.id).join(',')}`;
}

function updateMini(m) {
  const mb = miniBoards[m.id];
  if (!mb) return;
  const stat = mb.card.querySelector('.mc-stat');
  if (m.game === 'typing') {
    mb.card.querySelector('.mc-typing').innerHTML = typingPanelsHtml(m);
    if (m.status === 'playing') {
      stat.innerHTML = serverNow() < m.startAt
        ? '⏳ 곧 시작'
        : `☔ 남은 <span class="timer" data-deadline="${m.endAt}" data-format="sec"></span>`;
    } else stat.innerHTML = '<span class="done-tag">종료</span>';
    mb.card.querySelector('.mc-names').innerHTML = m.status === 'done' ? `<div class="mc-reason">${esc(m.reason)}</div>` : '';
    mb.card.classList.toggle('done', m.status === 'done');
    return;
  }
  mb.board.setState({ board: m.board, lastMove: m.lastMove, winLine: m.winLine });
  if (m.status === 'playing') {
    stat.innerHTML = `${m.moveCount}수 · ${m.turn === 1 ? '⚫' : '⚪'} 차례 ${m.turnDeadline ? `<span class="timer" data-deadline="${m.turnDeadline}" data-format="sec"></span>` : ''}`;
  } else {
    stat.innerHTML = '<span class="done-tag">종료</span>';
  }
  const nm = (p, c) => `<span class="${m.winner === p.id ? 'winner' : ''}">${c} ${esc(p.name)}${p.connected ? '' : ' <small class="off">끊김</small>'}${m.winner === p.id ? ' 👑' : ''}</span>`;
  mb.card.querySelector('.mc-names').innerHTML = `${nm(m.black, '⚫')}<span class="vs">vs</span>${nm(m.white, '⚪')}`
    + (m.status === 'done' ? `<div class="mc-reason">${esc(m.reason)} · ${fmtTime(m.duration)}</div>` : '');
  mb.card.classList.toggle('done', m.status === 'done');
}

function renderPlay() {
  show('vPlay');
  if (gridKey !== gridKeyNow()) buildGrid();
  const isFinal = room.state === 'final';
  const done = room.matches.filter((m) => m.status !== 'playing').length;
  if (isFinal) {
    const f = room.matches[0];
    $('playTitle').textContent = `🏆 결승전 · ${GAMES[room.settings.game]}`;
    $('playProgress').textContent = f ? `${f.blackName} vs ${f.whiteName}` : '';
    $('btnFinishLeague').textContent = '결승 취소';
  } else {
    $('playTitle').textContent = `${room.round}라운드 / 총 ${room.settings.rounds}라운드`;
    $('playProgress').textContent = `경기 완료 ${done}/${room.matches.length}`;
    $('btnFinishLeague').textContent = '리그 종료';
  }
  $('playTimer').innerHTML = room.roundEndsAt ? `남은 시간 <b data-deadline="${room.roundEndsAt}"></b>` : '시간 제한 없음';
  $('liveStandings').innerHTML = standingsTable(room.standings, { round: room.round, showResults: false, compact: true });
  for (const m of room.matches) if (matchCache[m.id]) updateMini(matchCache[m.id]);
  if (watchId) renderWatch();
  tickDeadlines();
}

/** 경기 결과 한 줄 */
function resultRow(m) {
  const typing = m.game === 'typing';
  const a = typing ? '' : '⚫ ', b = typing ? '' : '⚪ ';
  const detail = typing ? (m.reason.includes(' : ') ? '' : ` · ${m.scoreA} : ${m.scoreB}점`) : ` · ${m.moves}수 · ${fmtTime(m.duration)}`;
  return `<div class="rr">
      <span class="wno">${m.isFinal ? '🏆 결승' : `${m.no}경기`}</span>
      <span class="${m.winner === m.blackId ? 'winner' : ''}">${a}${esc(m.blackName)}</span>
      <span class="vs">vs</span>
      <span class="${m.winner === m.whiteId ? 'winner' : ''}">${b}${esc(m.whiteName)}</span>
      <span class="muted small">${esc(m.reason)}${detail}</span>
    </div>`;
}

function renderStand() {
  show('vStand');
  closeWatch();
  gridKey = '';
  const finished = room.state === 'finished';
  const fin = room.final;
  if (finished) {
    celebrateOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), fin ? 160 : 120);
    const top = finalists();
    const canFinal = !fin && top.length >= 2;
    $('standHead').innerHTML = `${fin ? championHtml(fin) : `<h1>🏁 리그 종료! (${room.round}라운드)</h1>`}${podium(room.standings)}
      ${canFinal ? `<div class="final-call">
          <div>리그 1·2위가 겨루는 <b>최종 결승전</b>을 해 볼까요?</div>
          <div class="final-vs">${esc(top[0].name)} <small>(${top[0].rank}위)</small> <span class="vs">VS</span> ${esc(top[1].name)} <small>(${top[1].rank}위)</small></div>
          <button id="btnFinal" class="btn primary big">🏆 결승전 시작</button>
        </div>` : ''}
      <div class="btn-row">
        <button id="btnCsv" class="btn">📥 결과 CSV 저장</button>
        ${fin ? '' : '<button id="btnAddRound" class="btn ghost">+1 라운드 더 하기</button>'}
        <button id="btnReset" class="btn ghost">같은 학생들로 새 리그</button>
        <button id="btnDelete" class="btn ghost danger">🗑 리그 기록 삭제</button>
      </div>`;
    if (canFinal) $('btnFinal').onclick = startFinal;
    $('btnReset').onclick = async () => {
      if (!requireActive()) return;
      if (!confirm('점수를 모두 지우고 같은 학생들로 새 리그를 시작할까요?\n(대기실에서 종목도 다시 고를 수 있어요)')) return;
      lobbyFormFor = null;
      ending.clear();
      try {
        await F.update(F.r(`rooms/${code}`), {
          stats: null, matches: null, moves: null, resign: null, typing: null,
          'meta/state': 'lobby', 'meta/round': 0, 'meta/byeId': null, 'meta/prevRanks': null,
          'meta/roundEndsAt': null, 'meta/roundStartedAt': null, 'meta/final': null,
        });
      } catch (e) { toast(F.friendlyError(e)); }
    };
    if (!fin) $('btnAddRound').onclick = () => { if (requireActive()) saveSettings({ ...room.settings, rounds: room.round + 1 }); };
    $('btnDelete').onclick = async () => {
      if (!confirm('이 리그의 모든 기록(학생 이름, 점수)을 서버에서 삭제할까요?\n필요하면 먼저 CSV로 저장하세요. 되돌릴 수 없어요.')) return;
      try { await F.remove(F.r(`rooms/${code}`)); } catch (e) { toast(F.friendlyError(e)); }
    };
  } else {
    $('standHead').innerHTML = `<h1>${room.round}라운드 종료 · 현재 순위</h1>
      <p class="muted">총 ${room.settings.rounds}라운드 중 ${room.round}라운드가 끝났어요.</p>
      <div class="btn-row">
        <button id="btnNext" class="btn primary big">▶ ${room.round + 1}라운드 시작</button>
        <button id="btnCsv" class="btn ghost">📥 CSV</button>
        <button id="btnFinish2" class="btn ghost danger">리그 종료</button>
      </div>`;
    $('btnNext').onclick = startNext;
    $('btnFinish2').onclick = () => { if (confirm('여기서 리그를 끝낼까요?')) finishLeague(); };
  }
  $('btnCsv').onclick = downloadCsv;
  $('standTable').innerHTML = standingsTable(room.standings, { round: room.round, showDelta: !finished });
  const finalShown = room.matches.length && room.matches[0].isFinal;
  $('roundResTitle').textContent = finalShown ? '🏆 결승전 결과' : `${room.round}라운드 결과`;
  $('roundResults').innerHTML = room.matches.map(resultRow).join('')
    + (room.byeName && !finalShown ? `<div class="rr"><span class="wno">부전승</span> ${esc(room.byeName)}</div>` : '');
}

/* ---------- 관전 창 ---------- */
function openWatch(id) {
  watchId = id;
  $('watchModal').classList.remove('hidden');
  if (!watchBoard) watchBoard = new Board($('watchBoard'), {});
  renderWatch();
}
function closeWatch() {
  watchId = null;
  $('watchModal').classList.add('hidden');
}
$('btnCloseWatch').onclick = closeWatch;
$('watchModal').onclick = (e) => { if (e.target.id === 'watchModal') closeWatch(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWatch(); });

function renderWatch() {
  const m = matchCache[watchId];
  if (!m) return;
  const typing = m.game === 'typing';
  const title = `${m.isFinal ? '🏆 결승전' : `${m.round}라운드 · ${m.no}경기`}`;
  $('watchBoard').classList.toggle('hidden', typing);
  if (typing) {
    const timer = m.status === 'playing'
      ? (serverNow() < m.startAt ? '· ⏳ 곧 시작' : `· 남은 <span class="timer" data-deadline="${m.endAt}" data-format="sec"></span>`)
      : `· ${esc(m.reason)}`;
    const stats = [[m.black, m.a], [m.white, m.b]].map(([p, t]) =>
      `<span><b>${esc(p.name)}</b> 성공 ${t.cleared} · 놓침 ${t.missed} · 최고 ${t.best}콤보 · 보낸 공격 ⚡${t.attacks}</span>`).join('');
    $('watchHead').innerHTML = `<div class="match-title">${title} · ☔ 단어 소나기 ${timer}</div>
      <div class="tg-watch">${typingPanelsHtml(m)}<div class="tg-watch-stats">${stats}</div></div>`;
  } else {
    const plate = (p, c) => {
      const isTurn = m.status === 'playing' && m.turn === c;
      return `<div class="plate ${isTurn ? 'turn' : ''} ${m.winner === p.id ? 'won' : ''}"><span class="stone-icon ${c === 1 ? 'b' : 'w'}"></span>
        <span class="pname">${esc(p.name)}${p.connected ? '' : ' <small class="off">끊김</small>'}</span>
        ${isTurn && m.turnDeadline ? `<span class="timer" data-deadline="${m.turnDeadline}" data-format="sec"></span>` : ''}
        ${m.winner === p.id ? '<span class="crown">👑</span>' : ''}</div>`;
    };
    $('watchHead').innerHTML = `<div class="match-title">${title} · ${m.moveCount}수 ${m.status === 'done' ? `· ${esc(m.reason)}` : ''}</div>
      <div class="plates">${plate(m.black, 1)}<span class="vs">VS</span>${plate(m.white, 2)}</div>`;
    watchBoard.setState({ board: m.board, lastMove: m.lastMove, winLine: m.winLine });
  }
  const acts = $('watchActions');
  if (m.status === 'playing') {
    const ic = (c) => (typing ? '' : c + ' ');
    acts.innerHTML = `<span class="muted small">선생님 판정:</span>
      <button class="btn small" data-w="${m.black.id}">${ic('⚫')}${esc(m.black.name)} 승</button>
      <button class="btn small" data-w="">무승부</button>
      <button class="btn small" data-w="${m.white.id}">${ic('⚪')}${esc(m.white.name)} 승</button>`;
    acts.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        if (!requireActive()) return;
        if (!confirm('이 경기를 지금 끝낼까요?')) return;
        const w = b.dataset.w || null;
        endMatch(m.id, w, w ? '선생님 판정' : '선생님 판정 (무승부)');
      };
    });
  } else acts.innerHTML = '';
  tickDeadlines();
}

/* ---------- CSV ---------- */
function downloadCsv() {
  const rounds = room.round;
  const header = ['순위', '이름', '점수', '승', '무', '패', '부전승', '평균승리시간(초)'];
  for (let r = 1; r <= rounds; r++) header.push(`${r}R`);
  const lines = [header];
  for (const s of room.standings) {
    const row = [s.rank, s.name, s.score, s.wins, s.draws, s.losses, s.byes, s.avgWinTime ?? ''];
    for (let r = 1; r <= rounds; r++) {
      const res = s.results.find((x) => x.round === r);
      row.push(res ? `${RESULT_LABEL[res.type]}${res.opp ? '(' + res.opp + ')' : ''} ${res.pts}` : '');
    }
    lines.push(row);
  }
  if (room.final) {
    lines.push([]);
    lines.push(['결승전', `우승 ${room.final.championName}`, `준우승 ${room.final.runnerUpName}`, room.final.reason]);
  }
  const csv = '﻿' + lines.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${GAMES[room.settings.game]}리그_${room.code}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

init();
