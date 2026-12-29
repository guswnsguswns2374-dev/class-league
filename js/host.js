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
/* 📺 보기 전용 화면 (다른 반 전자칠판): host.html?board=코드 → 판정·조작 없이 화면만 */
const BOARD = (() => { const v = new URLSearchParams(location.search).get('board'); return v && /^\d{4}$/.test(v) ? v : null; })();
let boardMode = false;

/* ---------- 설정 폼 ---------- */
const LEAGUE_KEYS = Object.keys(GAMES).filter((k) => !isParty(k)).join(' ');
const FIELDS = [
  { k: 'rounds', label: '총 라운드 수', unit: '라운드' },
  { k: 'roundTime', games: 'omok memory', label: '라운드 제한시간', unit: '분 (0=무제한)', step: 0.5, toUi: (v) => Math.round(v / 60 * 10) / 10, toSrv: (v) => Math.round(Number(v) * 60) },
  { k: 'moveTime', games: 'omok memory', label: '한 수 제한시간', unit: '초 (0=무제한)' },
  { k: 'typingTime', games: 'typing', label: '한 판 시간', unit: '초 (30~300)' },
  { k: 'typingLevel', games: 'typing', label: '난이도', options: [[1, '🐢 쉬움 (천천히)'], [2, '🐰 보통'], [3, '🐆 어려움 (빠르게)']] },
  { k: 'memoryPairs', games: 'memory', label: '카드 수', options: [[6, '6쌍 (12장) 쉬움'], [8, '8쌍 (16장)'], [10, '10쌍 (20장)'], [12, '12쌍 (24장)'], [15, '15쌍 (30장) 어려움']] },
  { k: 'orderSize', games: 'order', label: '숫자판 크기', options: [[3, '3×3 (1~9) 아주 쉬움'], [4, '4×4 (1~16) 쉬움'], [5, '5×5 (1~25) 보통'], [6, '6×6 (1~36) 어려움']] },
  { k: 'orderBoards', games: 'order', label: '판 수', options: [[1, '1판 (한 판 승부)'], [3, '3판 2선승'], [5, '5판 3선승']] },
  { k: 'orderTime', games: 'order', label: '제한시간', unit: '초 (30~600)' },
  { k: 'tenCount', games: 'ten', label: '물방울 수', options: [[10, '10개 (연습)'], [20, '20개'], [30, '30개'], [40, '40개'], [60, '60개'], [80, '80개']] },
  { k: 'tenTime', games: 'ten', label: '제한시간', unit: '초 (30~600)' },
  { k: 'quizCount', games: 'chosung flag', label: '문제 수', unit: '문제 (3~20)' },
  { k: 'quizTime', games: 'chosung flag', label: '한 문제 시간', unit: '초 (10~60)' },
  { k: 'drawTime', games: 'draw', label: '한 그림 시간', options: [[40, '40초'], [60, '60초'], [80, '80초'], [100, '100초'], [120, '2분'], [180, '3분']] },
  { k: 'drawTurns', games: 'draw', label: '몇 번 그릴까요', options: [[0, '모두 한 번씩'], [5, '5번'], [10, '10번'], [15, '15번'], [20, '20번'], [30, '30번']] },
  { k: 'drawHint', games: 'draw', label: '첫 글자 힌트', options: [[1, '절반 지나면'], [0, '안 줘요']] },
  { k: 'drawShow', games: 'draw', label: '틀린 답', options: [[1, '큰 화면에 보여요'], [0, '숨겨요']] },
  { k: 'drawMiss', games: 'draw', label: '틀린 답 감점', options: [[10, '−10점'], [20, '−20점'], [5, '−5점'], [0, '감점 없음']] },
  { k: 'bellMode', games: 'bell', label: '미션', str: true, options: Object.entries(BELL_MODES).map(([k, [ic, t]]) => [k, `${ic} ${t}`]) },
  { k: 'bellRounds', games: 'bell', label: '라운드 수', options: [[10, '10라운드'], [12, '12라운드'], [15, '15라운드'], [20, '20라운드']] },
  { k: 'bellSpeed', games: 'bell', label: '카드 바뀌는 빠르기', options: [[1, '🐢 느리게'], [2, '🐰 보통'], [3, '🐆 빠르게']] },
  { k: 'autoNext', label: '다음 라운드 자동 시작', options: [[0, '끄기 (선생님이 직접 시작)'], [1, '켜기 (라운드가 끝나면 자동)']] },
  { k: 'autoDelay', label: '자동 시작까지 쉬는 시간', options: [[5, '5초'], [10, '10초'], [15, '15초'], [20, '20초'], [30, '30초'], [60, '1분']] },
  { k: 'winPts', label: '승리 점수', unit: '점' },
  { k: 'speedBonus', label: '⚡ 보너스(최대) · 동점일 때 순위', unit: '점' },
  { k: 'drawPts', label: '무승부 점수', unit: '점' },
  { k: 'lossPts', label: '패배(참여) 점수', unit: '점' },
  { k: 'byePts', label: '부전승 점수', unit: '점' },
];
function formHtml(prefix, settings) {
  settings = settings || DEFAULT_SETTINGS;
  const g = settings.game || 'omok';
  const pick = `<div class="game-pick">${Object.keys(GAMES).map((k) => `<label class="game-opt">
      <input type="radio" name="${prefix}_game" value="${k}" ${k === g ? 'checked' : ''}>
      <span class="game-card"><span class="game-ico gi-${k}">${GAME_SVG[k]}</span><span class="gc-txt"><b>${GAMES[k]}</b><small>${GAME_DESC[k]}</small></span><span class="gc-check"></span></span>
    </label>`).join('')}</div>`;
  const fields = FIELDS.map((f) => {
    const v = f.toUi ? f.toUi(settings[f.k]) : settings[f.k];
    const ctrl = f.options
      ? `<select id="${prefix}_${f.k}">${f.options.map(([val, t]) => `<option value="${val}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select>`
      : `<input type="number" min="0" step="${f.step || 1}" id="${prefix}_${f.k}" value="${v}"><small>${f.unit}</small>`;
    // 종목을 따로 적지 않은 칸(라운드·점수)은 1:1 리그 종목에서만 보여요
    return `<label data-game="${f.games || LEAGUE_KEYS}">${f.label}<span class="inp">${ctrl}</span></label>`;
  }).join('');
  // 🎨 낙서 탐정: 제시어 주제 + 선생님 문제
  const tl = drawTopicList(settings.drawTopics || DEFAULT_SETTINGS.drawTopics);
  const drawBox = `<div class="dw-topics" data-game="draw">
      <div class="dwt-head"><b>제시어 주제</b> <small>여러 개 골라도 돼요</small></div>
      <div class="dwt-list">${[...DRAW_TOPIC_KEYS, 'custom'].map((k) => `<label class="dwt"><input type="checkbox" name="${prefix}_dtopic" value="${k}" ${tl.includes(k) ? 'checked' : ''}><span>${drawTopicLabel(k)}</span></label>`).join('')}</div>
      <textarea id="${prefix}_drawWords" rows="2" maxlength="2000" placeholder="🧑‍🏫 선생님 문제: 한 줄에 하나씩 (예: 체육대회, 우리 반 교실, 가는 말이 고와야 오는 말이 곱다)">${esc(settings.drawWords || '')}</textarea>
    </div>`;
  const rows = teamRowsFor(settings);
  const teamBox = `<div class="team-set ${settings.teamMode ? 'on' : ''}">
      <label class="ts-toggle"><input type="checkbox" id="${prefix}_teamMode" ${settings.teamMode ? 'checked' : ''}>
        <span><b>반 대항전</b><small>다른 반 친구하고만 경기해요. 라운드마다 이긴 반이 세트를 가져가요 (⭐마지막 라운드 2세트 · 🌟보너스 매치 2배)</small></span></label>
      <div class="ts-names"><div class="ts-head"><b>겨룰 학급</b><small>학교 · 학년 · 반</small></div>
        <div class="ts-rows" id="${prefix}_teamRows">${rows.map(teamRowHtml).join('')}</div>
        <button type="button" class="btn ghost small ts-add" id="${prefix}_teamAdd">＋ 학급 추가</button>
        <small class="ts-hint">2~${MAX_TEAMS}개 학급 · 다른 학교·다른 학년끼리도 돼요 · 학생은 이 학급들 중에서 자기 반만 골라요 · 결과는 🏫 <b>학급 명예의 전당</b>에 남아요</small>
        </div>
    </div>`;
  const olyBox = `<div class="mc-card ${settings.oly ? 'on' : ''}" id="${prefix}_olyBox" data-on="${settings.oly ? 1 : 0}" data-games="${esc(settings.olyGames || '')}" data-rnd="${settings.olyRnd ? 1 : 0}" data-n="${Number(settings.olyN) || 0}"></div>`;
  return `<div class="fh-games">${pick}${olyBox}${teamBox}</div><div class="fh-opts"><div class="form-grid">${fields}</div>${drawBox}
  <p class="muted small" data-game="draw">🎨 <b>낙서 탐정</b> (단체 게임): 한 명이 차례대로 뽑혀 휴대폰으로 그림을 그리고, 나머지 친구들이 정답을 써서 맞혀요. 정답은 글자 수와 띄어쓰기(속담은 조사도)가 ○ 모양으로 보여요.
    빨리 맞힐수록 점수가 크고(1·2·3등 보너스), 그린 친구는 <b>맞힌 친구가 많을수록</b> 점수를 받아요. 대충 찍지 않게 <b>틀린 답은 감점</b>(한 그림에 최대 5번)이에요. 선생님 화면을 TV에 띄워 다 같이 보세요!</p>
  <p class="muted small" data-game="bell">🔔 <b>브레인벨</b> (단체 게임): 모두에게 똑같은 카드가 나오고 몇 초마다 바뀌어요. 라운드마다 나오는 <b>미션 조건이 맞는 순간</b> 🔔 종을 눌러요!
    맞게 누른 친구 중 <b>빠른 순서로 1~5등까지 5·4·3·2·1점</b>. 잘못 누르면 감점은 없지만 <b>그 라운드는 더 못 눌러요</b>. 정답 카드가 언제 나올지, 카드가 몇 초 보일지도 매번 달라요. 빠르기는 각자 화면에 카드가 나온 뒤 누를 때까지의 시간으로 재서 인터넷이 느려도 공평해요.
    라운드가 지날수록 카드가 많아지고 빨라져요. 🌟 미션 체인지는 라운드마다 미션이 바뀌어요 (숫자·과일·도형·주사위·동전·시계·화살표·동물·글자색 등 27가지).</p>
  <p class="muted small" data-game="omok">점수 = 승 · 무 · 패 · 부전승 점수의 합이라 <b>이긴 횟수가 많을수록 점수가 높아요</b>. ⚡보너스(오목을 빨리 완성할수록 큼)는 점수에 더하지 않고, 점수가 같을 때 순위를 가려요. 순위는 점수 → ⚡보너스 → 평균 승리시간(짧을수록 위) 순이에요.</p>
  <p class="muted small" data-game="typing">☔ <b>단어 소나기</b>: 두 사람에게 같은 단어가 똑같이 떨어져요. 땅에 닿기 전에 입력하고 Enter! 놓치면 하트 💖가 줄고, 5콤보마다 상대에게 ⚡공격 단어를 보내요.
    하트가 먼저 다 떨어지면 패배(KO), 시간이 끝나면 점수가 높은 사람이 이겨요. 보너스 = KO는 빨리 이길수록, 시간 종료는 점수 차가 클수록 커요.</p>
  <p class="muted small" data-game="memory">🃏 <b>짝맞추기</b>: 두 사람이 같은 카드판을 번갈아 2장씩 뒤집어요. 짝을 맞히면 1점 + 한 번 더! 틀리면 상대 차례예요.
    카드가 다 맞춰지면(또는 라운드 시간이 끝나면) 짝이 많은 사람이 이겨요. 한 수 제한시간을 넘기면 <b>차례가 넘어가요</b>. 보너스 = 짝 차이가 클수록 커요.</p>
  <p class="muted small" data-game="chosung">ㄱㄴ <b>초성퀴즈</b>: 두 사람에게 같은 문제가 동시에 나와요. 초성(예: ㄱㅇㅇ)을 보고 낱말(고양이)을 <b>먼저</b> 입력하면 1점!
    시간의 절반이 지나면 첫 글자 힌트가 나와요. 문제가 다 끝나면 많이 맞힌 사람이 이겨요. 보너스 = 맞힌 개수 차이가 클수록 커요.</p>
  <p class="muted small" data-game="flag">🏳️ <b>국기 퀴즈</b>: 두 사람에게 같은 국기가 동시에 나와요. 나라 이름을 <b>먼저</b> 입력하면 1점! (띄어쓰기 상관없고, 터키·튀르키예처럼 다른 이름도 정답)
    쉬운 나라·보통·어려운 나라가 섞여서 나오고, 대륙과 글자 수를 알려 줘요. 시간의 절반이 지나면 초성 힌트가 나와요.
    <br><span class="credit">국기 그림: flag-icons (MIT License, © 2013 Panayiotis Lipiridis)</span></p>
  <p class="muted small" data-game="order">🔢 <b>넘버러쉬</b>: 두 사람에게 같은 숫자판이 나와요. <b>1부터 순서대로</b> 빨리 눌러요! 틀린 숫자를 누르면 0.8초 동안 멈춰요.
    <b>판마다 먼저 다 찾은 사람이 1승</b>, 두 사람 모두 다음 판으로 넘어가요. 3판이면 <b>2선승</b>, 5판이면 3선승! 시간이 끝나면 이긴 판 수(같으면 지금 판에서 더 많이 찾은 사람)로 정해요.
    보너스 = 판 차이가 클수록 커요 (2:0 승리는 보너스 전부, 2:1은 절반).</p>
  <p class="muted small" data-game="ten">💧 <b>버블텐</b>: 두 사람에게 같은 물방울이 같은 순서로 떠올라요. 물방울을 <b>끌어서 이어</b> 합이 <b>10</b>이 되면 펑! 2개든 3개든 4개든 괜찮아요. (끌기가 어려우면 하나씩 눌러도 돼요)
    합이 10이 아니면 0.6초 동안 멈춰요. 물방울을 <b>먼저 다 터뜨린 사람</b>이 이기고, 시간이 끝나면 많이 터뜨린 사람이 이겨요.</p></div>`;
}
/** 처음 보여 줄 학급 칸: 방 설정 → 지난번에 쓴 학급 → 지난번 학교·학년의 1반·2반 */
function teamRowsFor(settings) {
  let info = cleanTeamInfo(settings.teamInfo);
  if (info.length < 2 && settings.teamMode) info = (settings.teams || []).map((t, i) => {
    const x = teamInfoOf(t, settings);
    const m = /^(\d{1,2})반$/.exec(x.n);
    return { sc: x.sc, g: x.g, c: m ? Number(m[1]) : i + 1 };
  });
  if (info.length < 2) { try { info = cleanTeamInfo(JSON.parse(localStorage.getItem('byeol.teamInfo') || '[]')); } catch (e) { info = []; } }
  if (info.length < 2) {
    const sc = cleanSchool(localStorage.getItem('byeol.school')), g = Number(localStorage.getItem('byeol.grade')) || 0;
    info = [{ sc, g, c: 1 }, { sc, g, c: 2 }];
  }
  return info;
}
function teamRowHtml(r) {
  const gr = `<option value="0" ${r.g ? '' : 'selected'}>학년</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${r.g === n ? 'selected' : ''}>${n}학년</option>`).join('')}`;
  const cls = Array.from({ length: CLASS_MAX }, (_, i) => i + 1).map((n) => `<option value="${n}" ${r.c === n ? 'selected' : ''}>${n}반</option>`).join('');
  return `<div class="ts-row">
      <input class="ts-scin" value="${esc(r.sc)}" placeholder="학교 이름" maxlength="20" aria-label="학교">
      <select class="ts-gr" aria-label="학년">${gr}</select>
      <select class="ts-cls" aria-label="반">${cls}</select>
      <button type="button" class="ts-del" title="이 학급 빼기" aria-label="이 학급 빼기">×</button></div>`;
}
/** 학급 칸 → [{ sc, g, c }] */
function readTeamRows(prefix) {
  const box = $(`${prefix}_teamRows`);
  if (!box) return null;
  return [...box.querySelectorAll('.ts-row')].map((row) => ({
    sc: cleanSchool(row.querySelector('.ts-scin').value),
    g: Number(row.querySelector('.ts-gr').value) || 0,
    c: Number(row.querySelector('.ts-cls').value) || 1,
  }));
}
/** 학급 칸 움직이기: 추가·빼기·겹친 학급 표시 */
function bindTeamRows(prefix, onChange) {
  const box = $(`${prefix}_teamRows`);
  if (!box) return;
  const add = $(`${prefix}_teamAdd`);
  const refresh = () => {
    const rows = [...box.querySelectorAll('.ts-row')];
    const keys = readTeamRows(prefix).map((x) => `${x.sc}|${x.g}|${x.c}`);
    rows.forEach((row, i) => {
      row.classList.toggle('dup', keys.indexOf(keys[i]) !== i);
      row.querySelector('.ts-del').disabled = rows.length <= 2;
    });
    add.disabled = rows.length >= MAX_TEAMS;
  };
  add.onclick = () => {
    const cur = readTeamRows(prefix);
    if (cur.length >= MAX_TEAMS) return;
    // 마지막 학급의 학교·학년을 그대로, 반은 아직 안 쓴 번호로
    const last = cur[cur.length - 1] || { sc: '', g: 0 };
    const used = new Set(cur.filter((x) => x.sc === last.sc && x.g === last.g).map((x) => x.c));
    let c = 1;
    while (used.has(c) && c < CLASS_MAX) c += 1;
    box.insertAdjacentHTML('beforeend', teamRowHtml({ sc: last.sc, g: last.g, c }));
    refresh(); onChange();
  };
  box.onclick = (e) => {
    const del = e.target.closest('.ts-del');
    if (!del || box.querySelectorAll('.ts-row').length <= 2) return;
    del.closest('.ts-row').remove();
    refresh(); onChange();
  };
  box.oninput = refresh;
  box.onchange = () => { refresh(); onChange(); };
  refresh();
}
/* ---------- 🏅 여러 종목 코스 (올림픽) ----------
   왼쪽 카드에 요약만 보여 주고, [코스 짜기]를 누르면 큰 창에서 고르게 해요.
   카드의 data-on · data-games · data-rnd · data-n 이 설정값이에요 (readForm 이 읽어요). */
const OLY_ROUND_CHOICES = [2, 3, 4, 5, 6, 8, 10];
function olyCardHtml(prefix) {
  const box = $(`${prefix}_olyBox`);
  const on = Number(box.dataset.on), rnd = Number(box.dataset.rnd), list = olyParse(box.dataset.games);
  const n = rnd ? Math.min(Number(box.dataset.n) || list.length, list.length) : list.length;
  const tm = $(`${prefix}_teamMode`) && $(`${prefix}_teamMode`).checked;
  const rEl = $(`${prefix}_rounds`);
  const rounds = rEl ? Number(rEl.value) || 0 : 0;
  const course = rnd ? Array.from({ length: n }, (_, i) => `<span class="mc-ev rnd"><small>${i + 1}</small>🎲</span>`).join('<i class="mc-ar">›</i>')
    : list.map((g, i) => `<span class="mc-ev"><small>${i + 1}</small>${gIco(g)}${esc(GAMES[g])}</span>`).join('<i class="mc-ar">›</i>');
  return `<div class="mc-head">
      <span class="mc-title"><b>🏅 여러 종목 이어서</b><small>${on ? (tm ? '반 대항 올림픽 · 모든 종목 세트 합계로 우승 반' : '별별 올림픽 · 종목마다 메달, 메달 수로 종합 순위') : '여러 종목을 순서대로, 또는 🎲 랜덤으로 뽑아서 해요'}</small></span>
      <label class="mc-sw" title="켜기/끄기"><input type="checkbox" class="mc-on" ${on ? 'checked' : ''}><i></i></label></div>
    ${on ? `<div class="mc-course">${course || '<span class="muted small">아직 종목을 안 골랐어요</span>'}</div>
      <div class="mc-meta">${rnd ? `🎲 후보 ${list.length}종목 중 <b>${n}종목</b> 랜덤` : `✋ 고른 순서대로 <b>${n}종목</b>`}${rounds ? ` · 종목마다 <b>${rounds}라운드</b>` : ''}</div>` : ''}
    <button type="button" class="btn ${on ? 'ghost' : 'primary'} small mc-edit">${on ? '✏️ 코스 바꾸기' : '🗺️ 코스 짜기'}</button>`;
}
function bindOly(prefix, onChange) {
  const box = $(`${prefix}_olyBox`);
  if (!box) return;
  const draw = () => {
    box.innerHTML = olyCardHtml(prefix);
    box.classList.toggle('on', !!Number(box.dataset.on));
    box.querySelector('.mc-on').onchange = (e) => {
      if (e.target.checked && olyParse(box.dataset.games).length < 2) { e.target.checked = false; return openOlyModal(prefix, () => { draw(); onChange(); }); }
      box.dataset.on = e.target.checked ? 1 : 0;
      draw(); onChange();
    };
    box.querySelector('.mc-edit').onclick = () => openOlyModal(prefix, () => { draw(); onChange(); });
  };
  draw();
  const tm = $(`${prefix}_teamMode`), rEl = $(`${prefix}_rounds`);
  if (tm) tm.addEventListener('change', draw);
  if (rEl) rEl.addEventListener('change', draw);
}
/** 코스 짜기 창 */
function openOlyModal(prefix, done) {
  const box = $(`${prefix}_olyBox`);
  const rEl = $(`${prefix}_rounds`);
  const wasRnd = !!Number(box.dataset.rnd), saved = olyParse(box.dataset.games);
  const st = {
    rnd: wasRnd ? 1 : 0,
    pick: wasRnd ? [] : saved,
    pool: wasRnd && saved.length >= 2 ? saved : Object.keys(GAMES),
    n: Number(box.dataset.n) || 3,
    rounds: rEl ? Number(rEl.value) || 5 : 5,
  };
  let ov = $('olyModal');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'olyModal'; ov.className = 'modal hidden';
    ov.innerHTML = '<div class="modal-box mc-box"><button class="modal-close" type="button" aria-label="닫기">✕</button><div class="mc-body"></div></div>';
    document.body.appendChild(ov);
  }
  const body = ov.querySelector('.mc-body');
  const close = () => ov.classList.add('hidden');
  ov.querySelector('.modal-close').onclick = close;
  ov.onclick = (e) => { if (e.target === ov) close(); };
  const tm = $(`${prefix}_teamMode`) && $(`${prefix}_teamMode`).checked;
  const render = () => {
    const games = Object.keys(GAMES);
    const nMax = st.pool.length;
    st.n = Math.max(Math.min(2, nMax), Math.min(st.n, nMax));
    const ok = st.rnd ? nMax >= 2 && st.n >= 2 : st.pick.length >= 2;
    const cards = games.map((g) => {
      const i = st.pick.indexOf(g), inPool = st.pool.includes(g);
      const on = st.rnd ? inPool : i >= 0;
      return `<button type="button" class="mcg ${on ? 'on' : ''}" data-g="${g}">
        <span class="mcg-ico">${gIco(g)}</span><b>${esc(GAMES[g])}</b>${isParty(g) ? '<small>단체 게임</small>' : ''}
        <i class="mcg-badge">${st.rnd ? (inPool ? '✓' : '') : i >= 0 ? i + 1 : ''}</i></button>`;
    }).join('');
    const course = st.rnd
      ? Array.from({ length: st.n }, (_, i) => `<span class="mc-ev rnd"><small>${i + 1}</small>🎲 ?</span>`).join('<i class="mc-ar">›</i>')
      : st.pick.map((g, i) => `<span class="mc-ev"><small>${i + 1}</small>${gIco(g)}${esc(GAMES[g])}</span>`).join('<i class="mc-ar">›</i>') || '<span class="muted">종목을 하고 싶은 순서대로 눌러요</span>';
    body.innerHTML = `<h2 class="mc-h">🗺️ 여러 종목 코스 짜기</h2>
      <p class="muted small mc-sub">${tm ? '반 대항전: 모든 종목에서 딴 <b>세트를 다 더해서</b> 우승 반을 정해요.' : '개인전: 종목마다 1~3등에게 메달을 주고, <b>메달 수</b>로 종합 순위를 정해요.'}</p>
      <div class="mc-seg">
        <button type="button" class="${st.rnd ? '' : 'on'}" data-mode="0"><b>✋ 내가 고르기</b><small>누른 순서대로 해요</small></button>
        <button type="button" class="${st.rnd ? 'on' : ''}" data-mode="1"><b>🎲 랜덤으로 뽑기</b><small>종목마다 룰렛으로 뽑아요</small></button>
      </div>
      ${st.rnd ? `<div class="mc-row"><span class="mc-lab">몇 종목 할까요?</span>
          <span class="mc-step"><button type="button" data-n="-1" ${st.n <= 2 ? 'disabled' : ''}>−</button><b>${st.n}</b><small>종목</small><button type="button" data-n="1" ${st.n >= nMax ? 'disabled' : ''}>＋</button></span>
          <span class="muted small">켜 둔 후보 ${nMax}개 중에서 뽑아요 · 한 번 한 종목은 다시 안 나와요</span></div>` : ''}
      <div class="mc-lab2"><span>${st.rnd ? '뽑을 후보 종목 <small>빼고 싶은 종목은 눌러서 꺼요</small>' : '할 종목 <small>하고 싶은 순서대로 누르고, 다시 누르면 빠져요</small>'}</span>
        <span class="mc-quick">${st.rnd ? '<button type="button" data-q="all">모두 켜기</button>' : '<button type="button" data-q="clear">처음부터 다시</button>'}</span></div>
      <div class="mcg-grid">${cards}</div>
      <div class="mc-row"><span class="mc-lab">종목마다 라운드</span>
        <span class="mc-chips">${OLY_ROUND_CHOICES.map((r) => `<button type="button" class="${st.rounds === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</span>
        <span class="muted small">1:1 종목만 · 낙서 탐정·브레인벨은 그 종목 설정대로</span></div>
      <div class="mc-preview"><span class="mc-lab">코스</span><div class="mc-course">${course}</div></div>
      <div class="mc-foot"><button type="button" class="btn ghost" data-act="cancel">취소</button>
        <button type="button" class="btn go big" data-act="ok" ${ok ? '' : 'disabled'}>${ok ? '이 코스로 정하기' : st.rnd ? '후보를 2개 이상 켜 주세요' : '종목을 2개 이상 골라 주세요'}</button></div>`;
  };
  body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode != null) st.rnd = Number(b.dataset.mode);
    else if (b.dataset.n) st.n += Number(b.dataset.n);
    else if (b.dataset.r) st.rounds = Number(b.dataset.r);
    else if (b.dataset.q === 'all') st.pool = Object.keys(GAMES);
    else if (b.dataset.q === 'clear') st.pick = [];
    else if (b.dataset.g) {
      const g = b.dataset.g;
      if (st.rnd) st.pool = st.pool.includes(g) ? st.pool.filter((x) => x !== g) : Object.keys(GAMES).filter((x) => x === g || st.pool.includes(x));
      else if (st.pick.includes(g)) st.pick = st.pick.filter((x) => x !== g);
      else st.pick.push(g);
    } else if (b.dataset.act === 'cancel') return close();
    else if (b.dataset.act === 'ok') {
      box.dataset.on = 1;
      box.dataset.rnd = st.rnd;
      box.dataset.games = (st.rnd ? st.pool : st.pick).join(',');
      box.dataset.n = st.rnd ? st.n : 0;
      if (rEl) { rEl.value = st.rounds; rEl.dispatchEvent(new Event('change', { bubbles: true })); }
      close();
      done();
      return;
    } else return;
    sfx('click');
    render();
  };
  render();
  ov.classList.remove('hidden');
}
/** 종목에 따라 필요한 칸만 보이기 */
function bindForm(prefix, box) {
  const apply = () => {
    const g = (box.querySelector(`input[name="${prefix}_game"]:checked`) || {}).value || 'omok';
    box.querySelectorAll('[data-game]').forEach((el) => el.classList.toggle('hidden', !el.dataset.game.split(' ').includes(g)));

    if (prefix === 's') showPreview(g);
  };
  box.querySelectorAll(`input[name="${prefix}_game"]`).forEach((r) => { r.onchange = apply; });
  const tm = $(`${prefix}_teamMode`);
  // 대기실에서는 바로 저장해야 학생 화면에 반 고르기가 떠요
  const saveNow = () => { if (prefix === 'l' && room && room.state === 'lobby' && requireActive()) saveSettings(readForm('l')); };
  if (tm) tm.onchange = () => { tm.closest('.team-set').classList.toggle('on', tm.checked); saveNow(); };
  bindTeamRows(prefix, saveNow);
  bindOly(prefix, saveNow);
  // 선생님 문제를 쓰면 '선생님 문제' 주제를 저절로 켜요
  const dw = $(`${prefix}_drawWords`);
  if (dw) {
    dw.addEventListener('input', () => { const c = box.querySelector(`input[name="${prefix}_dtopic"][value="custom"]`); if (c && dw.value.trim()) c.checked = true; });
    dw.addEventListener('change', saveNow);
    box.querySelectorAll(`input[name="${prefix}_dtopic"]`).forEach((c) => c.addEventListener('change', saveNow));
  }
  apply();
}
/** 종목 미리보기: 넓은 화면은 오른쪽, 좁은 화면은 종목 카드 바로 아래 */
let gamePreview = null;
const narrowMq = window.matchMedia('(max-width: 1099px)');
function placePreview() {
  const box = $('pvBox'), pick = $('setupForm').querySelector('.game-pick');
  if (!box) return;
  if (narrowMq.matches && pick) pick.after(box);
  else $('setupSide').appendChild(box);
  // 넓은 화면: 스크롤 없이 한 화면에 보이게 칸 높이를 맞춰요
  //   종목 | 설정 + 서버 고르기 | 미리보기 + 방 만들기 + 다른 방 띄우기,  명예의 전당 버튼은 종목 아래
  const games = $('setupForm').querySelector('.fh-games'), opts = $('setupForm').querySelector('.fh-opts');
  const act = document.querySelector('#vSetup .setup-act'), more = document.querySelector('#vSetup .setup-more');
  if (!games || !opts || !act || !more) return;
  if (narrowMq.matches) {
    $('btnCreate').before($('serverPick'));
    more.prepend($('btnHallSetup'));
  } else {
    opts.appendChild($('serverPick'));
    games.appendChild($('btnHallSetup'));
  }
  $('btnHallSetup').after($('btnMatchSetup'));
}
narrowMq.addEventListener('change', placePreview);
function showPreview(game) {
  if (!$('pvBox') || typeof GamePreview === 'undefined') return;
  if (!gamePreview) gamePreview = new GamePreview($('pvBox'));
  placePreview();
  gamePreview.show(game);
}
function readForm(prefix) {
  const out = {};
  const g = document.querySelector(`input[name="${prefix}_game"]:checked`);
  if (g) out.game = g.value;
  for (const f of FIELDS) {
    const el = $(`${prefix}_${f.k}`);
    if (!el || el.value === '') continue;
    out[f.k] = f.toSrv ? f.toSrv(el.value) : f.str ? el.value : Number(el.value);
  }
  const tm = $(`${prefix}_teamMode`), tr = readTeamRows(prefix);
  if (tm) out.teamMode = tm.checked ? 1 : 0;
  if (tr) out.teamInfo = tr;
  const ob = $(`${prefix}_olyBox`);
  if (ob) {
    out.oly = Number(ob.dataset.on) ? 1 : 0;
    out.olyGames = ob.dataset.games || '';
    out.olyRnd = Number(ob.dataset.rnd) ? 1 : 0;
    out.olyN = Number(ob.dataset.n) || 0;
  }
  const dw = $(`${prefix}_drawWords`);
  if (dw) {
    out.drawWords = dw.value;
    out.drawTopics = [...document.querySelectorAll(`input[name="${prefix}_dtopic"]:checked`)].map((c) => c.value).join(',');
  }
  return out;
}
function setGameTag(game) {
  const t = $('gameTag');
  if (t) t.innerHTML = GAMES[game] ? `${gIco(game)} ${esc(GAMES[game])}` : '';
}

