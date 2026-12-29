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
    if (!hallLeagueOk(L) || !hallGameMatch(L, game)) continue;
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

/** 🌟 전체 탭에는 1:1 리그 종목만 더해요 (🎨 낙서 탐정처럼 다 같이 하는 게임은 점수 단위가 달라서 자기 탭에만) */
function hallGameMatch(L, game) {
  return game === 'all' ? !(typeof isParty === 'function' && isParty(L.game)) : L.game === game;
}
function hallLeagueCount(hall, game) {
  return Object.values((hall && hall.leagues) || {}).filter((L) => hallLeagueOk(L) && hallGameMatch(L, game)).length;
}

/**
 * 명예의 전당 화면 그리기
 * opt: { game, meName, teacher, onTab(game), onRename(name) }
 */
function renderHall(el, hall, opt) {
  const game = opt.game || 'all';
  const name = (hall && hall.info && hall.info.name) || '우리 반';
  if (!hall) {
    el.innerHTML = `${opt.onView ? hallViewSwitch('person') : ''}<div class="hall-head"><div class="hall-emoji">🏛</div><h2>명예의 전당</h2></div><p class="muted center">명예의 전당을 불러오는 중이에요...</p>`;
    bindHallViewSwitch(el, opt);
    return;
  }
  const tabs = ['all', ...Object.keys(GAMES)].map((g) => {
    const n = hallLeagueCount(hall, g);
    return `<button class="hall-tab ${g === game ? 'on' : ''}" data-g="${g}">${g === 'all' ? '🌟 전체' : `${gIco(g)} ${GAMES[g]}`}${n ? ` <small>${n}</small>` : ''}</button>`;
  }).join('');
  const list = hallTotals(hall, game);
  const party = typeof isParty === 'function' && isParty(game);
  const top = [1, 2, 3].map((r) => list.filter((t) => t.rank === r));
  const pod = (r, arr) => arr.length
    ? `<div class="pod pod${r}"><div class="pod-names">${arr.map((t) => `${esc(t.name)}${t.name === opt.meName ? ' <small>(나)</small>' : ''}`).join('<br>')}</div><div class="pod-score">${arr[0].score}점</div><div class="pod-step">${medal(r)}</div></div>`
    : `<div class="pod pod${r} empty"><div class="pod-step">${medal(r)}</div></div>`;
  const trophies = (t) => `${t.champs ? `<span title="결승전 우승">👑${t.champs > 1 ? t.champs : ''}</span>` : ''}${t.firsts ? `<span title="리그 1위">🥇${t.firsts > 1 ? t.firsts : ''}</span>` : ''}`;
  const rows = list.map((t) => `<tr class="${t.name === opt.meName ? 'me' : ''} ${t.rank <= 3 ? 'top' + t.rank : ''}">
      <td class="rank">${medal(t.rank)}</td>
      <td class="name">${esc(t.name)}</td>
      <td class="score">${t.score}</td>
      <td class="wdl">${party ? `✅ ${t.w}번` : `${t.w}승 ${t.d}무 ${t.l}패`}</td>
      <td class="lg">${t.leagues}회</td>
      <td class="tro">${trophies(t)}</td>
      ${opt.teacher ? `<td><button class="btn ghost small" data-rename="${esc(t.name)}" title="이름 바꾸기 / 합치기">✏️</button></td>` : ''}
    </tr>`).join('');
  const me = opt.meName ? list.find((t) => t.name === opt.meName) : null;
  el.innerHTML = `${opt.onView ? hallViewSwitch('person') : ''}<div class="hall-head"><div class="hall-emoji">🏛</div>
      <h2>${esc(name)} 명예의 전당</h2>
      <p class="muted small">리그에서 얻은 점수가 차곡차곡 쌓여요. 리그가 끝나도 기록은 남아요!</p></div>
    <div class="hall-tabs">${tabs}</div>
    ${list.length ? `${podium3(top, pod)}
      ${me ? `<p class="hall-me">나는 <b>${me.rank}위</b> · 누적 ${me.score}점 · ${me.leagues}번 참가 ${trophies(me)}</p>` : ''}
      <div class="hall-table-wrap"><table class="standings hall-table">
        <thead><tr><th>순위</th><th>이름</th><th>누적 점수</th><th>${party ? '맞힘' : '전적'}</th><th>참가</th><th title="👑 결승전 우승 · 🥇 리그 1위">트로피</th>${opt.teacher ? '<th></th>' : ''}</tr></thead>
        <tbody>${rows}</tbody></table></div>`
      : `<p class="muted center hall-empty">아직 ${game === 'all' ? '' : `${GAMES[game]} `}기록이 없어요.<br>리그를 하면 라운드가 끝날 때마다 여기에 점수가 쌓여요 ✨</p>`}`;
  el.querySelectorAll('.hall-tab').forEach((b) => { b.onclick = () => opt.onTab && opt.onTab(b.dataset.g); });
  bindHallViewSwitch(el, opt);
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

/* ===========================================================
   🏫 학급 명예의 전당 — 반 대항전 결과만 모아요 (이 사이트를 쓰는 모든 학교·학급)
   classHall/{리그id} { school, grade(첫 학급의 학교·학년), game, code, rounds, at, hid, by,
                        teams: [{ n: 반 이름(예: 3반), sc: 그 반의 학교, gr: 그 반의 학년, r: 등수, pg: 경기당 평균, s: 합산 점수, g: 경기 수, c: 인원 }] }
   (sc·gr 가 없는 옛 기록은 위쪽 school·grade 를 써요)
   순위: 🏆 우승 횟수 → 승점(1등 3점 · 2등 2점 · 3등 이하 1점) → 경기당 평균
   반 대항전 결과는 개인 명예의 전당에는 넣지 않아요.
   =========================================================== */
const classPts = (r) => (r === 1 ? 3 : r === 2 ? 2 : 1);

/** 반 대항 리그 상태 → 학급 명예의 전당 기록 (기록할 게 없으면 null) */
function classHallRecord(meta, settings, teams, code) {
  if (!settings || !teams) return null;
  const list = teams.filter((t) => t.count > 0);
  if (list.filter((t) => t.games > 0).length < 2) return null;
  const info = list.map((t) => teamInfoOf(t.name, settings));
  if (info.some((x) => !x.sc || !(x.g >= 1 && x.g <= 6))) return null;
  return {
    school: info[0].sc, grade: info[0].g, game: settings.game, code, rounds: meta.round || 0,
    teams: list.map((t, i) => ({ n: info[i].n, sc: info[i].sc, gr: info[i].g, r: t.rank, pg: t.perGame, s: t.total, g: t.games, c: t.count })),
  };
}
const classTeamsOf = (L) => (Array.isArray(L.teams) ? L.teams : Object.values(L.teams || {})).filter((t) => t && t.n);
/** 기록 속 반의 학교·학년 (학급마다 따로 있어요) */
const classTeamSchool = (L, t) => cleanSchool(t.sc) || L.school;
const classTeamGrade = (L, t) => Number(t.gr) || Number(L.grade);
/** 기록에 나오는 학교들 */
const classSchoolsOf = (L) => [...new Set(classTeamsOf(L).map((t) => classTeamSchool(L, t)))];
/** 기록 한 줄 설명: { head: '별빛초 vs 달빛초 5학년', names: ['별빛초 1반', '달빛초 1반'] } */
function classRecLabels(L) {
  const ts = classTeamsOf(L);
  const sc = ts.map((t) => classTeamSchool(L, t)), gr = ts.map((t) => classTeamGrade(L, t));
  const oneS = new Set(sc).size <= 1, oneG = new Set(gr).size <= 1;
  const head = `${oneS ? sc[0] || L.school : [...new Set(sc)].join(' vs ')}${oneG ? ` ${gr[0] || L.grade}학년` : ''}`;
  const names = ts.map((t, i) => [oneS ? '' : sc[i], oneG ? '' : `${gr[i]}학년`, teamLabel(t.n)].filter(Boolean).join(' '));
  return { head, names };
}

/** 학급별 합계 (filter: { school: 'all' | 학교, grade: 0 | 학년 }) */
function classHallTotals(data, filter = {}) {
  const map = new Map();
  for (const L of Object.values(data || {})) {
    if (!L || !L.school || !L.grade) continue;
    for (const t of classTeamsOf(L)) {
      const school = classTeamSchool(L, t), grade = classTeamGrade(L, t);
      if (filter.school && filter.school !== 'all' && school !== filter.school) continue;
      if (filter.grade && grade !== Number(filter.grade)) continue;
      const cls = teamLabel(t.n);
      const key = `${school}|${grade}|${cls}`;
      const o = map.get(key) || { key, school, grade, cls, wins: 0, pts: 0, leagues: 0, pgSum: 0 };
      if (Number(t.r) === 1) o.wins += 1;
      o.pts += classPts(Number(t.r));
      o.leagues += 1;
      o.pgSum += Number(t.pg) || 0;
      map.set(key, o);
    }
  }
  const list = [...map.values()];
  for (const o of list) o.avg = o.leagues ? Math.round(o.pgSum / o.leagues * 10) / 10 : 0;
  list.sort((a, b) => b.wins - a.wins || b.pts - a.pts || b.avg - a.avg || a.key.localeCompare(b.key, 'ko'));
  const same = (a, b) => a.wins === b.wins && a.pts === b.pts && a.avg === b.avg;
  list.forEach((o, i) => { o.rank = i > 0 && same(list[i - 1], o) ? list[i - 1].rank : i + 1; });
  return list;
}

/** 명예의 전당 위쪽: 개인 / 학급 보기 바꾸기 */
function hallViewSwitch(view) {
  return `<div class="hall-views">
    <button class="hv-btn ${view !== 'class' && view !== 'avatar' ? 'on' : ''}" data-view="person">🙋 우리 반 개인 순위</button>
    <button class="hv-btn ${view === 'class' ? 'on' : ''}" data-view="class">🏫 학급 순위 <small>반 대항전 · 전체</small></button>
    <button class="hv-btn ${view === 'avatar' ? 'on' : ''}" data-view="avatar">🐣 우리 반 캐릭터</button>
  </div>`;
}
function bindHallViewSwitch(el, opt) {
  el.querySelectorAll('.hv-btn').forEach((b) => { b.onclick = () => opt.onView && opt.onView(b.dataset.view); });
}

/**
 * 🏫 학급 명예의 전당 그리기
 * opt: { filter: { school, grade }, onFilter(filter), onView(view), myKeys: [학급 key], myLabel, myUid, onDel(리그id) }
 */
function renderClassHall(el, data, opt) {
  const f = { school: 'all', grade: 0, ...(opt.filter || {}) };
  const head = `${hallViewSwitch('class')}<div class="hall-head"><div class="hall-emoji">🏫</div>
      <h2>학급 명예의 전당</h2>
      <p class="muted small">반 대항전 결과만 모여요 · 별별리그를 쓰는 모든 학교·학급 · 🏆 우승 횟수 → 승점(1등 3점 · 2등 2점 · 참가 1점) 순</p></div>`;
  if (data === null) {
    el.innerHTML = `${head}<p class="muted center">학급 기록을 불러오는 중이에요...</p>`;
    bindHallViewSwitch(el, opt);
    return;
  }
  const all = Object.values(data || {}).filter((L) => L && L.school && L.grade);
  const schools = [...new Set(all.flatMap(classSchoolsOf))].sort((a, b) => a.localeCompare(b, 'ko'));
  const grades = [...new Set(all.flatMap((L) => classTeamsOf(L).filter((t) => f.school === 'all' || classTeamSchool(L, t) === f.school).map((t) => classTeamGrade(L, t))))].sort((a, b) => a - b);
  const filters = `<div class="ch-filters">
      <select data-f="school"><option value="all">🏫 전체 학교</option>${schools.map((s) => `<option value="${esc(s)}" ${s === f.school ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <select data-f="grade"><option value="0">전체 학년</option>${grades.map((g) => `<option value="${g}" ${g === Number(f.grade) ? 'selected' : ''}>${g}학년</option>`).join('')}</select>
    </div>`;
  const list = classHallTotals(data, f);
  const mine = new Set(opt.myKeys || []);
  const short = (o) => (f.school === 'all' ? `${esc(o.school)} ` : '') + (Number(f.grade) ? '' : `${o.grade}학년 `) + esc(o.cls);
  const top = [1, 2, 3].map((r) => list.filter((o) => o.rank === r));
  const pod = (r, arr) => arr.length
    ? `<div class="pod pod${r}"><div class="pod-names">${arr.map((o) => short(o)).join('<br>')}</div><div class="pod-score">🏆 ${arr[0].wins}회 · ${arr[0].pts}점</div><div class="pod-step">${medal(r)}</div></div>`
    : `<div class="pod pod${r} empty"><div class="pod-step">${medal(r)}</div></div>`;
  const rows = list.map((o) => `<tr class="${mine.has(o.key) ? 'me mine-cls' : ''} ${o.rank <= 3 ? 'top' + o.rank : ''}">
      <td class="rank">${medal(o.rank)}</td>
      <td class="name">${short(o)}${mine.has(o.key) ? ` <small>(${esc(opt.myLabel || '우리 반')})</small>` : ''}</td>
      <td class="score">${o.wins}</td>
      <td class="score">${o.pts}</td>
      <td class="lg">${o.leagues}회</td>
      <td class="lg">${o.avg}점</td>
    </tr>`).join('');
  const myRecs = opt.myUid ? Object.entries(data || {}).filter(([, L]) => L && L.by === opt.myUid).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)) : [];
  const fmtDate = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const admin = myRecs.length ? `<details class="hall-admin"><summary>⚙️ 내가 기록한 반 대항전 (${myRecs.length})</summary>
      <p class="muted small">연습으로 한 반 대항전은 [삭제]하면 학급 순위에서 빠져요.</p>
      <div class="ha-leagues">${myRecs.map(([lid, L]) => {
        const lb = classRecLabels(L);
        const win = classTeamsOf(L).map((t, i) => (Number(t.r) === 1 ? lb.names[i] : '')).filter(Boolean).join('·');
        return `<div class="ha-league"><span>${fmtDate(L.at)}</span><span>${GAMES[L.game] ? `${gIco(L.game)} ${GAMES[L.game]}` : ''}</span>
          <span class="muted small">${esc(lb.head)} · ${lb.names.map(esc).join(' vs ')} · ${L.rounds || 0}라운드${win ? ` · 🏆 ${esc(win)}` : ''}</span>
          <button class="btn ghost small danger" data-delc="${esc(lid)}">삭제</button></div>`;
      }).join('')}</div></details>` : '';
  el.innerHTML = `${head}${filters}
    ${list.length ? `${podium3(top, pod)}
      <div class="hall-table-wrap"><table class="standings hall-table">
        <thead><tr><th>순위</th><th>학급</th><th title="반 대항전 1등 횟수">🏆 우승</th><th title="1등 3점 · 2등 2점 · 참가 1점">승점</th><th>참가</th><th title="참가한 반 대항전의 경기당 평균 점수">경기당 평균</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`
      : `<p class="muted center hall-empty">아직 학급 기록이 없어요.<br>반 대항전을 하면 라운드가 끝날 때마다 학급 승리 기록이 여기에 쌓여요 ✨</p>`}
    ${admin}`;
  bindHallViewSwitch(el, opt);
  el.querySelectorAll('.ch-filters select').forEach((s) => {
    s.onchange = () => {
      const nf = { ...f, [s.dataset.f]: s.dataset.f === 'grade' ? Number(s.value) : s.value };
      if (s.dataset.f === 'school') nf.grade = 0;
      opt.onFilter && opt.onFilter(nf);
    };
  });
  el.querySelectorAll('[data-delc]').forEach((b) => { b.onclick = () => opt.onDel && opt.onDel(b.dataset.delc); });
}
