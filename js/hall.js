/* ===========================================================
   🏛 명예의 전당 — 리그가 끝나도 남는 우리 반 누적 기록
   halls/{hid}/info     { name: 반 이름, createdAt }
   halls/{hid}/owners   { uid: true }  (기록을 쓸 수 있는 선생님 컴퓨터)
   halls/{hid}/leagues/{리그id} { game, at, code, rounds, champ(결승 우승 이름), list: [{ n: 이름, s: 점수, w, d, l, r: 리그 순위 }] }
   학생 이름 기준으로 합산해요 (같은 이름 = 같은 학생)
   =========================================================== */

/** 지금 있는 종목의 기록만 (없어진 종목 기록은 순위·개수에서 빼요) */
function hallLeagueOk(L) { return !!L && (!L.game || !!GAMES[L.game]); }

/** 종목별(또는 'all') 누적 순위 */
function hallTotals(hall, game) {
  const map = new Map();
  for (const L of Object.values((hall && hall.leagues) || {})) {
    if (!hallLeagueOk(L) || (game !== 'all' && L.game !== game)) continue;
    const list = Array.isArray(L.list) ? L.list : Object.values(L.list || {});
    for (const p of list) {
      if (!p || !p.n) continue;
      const t = map.get(p.n) || { name: p.n, score: 0, w: 0, d: 0, l: 0, leagues: 0, firsts: 0, champs: 0 };
      t.score += Number(p.s) || 0; t.w += Number(p.w) || 0; t.d += Number(p.d) || 0; t.l += Number(p.l) || 0;
      t.leagues += 1;
      if (p.r === 1) t.firsts += 1;
      if (L.champ && L.champ === p.n) t.champs += 1;
      map.set(p.n, t);
    }
  }
  const list = [...map.values()].sort((a, b) => b.score - a.score || b.champs - a.champs || b.w - a.w || a.name.localeCompare(b.name, 'ko'));
  list.forEach((t, i) => { t.rank = i > 0 && list[i - 1].score === t.score && list[i - 1].champs === t.champs && list[i - 1].w === t.w ? list[i - 1].rank : i + 1; });
  return list;
}

function hallLeagueCount(hall, game) {
  return Object.values((hall && hall.leagues) || {}).filter((L) => hallLeagueOk(L) && (game === 'all' || L.game === game)).length;
}

/**
 * 명예의 전당 화면 그리기
 * opt: { game, meName, teacher, onTab(game), onRename(name) }
 */
function renderHall(el, hall, opt) {
  const game = opt.game || 'all';
  const name = (hall && hall.info && hall.info.name) || '우리 반';
  if (!hall) {
    el.innerHTML = `<div class="hall-head"><div class="hall-emoji">🏛</div><h2>명예의 전당</h2></div><p class="muted center">명예의 전당을 불러오는 중이에요...</p>`;
    return;
  }
  const tabs = ['all', ...Object.keys(GAMES)].map((g) => {
    const n = hallLeagueCount(hall, g);
    return `<button class="hall-tab ${g === game ? 'on' : ''}" data-g="${g}">${g === 'all' ? '🌟 전체' : `${GAME_ICON[g]} ${GAMES[g]}`}${n ? ` <small>${n}</small>` : ''}</button>`;
  }).join('');
  const list = hallTotals(hall, game);
  const top = [1, 2, 3].map((r) => list.filter((t) => t.rank === r));
  const pod = (r, arr) => arr.length
    ? `<div class="pod pod${r}"><div class="pod-names">${arr.map((t) => `${esc(t.name)}${t.name === opt.meName ? ' <small>(나)</small>' : ''}`).join('<br>')}</div><div class="pod-score">${arr[0].score}점</div><div class="pod-step">${medal(r)}</div></div>`
    : `<div class="pod pod${r} empty"><div class="pod-step">${medal(r)}</div></div>`;
  const trophies = (t) => `${t.champs ? `<span title="결승전 우승">👑${t.champs > 1 ? t.champs : ''}</span>` : ''}${t.firsts ? `<span title="리그 1위">🥇${t.firsts > 1 ? t.firsts : ''}</span>` : ''}`;
  const rows = list.map((t) => `<tr class="${t.name === opt.meName ? 'me' : ''} ${t.rank <= 3 ? 'top' + t.rank : ''}">
      <td class="rank">${medal(t.rank)}</td>
      <td class="name">${esc(t.name)}</td>
      <td class="score">${t.score}</td>
      <td class="wdl">${t.w}승 ${t.d}무 ${t.l}패</td>
      <td class="lg">${t.leagues}회</td>
      <td class="tro">${trophies(t)}</td>
      ${opt.teacher ? `<td><button class="btn ghost small" data-rename="${esc(t.name)}" title="이름 바꾸기 / 합치기">✏️</button></td>` : ''}
    </tr>`).join('');
  const me = opt.meName ? list.find((t) => t.name === opt.meName) : null;
  el.innerHTML = `<div class="hall-head"><div class="hall-emoji">🏛</div>
      <h2>${esc(name)} 명예의 전당</h2>
      <p class="muted small">리그에서 얻은 점수가 차곡차곡 쌓여요. 리그가 끝나도 기록은 남아요!</p></div>
    <div class="hall-tabs">${tabs}</div>
    ${list.length ? `${podium3(top, pod)}
      ${me ? `<p class="hall-me">나는 <b>${me.rank}위</b> · 누적 ${me.score}점 · ${me.leagues}번 참가 ${trophies(me)}</p>` : ''}
      <div class="hall-table-wrap"><table class="standings hall-table">
        <thead><tr><th>순위</th><th>이름</th><th>누적 점수</th><th>전적</th><th>참가</th><th title="👑 결승전 우승 · 🥇 리그 1위">트로피</th>${opt.teacher ? '<th></th>' : ''}</tr></thead>
        <tbody>${rows}</tbody></table></div>`
      : `<p class="muted center hall-empty">아직 ${game === 'all' ? '' : `${GAMES[game]} `}기록이 없어요.<br>리그를 하면 라운드가 끝날 때마다 여기에 점수가 쌓여요 ✨</p>`}`;
  el.querySelectorAll('.hall-tab').forEach((b) => { b.onclick = () => opt.onTab && opt.onTab(b.dataset.g); });
  el.querySelectorAll('[data-rename]').forEach((b) => { b.onclick = () => opt.onRename && opt.onRename(b.dataset.rename); });
}
function podium3(top, pod) {
  return `<div class="podium hall-podium">${pod(2, top[1])}${pod(1, top[0])}${pod(3, top[2])}</div>`;
}

/** 리그 상태 → 명예의 전당에 저장할 기록 */
function hallLeagueRecord(meta, standings, game, code) {
  const fin = meta.final || null;
  const list = standings
    .filter((s) => s.score > 0 || s.results.some((r) => r.type !== '-'))
    .map((s) => ({ n: s.name, s: s.score, w: s.wins, d: s.draws, l: s.losses, r: s.rank }));
  return { game, code, rounds: meta.round || 0, champ: fin ? fin.championName : null, list };
}

/** 명예의 전당 연결 코드: 'ABC123-4567890A' 형식 */
const HALL_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function hallRandom(n) {
  let s = '';
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  for (const x of a) s += HALL_CHARS[x % HALL_CHARS.length];
  return s;
}