/* ---------- 동시 접속 수 (서버별, 모든 반 합계) ---------- */
const ONLINE_LIMIT = 100;   // Firebase 무료(Spark) 요금제 동시 접속 한도 (서버마다)
const onlineCounts = {};    // 서버 번호 → 접속 수 (null: 규칙 게시 전)
const onlineWatching = new Set();
const MULTI = F.SERVERS.length > 1;
/** 방 만들기 화면: 모든 서버를 연결해서 접속 수를 봐요 */
function watchOnlineCount() {
  if (boardMode || BOARD) return;
  F.keepOnly(F.SERVERS);
  for (const i of F.SERVERS) {
    if (onlineWatching.has(i)) continue;
    onlineWatching.add(i);
    F.ready(i).then(() => F.watchOnline(i, (n) => { onlineCounts[i] = n; updateOnlinePill(); }))
      .catch(() => { onlineCounts[i] = undefined; updateOnlinePill(); });
  }
  updateOnlinePill();
}
const levelOf = (n) => (n == null ? '' : n >= ONLINE_LIMIT * 0.9 ? 'danger' : n >= ONLINE_LIMIT * 0.7 ? 'warn' : '');
function updateOnlinePill() {
  const el = $('onlinePill');
  if (boardMode || BOARD) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const inRoom = code ? F.serverOfCode(code) : null;
  const show = inRoom !== null ? [inRoom] : F.SERVERS;
  const worst = show.map((i) => onlineCounts[i]).reduce((w, n) => (n == null ? w : Math.max(w, n)), -1);
  el.classList.toggle('warn', levelOf(worst) === 'warn');
  el.classList.toggle('danger', levelOf(worst) === 'danger');
  const num = (i) => (onlineCounts[i] == null ? '?' : onlineCounts[i]);
  if (!MULTI) {
    el.innerHTML = onlineCounts[0] === null ? '🌐 접속 수 <b>?</b>' : `🌐<span class="lbl"> 전체 접속</span> <b>${num(0)}</b><small>/${ONLINE_LIMIT}</small>`;
  } else if (inRoom !== null) {
    el.innerHTML = `🌐<span class="lbl"> ${F.serverName(inRoom)} 접속</span> <b>${num(inRoom)}</b><small>/${ONLINE_LIMIT}</small>`;
  } else {
    el.innerHTML = '🌐 ' + F.SERVERS.map((i) => `<span class="sv ${levelOf(onlineCounts[i])}"><span class="lbl">서버</span>${i + 1} <b>${num(i)}</b></span>`).join(' · ');
  }
  renderServerPick();
}
$('onlinePill').onclick = () => {
  const vals = F.SERVERS.map((i) => onlineCounts[i]);
  if (vals.some((n) => n === null)) return toast('Firebase 보안 규칙을 새 버전으로 다시 게시하면 접속 수가 보여요. (서버마다 따로 게시, 설치안내 3단계)', 5000);
  toast(MULTI
    ? `서버마다 따로 세요. 모든 반의 선생님 화면·학생·전자칠판을 합친 수이고, 서버 하나에 ${ONLINE_LIMIT}까지 동시에 쓸 수 있어요. 방을 만들 때 여유 있는 서버를 고르세요.`
    : `지금 별별리그에 접속한 화면 수예요. 모든 반의 선생님 화면·학생·전자칠판을 합친 수이고, 무료 요금제는 ${ONLINE_LIMIT}까지 동시에 쓸 수 있어요.`, 6000);
};

/** 방 만들기 화면의 서버 고르기 (서버가 2개 이상일 때만) */
let serverChoice = 'auto';
function autoServer() {
  // 접속 수를 아는 서버 중 가장 여유 있는 곳 (같으면 앞 번호)
  let best = F.SERVERS[0], bestN = Infinity;
  for (const i of F.SERVERS) { const n = onlineCounts[i]; if (typeof n === 'number' && n < bestN) { best = i; bestN = n; } }
  return best;
}
function chosenServer() {
  if (!MULTI) return 0;
  const i = Number(serverChoice);
  return serverChoice !== 'auto' && F.SERVERS.includes(i) ? i : autoServer();
}
function renderServerPick() {
  const box = $('serverPick');
  if (!MULTI) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const opt = (v, label, sub, lv) => `<label class="sp-opt ${lv}"><input type="radio" name="server" value="${v}" ${String(serverChoice) === String(v) ? 'checked' : ''}><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const key = JSON.stringify([serverChoice, F.SERVERS.map((i) => onlineCounts[i])]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const a = autoServer();
  box.innerHTML = `<div class="sp-head">🌐 서버 고르기 <span class="muted small">서버마다 동시 접속 ${ONLINE_LIMIT}까지 · 학생은 참가 코드만 쓰면 알아서 맞는 서버로 들어가요</span></div>
    <div class="sp-opts">${opt('auto', '자동', `여유 있는 ${F.serverName(a)}`, '')}${F.SERVERS.map((i) => {
      const n = onlineCounts[i];
      return opt(i, F.serverName(i), n == null ? '접속 수 ?' : `지금 ${n}/${ONLINE_LIMIT}`, levelOf(n));
    }).join('')}</div>`;
  box.querySelectorAll('input[name=server]').forEach((inp) => { inp.onchange = () => { serverChoice = inp.value; renderServerPick(); }; });
}

/* ---------- 시작 ---------- */
async function init() {
  if (!F.isConfigured()) return F.showConfigError();
  try {
    uid = await F.use(BOARD ? F.serverOfCode(BOARD) : 0);
  } catch (e) {
    $('vLoading').textContent = '접속 실패: ' + F.friendlyError(e);
    return;
  }
  if (!BOARD) ensureHall().catch(() => {});
  if (!BOARD) initMatch();
  $('setupForm').innerHTML = formHtml('s', null);
  bindForm('s', $('setupForm'));
  if (BOARD) return enterBoard(BOARD);
  watchOnlineCount();
  const saved = localStorage.getItem('omok.hostRoom');
  if (saved) {
    try {
      uid = await F.use(F.serverOfCode(saved));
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
        const me = await F.ready(F.serverOfCode(it.code));
        const meta = (await F.get(F.r(`rooms/${it.code}/meta`))).val();
        if (meta && meta.hostUid === me) await F.remove(F.r(`rooms/${it.code}`));
      } catch (e) { /* 무시 */ }
    } else keep.push(it);
  }
  localStorage.setItem('omok.myRooms', JSON.stringify(keep));
}

$('btnCreate').onclick = async () => {
  $('btnCreate').disabled = true;
  try {
    await cleanupOldRooms();
    const input = readForm('s');
    const terr = teamSetupError(input) || olySetupError(input);
    if (terr) { toast(terr, 4000); return; }
    const settings = sanitizeSettings(input);
    if (isOly(settings)) settings.game = olyList(settings)[0];   // 🏅 올림픽은 첫 종목부터
    let firstSpin = null;
    if (isOly(settings) && settings.olyRnd) {   // 🎲 랜덤 순서: 첫 종목도 룰렛으로
      const pk = olyPick(settings, 0);
      settings.olyGames = pk.games; settings.game = pk.g; firstSpin = pk.pool;
    }
    if (settings.teamMode) {
      localStorage.setItem('byeol.teamInfo', JSON.stringify(settings.teamInfo));
      localStorage.setItem('byeol.school', settings.school); localStorage.setItem('byeol.grade', String(settings.grade));
    }
    const c = await createRoomWith(settings, chosenServer());
    if (c) { if (firstSpin) gameSpinShow(settings.game, firstSpin, '🎲 첫 종목은…?'); return enterHost(c); }
    toast('방을 만들지 못했어요. 다시 시도해 주세요.');
  } catch (e) {
    toast(F.friendlyError(e), 5000);
  } finally {
    $('btnCreate').disabled = false;
  }
};
/** 새 방 만들기 → 참가 코드 (못 만들면 null) */
async function createRoomWith(settings, sv) {
  uid = await F.use(sv);
  for (let t = 0; t < 30; t++) {
    const c = F.randomCodeFor(sv);
    const metaRef = F.r(`rooms/${c}/meta`);
    const old = (await F.get(metaRef)).val();
    if (old) {
      if (old.createdAt && old.createdAt < serverNow() - 86400000) {
        try { await F.remove(F.r(`rooms/${c}`)); } catch (e) { continue; }
      } else continue;
    }
    const newMeta = { hostUid: uid, createdAt: Math.round(serverNow()), state: 'lobby', round: 0, settings, hostSession: mySession, hostOnline: true, leagueId: hallRandom(10), appVer: APP_VER };
    if (hallOwner && hallId) newMeta.hallId = hallId;
    const res = await F.runTransaction(metaRef, (cur) => (cur === null ? newMeta : undefined));
    if (res.committed && res.snapshot.val().hostUid === uid) {
      const list = JSON.parse(localStorage.getItem('omok.myRooms') || '[]');
      list.push({ code: c, at: Date.now() });
      localStorage.setItem('omok.myRooms', JSON.stringify(list));
      const prev = localStorage.getItem('omok.prevRoom');
      localStorage.removeItem('omok.prevRoom');
      // 예전 방에 새 코드를 남겨 학생들이 따라오게 해요 (예전 방이 다른 서버면 연결을 끊기 전에 꼭 보내요)
      if (prev && prev !== c) {
        await Promise.race([
          F.ready(F.serverOfCode(prev)).then(() => F.update(F.r(`rooms/${prev}/meta`), { nextCode: c })).catch(() => {}),
          new Promise((res) => setTimeout(res, 5000)),
        ]);
      }
      return c;
    }
  }
  return null;
}

/* ---------- 🤝 교류전 매칭 (js/match.js) ---------- */
function initMatch() {
  mbInit(F, {
    hidden: () => boardMode,
    currentCode: () => code,
    onChange: (n) => document.querySelectorAll('[data-mbadge]').forEach((b) => { b.textContent = n; b.classList.toggle('hidden', !n); }),
    /** 약속 시간에 반 대항전 방 열기: 두 학급 · 고른 종목으로 */
    openRoom: async ({ game, teamInfo, srv }) => {
      if (code) {
        if (!confirm('지금 방에서 나가 교류전 방을 새로 열까요?\n(지금 방에 있는 학생들은 새 방으로 자동으로 옮겨 가요)')) return null;
        leaveHost();
      }
      await cleanupOldRooms();
      const settings = sanitizeSettings({ ...readForm('s'), game, teamMode: 1, teamInfo });
      localStorage.setItem('byeol.teamInfo', JSON.stringify(settings.teamInfo));
      const sv = F.SERVERS.includes(srv) ? srv : chosenServer();
      const c = await createRoomWith(settings, sv);
      if (!c) { toast('방을 만들지 못했어요. 다시 시도해 주세요.'); return null; }
      enterHost(c);
      return c;
    },
    /** 상대 선생님이 연 방을 이 화면에 보기 전용으로 */
    openBoard: async (c) => {
      if (code && active) {
        if (!confirm('지금 방에서 나가 상대 방 화면을 띄울까요?\n(지금 방에 있는 우리 반 학생들도 교류전 방으로 자동으로 옮겨 가요)')) return;
        try { await F.update(F.r(`rooms/${code}/meta`), { nextCode: c }); } catch (e) { /* 무시 */ }
      }
      location.href = location.pathname + `?board=${c}` + (F.EMU ? '&emu' : '');
    },
  });
}
$('btnMatchSetup').onclick = () => mbOpen();
$('btnIntroMatch').onclick = () => mbOpen();
$('btnCloseMatch').onclick = mbClose;
$('matchModal').onclick = (e) => { if (e.target.id === 'matchModal') mbClose(); };

async function enterBoard(c) {
  try {
    const meta = (await F.get(F.r(`rooms/${c}/meta`))).val();
    if (!meta) throw new Error(`참가 코드 ${c} 방을 찾을 수 없어요. 코드를 확인해 주세요.`);
  } catch (e) {
    introSeen = true;
    render();
    toast(e.message || F.friendlyError(e), 5000);
    return;
  }
  boardMode = true;
  introSeen = true;
  document.body.classList.add('board-mode');
  enterHost(c);
}
/** 보기 전용 화면: 선생님이 새 방을 만들면 따라가기 */
async function followBoard(next) {
  unsubs.forEach((u) => u()); unsubs = [];
  closeWatch();
  try { await F.use(F.serverOfCode(next)); } catch (e) { /* 무시 */ }
  F.keepOnly([F.serverOfCode(next)]);
  history.replaceState(null, '', location.pathname + `?board=${next}` + (F.EMU ? '&emu' : ''));
  toast(`선생님이 새 방(${next})을 만들어서 화면을 옮겼어요`, 4000);
  lobbyFormFor = null; gridKey = '';
  enterHost(next);
}
$('btnBoardGo').onclick = () => {
  const c = $('inBoardCode').value.trim();
  if (!/^\d{4}$/.test(c)) return toast('참가 코드 4자리를 입력해 주세요.');
  location.href = location.pathname + `?board=${c}` + (F.EMU ? '&emu' : '');
};
function boardLink() { return location.origin + location.pathname + `?board=${code}` + (F.EMU ? '&emu' : ''); }
function openShare() {
  $('shareLink').value = boardLink();
  $('shareCode').textContent = code;
  $('shareModal').classList.remove('hidden');
}
$('btnCloseShare').onclick = () => $('shareModal').classList.add('hidden');
$('shareModal').onclick = (e) => { if (e.target.id === 'shareModal') $('shareModal').classList.add('hidden'); };
$('btnCopyShare').onclick = async () => {
  try { await navigator.clipboard.writeText($('shareLink').value); toast('주소를 복사했어요. 다른 반 선생님께 보내 주세요'); }
  catch (e) { $('shareLink').select(); toast('주소를 길게 누르거나 Ctrl+C로 복사해 주세요'); }
};

function enterHost(c) {
  code = c;
  // 방에 들어가면 이 방의 서버(+ 명예의 전당이 있는 서버 1)만 연결해 둬요
  F.keepOnly(boardMode ? [F.serverOfCode(c)] : [0, F.serverOfCode(c)]);
  updateOnlinePill();
  if (!boardMode) localStorage.setItem('omok.hostRoom', c);
  R = { meta: null, players: {}, presence: {}, stats: {}, matches: {}, resign: {}, kicked: {}, coins: {} };
  for (const k of GAME_DATA_KEYS) R[k] = {};
  const base = `rooms/${c}`;
  for (const key of ['meta', 'players', 'presence', 'stats', 'matches', 'resign', 'coins', ...(boardMode ? [] : ['kicked']), ...GAME_DATA_KEYS]) {
    unsubs.push(F.onValue(F.r(`${base}/${key}`), (s) => {
      R[key] = s.val() || (key === 'meta' ? null : {});
      if (key === 'meta') R.metaLoaded = true;
      onData();
    }));
  }
  // 🎨 낙서 탐정: 지금 차례 · 정답 목록 · 기록 · 순서 · 나온 제시어 (그림·답은 syncDrawSubs에서 차례마다)
  for (const [key, path] of [['dturn', 'turn'], ['dfeed', 'feed'], ['dlog', 'log'], ['dorder', 'order'], ['dused', 'used']]) {
    R[key] = key === 'dturn' ? null : {};
    unsubs.push(F.onValue(F.r(`${base}/draw/${path}`), (s) => {
      R[key] = s.val() || (key === 'dturn' ? null : {});
      onData();
    }));
  }
  // 🔔 브레인벨: 지금 라운드 · 라운드 기록 (누른 기록은 syncBellSubs에서 라운드마다)
  for (const [key, path] of [['bround', 'round'], ['blog', 'log']]) {
    R[key] = key === 'bround' ? null : {};
    unsubs.push(F.onValue(F.r(`${base}/bell/${path}`), (s) => {
      R[key] = s.val() || (key === 'bround' ? null : {});
      onData();
    }));
  }
  unsubs.push(F.onValue(F.r('.info/connected'), (s) => {
    if (s.val() === true && active) markOnline();
  }));
  if (!boardMode) claim();
  if (tickTimer) tickTimer.stop();
  tickTimer = startTicker(tick, 500);   // 창이 가려져도 느려지지 않는 타이머
  keepAwake(true);                       // 리그 중에는 화면이 꺼지지 않게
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
    await F.update(F.r(`rooms/${code}/meta`), { hostSession: mySession, hostOnline: true, appVer: APP_VER });
    await markOnline();
  } catch (e) { toast(F.friendlyError(e)); }
}
$('btnTakeOver').onclick = claim;
// 연결 상태 띠: 심판 화면 인터넷이 끊기면 크게 알려요
connBar(F, { role: () => (boardMode ? 'viewer' : active ? 'host' : 'viewer'), active: () => !!code });
// 다른 탭에 있다가 돌아오면, 밀린 판정(기권·시간 초과)을 바로 처리
document.addEventListener('visibilitychange', () => { if (!document.hidden && active) tick(); });

function leaveHost(msg) {
  // 학생들이 새 방으로 따라올 수 있게 예전 방 코드를 기억 (새 방을 만들 때 예전 방에 새 코드를 남겨요)
  if (code && !msg) localStorage.setItem('omok.prevRoom', code);
  unsubs.forEach((u) => u()); unsubs = [];
  stopDrawSubs();
  stopBellSubs();
  closeManage();
  $('rejoinBar').classList.add('hidden');
  if (tickTimer) { tickTimer.stop(); tickTimer = null; }
  keepAwake(false);
  if (!boardMode) localStorage.removeItem('omok.hostRoom');
  if (boardMode) {
    boardMode = false;
    document.body.classList.remove('board-mode');
    history.replaceState(null, '', location.pathname + (F.EMU ? '?emu' : ''));
  }
  code = null; R = null; room = null; active = false;
  closeWatch();
  watchOnlineCount();
  render();
  if (msg) toast(msg, 4000);
}

/* ---------- 데이터 → 화면/판정 ---------- */
function onData() {
  if (!R) return;
  if (R.metaLoaded && !R.meta) return leaveHost('리그가 삭제됐어요.');
  if (!R.meta) return;
  if (boardMode && R.meta.nextCode && R.meta.nextCode !== code) return followBoard(R.meta.nextCode);
  const wasActive = active;
  active = !boardMode && R.meta.hostSession === mySession;
  if (wasActive && !active) F.onDisconnect(F.r(`rooms/${code}/meta/hostOnline`)).cancel().catch(() => {});
  syncDrawSubs();
  syncBellSubs();
  room = buildRoom();
  // 예전 접속이 이미 사라진 이어하기 요청은 정리
  if (active) {
    const stale = Object.entries(R.players).filter(([, p]) => p.rejoinOf && !R.players[p.rejoinOf]);
    if (stale.length) F.update(F.r(`rooms/${code}`), Object.fromEntries(stale.map(([id]) => [`players/${id}/rejoinOf`, null]))).catch(() => {});
  }
  for (const id of Object.keys(matchCache)) if (!R.matches[id]) delete matchCache[id];
  for (const [id, m] of Object.entries(R.matches)) {
    matchCache[id] = buildGameView(id, m, gameData(m)[id], R.players, R.presence, room.settings);
  }
  render();
  renderRejoinBar();
  renderManage();
  if (active) { linkRoomToHall(); maybeSaveHall(); maybeSaveOly(); maybeGrantCoins(); }
  if (active) process();
  if (active && R.meta.state === 'draw') processDraw();
}

function buildRoom() {
  const meta = R.meta;
  const nm = (id, fb) => (R.players[id] ? R.players[id].name : fb);
  const matches = Object.entries(R.matches || {}).map(([id, m]) => {
    return {
      id, no: m.no, blackId: m.black, whiteId: m.white, game: m.game || 'omok', isFinal: !!m.isFinal, stage: m.stage || null,
      star: !!m.star, gold: !!m.gold,
      blackName: nm(m.black, m.blackName), whiteName: nm(m.white, m.whiteName),
      status: m.status, winner: m.winner || null, reason: m.reason || '',
      moves: (m.game || 'omok') === 'omok' ? replayMoves(R.moves[id]).list.length : 0, duration: m.duration ?? null,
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
function isLive(state) { return state === 'playing' || state === 'final'; }
/** 경기 종목의 진행 기록 (moves / typing / flips / quiz) */
function gameData(m) { return R[GAME_PATH[m.game || 'omok']] || {}; }
const delKeys = (path, obj, fromKey) => {
  const up = {};
  for (const k of Object.keys(obj || {})) if (fromKey == null || k >= fromKey) up[`${path}/${k}`] = null;
  return up;
};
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
    if (m.game === 'memory') { processMemory(id, m); continue; }
    if (m.game === 'chosung' || m.game === 'flag') { processQuiz(id, m); continue; }
    if (m.game === 'order' || m.game === 'ten') { processRace(id, m); continue; }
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

/* 넘버러쉬 · 버블텐: 다 끝낸 사람이 나오면 끝 (둘 다면 서버 시각이 빠른 사람) */
const raceView = (id, m) => buildGameView(id, m, R.typing[id], R.players, R.presence, room.settings);
function processRace(id, m) {
  const v = raceView(id, m);
  if (m.game === 'order') return processOrder(id, m, v);
  const A = v.a, B = v.b;
  if (!A.done && !B.done) return;
  const w = A.done && B.done ? (A.done === B.done ? null : (A.done < B.done ? m.black : m.white)) : (A.done ? m.black : m.white);
  const at = w ? (w === m.black ? A.done : B.done) : A.done;
  const dur = Math.max(0, (at - v.startAt) / 1000);
  const bonus = w ? Math.round(room.settings.speedBonus * Math.max(0, 1 - dur / ((v.endAt - v.startAt) / 1000))) : 0;
  const why = m.game === 'ten' ? '💧 물방울을 먼저 다 터뜨렸어요!' : `🏁 ${v.boards}판 먼저 완주!`;
  endMatch(id, w, w ? why : '🏁 똑같이 완주 (무승부)', { bonus, recordTime: !!w, endedAt: at });
}
/** 넘버러쉬: 판마다 먼저 다 찾은 사람이 1승 → 필요한 판 수(3판 2선승)를 먼저 이기면 승리 */
function orderBonus(v, w) {
  if (!w) return 0;
  const my = w === v.black.id ? v.sa : v.sb, op = w === v.black.id ? v.sb : v.sa;
  return Math.round(room.settings.speedBonus * Math.max(0, Math.min(1, (my - op) / v.need)));
}
function processOrder(id, m, v) {
  if (!v.over) return;
  const w = v.sa === v.sb ? null : (v.sa > v.sb ? m.black : m.white);
  const hi = Math.max(v.sa, v.sb), lo = Math.min(v.sa, v.sb);
  const why = v.boards === 1 ? '🏁 숫자판을 먼저 다 찾았어요!' : `🏁 ${hi} : ${lo}판 승리!`;
  endMatch(id, w, w ? why : `🏁 ${hi} : ${lo}판 (무승부)`, { bonus: orderBonus(v, w), recordTime: !!w, endedAt: v.overAt });
}
function finishOrderByTime(id, m) {
  const v = raceView(id, m);
  let w = v.sa === v.sb ? null : (v.sa > v.sb ? m.black : m.white);
  let tie = '';
  // 이긴 판 수가 같으면 지금 판에서 더 많이 찾은 사람
  if (!w && v.a.c !== v.b.c) { w = v.a.c > v.b.c ? m.black : m.white; tie = ` · ${v.cur + 1}판째 ${Math.max(v.a.c, v.b.c)} : ${Math.min(v.a.c, v.b.c)}개`; }
  const hi = Math.max(v.sa, v.sb), lo = Math.min(v.sa, v.sb);
  const bonus = w && !tie ? orderBonus(v, w) : 0;
  endMatch(id, w, `시간 종료 · ${hi} : ${lo}판${tie}${w ? '' : ' 동점 (무승부)'}`, { bonus, endedAt: v.endAt });
}
function finishRaceByTime(id, m) {
  if (m.game === 'order') return finishOrderByTime(id, m);
  const v = raceView(id, m);
  const u = '개';
  const w = v.sa === v.sb ? null : (v.sa > v.sb ? m.black : m.white);
  const hi = Math.max(v.sa, v.sb), lo = Math.min(v.sa, v.sb);
  const bonus = w ? Math.round(room.settings.speedBonus * Math.min(1, (hi - lo) / Math.max(1, hi))) : 0;
  endMatch(id, w, w ? `시간 종료 · ${hi} : ${lo}${u}` : `시간 종료 · ${hi} : ${lo}${u} 동점 (무승부)`, { bonus, endedAt: v.endAt });
}

/** 잘못된 기록이 1.5초 넘게 그대로일 때만 지우기
 *  (기록 이어 주기 직후엔 경기·기록 데이터가 따로 도착해서 잠깐 어긋나 보일 수 있어요) */
const badSeen = new Map();
function badLongEnough(key) {
  const now = Date.now();
  for (const [k, t] of badSeen) if (now - t > 60000) badSeen.delete(k);
  if (!badSeen.has(key)) { badSeen.set(key, now); return false; }
  return now - badSeen.get(key) >= 1500;
}

/* 짝맞추기: 잘못된 기록 정리, 카드를 다 맞추면 끝 */
function processMemory(id, m) {
  const v = matchCache[id];
  if (!v) return;
  if (v.rp.badKey) {
    if (badLongEnough(`f|${id}|${v.rp.badKey}|${JSON.stringify(R.flips[id][v.rp.badKey])}`)) {
      F.update(F.r(`rooms/${code}`), delKeys(`flips/${id}`, R.flips[id], v.rp.badKey)).catch(() => {});
    }
    return;
  }
  if (v.rp.done) finishMemory(id, m, v, '카드를 다 맞췄어요!', v.rp.lastT);
}
function finishMemory(id, m, v, why, endedAt) {
  const w = v.sa === v.sb ? null : (v.sa > v.sb ? m.black : m.white);
  const hi = Math.max(v.sa, v.sb), lo = Math.min(v.sa, v.sb);
  const bonus = w ? Math.round(room.settings.speedBonus * Math.min(1, (hi - lo) / v.pairs)) : 0;
  endMatch(id, w, `${why} 짝 ${hi} : ${lo}${w ? '' : ' 동점 (무승부)'}`, { bonus, endedAt });
}
/** 짝맞추기: 한 수 제한시간이 지나면 차례 넘기기 */
function passMemoryTurn(id, v) {
  const key = pad3(v.rp.count);
  if (ending.has('pass' + id + key)) return;
  ending.add('pass' + id + key);
  F.runTransaction(F.r(`rooms/${code}/flips/${id}/${key}`), (cur) => (cur === null ? { c: -1, t: F.serverTimestamp(), by: 'host' } : undefined))
    .catch(() => {}).finally(() => setTimeout(() => ending.delete('pass' + id + key), 3000));
}

/* 초성퀴즈: 잘못된 정답 기록 정리, 문제가 다 끝나면 판정 */
function processQuiz(id, m) {
  const v = matchCache[id];
  if (!v) return;
  if (v.tl.bad.length) {
    const old = v.tl.bad.filter((k) => badLongEnough(`q|${id}|${k}|${JSON.stringify(R.quiz[id][k])}`));
    if (old.length) F.update(F.r(`rooms/${code}`), Object.fromEntries(old.map((k) => [`quiz/${id}/${k}`, null]))).catch(() => {});
    return;
  }
  if (serverNow() >= v.tl.finishAt + 1500) {
    const w = v.sa === v.sb ? null : (v.sa > v.sb ? m.black : m.white);
    const hi = Math.max(v.sa, v.sb), lo = Math.min(v.sa, v.sb);
    const bonus = w ? Math.round(room.settings.speedBonus * Math.min(1, (hi - lo) / Math.max(1, v.tl.list.length))) : 0;
    endMatch(id, w, `정답 ${hi} : ${lo}${w ? '' : ' 동점 (무승부)'}`, { bonus, endedAt: v.tl.finishAt });
  }
}

/* 시간 검사 (0.5초마다) */
let autoStarting = false;
function tick() {
  if (active && R && R.meta && R.meta.state === 'roundEnd' && R.meta.autoNextAt && serverNow() >= R.meta.autoNextAt && !autoStarting) {
    autoStarting = true;
    F.update(F.r(`rooms/${code}/meta`), { autoNextAt: null })
      .then(() => startRound())
      .catch((e) => toast(F.friendlyError(e)))
      .finally(() => { autoStarting = false; });
    return;
  }
  if (active && R && R.meta && R.meta.state === 'draw') { drawTick(); return; }
  if (active && R && R.meta && R.meta.state === 'bell') { bellTick(); return; }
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
    if (m.game === 'chosung' || m.game === 'flag') continue;      // process()에서 판정
    if (m.game === 'order' || m.game === 'ten') {
      // 학생 화면의 마지막 기록이 도착하도록 2.5초 여유
      if (now >= m.startAt + (m.limit || (m.game === 'ten' ? s.tenTime : s.orderTime)) * 1000 + 2500) finishRaceByTime(id, m);
      continue;
    }
    if (m.game === 'memory') {
      const v = matchCache[id];
      if (!v) continue;
      if (R.meta.roundEndsAt && now >= R.meta.roundEndsAt) { finishMemory(id, m, v, '라운드 시간 종료 ·', R.meta.roundEndsAt); continue; }
      if (s.moveTime > 0 && !v.rp.done && now >= Math.max(v.turnDeadline || Infinity, hostResumedAt + s.moveTime * 1000) + 300) passMemoryTurn(id, v);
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
  const begin = m.startAt || m.startedAt;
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

  /* 4강전: 리그 점수는 그대로, 이긴 사람만 결승 진출 (비기면 리그 순위가 높은 선수 = black) */
  if (m.stage === 'semi') {
    const up = { ...base };
    if (!opts.noScore) {
      const w = winnerId || m.black, l = w === m.black ? m.white : m.black;
      up[`matches/${id}/winner`] = w;
      up[`meta/bracket/${id}`] = {
        w, l, wName: w === m.black ? bName : wName, lName: w === m.black ? wName : bName,
        reason: winnerId ? reason : `${reason} → 리그 순위가 높은 선수 진출`,
      };
    }
    const otherDone = Object.entries(R.matches).every(([mid, x]) => mid === id || x.status !== 'playing');
    if (otherDone) up['meta/roundEndsAt'] = null;
    return F.update(F.r(`rooms/${code}`), up).catch(fail);
  }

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
        game: m.game || 'omok', at: endedAt, bracket: m.stage === 'final' || null,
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
  const setFlags = { ...(m.star ? { x: 2 } : {}), ...(m.gold ? { gr: 1 } : {}) };   // 🏐 반 대항 세트제 기록
  if (!opts.noScore) {
    B.opponents[m.white] = (B.opponents[m.white] || 0) + 1;
    W.opponents[m.black] = (W.opponents[m.black] || 0) + 1;
    B.blackCount += 1;
    if (winnerId) {
      const [win, lose, winName, loseName] = winnerId === m.black ? [B, W, bName, wName] : [W, B, wName, bName];
      bonus = Math.max(0, Math.round(opts.bonus || 0));
      if (opts.recordTime) win.winTimes.push(duration);
      // ⚡ 보너스는 점수에 더하지 않고 따로 모아요 (점수가 같을 때 순위를 가려요).
      // 보너스를 점수에 더하면 '빨리 2번 이기고 1번 진' 학생이 '3번 이긴' 학생보다 점수가 높아질 수 있어서요.
      win.score += s.winPts; win.wins += 1; win.bonus += bonus;
      lose.score += s.lossPts; lose.losses += 1;
      win.results.push({ round: m.round, type: 'W', opp: loseName, pts: s.winPts, ...(bonus ? { b: bonus } : {}), ...setFlags });
      lose.results.push({ round: m.round, type: 'L', opp: winName, pts: s.lossPts, ...setFlags });
      points = { [winnerId]: s.winPts, [winnerId === m.black ? m.white : m.black]: s.lossPts };
    } else {
      B.score += s.drawPts; B.draws += 1; B.results.push({ round: m.round, type: 'D', opp: wName, pts: s.drawPts, ...setFlags });
      W.score += s.drawPts; W.draws += 1; W.results.push({ round: m.round, type: 'D', opp: bName, pts: s.drawPts, ...setFlags });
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
    // 다음 라운드 자동 시작 (마지막 라운드·결승·4강은 제외)
    if (s.autoNext && !m.stage && !m.isFinal && R.meta.round < s.rounds) up['meta/autoNextAt'] = Math.round(serverNow()) + s.autoDelay * 1000;
  }
  return F.update(F.r(`rooms/${code}`), up).catch(fail);
}

/** 경기 하나 만들기 (종목별 추가 정보 포함) */
/* ⚔️ 매칭 화면: 경기마다 두 캐릭터를 먼저 보여 주고 시작해요 (vsAt 까지) */
const MATCH_VS_MS = 3500;
function newMatch(no, round, b, w, now, s, extra = {}) {
  const vsAt = now + MATCH_VS_MS;
  const m = {
    no, round, black: b, white: w, game: s.game,
    blackName: R.players[b].name, whiteName: R.players[w].name,
    startedAt: s.game === 'omok' ? vsAt : now, vsAt, status: 'playing', ...extra,
  };
  if (s.game !== 'omok') {
    m.seed = extra.seed || Math.floor(Math.random() * 2147483647);
    m.startAt = vsAt + 4000;          // 매칭 화면 → 3,2,1 카운트다운
  }
  if (s.game === 'typing') { m.limit = s.typingTime; m.level = s.typingLevel; }
  if (s.game === 'memory') m.pairs = s.memoryPairs;
  if (s.game === 'order') { m.limit = s.orderTime; m.size = s.orderSize; m.boards = s.orderBoards; }
  if (s.game === 'ten') { m.limit = s.tenTime; m.tcount = s.tenCount; }
  if (s.game === 'chosung' || s.game === 'flag') { m.qcount = s.quizCount; m.qtime = s.quizTime; }
  return m;
}
function roundEndsAtFor(s, now0) {
  const now = now0 + MATCH_VS_MS;
  if (s.game === 'typing') return now + 4000 + s.typingTime * 1000;
  if (s.game === 'order') return now + 4000 + s.orderTime * 1000;
  if (s.game === 'ten') return now + 4000 + s.tenTime * 1000;
  if (s.game === 'chosung' || s.game === 'flag') return now + 4000 + s.quizCount * (s.quizTime * 1000 + QUIZ_GAP_MS);
  if (s.game === 'memory') return s.roundTime > 0 ? now + 4000 + s.roundTime * 1000 : null;
  return s.roundTime > 0 ? now + s.roundTime * 1000 : null;
}

async function startRound() {
  const s = room.settings;
  const allIds = Object.keys(R.players);
  // 이어하기를 기다리는 새 접속은 선생님이 정할 때까지 경기에 넣지 않음
  const connected = allIds.filter((id) => R.presence[id] && !isPendingRejoin(id));
  if (connected.length < 2) return toast('접속한 학생이 2명 이상이어야 시작할 수 있어요.');
  const teamMode = isTeamMode(s);
  const teamOf = (id) => teamOfPlayer(R.players[id], s);
  if (teamMode) {
    const terr = teamSetupError(s);
    if (terr) return toast(`${terr} (오른쪽 리그 설정에서 고친 뒤 [설정 저장])`, 6000);
    const noTeam = connected.filter((id) => !teamOf(id));
    if (noTeam.length) return toast(`반을 아직 안 고른 학생이 있어요: ${noTeam.map((id) => R.players[id].name).join(', ')} · 학생이 고르거나 "학생 관리"에서 정해 주세요.`, 6000);
    if (new Set(connected.map(teamOf)).size < 2) return toast('반 대항전은 서로 다른 반 학생이 있어야 시작할 수 있어요.');
  }
  const statsMap = Object.fromEntries(allIds.map((id) => [id, normalizeStats(R.stats[id])]));
  const prevRanks = Object.fromEntries(computeStandings(R.players, R.stats, R.presence, null).map((x) => [x.id, x.rank]));
  const round = (R.meta.round || 0) + 1;
  const now = Math.round(serverNow());
  const { pairs, bye, rests } = makePairings(connected, statsMap, teamMode ? teamOf : null);
  const matches = {};
  // 🏐 반 대항 세트제: 마지막 라운드는 ⭐골든 라운드(세트 2점), 라운드마다 한 경기는 🌟보너스 매치(반 점수 2배)
  const setMode = isSetMode(s);
  const gold = setMode && s.rounds >= 2 && round >= s.rounds;
  const star = setMode && pairs.length >= 2 ? Math.floor(Math.random() * pairs.length) : -1;
  pairs.forEach(([b, w], i) => {
    matches[`r${round}m${i + 1}`] = newMatch(i + 1, round, b, w, now, s, { ...(gold ? { gold: 1 } : {}), ...(i === star ? { star: 1 } : {}) });
  });
  const up = {
    ...clearedGameData(), matches,
    'meta/round': round, 'meta/state': 'playing', 'meta/roundStartedAt': now,
    'meta/roundEndsAt': roundEndsAtFor(s, now),
    'meta/byeId': bye || null, 'meta/prevRanks': prevRanks, 'meta/final': null, 'meta/bracket': null,
    'meta/restIds': rests.length ? Object.fromEntries(rests.map((id) => [id, true])) : null,
    'meta/autoNextAt': null,
  };
  // 반 대항: 짝이 없는 학생은 이번 라운드 쉼 (0점, 반 점수 공평하게)
  for (const id of rests) {
    const st = statsMap[id];
    st.rests += 1;
    st.results.push({ round, type: 'R', opp: null, pts: 0 });
    up[`stats/${id}`] = st;
  }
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
      ...clearedGameData(), matches: { final: m },
      'meta/state': 'final', 'meta/final': null, 'meta/byeId': null, 'meta/bracket': null, 'meta/restIds': null,
      'meta/roundStartedAt': now, 'meta/roundEndsAt': roundEndsAtFor(s, now),
    });
  } catch (e) { toast(F.friendlyError(e)); }
}

/* ---------- 4강 토너먼트: 1위 vs 4위, 2위 vs 3위 → 이긴 두 사람이 결승 ---------- */
function tourneySeeds() {
  return room.standings.filter((p) => p.connected).slice(0, 4);
}
async function startSemis() {
  if (!requireActive()) return;
  const S = tourneySeeds();
  if (S.length < 4) return toast('4강 토너먼트는 접속한 학생이 4명 이상 있어야 해요.');
  const note = S.every((p, i) => p.rank === i + 1) ? '' : '\n(끊긴 학생이 있어서 접속 중인 학생 중 상위 4명으로 정했어요.)';
  if (!confirm(`🏅 4강 토너먼트\n4강 1경기: ${S[0].rank}위 ${S[0].name} vs ${S[3].rank}위 ${S[3].name}\n4강 2경기: ${S[1].rank}위 ${S[1].name} vs ${S[2].rank}위 ${S[2].name}\n\n이긴 두 사람이 결승전에서 만나요. 시작할까요?\n(비기면 리그 순위가 높은 학생이 올라가요)${note}`)) return;
  const s = room.settings;
  const now = Math.round(serverNow());
  const extra = { isFinal: true, stage: 'semi' };
  ending.clear();
  hostResumedAt = 0;
  closeWatch();
  try {
    await F.update(F.r(`rooms/${code}`), {
      ...clearedGameData(),
      matches: { sf1: newMatch(1, room.round, S[0].id, S[3].id, now, s, extra), sf2: newMatch(2, room.round, S[1].id, S[2].id, now, s, extra) },
      'meta/state': 'final', 'meta/final': null, 'meta/byeId': null, 'meta/restIds': null,
      'meta/bracket': { seeds: S.map((p) => ({ id: p.id, name: p.name, rank: p.rank })), at: now },
      'meta/roundStartedAt': now, 'meta/roundEndsAt': roundEndsAtFor(s, now),
    });
  } catch (e) { toast(F.friendlyError(e)); }
}
/** 4강이 둘 다 끝났으면 결승 진출자 [높은 순위, 낮은 순위] */
function bracketFinalists() {
  const br = R.meta.bracket;
  if (!br || !br.seeds || !br.sf1 || !br.sf2 || br.final) return null;
  if (Object.values(R.matches).some((x) => x.status === 'playing')) return null;
  const seed = (id) => br.seeds.findIndex((p) => p.id === id);
  const pair = [br.sf1.w, br.sf2.w].sort((a, b) => seed(a) - seed(b));
  if (pair.some((id) => !R.players[id])) return null;
  return pair;
}
async function startBracketFinal() {
  if (!requireActive()) return;
  const pair = bracketFinalists();
  if (!pair) return toast('4강 두 경기가 모두 끝나야 결승을 시작할 수 있어요.');
  const s = room.settings;
  const now = Math.round(serverNow());
  const m = newMatch(1, room.round, pair[0], pair[1], now, s, { isFinal: true, stage: 'final' });
  ending.clear();
  hostResumedAt = 0;
  closeWatch();
  try {
    await F.update(F.r(`rooms/${code}`), {
      ...clearedGameData(), matches: { final: m },
      'meta/state': 'final', 'meta/final': null, 'meta/byeId': null, 'meta/bracket/final': true,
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
  if (input.teamMode && input.teamInfo !== undefined && cleanTeamInfo(input.teamInfo).length < 2) { toast('반 대항전은 서로 다른 학급을 2개 이상 정해 주세요.'); return; }
  const old = room.settings;
  const oerr = olySetupError(input);
  if (oerr) { toast(oerr, 4000); return; }
  const settings = sanitizeSettings(input, old, Math.max(1, room.round));
  const up = { 'meta/settings': settings };
  // 대기실에서 여러 종목을 새로 켜거나 바꾸면(아직 한 종목도 안 끝났을 때) 첫 종목으로 맞춰요
  if (isOly(settings) && room.state === 'lobby' && !olyDone(room.oly) && olyIdx(room.oly) === 0) {
    const ev = olyEvents(settings);
    if (settings.olyRnd) {
      if (!(old && old.oly && old.olyRnd && old.olyGames === settings.olyGames && ev.includes(settings.game))) {
        const pk = olyPick(settings, 0);
        settings.olyGames = pk.games; settings.game = pk.g;
        up['meta/spin'] = { g: pk.g, p: pk.pool.join(','), at: Math.round(serverNow()), t: '🎲 첫 종목은…?' };
      }
    } else settings.game = ev[0];
  }
  // 학급 칸을 고쳐서 반 이름이 바뀌면(예: '1반' → '별빛초 1반') 이미 반을 고른 학생도 같은 자리의 학급으로 따라 옮겨요
  if (old && old.teams && old.teams.length === settings.teams.length && settings.teams.join() !== old.teams.join()) {
    const moved = {};
    old.teams.forEach((t, i) => { if (!settings.teams.includes(t)) moved[t] = settings.teams[i]; });
    for (const p of room.players) {
      const pt = R.players[p.id] && R.players[p.id].team;
      if (pt && moved[pt]) up[`players/${p.id}/team`] = moved[pt];
    }
  }
  if (room.state === 'finished' && room.round < settings.rounds && !isParty(settings.game)) up['meta/state'] = 'roundEnd';
  try { await F.update(F.r(`rooms/${code}`), up); } catch (e) { toast(F.friendlyError(e)); }
}

/** 자동 넘김 켜기/끄기 (경기 중이든 라운드 결과 화면이든 바로) */
async function toggleAuto() {
  if (!requireActive()) return;
  const on = !room.settings.autoNext;
  const up = { 'meta/settings/autoNext': on ? 1 : 0, 'meta/autoNextAt': null };
  // 이미 라운드가 끝난 화면에서 켜면 지금부터 카운트다운
  if (on && room.state === 'roundEnd') up['meta/autoNextAt'] = Math.round(serverNow()) + room.settings.autoDelay * 1000;
  try {
    await F.update(F.r(`rooms/${code}`), up);
    toast(on ? `자동 넘김 켜짐: 라운드가 끝나면 ${room.settings.autoDelay}초 뒤 다음 라운드가 시작돼요` : '자동 넘김 꺼짐: 선생님이 직접 다음 라운드를 시작해요');
  } catch (e) { toast(F.friendlyError(e)); }
}
function autoBtnHtml(id) {
  const on = !!room.settings.autoNext;
  return `<button id="${id}" class="btn small auto-btn ${on ? 'on' : ''}" title="라운드가 끝나면 다음 라운드를 자동으로 시작">⏭ 자동 넘김 ${on ? `켜짐 · ${room.settings.autoDelay}초` : '꺼짐'}</button>`;
}

async function startNext() {
  if (!requireActive()) return;
  if (room.state === 'lobby') await saveSettings(readForm('l'));
  if (room.state !== 'lobby' && room.state !== 'roundEnd') return;
  if (isParty(room.settings.game)) { if (room.state === 'lobby') (room.settings.game === 'bell' ? startBell : startDraw)(); return; }
  startRound();
}
$('btnStart').onclick = startNext;

async function finishLeague() {
  if (!requireActive()) return;
  const why = room.state === 'final' ? (R.meta.bracket ? '토너먼트 취소' : '결승전 취소') : '리그 종료로 중단';
  for (const [id, m] of Object.entries(R.matches)) {
    if (m.status === 'playing') await endMatch(id, null, why, { noScore: true, skipRoundCheck: true });
  }
  const cancelTourney = room.state === 'final' ? { bracket: null, final: null } : {};
  try { await F.update(F.r(`rooms/${code}/meta`), { state: 'finished', roundEndsAt: null, autoNextAt: null, ...cancelTourney }); } catch (e) { toast(F.friendlyError(e)); }
}
$('btnBracketFinal').onclick = startBracketFinal;
$('btnFinishLeague').onclick = () => {
  const msg = room.state === 'final' ? `${R.meta.bracket ? '4강 토너먼트' : '결승전'}을 취소할까요? (리그 결과는 그대로 남아요)` : '리그를 지금 끝낼까요? 진행 중인 경기는 점수 없이 중단돼요.';
  if (!confirm(msg)) return;
  finishLeague();
};

function isPendingRejoin(id) {
  const p = R.players[id];
  return !!(p && p.rejoinOf && R.players[p.rejoinOf]);
}
function playingMatchOf(pid) {
  return Object.entries(R.matches).find(([, x]) => x.status === 'playing' && (x.black === pid || x.white === pid)) || null;
}
function opponentIn(m, pid) { return m.black === pid ? m.white : m.black; }

async function kick(pid) {
  if (!requireActive()) return;
  const m = playingMatchOf(pid);
  if (m) await endMatch(m[0], opponentIn(m[1], pid), '상대 퇴장');
  // 이름을 남겨서 학생 관리에서 '다시 들어올 수 있게' 풀어 줄 수 있어요
  const nm = (R.players[pid] && R.players[pid].name) || '';
  const up = { [`players/${pid}`]: null, [`presence/${pid}`]: null, [`kicked/${pid}`]: { n: nm.slice(0, 12), at: Math.round(serverNow()) } };
  // 이 학생에게 '이어하기'를 요청 중이던 새 접속은 요청 표시만 지우기
  for (const [id, p] of Object.entries(R.players)) if (p.rejoinOf === pid) up[`players/${id}/rejoinOf`] = null;
  try { await F.update(F.r(`rooms/${code}`), up); } catch (e) { toast(F.friendlyError(e)); }
}

/** 두 접속의 기록 합치기 (같은 라운드에 '-'(미참여)와 실제 경기가 있으면 실제 경기만 남김) */
function mergeStats(a, b, oldId, newId) {
  const A = normalizeStats(a), B = normalizeStats(b);
  const byRound = new Map();
  for (const r of [...A.results, ...B.results]) {
    if (!byRound.has(r.round)) byRound.set(r.round, []);
    byRound.get(r.round).push(r);
  }
  const results = [];
  for (const [, list] of [...byRound.entries()].sort((x, y) => x[0] - y[0])) {
    const real = list.filter((r) => r.type !== '-');
    results.push(...(real.length ? real : [list[0]]));
  }
  const opponents = { ...A.opponents };
  for (const [k, v] of Object.entries(B.opponents)) opponents[k] = (opponents[k] || 0) + v;
  delete opponents[oldId]; delete opponents[newId];
  return {
    score: A.score + B.score, wins: A.wins + B.wins, draws: A.draws + B.draws, losses: A.losses + B.losses,
    byes: A.byes + B.byes, rests: A.rests + B.rests, drew: A.drew + B.drew, blackCount: A.blackCount + B.blackCount,
    winTimes: [...A.winTimes, ...B.winTimes], opponents, results,
  };
}

/** 예전 접속(oldId)의 이름·점수·전적·이번 라운드 경기를 새 접속(newId)으로 옮기고 예전 접속은 정리 */
async function transferPlayer(oldId, newId) {
  if (!requireActive()) return;
  if (!R.players[oldId] || !R.players[newId] || oldId === newId) return;
  const oldName = R.players[oldId].name;
  const newInMatch = Object.values(R.matches).some((x) => x.black === newId || x.white === newId);
  // 새 접속이 이미 이번 라운드 경기에 들어가 있으면, 예전 접속의 경기는 상대 승리로 끝냄
  const oldLive = playingMatchOf(oldId);
  if (oldLive && newInMatch) await endMatch(oldLive[0], opponentIn(oldLive[1], oldId), '상대 퇴장');
  const up = {};
  up[`stats/${newId}`] = mergeStats(R.stats[oldId], R.stats[newId], oldId, newId);
  up[`stats/${oldId}`] = null;
  for (const [pid, st] of Object.entries(R.stats)) {
    if (pid === oldId || pid === newId || !st || !st.opponents || !st.opponents[oldId]) continue;
    const o = { ...st.opponents };
    o[newId] = (o[newId] || 0) + o[oldId];
    delete o[oldId];
    up[`stats/${pid}/opponents`] = o;
  }
  if (!newInMatch) {
    // 하던 경기를 새 접속이 그대로 이어서 하도록 자리 바꾸기
    for (const [mid, m] of Object.entries(R.matches)) {
      for (const side of ['black', 'white']) {
        if (m[side] !== oldId) continue;
        up[`matches/${mid}/${side}`] = newId;
        up[`matches/${mid}/${side}Name`] = oldName;
        if (m.winner === oldId) up[`matches/${mid}/winner`] = newId;
        if (m.points && m.points[oldId] !== undefined) {
          up[`matches/${mid}/points/${oldId}`] = null;
          up[`matches/${mid}/points/${newId}`] = m.points[oldId];
        }
        // 종목별 진행 기록도 새 접속 것으로
        for (const k of ['typing']) {
          if (R[k][mid] && R[k][mid][oldId]) {
            up[`${k}/${mid}/${newId}`] = R[k][mid][oldId];
            up[`${k}/${mid}/${oldId}`] = null;
          }
        }
        for (const k of ['flips', 'quiz']) {
          for (const [n, rec] of Object.entries(R[k][mid] || {})) if (rec && rec.by === oldId) up[`${k}/${mid}/${n}/by`] = newId;
        }
        if (R.resign[mid] === oldId) up[`resign/${mid}`] = newId;
      }
    }
    if (R.meta.byeId === oldId) up['meta/byeId'] = newId;
    if (R.meta.restIds && R.meta.restIds[oldId]) { up[`meta/restIds/${oldId}`] = null; up[`meta/restIds/${newId}`] = true; }
  }
  if (R.players[oldId].team) up[`players/${newId}/team`] = R.players[oldId].team;
  // 🎨 낙서 탐정: 그리는 차례 · 맞힌 기록 · 순서도 새 접속으로
  const dt = R.dturn;
  if (dt && dt.tid) {
    if (dt.drawer === oldId) { up['draw/turn/drawer'] = newId; DW.offSince = 0; }
    if (dt.solved && dt.solved[oldId] && !dt.solved[newId]) { up[`draw/turn/solved/${newId}`] = dt.solved[oldId]; up[`draw/turn/solved/${oldId}`] = null; }
    if (DW.solved[oldId]) { DW.solved[newId] = DW.solved[oldId]; delete DW.solved[oldId]; }
  }
  const ord = drawOrderList();
  if (ord.includes(oldId)) up['draw/order'] = ord.filter((id) => id !== newId).map((id) => (id === oldId ? newId : id));
  const pr = R.meta.prevRanks || {};
  if (pr[oldId] !== undefined) { up[`meta/prevRanks/${newId}`] = pr[oldId]; up[`meta/prevRanks/${oldId}`] = null; }
  const fin = R.meta.final;
  if (fin && fin.championId === oldId) up['meta/final/championId'] = newId;
  if (fin && fin.runnerUpId === oldId) up['meta/final/runnerUpId'] = newId;
  const br = R.meta.bracket;
  if (br && br.seeds) {
    br.seeds.forEach((p, i) => { if (p.id === oldId) up[`meta/bracket/seeds/${i}/id`] = newId; });
    for (const k of ['sf1', 'sf2']) {
      if (br[k] && br[k].w === oldId) up[`meta/bracket/${k}/w`] = newId;
      if (br[k] && br[k].l === oldId) up[`meta/bracket/${k}/l`] = newId;
    }
  }
  up[`players/${newId}/name`] = oldName;
  up[`players/${newId}/rejoinOf`] = null;
  up[`players/${oldId}`] = null;
  up[`presence/${oldId}`] = null;
  up[`kicked/${oldId}`] = 'moved';
  for (const [id, p] of Object.entries(R.players)) if (id !== newId && p.rejoinOf === oldId) up[`players/${id}/rejoinOf`] = null;
  try {
    await F.update(F.r(`rooms/${code}`), up);
    toast(`${oldName} 학생의 기록을 이어 줬어요 🔁`);
  } catch (e) { toast(F.friendlyError(e)); }
}

/** 같은 이름으로 새로 들어왔지만 다른 학생일 때: 이름 뒤에 숫자 붙여 따로 두기 */
async function keepSeparate(newId) {
  if (!requireActive() || !R.players[newId]) return;
  const base = R.players[newId].name.slice(0, 11);
  const names = new Set(Object.values(R.players).map((p) => p.name));
  let n = 2, name = base + n;
  while (names.has(name) && n < 9) { n++; name = base + n; }
  try {
    await F.update(F.r(`rooms/${code}/players/${newId}`), { name, rejoinOf: null });
  } catch (e) { toast(F.friendlyError(e)); }
}

/* 이어하기 요청 알림 줄 */
function pendingRejoins() {
  return Object.entries(R.players || {})
    .filter(([, p]) => p.rejoinOf && R.players[p.rejoinOf])
    .map(([id, p]) => ({ id, name: p.name, oldId: p.rejoinOf, oldOnline: !!R.presence[p.rejoinOf] }));
}
function renderRejoinBar() {
  const bar = $('rejoinBar');
  const list = code && R ? pendingRejoins() : [];
  bar.classList.toggle('hidden', !list.length);
  if (!list.length) { bar.innerHTML = ''; return; }
  const key = JSON.stringify(list);
  if (bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.innerHTML = list.map((x) => `<div class="rejoin-item">
      <span>🔁 <b>${esc(x.name)}</b> 학생이 새로 접속했어요. ${x.oldOnline ? '<small>(예전 접속도 아직 연결돼 있어요)</small>' : '<small>(예전 접속: 끊김)</small>'}</span>
      <button class="btn primary small" data-act="merge" data-new="${x.id}" data-old="${x.oldId}">예전 기록 이어 주기</button>
      <button class="btn ghost small" data-act="sep" data-new="${x.id}">다른 학생이에요</button>
    </div>`).join('');
  bar.querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.act === 'merge') transferPlayer(b.dataset.old, b.dataset.new);
      else keepSeparate(b.dataset.new);
    };
  });
}

/* 학생 관리 창 */
let manageOpen = false;
function openManage() { manageOpen = true; $('manageList').dataset.key = ''; $('manageModal').classList.remove('hidden'); renderManage(); }
function closeManage() { manageOpen = false; $('manageModal').classList.add('hidden'); }
$('btnCloseManage').onclick = closeManage;
$('manageModal').onclick = (e) => { if (e.target.id === 'manageModal') closeManage(); };

function playerStatusText(pid) {
  const m = Object.values(R.matches).find((x) => x.black === pid || x.white === pid);
  if (m) return m.status === 'playing' ? `${matchLabel(m, true)} 진행 중` : `${matchLabel(m, true)} 끝남`;
  if (R.meta.byeId === pid && isLive(R.meta.state)) return '부전승';
  if (R.meta.restIds && R.meta.restIds[pid] && isLive(R.meta.state)) return '쉼 (짝 없음)';
  return isLive(R.meta.state) ? '이번 라운드 쉬는 중' : '';
}
function renderManage() {
  if (!manageOpen || !room) return;
  const box = $('manageList');
  const ids = Object.keys(R.players).sort((a, b) => (R.presence[a] === R.presence[b] ? (R.players[a].name > R.players[b].name ? 1 : -1) : R.presence[a] ? 1 : -1));
  const scoreOf = (id) => normalizeStats(R.stats[id]).score;
  const tmode = isTeamMode(room.settings);
  // 내보낸 접속 ('moved'는 기록을 옮긴 예전 접속이라 빼요)
  const kicked = Object.entries(R.kicked || {}).filter(([, v]) => v && v !== 'moved').sort((a, b) => ((b[1] && b[1].at) || 0) - ((a[1] && a[1].at) || 0));
  const key = JSON.stringify([tmode, room.settings.teams, ids.map((id) => [id, R.players[id].name, R.players[id].team || '', !!R.presence[id], scoreOf(id), playerStatusText(id)]), kicked]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const kickedHtml = kicked.length ? `<div class="kicked-box"><h3>🚫 내보낸 학생 <span class="badge">${kicked.length}</span></h3>
      <p class="muted small">실수로 내보냈다면 <b>[다시 들어올 수 있게]</b>를 누른 뒤, 그 학생이 참가 코드로 다시 들어오면 돼요.</p>
      <div class="kicked-list">${kicked.map(([id, v]) => `<span class="kicked-item">${esc((v && v.n) || '이름 모름')} <button class="btn small" data-unkick="${id}">다시 들어올 수 있게</button></span>`).join('')}</div></div>` : '';
  const bindUnkick = () => box.querySelectorAll('[data-unkick]').forEach((b) => {
    b.onclick = async () => {
      if (!requireActive()) return;
      try { await F.remove(F.r(`rooms/${code}/kicked/${b.dataset.unkick}`)); toast('이제 그 학생이 다시 들어올 수 있어요. 참가 코드로 들어오라고 알려 주세요.', 4000); }
      catch (e) { toast(F.friendlyError(e)); }
    };
  });
  if (!ids.length) { box.innerHTML = '<p class="muted">아직 학생이 없어요.</p>' + kickedHtml; bindUnkick(); return; }
  const teamSel = (id) => {
    const cur = teamOfPlayer(R.players[id], room.settings);
    return `<select data-team="${id}" class="${cur ? '' : 'need'}"><option value="">반 고르기</option>${room.settings.teams.map((t) => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  };
  box.innerHTML = `<table class="manage"><thead><tr><th>이름</th>${tmode ? '<th>반</th>' : ''}<th>접속</th><th>지금</th><th>점수</th><th></th></tr></thead><tbody>${ids.map((id) => {
    const on = !!R.presence[id];
    const others = ids.filter((x) => x !== id);
    return `<tr class="${on ? '' : 'off-row'}">
      <td class="name">${esc(R.players[id].name)}</td>
      ${tmode ? `<td>${teamSel(id)}</td>` : ''}
      <td>${on ? '<span class="st on">🟢 접속</span>' : '<span class="st off">🔴 끊김</span>'}</td>
      <td class="small muted">${playerStatusText(id)}</td>
      <td>${scoreOf(id)}</td>
      <td class="acts">
        ${!on && others.length ? `<span class="move"><select data-old="${id}"><option value="">기록 옮길 새 접속 고르기</option>${others.map((x) => `<option value="${x}">${R.presence[x] ? '🟢' : '🔴'} ${esc(R.players[x].name)}</option>`).join('')}</select>
          <button class="btn small" data-move="${id}">기록 옮기기</button></span>` : ''}
        <button class="btn ghost small danger" data-kick="${id}">내보내기</button>
      </td></tr>`;
  }).join('')}</tbody></table>${kickedHtml}`;
  bindUnkick();
  box.querySelectorAll('[data-kick]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.kick;
      const nm = R.players[id] ? R.players[id].name : '학생';
      const live = playingMatchOf(id);
      if (!confirm(`${nm} 학생(접속)을 내보낼까요?${live ? '\n지금 경기 중이라 상대 학생이 승리 처리돼요.' : ''}\n내보낸 접속은 이 코드로 다시 들어올 수 없어요. (학생 관리 아래쪽에서 다시 풀어 줄 수 있어요)`)) return;
      kick(id);
    };
  });
  box.querySelectorAll('[data-team]').forEach((sel) => {
    sel.onchange = () => { if (requireActive()) setTeam(sel.dataset.team, sel.value); };
  });
  box.querySelectorAll('[data-move]').forEach((b) => {
    b.onclick = () => {
      const oldId = b.dataset.move;
      const sel = box.querySelector(`select[data-old="${oldId}"]`);
      const newId = sel && sel.value;
      if (!newId) return toast('기록을 받을 새 접속을 골라 주세요.');
      const o = R.players[oldId].name, n = R.players[newId].name;
      if (!confirm(`🔴 ${o} 의 점수·전적·이번 라운드 경기를\n${R.presence[newId] ? '🟢' : '🔴'} ${n} 에게 옮길까요?\n\n${n} 의 이름은 "${o}"(으)로 바뀌고, 예전 접속은 정리돼요.`)) return;
      transferPlayer(oldId, newId);
    };
  });
}

/** 선생님이 학생의 반을 정하거나 바꾸기 (점수는 학생을 따라가요) */
async function setTeam(pid, team) {
  if (!R.players[pid]) return;
  try { await F.update(F.r(`rooms/${code}/players/${pid}`), { team: team || null }); } catch (e) { toast(F.friendlyError(e)); }
}

/* ---------- 🏛 명예의 전당 ---------- */
let hallId = localStorage.getItem('league.hall') || null;
let hallOwner = false;
let lastHallSig = '';
let hallLinkTried = '';

/** 이 컴퓨터의 명예의 전당 준비 (없으면 새로 만들기) */
async function ensureHall() {
  if (hallId) {
    try {
      hallOwner = (await F.get(F.r(`halls/${hallId}/owners/${F.uidOf(0)}`))).val() === true;
    } catch (e) { hallOwner = false; }
    return;
  }
  await createHall();
}
async function createHall() {
  for (let t = 0; t < 8; t++) {
    const id = hallRandom(6), key = hallRandom(8);
    try {
      await F.set(F.r(`halls/${id}`), { info: { name: '우리 반', createdAt: F.serverTimestamp() }, owners: { [F.uidOf(0)]: true } });
    } catch (e) { continue; }   // 이미 있는 번호면 다시
    await F.set(F.r(`hallKeys/${id}`), key);
    hallId = id; hallOwner = true;
    localStorage.setItem('league.hall', id);
    return id;
  }
  throw new Error('명예의 전당을 만들지 못했어요.');
}

/** 예전에 만든 방(명예의 전당이 없던 방)도 연결 */
function linkRoomToHall() {
  if (!hallOwner || !hallId || !R.meta || R.meta.hallId || hallLinkTried === code) return;
  hallLinkTried = code;
  F.update(F.r(`rooms/${code}/meta`), { hallId, leagueId: R.meta.leagueId || `${code}-${R.meta.createdAt}` }).catch(() => {});
}

/** 같은 학생들로 새 판: 점수·경기 기록을 지우고 대기실로 (학생·반은 그대로) */
function resetLeagueUpdate(extra = {}) {
  return {
    stats: null, coins: null, ...clearedGameData(),
    'meta/state': 'lobby', 'meta/round': 0, 'meta/byeId': null, 'meta/prevRanks': null, 'meta/restIds': null,
    'meta/roundEndsAt': null, 'meta/roundStartedAt': null, 'meta/final': null, 'meta/bracket': null,
    'meta/autoNextAt': null, 'meta/leagueId': hallRandom(10), ...extra,
  };
}

/* ---------- 🐣 캐릭터 코인 ----------
   라운드가 끝나면(roundEnd) 그 라운드 결과로, 리그가 끝나면(finished) 순위 보너스로 코인을 줘요.
   avatars/{hid}/{아이디}/log/{리그id_키} 는 한 번만 쓸 수 있어서 같은 코인을 두 번 받지 않아요.
   rooms/{코드}/coins/{키} = { uid: 코인 } 은 학생 화면에 "+10 받았어요"를 보여 주는 기록 */
const coinBusy = new Set();
function coinPlan() {
  const meta = R.meta, s = room.settings, given = R.coins || {}, out = [];
  const withId = Object.entries(R.players).filter(([, p]) => p && p.pid);
  if (!withId.length) return out;
  if (!isParty(s.game)) {
    for (let r = 1; r <= (meta.round || 0); r++) {
      if (given['r' + r]) continue;
      const amt = {};
      for (const [id] of withId) {
        const res = Object.values((R.stats[id] && R.stats[id].results) || {}).find((x) => x && x.round === r);
        if (!res) continue;
        const c = { W: COIN.W, D: COIN.D, L: COIN.L, B: COIN.B, R: COIN.B }[res.type] || 0;
        if (c) amt[id] = c * (res.gr ? 2 : 1);
      }
      out.push({ key: 'r' + r, amt });
    }
  }
  if (meta.state === 'finished') {
    if (!given.end) {
      const amt = {};
      for (const st of room.standings) {
        if (!R.players[st.id] || !R.players[st.id].pid) continue;
        const c = isParty(s.game) ? (COIN.party[st.rank - 1] || (st.score > 0 || st.wins > 0 ? COIN.partyElse : 0)) : (COIN.top[st.rank - 1] || 0);
        if (c) amt[st.id] = c;
      }
      out.push({ key: 'end', amt });
    }
    const ch = meta.final && meta.final.championId;
    if (ch && !given.champ && R.players[ch] && R.players[ch].pid) out.push({ key: 'champ', amt: { [ch]: COIN.champ } });
  }
  return out;
}
async function maybeGrantCoins() {
  const meta = R.meta;
  if (!hallOwner || !meta.hallId || meta.hallId !== hallId || !room) return;
  if (!['roundEnd', 'finished'].includes(meta.state)) return;
  const lid = meta.leagueId || `${code}-${meta.createdAt}`;
  const c0 = code;
  for (const { key, amt } of coinPlan()) {
    const tag = lid + '|' + key;
    if (coinBusy.has(tag)) continue;
    coinBusy.add(tag);
    const rec = {};
    await Promise.all(Object.entries(amt).map(async ([id, v]) => {
      const pid = R.players[id] && R.players[id].pid;
      if (!pid || !(v > 0)) return;
      const base = `avatars/${hallId}/${pid}`;
      try {
        await F.update(F.r(base), { earned: F.increment(v), [`log/${lid}_${key}`]: v });
        rec[id] = v;
      } catch (e) {
        // 이미 받은 코인이면(기록이 있으면) 보여 주기만
        try { if ((await F.get(F.r(`${base}/log/${lid}_${key}`))).exists()) rec[id] = v; } catch (e2) { /* 무시 */ }
      }
    }));
    if (code !== c0) return;
    F.set(F.r(`rooms/${code}/coins/${key}`), Object.keys(rec).length ? rec : { _: 0 }).catch(() => coinBusy.delete(tag));
  }
}

/* ---------- 🏅 반 대항 올림픽 ----------
   종목이 끝나면(finished) 반 순위를 meta/oly/res/{순번}에 남기고, [다음 종목]으로 같은 방에서 이어서 해요 */
let lastOlySig = '';
function maybeSaveOly() {
  const meta = R.meta, s = room && room.settings;
  if (!s || !isOly(s) || meta.state !== 'finished') return;
  const idx = olyIdx(meta.oly);
  if (idx >= olyCount(s)) return;
  let rec;
  if (s.teamMode) {
    const ts = room.teamStandings;
    if (!ts || !ts.some((t) => t.count > 0)) return;
    // 🏐 세트: 1:1 종목은 이 종목에서 딴 세트, 단체 종목은 1등 반이 OLY_PARTY_SETS
    const party = isParty(s.game);
    rec = { g: s.game, t: ts.map((t) => t.name), r: ts.map((t) => t.rank), s: ts.map((t) => (party ? (t.rank === 1 && ts.some((x) => x.rank > 1) ? OLY_PARTY_SETS : 0) : t.sets || 0)) };
  } else {
    const st = (room.standings || []).filter((x) => x.score > 0 || x.wins > 0 || (x.results && x.results.length));
    if (!st.length) return;
    rec = { g: s.game, t: st.map((x) => x.id), n: st.map((x) => x.name), r: st.map((x) => x.rank) };
  }
  const old = meta.oly && meta.oly.res && meta.oly.res[idx];
  const sig = `${code}|${idx}|${JSON.stringify(rec)}`;
  const norm = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === 'object' ? Object.values(v) : v])));
  if (old && norm(old) === norm(rec)) { lastOlySig = sig; return; }
  if (sig === lastOlySig) return;
  lastOlySig = sig;
  F.set(F.r(`rooms/${code}/meta/oly/res/${idx}`), rec).catch(() => { lastOlySig = ''; });
}
async function olyNext() {
  if (!requireActive()) return;
  const s = room.settings, list = olyEvents(s), idx = olyIdx(room.oly);
  let next = list[idx + 1];
  if (!next) return;
  if (!(room.oly && room.oly.res && room.oly.res[idx]) && !confirm('이번 종목 결과(메달)가 아직 없어요. 그래도 다음 종목으로 넘어갈까요?')) return;
  lobbyFormFor = null;
  ending.clear();
  const extra = { 'meta/oly/idx': idx + 1 };
  let input = { game: next };
  if (s.olyRnd) {   // 🎲 남은 종목 중에서 룰렛으로
    const pk = olyPick(s, idx + 1);
    next = pk.g; input = { game: next, olyGames: pk.games };
    extra['meta/spin'] = { g: next, p: pk.pool.join(','), at: Math.round(serverNow()), t: `🎲 ${idx + 2}번째 종목은…?` };
  }
  const settings = sanitizeSettings(input, s);
  extra['meta/settings'] = settings;
  try { await F.update(F.r(`rooms/${code}`), resetLeagueUpdate(extra)); }
  catch (e) { toast(F.friendlyError(e)); }
}
async function olyRestart() {
  if (!requireActive()) return;
  if (!confirm('지금까지 결과를 지우고 첫 종목부터 다시 할까요?')) return;
  lobbyFormFor = null;
  ending.clear();
  const extra = { 'meta/oly': null };
  let input = { game: olyList(room.settings)[0] };
  if (room.settings.olyRnd) {
    const pk = olyPick(room.settings, 0);
    input = { game: pk.g, olyGames: pk.games };
    extra['meta/spin'] = { g: pk.g, p: pk.pool.join(','), at: Math.round(serverNow()), t: '🎲 첫 종목은…?' };
  }
  extra['meta/settings'] = sanitizeSettings(input, room.settings);
  try { await F.update(F.r(`rooms/${code}`), resetLeagueUpdate(extra)); }
  catch (e) { toast(F.friendlyError(e)); }
}

/** 🎲 랜덤 종목으로 이어서: 같은 학생들로, 이 방에서 아직 안 한 종목 중 하나를 룰렛으로 (다 했으면 지금 종목만 빼고) */
async function randomNext() {
  if (!requireActive()) return;
  const cur = room.settings.game;
  let played = String(R.meta.played || '').split(',').filter((g) => GAMES[g]);
  if (!played.includes(cur)) played.push(cur);
  let pool = Object.keys(GAMES).filter((g) => !played.includes(g));
  if (!pool.length) { pool = Object.keys(GAMES).filter((g) => g !== cur); played = [cur]; }
  if (!confirm('점수를 지우고 같은 학생들로 🎲 랜덤 종목 새 리그를 할까요?\n(이 방에서 이미 한 종목은 빼고 뽑아요 · 대기실에서 종목을 바꿀 수도 있어요)')) return;
  const g = pool[Math.floor(Math.random() * pool.length)];
  lobbyFormFor = null;
  ending.clear();
  const settings = sanitizeSettings({ game: g }, room.settings);
  try {
    await F.update(F.r(`rooms/${code}`), resetLeagueUpdate({
      'meta/settings': settings, 'meta/played': [...played, g].join(','),
      'meta/spin': { g, p: pool.join(','), at: Math.round(serverNow()), t: '🎲 다음 종목은…?' },
    }));
  } catch (e) { toast(F.friendlyError(e)); }
}

/** 라운드가 끝날 때마다 이번 리그 점수를 명예의 전당에 저장 (같은 리그는 덮어써서 두 번 더해지지 않아요) */
function maybeSaveHall() {
  const meta = R.meta;
  if (!hallOwner || !meta.hallId || meta.hallId !== hallId) return;
  if (!['roundEnd', 'finished'].includes(meta.state) || !(meta.round >= 1)) return;
  const lid = meta.leagueId || `${code}-${meta.createdAt}`;
  // 반 대항전: 개인 기록은 남기지 않고 🏫 학급 명예의 전당에 학급 결과만
  if (isTeamMode(room.settings)) return saveClassHall(meta, lid);
  const rec = hallLeagueRecord(meta, room.standings, room.settings.game, code);
  if (!rec.list.length) return;
  const sig = lid + JSON.stringify(rec);
  if (sig === lastHallSig) return;
  lastHallSig = sig;
  F.set(F.r(`halls/${hallId}/leagues/${lid}`), { ...rec, at: F.serverTimestamp() }).catch(() => { lastHallSig = ''; });
}

function saveClassHall(meta, lid) {
  const rec = classHallRecord(meta, room.settings, room.teamStandings, code);
  if (!rec) return;
  const sig = 'C' + lid + JSON.stringify(rec);
  if (sig === lastHallSig) return;
  lastHallSig = sig;
  F.set(F.r(`classHall/${lid}`), { ...rec, hid: hallId, by: F.uidOf(0), at: F.serverTimestamp() }).catch(() => { lastHallSig = ''; });
}

let hallUnsub = null, hallData = null, hallGame = 'all', hallKey = '';
/* 🏫 학급 순위 보기 */
let hallView = 'person', classData = null, classUnsub = null, classFilter = null;
let avHallUnsub = null, avHallData = null;
function setHallView(v) {
  hallView = v;
  if (v === 'avatar' && !avHallUnsub && hallId) {
    avHallData = null;
    avHallUnsub = F.onValue(F.r(`avatars/${hallId}`), (s) => { avHallData = s.val() || {}; renderHallModal(); }, () => { avHallData = {}; renderHallModal(); });
  }
  if (v === 'class' && !classUnsub) {
    classData = null;
    classUnsub = F.onValue(F.r('classHall'), (s) => { classData = s.val() || {}; renderHallModal(); }, () => { classData = {}; renderHallModal(); });
  }
  renderHallModal();
}
async function openHall() {
  $('hallModal').classList.remove('hidden');
  hallData = null; hallKey = '';
  // 반 대항전 방에서는 학급 순위부터 보여 줘요
  const s = room && room.settings;
  classFilter = classFilter || { school: (s && isTeamMode(s) && new Set(s.teams.map((t) => teamInfoOf(t, s).sc)).size > 1 ? 'all' : (s && s.school) || localStorage.getItem('byeol.school')) || 'all', grade: 0 };
  setHallView(s && isTeamMode(s) ? 'class' : 'person');
  if (!hallId) { try { await createHall(); } catch (e) { toast(F.friendlyError(e)); } }
  renderHallModal();
  if (hallUnsub) hallUnsub();
  if (!hallId) return;
  hallUnsub = F.onValue(F.r(`halls/${hallId}`), (snap) => { hallData = snap.val() || { info: {}, leagues: {} }; purgeRemovedGames(); renderHallModal(); });
  if (hallOwner) F.get(F.r(`hallKeys/${hallId}`)).then((sn) => { hallKey = sn.val() || ''; renderHallModal(); }).catch(() => {});
}
function closeHall() {
  $('hallModal').classList.add('hidden');
  if (hallUnsub) { hallUnsub(); hallUnsub = null; }
  if (classUnsub) { classUnsub(); classUnsub = null; }
  if (avHallUnsub) { avHallUnsub(); avHallUnsub = null; }
}
$('btnCloseHall').onclick = closeHall;
$('hallModal').onclick = (e) => { if (e.target.id === 'hallModal') closeHall(); };
$('btnHallSetup').onclick = openHall;

/* ---------- 첫 소개 화면 ---------- */
let introSeen = sessionStorage.getItem('byeol.intro') === '1';
let introPreview = null;
function renderIntro() {
  show('vIntro');
  setGameTag(null);
  $('topInfo').innerHTML = '';
  $('passiveNotice').classList.add('hidden');
  if (!$('introGames').childElementCount) {
    $('introGames').innerHTML = Object.keys(GAMES).map((k) => `<button type="button" class="ig-card" data-g="${k}">
        <span class="game-ico gi-${k}">${GAME_SVG[k]}</span>
        <b>${GAMES[k]}</b><p>${GAME_DESC[k]}</p><span class="ig-go">이 종목으로 시작 →</span></button>`).join('');
    $('introGames').querySelectorAll('.ig-card').forEach((b) => { b.onclick = () => startFromIntro(b.dataset.g); });
  }
  if (!introPreview) {
    introPreview = new GamePreview($('introPreview'));
    introPreview.show('omok', { rotate: true });
  }
}
function startFromIntro(game) {
  introSeen = true;
  sessionStorage.setItem('byeol.intro', '1');
  if (game) {
    const r = document.querySelector(`input[name="s_game"][value="${game}"]`);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change')); }
  }
  render();
  window.scrollTo(0, 0);
}
$('btnIntroStart').onclick = () => startFromIntro();
$('btnIntroStart2').onclick = () => startFromIntro();
$('btnIntroHall').onclick = openHall;
$('btnBackIntro').onclick = () => { introSeen = false; sessionStorage.removeItem('byeol.intro'); render(); window.scrollTo(0, 0); };

/** 없어진 종목(틀린그림찾기)의 명예의 전당 기록 지우기 (방장 컴퓨터만) */
function purgeRemovedGames() {
  if (!hallOwner || !hallId || !hallData) return;
  const up = {};
  for (const [lid, L] of Object.entries(hallData.leagues || {})) if (L && GAME_REMOVED.includes(L.game)) up[lid] = null;
  if (Object.keys(up).length) F.update(F.r(`halls/${hallId}/leagues`), up).catch(() => {});
}

function renderHallModal() {
  if ($('hallModal').classList.contains('hidden')) return;
  const adm = $('hallAdmin');
  if (hallView === 'avatar') {
    renderAvatarHall($('hallBody'), avHallData, {
      teacher: hallOwner, onView: setHallView,
      onReset: async (pid) => {
        if (!confirm(`'${pid}' 캐릭터의 비밀번호를 지울까요? 학생이 같은 아이디로 새 비밀번호를 정해서 들어오면 돼요.`)) return;
        try { await F.remove(F.r(`avatarPins/${hallId}/${pid}`)); toast('비밀번호를 지웠어요. 학생이 새 비밀번호로 들어오면 돼요.'); } catch (e) { toast(F.friendlyError(e)); }
      },
      onDel: async (pid) => {
        if (!confirm(`'${pid}' 캐릭터를 지울까요? 모은 코인과 꾸미기가 모두 사라져요.`)) return;
        try { await F.remove(F.r(`avatarPins/${hallId}/${pid}`)); await F.remove(F.r(`avatars/${hallId}/${pid}`)); toast('지웠어요.'); } catch (e) { toast(F.friendlyError(e)); }
      },
    });
    adm.innerHTML = '';
    return;
  }
  if (hallView === 'class') {
    const s = room && room.settings;
    const myKeys = s && isTeamMode(s) && s.school ? s.teams.map((t) => classKeyOf(s, t)) : [];
    // 학교 이름이 아직 기록에 없으면 전체 학교로
    const f = { ...classFilter };
    if (classData && f.school !== 'all' && !Object.values(classData).some((L) => L && L.school && classSchoolsOf(L).includes(f.school))) f.school = 'all';
    renderClassHall($('hallBody'), classData, {
      filter: f, myKeys, myLabel: '이 방', myUid: F.uidOf(0),
      onFilter: (nf) => { classFilter = nf; renderHallModal(); },
      onView: setHallView,
      onDel: async (lid) => {
        if (!confirm('이 반 대항전 기록을 학급 명예의 전당에서 지울까요?')) return;
        try { await F.remove(F.r(`classHall/${lid}`)); toast('지웠어요.'); } catch (e) { toast(F.friendlyError(e)); }
      },
    });
    adm.innerHTML = '';
    return;
  }
  renderHall($('hallBody'), hallData, {
    game: hallGame, teacher: hallOwner,
    onTab: (g) => { hallGame = g; renderHallModal(); },
    onRename: renameInHall,
    onView: setHallView,
  });
  if (!hallData) { adm.innerHTML = ''; return; }
  const leagues = Object.entries(hallData.leagues || {}).filter(([, L]) => hallLeagueOk(L)).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const fmtDate = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const connectCode = hallKey ? `${hallId}-${hallKey}` : '';
  adm.innerHTML = `<details class="hall-admin" ${hallOwner ? '' : 'open'}>
      <summary>⚙️ 선생님 관리</summary>
      ${hallOwner ? `
      <div class="ha-row"><label>반 이름 <input id="hallName" maxlength="20" value="${esc((hallData.info && hallData.info.name) || '우리 반')}"></label>
        <button id="btnHallName" class="btn small">저장</button></div>
      <h4>저장된 리그 기록 (${leagues.length})</h4>
      <p class="muted small">라운드가 끝날 때마다 자동으로 저장돼요. 연습으로 한 리그는 [삭제]하면 누적 점수에서 빠져요.</p>
      <div class="ha-leagues">${leagues.length ? leagues.map(([lid, L]) => `<div class="ha-league">
          <span>${fmtDate(L.at)}</span><span>${GAMES[L.game] ? `${gIco(L.game)} ${GAMES[L.game]}` : esc(L.game || '')}</span>
          <span class="muted small">코드 ${esc(L.code || '')} · ${L.rounds || 0}라운드 · ${(L.list || []).length}명${L.champ ? ` · 👑 ${esc(L.champ)}` : ''}</span>
          <button class="btn ghost small danger" data-del="${esc(lid)}">삭제</button></div>`).join('') : '<p class="muted small">아직 없어요.</p>'}</div>
      <h4>🔗 다른 컴퓨터에서도 쓰기</h4>
      <p class="muted small">교무실·다른 교실 컴퓨터에서 선생님 화면을 열고, 이 창의 아래 칸에 이 <b>연결 코드</b>를 넣으면 같은 명예의 전당에 기록이 쌓여요. (학생에게는 알려 주지 마세요)</p>
      <div class="ha-row"><code class="ha-code">${connectCode ? esc(connectCode) : '불러오는 중...'}</code>
        ${connectCode ? '<button id="btnCopyHall" class="btn small">복사</button>' : ''}</div>` : `
      <p class="notice">이 컴퓨터는 이 명예의 전당에 기록할 수 없어요. 다른 컴퓨터에서 받은 <b>연결 코드</b>를 아래에 넣어 주세요.</p>`}
      <h4>다른 컴퓨터의 명예의 전당 연결하기</h4>
      <div class="ha-row"><input id="hallConnect" placeholder="예) ABC234-5678WXYZ" autocomplete="off">
        <button id="btnHallConnect" class="btn small primary">연결</button></div>
    </details>`;
  const q = (id) => adm.querySelector('#' + id);
  if (q('btnHallName')) q('btnHallName').onclick = async () => {
    const v = q('hallName').value.trim().slice(0, 20) || '우리 반';
    try { await F.set(F.r(`halls/${hallId}/info/name`), v); toast('반 이름을 저장했어요.'); } catch (e) { toast(F.friendlyError(e)); }
  };
  adm.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('이 리그 기록을 명예의 전당에서 지울까요? (누적 점수에서 빠져요)')) return;
      try { await F.remove(F.r(`halls/${hallId}/leagues/${b.dataset.del}`)); } catch (e) { toast(F.friendlyError(e)); }
      if (R && R.meta && (R.meta.leagueId || `${code}-${R.meta.createdAt}`) === b.dataset.del) lastHallSig = 'deleted';
    };
  });
  if (q('btnCopyHall')) q('btnCopyHall').onclick = () => {
    navigator.clipboard.writeText(connectCode).then(() => toast('연결 코드를 복사했어요.'), () => toast(connectCode, 6000));
  };
  q('btnHallConnect').onclick = () => connectHall(q('hallConnect').value);
}

async function connectHall(raw) {
  const m = String(raw || '').toUpperCase().replace(/\s/g, '').match(/^([A-Z0-9]{6})-([A-Z0-9]{8})$/);
  if (!m) return toast('연결 코드 모양이 달라요. 예) ABC234-5678WXYZ');
  const [, id, key] = m;
  if (id === hallId && hallOwner) return toast('이미 연결된 명예의 전당이에요.');
  try {
    await F.set(F.r(`hallJoin/${id}/${F.uidOf(0)}`), key);
    await F.set(F.r(`halls/${id}/owners/${F.uidOf(0)}`), true);
  } catch (e) { return toast('연결 코드가 맞지 않아요. 다시 확인해 주세요.', 4000); }
  hallId = id; hallOwner = true; lastHallSig = '';
  localStorage.setItem('league.hall', id);
  // 지금 진행 중인 방도 새 명예의 전당으로
  if (code && R && R.meta && active) F.update(F.r(`rooms/${code}/meta`), { hallId: id }).catch(() => {});
  toast('명예의 전당을 연결했어요 🏛');
  openHall();
}

/** 이름 바꾸기 / 합치기 (예: '민준' 과 '김민준' 을 한 사람으로) */
async function renameInHall(oldName) {
  const nn = (prompt(`"${oldName}" 의 이름을 무엇으로 바꿀까요?\n이미 있는 이름을 쓰면 두 기록이 합쳐져요.`, oldName) || '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!nn || nn === oldName) return;
  const up = {};
  for (const [lid, L] of Object.entries(hallData.leagues || {})) {
    if (!L) continue;
    const list = Array.isArray(L.list) ? L.list : Object.values(L.list || {});
    if (list.some((p) => p && p.n === oldName)) up[`halls/${hallId}/leagues/${lid}/list`] = list.map((p) => (p && p.n === oldName ? { ...p, n: nn } : p));
    if (L.champ === oldName) up[`halls/${hallId}/leagues/${lid}/champ`] = nn;
  }
  if (!Object.keys(up).length) return;
  try { await F.update(F.r('/'), up); toast(`"${oldName}" → "${nn}" 으로 바꿨어요.`); } catch (e) { toast(F.friendlyError(e)); }
}

/* ---------- 그리기 ---------- */
function show(id) {
  for (const v of ['vLoading', 'vIntro', 'vSetup', 'vLobby', 'vPlay', 'vDraw', 'vBell', 'vStand']) $(v).classList.toggle('hidden', v !== id);
}

function joinBase() {
  return location.origin + location.pathname.replace(/host\.html$/, '');
}

function render() {
  if (!code) {
    if (!introSeen) { renderIntro(); return; }
    show('vSetup');
    setGameTag(null);
    $('topInfo').innerHTML = '';
    $('passiveNotice').classList.add('hidden');
    return;
  }
  if (!room) { show('vLoading'); return; }
  maybeGameSpin(R.meta.spin);
  $('passiveNotice').classList.toggle('hidden', active || boardMode);
  setGameTag(room.settings.game);
  if (boardMode) {
    $('topInfo').innerHTML = `<span class="pill board-pill">📺 보기 전용</span><span class="pill">코드 <b>${room.code}</b></span><span class="pill">${room.state === 'final' && room.bracket ? '🏅 4강 토너먼트' : stateLabel(room.state)}</span>
      <span class="pill">학생 ${room.players.length}명</span>${isTeamMode(room.settings) ? `<span class="pill team-pill">반 대항${classesLabel(room.settings) ? ` · ${esc(classesLabel(room.settings))}` : ''}</span>` : ''}`;
    if (room.state === 'lobby') return renderLobby();
    if (room.state === 'draw') return renderDraw();
    if (room.state === 'bell') return renderBell();
    if (isLive(room.state)) return renderPlay();
    return renderStand();
  }
  $('topInfo').innerHTML = `<span class="pill">코드 <b>${room.code}</b></span><span class="pill">${room.state === 'final' && room.bracket ? '🏅 4강 토너먼트' : stateLabel(room.state)}</span>
    <span class="pill">학생 ${room.players.length}명</span>${isTeamMode(room.settings) ? `<span class="pill team-pill">반 대항${classesLabel(room.settings) ? ` · ${esc(classesLabel(room.settings))}` : ''}</span>` : ''}
    <div class="top-menu"><button id="btnMenu" class="btn ghost small tm-btn" type="button" aria-haspopup="true" aria-expanded="${topMenuOpen}">${MENU_SVG}메뉴<span class="mb-badge hidden" data-mbadge></span></button>
    <div id="topMenuPop" class="tm-pop${topMenuOpen ? '' : ' hidden'}">
    <button id="btnManage" class="btn ghost small">학생 관리</button>
    <button id="btnHallTop" class="btn ghost small">명예의 전당</button>
    <button id="btnMatchTop" class="btn ghost small">교류전 <span class="mb-badge hidden" data-mbadge></span></button>
    <button id="btnShare" class="btn ghost small" title="다른 반 전자칠판에 이 화면 띄우기">화면 공유</button>
    <button id="btnNewRoom" class="btn ghost small">새 방 만들기</button></div></div>`;
  $('btnMenu').onclick = (e) => { e.stopPropagation(); setTopMenu(!topMenuOpen); };
  $('topMenuPop').addEventListener('click', () => setTopMenu(false));
  $('btnManage').onclick = openManage;
  $('btnShare').onclick = openShare;
  $('btnHallTop').onclick = openHall;
  $('btnMatchTop').onclick = () => mbOpen();
  if (typeof mbBadge === 'function' && MB.loaded) { const n = mbBadge(); document.querySelectorAll('#topInfo [data-mbadge]').forEach((b) => { b.textContent = n; b.classList.toggle('hidden', !n); }); }
  $('btnNewRoom').onclick = () => {
    if (!confirm('지금 방에서 나가 새 방을 만들까요?\n(지금 리그 기록은 12시간 뒤 자동 삭제돼요. 필요하면 먼저 CSV로 저장하세요.)')) return;
    leaveHost();
  };
  if (room.state === 'lobby') return renderLobby();
  if (room.state === 'draw') return renderDraw();
  if (room.state === 'bell') return renderBell();
  if (isLive(room.state)) return renderPlay();
  renderStand();
}

// 선생님 상단 메뉴 (자주 안 쓰는 버튼은 접어 두기)
const MENU_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
let topMenuOpen = false;
function setTopMenu(on) {
  topMenuOpen = on;
  const pop = $('topMenuPop'), b = $('btnMenu');
  if (pop) pop.classList.toggle('hidden', !on);
  if (b) b.setAttribute('aria-expanded', String(on));
}
document.addEventListener('click', (e) => { if (topMenuOpen && !e.target.closest('.top-menu')) setTopMenu(false); });
document.addEventListener('keydown', (e) => { if (topMenuOpen && e.key === 'Escape') setTopMenu(false); });

let lobbyFormFor = null;
let lobbySeen = { code: null, n: 0 };
const hostSounded = new Set();
const hostSoundOnce = (k, n) => { if (!hostSounded.has(k)) { hostSounded.add(k); sfx(n, true); } };
function renderLobby() {
  show('vLobby');
  const ob = olyBannerHtml(room.settings, room.oly);
  if ($('olyLobby').dataset.html !== ob) { $('olyLobby').dataset.html = ob; $('olyLobby').innerHTML = ob; }
  $('olyLobby').classList.toggle('hidden', !ob);
  $('bigCode').textContent = room.code;
  $('joinUrl').textContent = joinBase();
  if (lobbyFormFor !== room.code) {
    $('lobbyForm').innerHTML = formHtml('l', room.settings);
    bindForm('l', $('lobbyForm'));
    lobbyFormFor = room.code;
  }
  $('lobbyCount').textContent = `${room.players.length}명`;
  if (lobbySeen.code === room.code && room.players.length > lobbySeen.n) sfx('join', true);
  lobbySeen = { code: room.code, n: room.players.length };
  const chip = (p) => `<span class="chip av-chip ${p.connected ? '' : 'off'}">${avatarHtml(playerLook(R.players[p.id]), { size: 30 })}${R.players[p.id] && R.players[p.id].rejoinOf ? '🔁 ' : ''}${esc(p.name)} <button class="kick" data-id="${p.id}" title="내보내기">✕</button></span>`;
  const tmode = isTeamMode(room.settings);
  if (!room.players.length) $('lobbyPlayers').innerHTML = '<span class="muted">학생들이 들어오기를 기다리는 중...</span>';
  else if (!tmode) $('lobbyPlayers').innerHTML = room.players.map(chip).join('');
  else {
    const groups = room.settings.teams.map((t, i) => ({ t, i, list: room.players.filter((p) => teamOfPlayer(R.players[p.id], room.settings) === t) }));
    const none = room.players.filter((p) => !teamOfPlayer(R.players[p.id], room.settings));
    $('lobbyPlayers').innerHTML = `<div class="team-cols">${groups.map((g) => `<div class="team-col" style="--tc:${TEAM_COLORS[g.i % TEAM_COLORS.length]}">
        <div class="tc-head"><b>${esc(g.t)}</b> <span>${g.list.length}명</span></div><div class="chips">${g.list.map(chip).join('') || '<span class="muted small">아직 없어요</span>'}</div></div>`).join('')}</div>`
      + (none.length ? `<div class="team-none"><b>반 고르는 중 ${none.length}명</b> <span class="muted small">학생 화면에서 반을 고르거나, 학생 관리에서 정해 주세요</span><div class="chips">${none.map(chip).join('')}</div></div>` : '');
  }
  bindKick($('lobbyPlayers'));
  const ready = room.players.filter((p) => p.connected && !isPendingRejoin(p.id));
  const n = ready.length;
  $('btnStart').disabled = n < 2;
  if (n < 2) $('btnStart').textContent = '학생이 2명 이상 들어와야 시작할 수 있어요';
  else if (isParty(room.settings.game)) {
    const noTeam = tmode ? ready.filter((p) => !teamOfPlayer(R.players[p.id], room.settings)).length : 0;
    $('btnStart').textContent = noTeam ? `반을 안 고른 학생 ${noTeam}명 (그래도 시작할 수 있어요)` : `▶ ${GAME_ICON[room.settings.game]} ${GAMES[room.settings.game]} 시작 (${n}명 다 같이)`;
  } else if (tmode) {
    const cnt = {};
    for (const p of ready) { const t = teamOfPlayer(R.players[p.id], room.settings); if (t) cnt[t] = (cnt[t] || 0) + 1; }
    const sizes = Object.values(cnt), sum = sizes.reduce((a, b) => a + b, 0), big = Math.max(0, ...sizes);
    const games = Math.min(Math.floor(sum / 2), sum - big), rest = sum - games * 2, noTeam = n - sum;
    $('btnStart').textContent = noTeam ? `반을 안 고른 학생 ${noTeam}명` : sizes.length < 2 ? '서로 다른 반 학생이 있어야 해요'
      : `▶ 반 대항 시작 (${n}명 · ${games}경기${rest ? ` · ${rest}명 쉼` : ''})`;
  } else $('btnStart').textContent = `▶ 게임 시작 (${n}명 · ${n % 2 ? '1명 부전승' : '모두 경기'})`;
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
    const typing = s.game !== 'omok';
    card.className = 'match-card' + (s.isFinal ? ' final-card' : '') + (typing ? ' typing-card' : '') + (s.star ? ' star-card' : '');
    card.innerHTML = `<div class="mc-head"><b>${s.star ? `${s.no}경기 🌟×2` : matchLabel(s)}</b><span class="mc-stat"></span></div>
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
  if (room.restIds.length && room.state === 'playing') {
    const card = document.createElement('div');
    card.className = 'match-card bye-card';
    card.innerHTML = `<div class="bye-inner"><div class="bye-emoji">☕</div><div><b>${room.restIds.map((id) => esc(R.players[id] ? R.players[id].name : '?')).join(', ')}</b></div><div class="muted">이번 라운드 쉼 (상대 반 인원이 모자라요)<br>다른 경기 관전 중</div></div>`;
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
  if (m.game !== 'omok') {
    mb.card.querySelector('.mc-typing').innerHTML = gamePanelsHtml(m);
    stat.innerHTML = gameStatusHtml(m);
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
  // 처음 화면을 열 때(새로고침)는 조용히, 진행 중에 라운드가 바뀌면 소리
  if (hostSounded.has('init-' + room.code)) hostSoundOnce(`round-${room.code}-${room.state}-${room.round}`, 'roundStart');
  else { hostSounded.add('init-' + room.code); hostSounded.add(`round-${room.code}-${room.state}-${room.round}`); }
  if (gridKey !== gridKeyNow()) buildGrid();
  const isFinal = room.state === 'final';
  const done = room.matches.filter((m) => m.status !== 'playing').length;
  const pair = isFinal ? bracketFinalists() : null;
  $('btnBracketFinal').classList.toggle('hidden', !pair);
  $('bracketBox').classList.toggle('hidden', !(isFinal && room.bracket));
  if (isFinal && room.bracket) $('bracketBox').innerHTML = `<h3>4강 토너먼트</h3>${bracketHtml(room.bracket, room.final)}`;
  if (isFinal && room.bracket && room.matches[0] && room.matches[0].stage === 'semi') {
    $('playTitle').textContent = `🏅 4강전 · ${GAMES[room.settings.game]}`;
    $('playProgress').textContent = pair ? `결승 진출: ${pair.map((id) => R.players[id].name).join(' vs ')}` : `4강 완료 ${done}/2`;
    $('btnFinishLeague').textContent = '토너먼트 취소';
  } else if (isFinal) {
    const f = room.matches[0];
    $('playTitle').textContent = `🏆 결승전 · ${GAMES[room.settings.game]}`;
    $('playProgress').textContent = f ? `${f.blackName} vs ${f.whiteName}` : '';
    $('btnFinishLeague').textContent = room.bracket ? '토너먼트 취소' : '결승 취소';
  } else {
    const gold = room.matches.some((m) => m.gold);
    $('playTitle').textContent = `${gold ? '⭐ 골든 라운드 · ' : ''}${room.round}라운드 / 총 ${room.settings.rounds}라운드`;
    $('playProgress').textContent = `경기 완료 ${done}/${room.matches.length}`;
    $('btnFinishLeague').textContent = '리그 종료';
  }
  const showAuto = !isFinal && room.round < room.settings.rounds;
  $('autoSlot').innerHTML = showAuto ? autoBtnHtml('btnAutoPlay') : '';
  if (showAuto) $('btnAutoPlay').onclick = toggleAuto;
  $('playTimer').innerHTML = room.roundEndsAt ? `남은 시간 <b data-deadline="${room.roundEndsAt}"></b>` : '시간 제한 없음';
  $('liveStandings').innerHTML = standingsTable(room.standings, { round: room.round, showResults: false, compact: true });
  $('teamBoardPlay').classList.toggle('hidden', !room.teamStandings);
  if (room.teamStandings) $('teamBoardPlay').innerHTML = teamBoardHtml(room.teamStandings, { title: isFinal ? '반 대항 최종 점수 (토너먼트는 개인전)' : '반 대항 점수' });
  for (const m of room.matches) if (matchCache[m.id]) updateMini(matchCache[m.id]);
  if (watchId) renderWatch();
  maybeShowHostVs();
  renderTicker();
  tickDeadlines();
}

/* 📣 LIVE 소식 띠: 경기 결과 · 연승 · 대이변 · 남은 경기를 TV 아래에 흘려 보내요 */
let tickerSig = '';
const rankAnimSeen = new Set();
function tickerItems() {
  const items = [];
  const rankOf = {}, st = room.standings;
  const prev = R.meta.prevRanks || {};
  st.forEach((s) => { rankOf[s.id] = s.rank; });
  const raw = (id, fb) => (R.players[id] ? R.players[id].name : fb || '?');
  const nm = (id, fb) => esc(raw(id, fb));
  const done = room.matches.filter((m) => m.status === 'done').slice().reverse();
  for (const m of done.slice(0, 6)) {
    if (!m.winner) { items.push(`🤝 <b>${nm(m.blackId, m.blackName)}</b> vs <b>${nm(m.whiteId, m.whiteName)}</b> 무승부!`); continue; }
    const loser = m.winner === m.blackId ? m.whiteId : m.blackId;
    const wr = prev[m.winner], lr = prev[loser];
    const lb = m.winner === m.blackId ? m.whiteName : m.blackName;
    if (wr && lr && wr - lr >= 3) items.push(`😮 <b>대이변!</b> ${wr}위 <b>${nm(m.winner)}</b>, ${lr}위 <b>${jo(raw(loser, lb), '을', '를')}</b> 꺾었어요!`);
    else items.push(`🎉 <b>${nm(m.winner)}</b> 승리! <b>${jo(raw(loser, lb), '과', '와')}</b>의 대결 · ${esc(m.reason)}`);
  }
  for (const s of st) {
    const res = s.results || [];
    let n = 0;
    for (let i = res.length - 1; i >= 0 && res[i].type === 'W'; i--) n++;
    if (n >= 2) items.push(`🔥 <b>${esc(s.name)}</b> ${n}연승 중!`);
  }
  const left = room.matches.filter((m) => m.status === 'playing').length;
  if (left) items.push(`⏱ 남은 경기 <b>${left}</b>개 — 끝까지 응원해요!`);
  if (room.teamStandings && room.teamStandings.length > 1) {
    const [t1, t2] = room.teamStandings;
    items.push(t1.sets === t2.sets ? `🏫 반 대항 <b>${esc(t1.name)}</b>·<b>${esc(t2.name)}</b> 접전!` : `🏫 반 대항 <b>${esc(t1.name)}</b> ${t1.sets}세트로 앞서요`);
  } else if (st[0] && room.round > 1) items.push(`👑 지금 1위 <b>${esc(st[0].name)}</b> · ${scoreText(st[0])}`);
  return items;
}
function renderTicker() {
  const el = $('liveTicker');
  const items = room.state === 'playing' ? tickerItems() : [];
  const sig = items.join('|');
  el.classList.toggle('hidden', !items.length);
  if (sig === tickerSig) return;
  tickerSig = sig;
  if (!items.length) { el.innerHTML = ''; return; }
  const line = items.map((t) => `<span class="lt-item">${t}</span>`).join('<i class="lt-dot">★</i>');
  const secs = Math.max(14, Math.round(sig.replace(/<[^>]+>/g, '').length * 0.22));
  el.innerHTML = `<span class="lt-live">LIVE</span><div class="lt-track"><div class="lt-move" style="animation-duration:${secs}s">${line}<i class="lt-dot">★</i>${line}<i class="lt-dot">★</i></div></div>`;
}

/* ⚔️ 대진 발표: 라운드가 시작되면 TV에 모든 경기의 두 캐릭터를 보여 줘요 (학생 화면의 매칭 화면과 같은 시간) */
let hostVsKey = '', hostVsTimer = null;
function maybeShowHostVs() {
  const live = room.matches.filter((m) => R.matches[m.id] && R.matches[m.id].status === 'playing' && R.matches[m.id].vsAt);
  const vsAt = Math.max(0, ...live.map((m) => R.matches[m.id].vsAt));
  const left = vsAt - serverNow();
  const key = `${code}|${room.state}|${room.round}|${vsAt}`;
  if (left <= 400 || key === hostVsKey) return;
  hostVsKey = key;
  const fresh = live.filter((m) => R.matches[m.id].vsAt > serverNow());
  const side = (id, nm) => {
    const p = R.players[id] || { name: nm }, look = playerLook(p);
    const t = isTeamMode(room.settings) ? teamOfPlayer(p, room.settings) : null;
    return `<div class="hv-side">${avatarHtml(look, { size: fresh.length > 8 ? 54 : fresh.length > 4 ? 70 : 96, lvBadge: true })}<b>${t ? teamTag(t, room.settings.teams.indexOf(t)) : ''}${esc(p.name || nm)}</b></div>`;
  };
  const g = room.settings.game;
  const isF = room.state === 'final';
  $('hostVs').innerHTML = `<div class="hv-box">
    <div class="hv-head"><span class="vs-kicker">${isF ? 'FINAL MATCH' : fresh.some((m) => m.gold) ? 'GOLDEN ROUND' : 'MATCH UP!'}</span>
      <h2>${isF ? (fresh[0] && fresh[0].stage === 'semi' ? '4강전 대진' : '결승전') : `${room.round}라운드 대진 발표`}</h2>
      <div class="vs-label"><span class="game-ico gi-${g}">${GAME_SVG[g]}</span> ${GAMES[g]}</div></div>
    <div class="hv-grid n${Math.min(fresh.length, 9)}">${fresh.map((m) => `<div class="hv-pair ${m.star ? 'star' : ''}"><span class="hv-no">${matchLabel(m, true)}</span>${side(m.blackId, m.blackName)}<span class="vs">VS</span>${side(m.whiteId, m.whiteName)}</div>`).join('')}</div>
    <div class="vs-bar"><i style="animation-duration:${Math.round(left)}ms"></i></div></div>`;
  $('hostVs').classList.remove('hidden', 'out');
  hostSoundOnce('vs-' + key, 'vs');
  clearTimeout(hostVsTimer);
  hostVsTimer = setTimeout(() => {
    $('hostVs').classList.add('out');
    setTimeout(() => $('hostVs').classList.add('hidden'), 260);
  }, left);
}

/** 경기 결과 한 줄 */
function resultRow(m) {
  const typing = m.game !== 'omok';
  const a = typing ? '' : '⚫ ', b = typing ? '' : '⚪ ';
  const v = matchCache[m.id];
  const detail = !typing ? ` · ${m.moves}수 · ${fmtTime(m.duration)}`
    : m.reason.includes(' : ') || !v ? '' : ` · ${v.sa ?? v.a.score} : ${v.sb ?? v.b.score}${{ typing: '점', memory: '쌍', chosung: '문제', flag: '문제', order: '판', ten: '개' }[m.game] || ''}`;
  return `<div class="rr">
      <span class="wno">${matchLabel(m, true)}</span>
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
  const party = isParty(room.settings.game) ? room.settings.game : false;
  const bellG = party === 'bell';
  if (finished) {
    celebrateOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), fin ? 160 : 120);
    hostSoundOnce('final-' + room.code + '-' + room.round + (fin ? '-champ' : ''), 'fanfare');
    const top = finalists();
    const oly = isOly(room.settings);
    const canFinal = !party && !fin && top.length >= 2 && !oly;   // 🏅 올림픽 중에는 결승전 대신 다음 종목으로
    const S = tourneySeeds();
    const canSemis = canFinal && S.length >= 4;
    const pn = (p) => `${esc(p.name)} <small>${p.rank}위</small>`;
    const tw = room.teamStandings ? teamWinner(room.teamStandings) : null;
    const teamHead = room.teamStandings && isTeamOly(room.settings) ? olyEventHeadHtml(room.settings, room.oly) : room.teamStandings ? `<h1 class="team-win-h">${tw ? `🏆 ${esc(tw)} 우승!` : '🤝 반 대항 공동 1위!'}</h1><p class="muted">${party ? `반 대항 ${GAMES[room.settings.game]} 결과 · 1인당 평균 점수` : `반 대항 ${room.round}라운드 결과 · ${room.teamStandings.map((t) => `${esc(t.name)} ${t.sets}세트`).join(' : ')}`}</p>` : '';
    const olyAll = oly && olyFinished(room.settings, room.oly);
    const olyNextG = oly && !olyAll ? olyEvents(room.settings)[olyIdx(room.oly) + 1] : null;
    const olyBox = oly ? `${olyPanelHtml(room.settings, room.oly)}<div class="btn-row oly-btns">
        ${olyNextG ? `<button id="btnOlyNext" class="btn primary big">${room.settings.olyRnd ? '🎲 다음 종목 뽑기' : `▶ 다음 종목: ${gIco(olyNextG)} ${esc(GAMES[olyNextG])}`}</button>` : ''}
        ${olyAll ? '<button id="btnOlyRestart" class="btn ghost">🔁 올림픽 처음부터 다시</button>' : ''}</div>` : '';
    if (olyAll) celebrateOnce('oly-' + room.code + '-' + JSON.stringify(room.oly.res).length, 200);
    $('standHead').innerHTML = `${teamHead}${olyBox}${fin ? championHtml(fin) : room.teamStandings ? '<h2>개인 순위</h2>' : bellG ? `<h1>🔔 브레인벨 끝! (${bellLogList().length}라운드)</h1>` : party ? `<h1>🎨 낙서 탐정 끝! (그림 ${Object.keys(R.dlog || {}).length}개)</h1>` : `<h1>🏁 리그 종료! (${room.round}라운드)</h1>`}
      ${fin && room.bracket ? bracketHtml(room.bracket, fin) : podium(room.standings)}
      ${canFinal ? `<div class="final-call">
          <div class="fc-title">리그가 끝났어요. 마지막 승부를 골라 주세요</div>
          <div class="fc-options">
            <div class="fc-opt">
              <b>🏆 결승전</b><small>리그 1위와 2위가 한 판으로 우승을 가려요</small>
              <div class="fc-vs">${pn(top[0])} <span class="vs">VS</span> ${pn(top[1])}</div>
              <button id="btnFinal" class="btn primary">결승전 시작</button>
            </div>
            <div class="fc-opt ${canSemis ? '' : 'off'}">
              <b>🏅 4강 토너먼트</b><small>1위–4위, 2위–3위가 4강전을 하고 이긴 두 사람이 결승전을 해요</small>
              ${canSemis ? `<div class="fc-vs">${pn(S[0])} <span class="vs">VS</span> ${pn(S[3])}</div>
              <div class="fc-vs">${pn(S[1])} <span class="vs">VS</span> ${pn(S[2])}</div>
              <button id="btnSemis" class="btn primary">4강 토너먼트 시작</button>` : '<div class="muted small">접속한 학생이 4명 이상일 때 할 수 있어요</div>'}
            </div>
          </div>
        </div>` : ''}
      <div class="btn-row">
        <button id="btnCsv" class="btn">📥 결과 CSV 저장</button>
        ${bellG ? '<button id="btnMoreDraw" class="btn ghost">➕ 5라운드 더</button>' : party ? `<button id="btnMoreDraw" class="btn ghost">${room.settings.drawTurns > 0 ? `➕ ${room.settings.drawTurns}개 더 그리기` : '🔁 한 바퀴 더 (모두 한 번씩 더)'}</button>`
          : fin ? '' : '<button id="btnAddRound" class="btn ghost">+1 라운드 더 하기</button>'}
        <button id="btnReset" class="btn ghost">${oly ? '🔁 이 종목 다시 하기' : '같은 학생들로 새 리그'}</button>
        ${oly ? '' : '<button id="btnRandomNext" class="btn ghost">🎲 랜덤 종목으로 이어서</button>'}
        <button id="btnDelete" class="btn ghost danger">🗑 리그 기록 삭제</button>
      </div>`;
    if (canFinal) $('btnFinal').onclick = startFinal;
    if (canSemis) $('btnSemis').onclick = startSemis;
    if ($('btnOlyNext')) $('btnOlyNext').onclick = olyNext;
    if ($('btnRandomNext')) $('btnRandomNext').onclick = randomNext;
    if ($('btnOlyRestart')) $('btnOlyRestart').onclick = olyRestart;
    $('btnReset').onclick = async () => {
      if (!requireActive()) return;
      if (!confirm(oly ? '이 종목 점수를 지우고 같은 학생들로 다시 할까요?\n(올림픽 메달표는 이 종목이 다시 끝나면 새 결과로 바뀌어요)' : '점수를 모두 지우고 같은 학생들로 새 리그를 시작할까요?\n(대기실에서 종목도 다시 고를 수 있어요)')) return;
      lobbyFormFor = null;
      ending.clear();
      try { await F.update(F.r(`rooms/${code}`), resetLeagueUpdate()); } catch (e) { toast(F.friendlyError(e)); }
    };
    if (party) $('btnMoreDraw').onclick = bellG ? moreBell : moreDraw;
    else if (!fin) $('btnAddRound').onclick = () => { if (requireActive()) saveSettings({ ...room.settings, rounds: room.round + 1 }); };
    $('btnDelete').onclick = async () => {
      if (!confirm('이 리그의 모든 기록(학생 이름, 점수)을 서버에서 삭제할까요?\n필요하면 먼저 CSV로 저장하세요. 되돌릴 수 없어요.')) return;
      try { await F.remove(F.r(`rooms/${code}`)); } catch (e) { toast(F.friendlyError(e)); }
    };
  } else {
    $('standHead').innerHTML = `<h1>${room.round}라운드 종료 · 현재 순위</h1>
      <p class="muted">총 ${room.settings.rounds}라운드 중 ${room.round}라운드가 끝났어요.</p>
      ${room.autoNextAt ? `<div class="auto-count">⏭ <b data-deadline="${room.autoNextAt}" data-format="sec"></b> 뒤 ${room.round + 1}라운드가 자동으로 시작돼요</div>` : ''}
      <div class="btn-row">
        <button id="btnNext" class="btn primary big">▶ ${room.round + 1}라운드 ${room.autoNextAt ? '지금 ' : ''}시작${isSetMode(room.settings) && room.round + 1 >= room.settings.rounds ? ' · ⭐ 골든 라운드 (세트 2점)' : ''}</button>
        ${autoBtnHtml('btnAutoStand')}
        <button id="btnCsv" class="btn ghost">📥 CSV</button>
        <button id="btnFinish2" class="btn ghost danger">리그 종료</button>
      </div>`;
    $('btnNext').onclick = startNext;
    $('btnAutoStand').onclick = toggleAuto;
    tickDeadlines();
    $('btnFinish2').onclick = () => { if (confirm('여기서 리그를 끝낼까요?')) finishLeague(); };
  }
  $('btnCsv').onclick = downloadCsv;
  $('teamBoardStand').classList.toggle('hidden', !room.teamStandings);
  if (room.teamStandings) $('teamBoardStand').innerHTML = teamBoardHtml(room.teamStandings, { title: finished ? (isTeamOly(room.settings) ? `이번 종목(${GAMES[room.settings.game]}) 반 점수` : '반 대항 최종 결과') : `${room.round}라운드까지 반 대항 점수`, finished: finished && !isTeamOly(room.settings), party });
  const animKey = `st-${room.code}-${room.round}`;
  $('standTable').innerHTML = standingsTable(room.standings, { round: room.round, showDelta: !finished && !party, party, anim: !rankAnimSeen.has(animKey) });
  rankAnimSeen.add(animKey);
  if (party) {
    $('roundResTitle').textContent = bellG ? '🔔 라운드 기록' : '🎨 그림 기록';
    $('roundResults').innerHTML = bellG ? bellLogHtml() : drawLogHtml();
    return;
  }
  const finalShown = room.matches.length && room.matches[0].isFinal;
  $('roundResTitle').textContent = finalShown ? (room.bracket ? '🏅 토너먼트 결과' : '🏆 결승전 결과') : `${room.round}라운드 결과`;
  $('roundResults').innerHTML = room.matches.map(resultRow).join('')
    + (room.byeName && !finalShown ? `<div class="rr"><span class="wno">부전승</span> ${esc(room.byeName)}</div>` : '')
    + (room.restIds.length && !finalShown ? `<div class="rr"><span class="wno">쉼</span> ${room.restIds.map((id) => esc(R.players[id] ? R.players[id].name : '?')).join(', ')}</div>` : '');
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
  stopWatchEngine();
}
/* 짝맞추기·초성퀴즈·틀린그림찾기 관전 화면 */
let watchEng = null;
function stopWatchEngine() {
  if (watchEng) { watchEng.inst.destroy(); watchEng = null; }
  $('watchGame').classList.add('hidden');
}
function syncWatchEngine(m) {
  const want = ['memory', 'chosung', 'flag', 'order', 'ten'].includes(m.game);
  if (!want) { stopWatchEngine(); return; }
  if (watchEng && watchEng.id !== m.id) stopWatchEngine();
  const el = $('watchGame');
  el.classList.remove('hidden');
  if (!watchEng) {
    const inst = m.game === 'memory' ? new MemoryBoard(el, {})
      : m.game === 'chosung' || m.game === 'flag' ? new QuizPlay(el, {})
        : m.game === 'order' ? new OrderPlay(el, {})
          : m.game === 'ten' ? new TenPlay(el, {})
        : null;
    if (!inst) return;
    watchEng = { id: m.id, inst };
  }
  watchEng.inst.update(m, null);
}
/* 시간에 따라 바뀌는 표시(곧 시작 → 진행, 문제 번호)는 1초마다 새로 그리기 */
setInterval(() => {
  if (!room || !isLive(room.state)) return;
  for (const s of room.matches) {
    const v = matchCache[s.id];
    const mb = miniBoards[s.id];
    if (v && mb && v.game !== 'omok' && v.status === 'playing') {
      const html = gameStatusHtml(v);
      const st = mb.card.querySelector('.mc-stat');
      if (st.dataset.h !== html) { st.dataset.h = html; st.innerHTML = html; tickDeadlines(); }
    }
  }
}, 1000);
$('btnCloseWatch').onclick = closeWatch;
$('watchModal').onclick = (e) => { if (e.target.id === 'watchModal') closeWatch(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeWatch(); closeManage(); closeHall(); } });

function renderWatch() {
  const m = matchCache[watchId];
  if (!m) return;
  const typing = m.game !== 'omok';
  const rawW = R.matches && R.matches[m.id];
  const title = m.isFinal ? matchLabel(m) : `${rawW && rawW.gold ? "⭐ " : ""}${m.round}라운드 · ${m.no}경기${rawW && rawW.star ? " 🌟 보너스 매치" : ""}`;
  $('watchBoard').classList.toggle('hidden', typing);
  syncWatchEngine(m);
  if (typing && m.game !== 'typing') {
    $('watchHead').innerHTML = `<div class="match-title">${title} · ${gIco(m.game)} ${GAMES[m.game]} · ${m.status === 'playing' ? gameStatusHtml(m) : esc(m.reason)}</div>
      ${gamePanelsHtml(m)}`;
  } else if (typing) {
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

/* ---------- 🎨 낙서 탐정 (단체 게임) ----------
   draw/turn: 지금 차례 (모두 봐요) · draw/secret/{tid}: 제시어 (그리는 사람 · 선생님 화면만 받아요)
   draw/strokes/{tid}: 그림 조각 · draw/guess/{tid}: 학생들이 외친 답 (선생님 화면이 채점) · draw/skip/{tid}: 그리는 사람의 '문제 바꾸기'
   draw/feed: 큰 화면에 보이는 정답 외치기 · draw/log: 차례별 기록 · draw/used: 이미 나온 제시어 · draw/order: 그리는 순서 */
const DRAW_MISS_MAX = 5;
const DRAW_READY_MS = 3500, DRAW_SWAP_READY_MS = 2500, DRAW_REVEAL_MS = 7000, DRAW_OFF_MS = 12000;
const DW = { tid: null, subs: [], seen: new Set(), solved: {}, pen: {}, busy: false, offSince: 0, board: null, boardTid: null, peek: false, feedSeen: new Set(), waitToast: 0 };
const drawRid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const drawHash = (w) => { let h = 5381; for (const ch of String(w)) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0; return 'w' + h.toString(36); };
const drawShuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const drewOf = (id) => normalizeStats(R.stats[id]).drew;

/** 지금 차례의 그림·답·문제 바꾸기·제시어만 따로 받아요 (차례가 바뀌면 예전 것은 끊어요) */
function syncDrawSubs() {
  const t = R.dturn;
  const tid = (t && t.tid) || null;
  if (tid === DW.tid) return;
  DW.subs.forEach((u) => u()); DW.subs = [];
  DW.tid = tid; DW.seen = new Set(); DW.solved = {}; DW.pen = {}; DW.offSince = 0;
  R.dstrokes = {}; R.dguess = {}; R.dskip = null; R.dsecret = null;
  if (!tid) return;
  const base = `rooms/${code}/draw`;
  DW.subs.push(F.onValue(F.r(`${base}/strokes/${tid}`), (s) => {
    if (DW.tid !== tid || !R) return;
    R.dstrokes = s.val() || {};
    if (DW.board && DW.boardTid === tid) DW.board.load(R.dstrokes);
  }));
  if (boardMode) return;
  const sub = (path, key, dflt) => DW.subs.push(F.onValue(F.r(`${base}/${path}/${tid}`), (s) => {
    if (DW.tid !== tid || !R) return;
    R[key] = s.val() || dflt;
    onData();
  }));
  sub('secret', 'dsecret', null);
  sub('guess', 'dguess', {});
  sub('skip', 'dskip', null);
}
function stopDrawSubs() {
  DW.subs.forEach((u) => u()); DW.subs = [];
  DW.tid = null;
  if (DW.board) { DW.board.destroy(); DW.board = null; DW.boardTid = null; }
}

/** 그릴 수 있는 학생 (접속 중 · 이어하기 확인 중이 아닌) */
function drawEligible() {
  return Object.keys(R.players || {}).filter((id) => R.presence[id] && !isPendingRejoin(id));
}
function drawOrderList() {
  const o = R.dorder;
  return (Array.isArray(o) ? o : Object.values(o || {})).filter((id) => typeof id === 'string');
}
/** 다음 제시어: 아직 안 나온 것 중에서 아무거나 (다 나오면 처음부터) */
function pickDrawWord() {
  const pool = drawWordPool(room.settings);
  if (!pool.length) return null;
  const used = R.dused || {};
  let avail = pool.filter((x) => !used[drawHash(x.word)]);
  const reset = !avail.length;
  if (reset) avail = pool;
  return { ...avail[Math.floor(Math.random() * avail.length)], reset };
}

/** 새 차례 시작. opts: { drawer(같은 사람이 다시), swap: 'student'|'teacher', order, extra(같이 쓸 값) } */
async function startDrawTurn(n, opts = {}) {
  if (!active || DW.busy) return false;
  const el = drawEligible();
  const prevT = R.dturn || {};
  let drawer = opts.drawer && el.includes(opts.drawer) ? opts.drawer : null;
  if (!drawer && el.length < 2) {
    if (Date.now() - DW.waitToast > 15000) { DW.waitToast = Date.now(); toast('접속한 학생이 2명 이상이어야 다음 그림을 시작해요.'); }
    return false;
  }
  const pick = pickDrawWord();
  if (!pick) { toast('제시어가 없어요. 설정에서 주제를 골라 주세요.'); return false; }
  let order = opts.order || drawOrderList();
  const late = drawShuffle(el.filter((id) => !order.includes(id)));
  if (late.length) order = [...order, ...late];
  if (!drawer) {
    const idx = (id) => order.indexOf(id);
    drawer = el.slice().sort((a, b) => drewOf(a) - drewOf(b) || (a === prevT.drawer) - (b === prevT.drawer) || idx(a) - idx(b))[0];
  }
  DW.busy = true;
  const now = Math.round(serverNow());
  const ready = opts.swap ? DRAW_SWAP_READY_MS : DRAW_READY_MS;
  const s = room.settings;
  const tid = drawRid();
  const turn = {
    tid, n, drawer, drawerName: R.players[drawer] ? R.players[drawer].name : '?',
    topic: pick.topic, mask: drawMask(pick.word), phase: 'ready',
    startAt: now + ready, endAt: now + ready + s.drawTime * 1000,
    skipUsed: opts.swap === 'student' || (opts.swap === 'teacher' && prevT.skipUsed) ? true : null,
    swapped: opts.swap || null,
  };
  const h = drawHash(pick.word);
  const up = {
    'draw/turn': turn,
    'draw/secret': { [tid]: { w: pick.word, alts: pick.alts, topic: pick.topic } },
    'draw/strokes': null, 'draw/guess': null, 'draw/skip': null, 'draw/feed': null,
    'draw/order': order,
    ...(opts.extra || {}),
  };
  if (pick.reset || up['draw/used'] === null) up['draw/used'] = { [h]: true };
  else up[`draw/used/${h}`] = true;
  try { await F.update(F.r(`rooms/${code}`), up); return true; }
  catch (e) { toast(F.friendlyError(e)); return false; }
  finally { DW.busy = false; }
}

/** 대기실에서 시작 */
async function startDraw() {
  const el = drawEligible();
  if (el.length < 2) return toast('접속한 학생이 2명 이상이어야 해요.');
  if (!drawWordPool(room.settings).length) return toast('제시어가 없어요. 주제를 골라 주세요.');
  const s = room.settings;
  // 같은 학생들로 새 판을 하면 그린 횟수를 다시 세요
  await startDrawTurn(1, {
    order: drawShuffle(el),
    extra: {
      'meta/state': 'draw', 'meta/round': 1, 'meta/drawGoal': s.drawTurns || 1, 'meta/startedAt': Math.round(serverNow()),
      'meta/roundEndsAt': null, 'meta/autoNextAt': null, 'draw/log': null, 'draw/used': null,
    },
  });
}

/** 지금 차례 끝 → 정답 공개. why: time | all | teacher | off(그리는 사람 끊김) */
async function endDrawTurn(why) {
  const t = R.dturn;
  if (!active || !t || t.phase === 'reveal' || DW.busy) return;
  DW.busy = true;
  const now = Math.round(serverNow());
  const solved = { ...(t.solved || {}), ...DW.solved };
  const n = Object.keys(solved).length;
  const guessers = Math.max(n, drawEligible().filter((id) => id !== t.drawer).length);
  const off = why === 'off';
  const dp = off ? 0 : drawDrawerPoints(n, guessers);
  const answer = R.dsecret ? R.dsecret.w : (t.answer || '?');
  const up = {
    'draw/turn/phase': 'reveal', 'draw/turn/answer': answer, 'draw/turn/drawerPts': dp, 'draw/turn/why': why,
    'draw/turn/guessers': guessers, 'draw/turn/nextAt': now + DRAW_REVEAL_MS, 'draw/turn/counted': !off, 'draw/turn/solved': n ? solved : null,
    [`draw/log/${t.tid}`]: { n: t.n, drawer: t.drawer, drawerName: t.drawerName, word: answer, topic: t.topic || '', solved: n, guessers, pts: dp, why, at: now },
  };
  if (!off && R.players[t.drawer]) {
    const S = normalizeStats(R.stats[t.drawer]);
    S.score += dp; S.drew += 1;
    R.stats[t.drawer] = S;
    up[`stats/${t.drawer}`] = S;
  }
  try { await F.update(F.r(`rooms/${code}`), up); }
  catch (e) { toast(F.friendlyError(e)); }
  finally { DW.busy = false; }
}

/** 다 그렸는지: 정해진 그림 수 / 모두 drawGoal번씩 */
function drawDone(nextN) {
  const goal = R.meta.drawGoal || 1;
  if (room.settings.drawTurns > 0) return nextN > goal;
  const el = drawEligible();
  return el.length > 0 && el.every((id) => drewOf(id) >= goal);
}
function nextDrawN() {
  const t = R.dturn || {};
  return t.counted === false ? (t.n || 1) : (t.n || 0) + 1;
}
async function nextDrawStep() {
  if (DW.busy) return;
  const n = nextDrawN();
  if (drawDone(n)) return finishDraw();
  return startDrawTurn(n);
}
async function finishDraw() {
  if (!active) return;
  const t = R.dturn;
  const up = { 'meta/state': 'finished' };
  if (t && t.phase !== 'reveal') up['draw/turn/phase'] = 'over';
  try { await F.update(F.r(`rooms/${code}`), up); } catch (e) { toast(F.friendlyError(e)); }
}
/** 끝난 뒤 '한 바퀴 더' (정해진 수면 그만큼 더) */
async function moreDraw() {
  if (!requireActive()) return;
  const s = room.settings;
  const goal = (R.meta.drawGoal || 1) + (s.drawTurns > 0 ? s.drawTurns : 1);
  await startDrawTurn(nextDrawN(), { extra: { 'meta/state': 'draw', 'meta/drawGoal': goal } });
}

/** 학생들이 외친 답 채점 (선생님 화면이 심판) */
function processDraw() {
  if (!active || !R.meta || R.meta.state !== 'draw' || DW.busy) return;
  const t = R.dturn;
  if (!t || !t.tid || t.tid !== DW.tid) return;
  if (t.phase !== 'draw' && t.phase !== 'ready') return;
  if (R.dskip && !t.skipUsed) { startDrawTurn(t.n, { drawer: t.drawer, swap: 'student' }); return; }
  if (t.phase !== 'draw' || !R.dsecret) return;
  const g = R.dguess || {};
  const keys = Object.keys(g).filter((k) => !DW.seen.has(k)).sort((a, b) => ((g[a] && g[a].t) || 0) - ((g[b] && g[b].t) || 0));
  if (!keys.length) return checkAllSolved();
  const sec = R.dsecret, alts = sec.alts && sec.alts.length ? sec.alts : [sec.w];
  const solved = { ...(t.solved || {}), ...DW.solved };
  let order = Object.keys(solved).length;
  const span = Math.max(1, t.endAt - t.startAt);
  // 틀린 답 감점: 차례마다 한 사람 최대 DRAW_MISS_MAX번 (감점한 답은 turn/pen에 남겨서 새로고침해도 두 번 깎지 않아요)
  const miss = Number(room.settings.drawMiss) || 0;
  const penned = { ...(t.pen || {}), ...DW.pen };
  const missOf = (u) => Object.values(penned).filter((v) => v === u).length;
  const up = {};
  for (const k of keys) {
    DW.seen.add(k);
    const x = g[k];
    if (!x || typeof x.w !== 'string' || !x.by || x.by === t.drawer || solved[x.by] || !R.players[x.by]) continue;
    if (!(x.t <= t.endAt + 500)) continue;
    const name = R.players[x.by].name;
    if (drawIsAnswer(x.w, alts)) {
      order += 1;
      const p = drawGuessPoints(order, (t.endAt - x.t) / span);
      solved[x.by] = DW.solved[x.by] = { o: order, p };
      up[`draw/turn/solved/${x.by}`] = { o: order, p };
      const S = normalizeStats(R.stats[x.by]);
      S.score += p; S.wins += 1;
      R.stats[x.by] = S;
      up[`stats/${x.by}`] = S;
      up[`draw/feed/${k}`] = { u: x.by, n: name, ok: true, p, t: x.t };
    } else {
      // 정답이 들어 있는 답(예: '고양이야')은 글자를 가리고 '아깝다!'로만 보여 줘요
      const near = alts.some((a) => drawNorm(a).length >= 2 && drawNorm(x.w).includes(drawNorm(a)));
      const pen = !near && miss > 0 && !penned[k] && missOf(x.by) < DRAW_MISS_MAX ? miss : 0;
      if (pen) {
        penned[k] = DW.pen[k] = x.by;
        up[`draw/turn/pen/${k}`] = x.by;
        const S = normalizeStats(R.stats[x.by]);
        S.score -= pen;
        R.stats[x.by] = S;
        up[`stats/${x.by}`] = S;
      }
      if (near) up[`draw/feed/${k}`] = { u: x.by, n: name, near: true, t: x.t };
      else if (room.settings.drawShow) up[`draw/feed/${k}`] = { u: x.by, n: name, w: x.w.slice(0, 30), t: x.t, ...(pen ? { m: pen } : {}) };
      else if (pen) up[`draw/feed/${k}`] = { u: x.by, n: name, t: x.t, m: pen };
    }
  }
  // 큰 화면 목록은 최근 40개만
  const feedKeys = [...Object.entries(R.dfeed || {}).map(([k, v]) => [k, (v && v.t) || 0]),
    ...Object.keys(up).filter((p) => p.startsWith('draw/feed/')).map((p) => [p.slice(10), up[p].t || 0])].sort((a, b) => a[1] - b[1]);
  for (const [k] of feedKeys.slice(0, Math.max(0, feedKeys.length - 40))) up[`draw/feed/${k}`] = null;
  if (Object.keys(up).length) F.update(F.r(`rooms/${code}`), up).catch((e) => toast(F.friendlyError(e)));
  checkAllSolved(solved);
}
/** 맞힐 친구가 모두 맞혔으면 바로 끝 */
function checkAllSolved(solved) {
  const t = R.dturn;
  if (!t || t.phase !== 'draw') return;
  solved = solved || { ...(t.solved || {}), ...DW.solved };
  const gs = drawEligible().filter((id) => id !== t.drawer);
  if (gs.length && gs.every((id) => solved[id])) setTimeout(() => endDrawTurn('all'), 600);
}

/** 0.5초마다: 시작 · 힌트 · 시간 끝 · 그리는 사람 끊김 · 다음 차례 */
function drawTick() {
  const t = R.dturn;
  if (!t || DW.busy) return;
  const now = serverNow();
  if (t.phase === 'ready' || t.phase === 'draw') {
    const off = !R.players[t.drawer] || !R.presence[t.drawer];
    if (off) {
      if (!DW.offSince) DW.offSince = now;
      if (now - DW.offSince > DRAW_OFF_MS && now > hostResumedAt + DRAW_OFF_MS) { endDrawTurn('off'); return; }
    } else DW.offSince = 0;
  }
  if (t.phase === 'ready') {
    if (now >= t.startAt) F.update(F.r(`rooms/${code}/draw/turn`), { phase: 'draw' }).catch(() => {});
    return;
  }
  if (t.phase === 'draw') {
    processDraw();
    if (room.settings.drawHint && !t.hint && R.dsecret && now >= (t.startAt + t.endAt) / 2) {
      const hint = drawHintMask(R.dsecret.w, t.mask);
      if (hint !== t.mask) F.update(F.r(`rooms/${code}/draw/turn`), { hint }).catch(() => {});
    }
    if (now >= t.endAt + 1500) endDrawTurn('time');
    return;
  }
  if (t.phase === 'reveal' && now >= (t.nextAt || 0)) nextDrawStep();
}

/* 큰 화면 */
const DRAW_WHY = { time: '⏰ 시간이 다 됐어요', all: '🎉 모두 맞혔어요!', teacher: '⏭ 선생님이 차례를 넘겼어요', off: '📵 그리는 친구의 연결이 끊겨서 넘어가요' };
function drawFeedHtml(feed, limit = 40) {
  const list = Object.values(feed || {}).filter(Boolean).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-limit);
  if (!list.length) return '<p class="muted small">정답을 외치면 여기에 나와요</p>';
  return list.map((f) => f.ok ? `<div class="dw-f ok">✅ <b>${esc(f.n)}</b> 정답! <small>+${f.p}</small></div>`
    : f.near ? `<div class="dw-f near">🔥 <b>${esc(f.n)}</b> 아깝다!</div>`
    : `<div class="dw-f"><b>${esc(f.n)}</b> ${esc(f.w || (f.m ? '❌' : ''))}${f.m ? ` <small class="neg">−${f.m}</small>` : ''}</div>`).join('');
}
function drawRevealHtml(t) {
  const solved = Object.entries(t.solved || {}).sort((a, b) => a[1].o - b[1].o);
  const nm = (id) => esc(R.players[id] ? R.players[id].name : '?');
  return `<div class="dw-reveal">
    <div class="dw-why">${DRAW_WHY[t.why] || ''}</div>
    <div class="dw-answer-label">정답</div>
    <div class="dw-answer">${esc(t.answer || '')}</div>
    <div class="dw-solvers">${solved.length ? solved.map(([id, x]) => `<span class="dw-solver">${['🥇', '🥈', '🥉'][x.o - 1] || '✅'} ${nm(id)} <small>+${x.p}</small></span>`).join('') : '<span class="muted">아무도 못 맞혔어요 😅</span>'}</div>
    <div class="dw-drawer-pts">🖌 그린 사람 <b>${esc(t.drawerName || '')}</b> ${t.why === 'off' ? '<small>(점수 없음)</small>' : `+${t.drawerPts || 0}점 <small>(${solved.length}/${t.guessers || 0}명 맞힘)</small>`}</div>
  </div>`;
}
function drawInfoHtml(t, peek) {
  const solvedN = Object.keys(t.solved || {}).length;
  const gN = drawEligible().filter((id) => id !== t.drawer).length;
  const mask = t.phase === 'reveal' ? null : (t.hint || t.mask);
  return `<div class="dw-who">🖌 <b>${esc(t.drawerName || '')}</b> 차례 <span class="dw-topic">${esc(drawTopicLabel(t.topic))}</span></div>
    <div class="dw-maskrow">${peek && R.dsecret ? `<span class="dw-peek">${esc(R.dsecret.w)}</span>` : mask ? drawMaskHtml(mask) : ''}
      ${mask ? `<span class="dw-count">${drawLetterCount(mask)}글자${t.hint ? ' · 💡힌트' : ''}</span>` : ''}</div>
    <div class="dw-solved">✅ ${solvedN}/${gN}명 맞힘</div>`;
}
function renderDraw() {
  show('vDraw');
  const t = R.dturn || {};
  const s = room.settings;
  const goal = R.meta.drawGoal || 1;
  $('dwTitle').textContent = `🎨 낙서 탐정 · ${t.n || 1}번째 그림${s.drawTurns > 0 ? ` / ${goal}` : goal > 1 ? ` (${goal}바퀴째)` : ''}`;
  if (!DW.board) DW.board = new DrawBoard($('dwBoard'), { editable: false });
  if (DW.boardTid !== t.tid) {
    DW.board.reset();
    DW.boardTid = t.tid;
    if (R.dstrokes) DW.board.load(R.dstrokes);
    DW.feedSeen = new Set(Object.keys(R.dfeed || {}));
  }
  $('dwInfo').innerHTML = drawInfoHtml(t, DW.peek);
  const ov = $('dwOverlay');
  if (t.phase === 'ready') {
    ov.innerHTML = `<div class="dw-ready"><div class="dw-ready-who">🖌 <b>${esc(t.drawerName || '')}</b> 친구가 그려요!</div>
      <div class="dw-ready-topic">${esc(drawTopicLabel(t.topic))} · ${drawLetterCount(t.mask)}글자</div>
      <div class="dw-ready-count"><b data-deadline="${t.startAt}" data-format="sec"></b></div>${t.swapped ? '<div class="muted">🔄 문제를 바꿨어요</div>' : ''}</div>`;
    ov.classList.remove('hidden');
  } else if (t.phase === 'reveal' || t.phase === 'over') {
    ov.innerHTML = drawRevealHtml(t);
    ov.classList.remove('hidden');
  } else ov.classList.add('hidden');
  $('dwTimer').innerHTML = t.phase === 'draw' ? `⏱ <b data-deadline="${t.endAt}" data-format="sec"></b>`
    : t.phase === 'reveal' && t.nextAt ? `다음 그림 <b data-deadline="${t.nextAt}" data-format="sec"></b>` : '';
  $('dwFeed').innerHTML = drawFeedHtml(R.dfeed);
  $('dwFeed').scrollTop = $('dwFeed').scrollHeight;
  $('dwRank').innerHTML = standingsTable(room.standings, { compact: true, party: 'draw' });
  $('dwTeam').classList.toggle('hidden', !room.teamStandings);
  if (room.teamStandings) $('dwTeam').innerHTML = teamBoardHtml(room.teamStandings, { title: '반 대항 점수', party: true });
  const ctl = !boardMode && active;
  for (const id of ['btnDwPeek', 'btnDwSwap', 'btnDwEnd', 'btnDwFinish']) $(id).classList.toggle('hidden', !ctl);
  $('btnDwPeek').classList.toggle('hidden', !ctl || t.phase === 'reveal');
  $('btnDwSwap').disabled = !(t.phase === 'ready' || t.phase === 'draw');
  $('btnDwEnd').disabled = t.phase !== 'draw';
  // 소리: 정답 · 힌트 · 차례 시작 · 정답 공개
  const fresh = Object.entries(R.dfeed || {}).filter(([k]) => !DW.feedSeen.has(k));
  for (const [k] of fresh) DW.feedSeen.add(k);
  if (fresh.some(([, f]) => f && f.ok)) sfx('correct', true);
  if (t.tid) {
    if (t.phase === 'draw') hostSoundOnce('dw-go-' + t.tid, 'go');
    if (t.hint) hostSoundOnce('dw-hint-' + t.tid, 'hint');
    if (t.phase === 'reveal') hostSoundOnce('dw-rev-' + t.tid, t.why === 'all' ? 'win' : 'timeout');
  }
  tickDeadlines();
}
{
  const peek = (on) => { DW.peek = on; if (R && R.dturn && room) $('dwInfo').innerHTML = drawInfoHtml(R.dturn, on); };
  const b = $('btnDwPeek');
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); peek(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(ev, () => peek(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('btnDwSwap').onclick = () => {
  if (!requireActive()) return;
  const t = R.dturn;
  if (!t || !(t.phase === 'ready' || t.phase === 'draw')) return;
  startDrawTurn(t.n, { drawer: t.drawer, swap: 'teacher' });
};
$('btnDwEnd').onclick = () => { if (requireActive()) endDrawTurn('teacher'); };
$('btnDwFinish').onclick = () => {
  if (!requireActive()) return;
  if (!confirm('낙서 탐정을 여기서 끝낼까요? 지금까지 점수로 순위가 정해져요.')) return;
  // 그리는 중이었으면 지금까지 맞힌 만큼 그린 친구 점수도 주고 끝내요
  const t = R.dturn;
  (t && t.phase === 'draw' ? endDrawTurn('teacher') : Promise.resolve()).then(finishDraw);
};

/** 차례별 기록 (결과 화면) */
function drawLogList() {
  return Object.values(R.dlog || {}).filter(Boolean).sort((a, b) => (a.at || 0) - (b.at || 0));
}
function drawLogHtml() {
  const list = drawLogList();
  if (!list.length) return '<p class="muted">아직 기록이 없어요.</p>';
  return list.map((L) => `<div class="rr">
      <span class="wno">${L.n}번</span>
      <span>🖌 <b>${esc(L.drawerName || '?')}</b></span>
      <span class="dw-log-word">${esc(L.word || '')}</span>
      <span class="muted small">${L.why === 'off' ? '연결 끊김 · 점수 없음' : `${L.solved}/${L.guessers}명 맞힘 · 그린 사람 +${L.pts}점`}</span>
    </div>`).join('');
}

/* ================================================================
   🔔 브레인벨 (단체 게임) — 선생님 화면이 라운드를 만들고 채점해요
   bell/round: 지금 라운드 (모두 봐요, 화면은 seed로 각자 만들어요)
   bell/press/{rk}/{uid}_{화면}: 학생이 누른 기록 · bell/log: 라운드별 기록
   ================================================================ */
const BL = { rk: null, sub: null, loaded: false, busy: false, frameKey: '', anim: null, waitToast: 0 };
const bellRid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const bellStrip = (h) => String(h || '').replace(/<[^>]+>/g, '');

/** 지금 라운드의 누른 기록만 따로 받아요 */
function syncBellSubs() {
  const b = R.bround;
  const rk = (b && b.rk) || null;
  if (rk === BL.rk) return;
  if (BL.sub) { BL.sub(); BL.sub = null; }
  BL.rk = rk; BL.loaded = false; R.bpress = {};
  if (!rk || boardMode) return;
  BL.sub = F.onValue(F.r(`rooms/${code}/bell/press/${rk}`), (s) => {
    if (BL.rk !== rk || !R) return;
    R.bpress = s.val() || {};
    BL.loaded = true;
  });
}
function stopBellSubs() {
  if (BL.sub) { BL.sub(); BL.sub = null; }
  BL.rk = null; BL.frameKey = '';
  if (BL.anim) { clearInterval(BL.anim); BL.anim = null; }
}
function bellGoal() { return (R.meta && R.meta.bellGoal) || room.settings.bellRounds || 12; }

/** 새 라운드 */
async function startBellRound(n, extra = {}) {
  if (!active || BL.busy) return false;
  BL.busy = true;
  const prev = R.bround || {};
  const r = bellSchedule(bellNewRound(n, Math.max(bellGoal(), room.settings.bellRounds), room.settings, prev.ms), serverNow());
  const round = { rk: bellRid(), n, phase: 'play', ...r };
  if (!round.dec) delete round.dec;
  if (round.tg == null) delete round.tg;
  try { await F.update(F.r(`rooms/${code}`), { 'bell/round': round, 'bell/press': null, ...extra }); return true; }
  catch (e) { toast(F.friendlyError(e)); return false; }
  finally { BL.busy = false; }
}
/** 대기실에서 시작 */
async function startBell() {
  const el = drawEligible();
  if (el.length < 2) return toast('접속한 학생이 2명 이상이어야 해요.');
  await startBellRound(1, {
    'meta/state': 'bell', 'meta/round': 1, 'meta/bellGoal': room.settings.bellRounds, 'meta/startedAt': Math.round(serverNow()),
    'meta/roundEndsAt': null, 'meta/autoNextAt': null, 'bell/log': null,
  });
}
/** 채점 → 정답 공개 */
async function judgeBell(why) {
  const b = R.bround;
  if (!active || !b || b.phase !== 'play' || BL.busy) return;
  if (BL.rk !== b.rk || !BL.loaded) return;
  BL.busy = true;
  const now = Math.round(serverNow());
  const res = bellJudge(b, R.bpress, R.players);
  const up = {};
  let ok = 0, bad = 0;
  const top = [];
  for (const [id, x] of Object.entries(res)) {
    const S = normalizeStats(R.stats[id]);
    S.score += x.p;
    if (x.o) { S.wins += 1; S.winTimes.push(x.rt); ok += 1; if (x.o <= 5) top.push({ o: x.o, n: R.players[id].name, rt: x.rt, p: x.p }); }
    if (x.bad) { S.losses += x.bad; bad += 1; }
    R.stats[id] = S;
    up[`stats/${id}`] = S;
  }
  top.sort((a, b2) => a.o - b2.o);
  Object.assign(up, {
    'bell/round/phase': 'reveal', 'bell/round/res': Object.keys(res).length ? res : null,
    'bell/round/nextAt': now + BELL_REVEAL_MS, 'bell/round/why': why || null,
    [`bell/log/${b.rk}`]: { n: b.n, ms: b.ms, tg: b.tg || null, ok, bad, top: top.length ? top : null, at: now },
  });
  try { await F.update(F.r(`rooms/${code}`), up); }
  catch (e) { toast(F.friendlyError(e)); }
  finally { BL.busy = false; }
}
async function nextBellStep() {
  if (BL.busy) return;
  const n = ((R.bround && R.bround.n) || 0) + 1;
  if (n > bellGoal()) return finishBell();
  return startBellRound(n);
}
async function finishBell() {
  if (!active) return;
  try { await F.update(F.r(`rooms/${code}`), { 'meta/state': 'finished' }); } catch (e) { toast(F.friendlyError(e)); }
}
/** 끝난 뒤 5라운드 더 */
async function moreBell() {
  if (!requireActive()) return;
  const n = ((R.bround && R.bround.n) || 0) + 1;
  await startBellRound(n, { 'meta/state': 'bell', 'meta/bellGoal': n + 4 });
}
/** 0.5초마다: 시간이 다 되면 채점 · 정답 공개가 끝나면 다음 라운드 */
function bellTick() {
  const b = R.bround;
  if (!b || BL.busy) return;
  const now = serverNow();
  if (b.phase === 'play' && now >= b.endAt + BELL_GRACE_MS) judgeBell();
  else if (b.phase === 'reveal' && now >= (b.nextAt || 0)) nextBellStep();
}

/* 큰 화면 */
function bellRevealHtml(b) {
  const c = bellCheck(b, b.hit);
  const res = b.res || {};
  const win = Object.entries(res).filter(([, x]) => x.o).sort((a, b2) => a[1].o - b2[1].o);
  const bad = Object.values(res).filter((x) => x.bad).length;
  const nm = (id) => esc(R.players[id] ? R.players[id].name : '?');
  return `<div class="bl-why">🔔 ${esc(c.why || '')}</div>
    <div class="bl-winners">${win.length ? win.slice(0, 5).map(([id, x]) => `<span class="bl-winner o${x.o}">${bellMedal(x.o)} <b>${nm(id)}</b> <small>${bellSec(x.rt)} · ${bellPts(x.p)}</small></span>`).join('')
      + (win.length > 5 ? `<span class="bl-more">✅ 그 밖에 ${win.length - 5}명도 맞혔어요</span>` : '') : '<span class="muted">아무도 못 눌렀어요 😅</span>'}</div>
    <div class="bl-sub">${bad ? `❌ 잘못 눌러서 이번 라운드를 쉰 친구 ${bad}명` : '👏 잘못 누른 친구가 없어요'}${b.why === 'teacher' ? ' · ⏭ 선생님이 라운드를 끝냈어요' : ''}</div>
    ${b.nextAt && b.n < bellGoal() ? `<div class="bl-next">다음 라운드 <b data-deadline="${b.nextAt}" data-format="sec"></b></div>` : ''}`;
}
/** 화면(카드)만 다시 그리기: 시간에 따라 바뀌어요 */
function bellFrame() {
  if (!room || room.state !== 'bell' || !R || !R.bround) { if (BL.anim) { clearInterval(BL.anim); BL.anim = null; } return; }
  const b = R.bround;
  const st = bellNow(b, serverNow());
  const key = `${b.rk}|${st.phase}|${st.i}`;
  if (key === BL.frameKey) return;
  BL.frameKey = key;
  const box = $('blCards');
  const sc = bellScreens(b);
  if (st.phase === 'intro') {
    box.innerHTML = `<div class="bl-intro"><div class="bl-intro-n">${b.n}라운드</div><div class="bl-intro-m">${bellMissionHtml(b)}</div>
      <div class="bl-intro-c"><b data-deadline="${b.startAt}" data-format="sec"></b></div></div>`;
    hostSoundOnce('bl-in-' + b.rk, 'roundStart');
  } else if (st.phase === 'play') {
    box.innerHTML = bellCardsHtml(sc[st.i]);
    if (st.i > 0) sfx('flip', true);
    else hostSoundOnce('bl-go-' + b.rk, 'go');
  } else if (st.phase === 'wait') {
    box.innerHTML = `${bellCardsHtml(sc[st.i])}<div class="bl-judging">⏳ 채점 중…</div>`;
  } else if (st.phase === 'reveal') {
    box.innerHTML = bellCardsHtml(sc[b.hit], bellCheck(b, b.hit).hl || []);
    hostSoundOnce('bl-rev-' + b.rk, Object.values(b.res || {}).some((x) => x.o) ? 'correct' : 'timeout');
  }
  tickDeadlines();
}
function renderBell() {
  show('vBell');
  const b = R.bround || {};
  $('blTitle').textContent = `🔔 브레인벨 · ${b.n || 1} / ${bellGoal()} 라운드`;
  $('blMission').innerHTML = b.ms ? bellMissionHtml(b) : '';
  const rev = b.phase === 'reveal';
  $('blResult').classList.toggle('hidden', !rev);
  $('blResult').innerHTML = rev ? bellRevealHtml(b) : '';
  $('blRank').innerHTML = standingsTable(room.standings, { compact: true, party: 'bell' });
  $('blTeam').classList.toggle('hidden', !room.teamStandings);
  if (room.teamStandings) $('blTeam').innerHTML = teamBoardHtml(room.teamStandings, { title: '반 대항 점수', party: true });
  const ctl = !boardMode && active;
  for (const id of ['btnBlNext', 'btnBlFinish']) $(id).classList.toggle('hidden', !ctl);
  $('btnBlNext').textContent = rev ? '⏭ 바로 다음 라운드' : '⏭ 이번 라운드 끝내기';
  if (b.phase === 'reveal' && BL.frameKey.startsWith(`${b.rk}|`) && !BL.frameKey.includes('reveal')) BL.frameKey = '';
  bellFrame();
  if (!BL.anim) BL.anim = setInterval(bellFrame, 100);
  tickDeadlines();
}
$('btnBlNext').onclick = () => {
  if (!requireActive()) return;
  const b = R.bround;
  if (!b) return;
  if (b.phase === 'play') judgeBell('teacher');
  else nextBellStep();
};
$('btnBlFinish').onclick = async () => {
  if (!requireActive()) return;
  if (!confirm('브레인벨을 여기서 끝낼까요? 지금까지 점수로 순위가 정해져요.')) return;
  const b = R.bround;
  if (b && b.phase === 'play' && serverNow() >= b.startAt) await judgeBell('teacher');
  finishBell();
};
function bellLogList() {
  return Object.values(R.blog || {}).filter(Boolean).sort((a, b) => (a.at || 0) - (b.at || 0));
}
function bellLogHtml() {
  const list = bellLogList();
  if (!list.length) return '<p class="muted">아직 기록이 없어요.</p>';
  return list.map((L) => `<div class="rr">
      <span class="wno">${L.n}R</span>
      <span class="bl-log-m">${bellMissionHtml({ ms: L.ms, tg: L.tg })}</span>
      <span>${(L.top || []).filter((t) => t.o <= 3).map((t) => `${bellMedal(t.o)} ${esc(t.n)}`).join(' ') || '<span class="muted">아무도 못 맞힘</span>'}</span>
      <span class="muted small">✅ ${L.ok}명 · ❌ ${L.bad}명</span>
    </div>`).join('');
}
function downloadBellCsv() {
  const tmode = !!room.teamStandings;
  const lines = [['순위', ...(tmode ? ['반'] : []), '이름', '점수', '정답 횟수', '실수 횟수', '평균 반응(초)']];
  for (const s of room.standings) lines.push([s.rank, ...(tmode ? [s.team || ''] : []), s.name, s.score, s.wins, s.losses, s.avgWinTime != null ? (s.avgWinTime / 1000).toFixed(2) : '']);
  if (tmode) {
    lines.push([]);
    lines.push(['반 순위', '반', '1인당 평균 점수', '합산 점수', '인원']);
    for (const t of room.teamStandings) lines.push([t.rank, t.name, t.perGame, t.total, t.count]);
  }
  lines.push([]);
  lines.push(['라운드', '미션', '1등', '2등', '3등', '4등', '5등', '맞힌 사람', '잘못 누른 사람']);
  for (const L of bellLogList()) {
    const t = (o) => { const x = (L.top || []).find((y) => y.o === o); return x ? `${x.n} (${bellSec(x.rt)})` : ''; };
    lines.push([L.n, bellStrip(bellMissionHtml({ ms: L.ms, tg: L.tg })).trim(), t(1), t(2), t(3), t(4), t(5), L.ok, L.bad]);
  }
  saveCsv(lines, `${GAMES[room.settings.game]}_${room.code}_${new Date().toISOString().slice(0, 10)}.csv`);
}

/* ---------- CSV ---------- */
function downloadCsv() {
  if (room.settings.game === 'bell') return downloadBellCsv();
  if (isParty(room.settings.game)) return downloadDrawCsv();
  const rounds = room.round;
  const tmode = !!room.teamStandings;
  const header = ['순위', ...(tmode ? ['반'] : []), '이름', ...(tmode ? ['경기당 점수'] : []), '점수', '⚡보너스', '승', '무', '패', '부전승', ...(tmode ? ['쉼'] : []), '평균승리시간(초)'];
  for (let r = 1; r <= rounds; r++) header.push(`${r}R`);
  const lines = [header];
  for (const s of room.standings) {
    const rests = s.results.filter((x) => x.type === 'R').length;
    const row = [s.rank, ...(tmode ? [s.team || ''] : []), s.name, ...(tmode ? [s.pg ?? ''] : []), s.score, s.bonus, s.wins, s.draws, s.losses, s.byes, ...(tmode ? [rests] : []), s.avgWinTime ?? ''];
    for (let r = 1; r <= rounds; r++) {
      const res = s.results.find((x) => x.round === r);
      row.push(res ? `${RESULT_LABEL[res.type]}${res.opp ? '(' + res.opp + ')' : ''} ${res.pts}${res.b ? ' ⚡' + res.b : ''}` : '');
    }
    lines.push(row);
  }
  if (tmode) {
    lines.push([]);
    lines.push(['반 순위', '반', '세트', '경기당 평균 점수', '합산 점수', '경기 수', '인원']);
    for (const t of room.teamStandings) lines.push([t.rank, t.name, t.sets, t.perGame, t.total, t.games, t.count]);
    if (room.teamStandings.log) for (const x of room.teamStandings.log) lines.push([`${x.r}R${x.gold ? ' ⭐골든' : ''}`, x.win.length ? x.win.join('·') : '무승부', x.win.length ? x.pts : 0]);
  }
  if (room.final) {
    lines.push([]);
    const br = room.bracket;
    if (br) for (const k of ['sf1', 'sf2']) if (br[k]) lines.push([`4강 ${k === 'sf1' ? 1 : 2}경기`, `진출 ${br[k].wName}`, `탈락 ${br[k].lName}`, br[k].reason]);
    lines.push(['결승전', `우승 ${room.final.championName}`, `준우승 ${room.final.runnerUpName}`, room.final.reason]);
  }
  const csv = '﻿' + lines.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${GAMES[room.settings.game]}리그_${room.code}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

function downloadDrawCsv() {
  const tmode = !!room.teamStandings;
  const lines = [['순위', ...(tmode ? ['반'] : []), '이름', '점수', '맞힌 횟수', '그린 횟수']];
  for (const s of room.standings) lines.push([s.rank, ...(tmode ? [s.team || ''] : []), s.name, s.score, s.wins, s.drew || 0]);
  if (tmode) {
    lines.push([]);
    lines.push(['반 순위', '반', '1인당 평균 점수', '합산 점수', '인원']);
    for (const t of room.teamStandings) lines.push([t.rank, t.name, t.perGame, t.total, t.count]);
  }
  lines.push([]);
  lines.push(['차례', '그린 사람', '제시어', '맞힌 사람', '맞힐 사람', '그린 사람 점수']);
  for (const L of drawLogList()) lines.push([L.n, L.drawerName, L.word, L.solved, L.guessers, L.why === 'off' ? '연결 끊김' : L.pts]);
  saveCsv(lines, `${GAMES[room.settings.game]}_${room.code}_${new Date().toISOString().slice(0, 10)}.csv`);
}
function saveCsv(lines, name) {
  const csv = '\ufeff' + lines.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
}

init();
