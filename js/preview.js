/* ===========================================================
   종목 미리보기 — 선생님 화면에서 종목을 고르면
   짧은 게임 장면이 자동으로 재생돼요 (실제 접속 없이 흉내만 내요)
   =========================================================== */
const PV_A = '🐰 철수', PV_B = '🐻 영희';

class GamePreview {
  constructor(el) {
    this.el = el;
    this.game = null;
    this.token = 0;
  }

  /** opts.rotate: 한 장면이 끝나면 다음 종목으로 (소개 화면용) */
  show(game, opts = {}) {
    if (!GAMES[game] || (game === this.game && !opts.rotate)) return;
    this.game = game;
    const tok = ++this.token;
    const order = Object.keys(GAMES);
    (async () => {
      let g = game;
      try {
        for (;;) {
          this.frame(g, opts.rotate);
          await PREVIEW_DEMOS[g](this);
          await this.sleep(1800, tok);
          if (opts.rotate) { g = order[(order.indexOf(g) + 1) % order.length]; this.game = g; }
        }
      } catch (e) {
        if (e !== GamePreview.CANCEL) console.warn('preview', e);
      }
    })();
  }

  frame(g, rotate) {
    const dots = rotate ? `<div class="pv-dots">${Object.keys(GAMES).map((k) => `<button type="button" class="${k === g ? 'on' : ''}" data-g="${k}" aria-label="${GAMES[k]}"></button>`).join('')}</div>` : '';
    this.el.innerHTML = `<div class="pv-head"><span class="game-ico gi-${g}">${GAME_SVG[g]}</span><b>${GAMES[g]}</b><span class="pv-badge">미리보기</span></div>
      <div class="pv-stage pv-${g}"></div>
      <div class="pv-cap"></div>${dots}`;
    this.stage = this.el.querySelector('.pv-stage');
    this.capEl = this.el.querySelector('.pv-cap');
    this.el.querySelectorAll('.pv-dots button').forEach((b) => { b.onclick = () => this.show(b.dataset.g, { rotate: true }); });
  }

  /** 화면에 안 보이면 멈춰 있다가 다시 보이면 이어서 */
  async sleep(ms, tok = this.token) {
    await new Promise((r) => setTimeout(r, ms));
    while (tok === this.token && (document.hidden || !this.el.offsetParent)) {
      await new Promise((r) => setTimeout(r, 400));
    }
    if (tok !== this.token) throw GamePreview.CANCEL;
  }

  cap(html) {
    if (!this.capEl) return;
    this.capEl.classList.remove('in');
    void this.capEl.offsetWidth;
    this.capEl.innerHTML = html;
    if (html) this.capEl.classList.add('in');
  }

  add(cls, html = '', parent = this.stage) {
    const d = document.createElement('div');
    d.className = cls;
    d.innerHTML = html;
    parent.appendChild(d);
    return d;
  }

  /** 손가락 커서를 대상 가운데로 옮기고 톡 누르기 */
  async tap(target) {
    if (!this.cursor || !this.cursor.isConnected) this.cursor = this.add('pv-cursor', '👆');
    const s = this.stage.getBoundingClientRect(), t = target.getBoundingClientRect();
    const k = s.width / (this.stage.offsetWidth || s.width) || 1;   // 미리보기를 작게(zoom) 보여 줄 때 보정
    this.cursor.style.left = (t.left - s.left + t.width / 2) / k + 'px';
    this.cursor.style.top = (t.top - s.top + t.height / 2) / k + 'px';
    await this.sleep(520);
    this.cursor.classList.remove('tap');
    void this.cursor.offsetWidth;
    this.cursor.classList.add('tap');
    await this.sleep(160);
  }

  /** 입력칸에 글자를 한 글자씩 */
  async type(input, word, ms = 260) {
    input.textContent = '';
    for (const ch of word) {
      input.textContent += ch;
      await this.sleep(ms);
    }
  }
}
GamePreview.CANCEL = { cancel: true };

const PREVIEW_DEMOS = {
  /* ---------- 오목 ---------- */
  async omok(p) {
    const N = 9;
    const turn = p.add('pv-turn');
    const board = p.add('pv-board');
    for (let i = 0; i < N * N; i++) p.add('pv-pt', '', board);
    const setTurn = (b) => { turn.innerHTML = `<span class="${b ? 'on' : ''}">⚫ ${PV_A}</span><span class="${b ? '' : 'on'}">⚪ ${PV_B}</span>`; };
    const moves = [[4, 2], [3, 3], [4, 3], [5, 2], [4, 4], [4, 5], [4, 1], [3, 1], [4, 0]];
    p.cap('검은 돌과 흰 돌을 <b>번갈아</b> 놓아요');
    const stones = [];
    for (let k = 0; k < moves.length; k++) {
      const black = k % 2 === 0;
      setTurn(black);
      await p.sleep(k === 0 ? 700 : 650);
      const [r, c] = moves[k];
      const st = p.add('pv-stone ' + (black ? 'b' : 'w'), '', board);
      st.style.left = `${(c + 0.5) * (100 / N)}%`;
      st.style.top = `${(r + 0.5) * (100 / N)}%`;
      stones.push({ st, r, c, black });
      if (k === 5) p.cap('흰 돌이 길을 <b>막았어요!</b> 🛡️');
      if (k === 6) p.cap('반대쪽으로 다시 이어 가요');
    }
    await p.sleep(300);
    stones.filter((s) => s.black && s.r === 4).forEach((s) => s.st.classList.add('win'));
    p.cap('가로·세로·대각선으로 <b>5개 먼저</b> 이으면 승리! 🎉');
    turn.innerHTML = `<span class="on">🏆 ${PV_A} 승리!</span>`;
    await p.sleep(2600);
  },

  /* ---------- 타자 대결 (단어 소나기) ---------- */
  async typing(p) {
    const hud = p.add('pv-hud');
    let hp = 5, score = 0, combo = 0;
    const drawHud = () => { hud.innerHTML = `<span>${'💖'.repeat(hp)}${'🤍'.repeat(5 - hp)}</span><span>점수 <b>${score}</b> · 콤보 <b>${combo}</b></span>`; };
    drawHud();
    const sky = p.add('pv-sky');
    const ground = p.add('pv-ground');
    const input = p.add('pv-input');
    const drop = (word, x, ms) => {
      const w = p.add('pv-word', word, sky);
      w.style.left = x + '%';
      w.style.transitionDuration = ms + 'ms';
      requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('fall')));
      return w;
    };
    const hit = async (w, word) => {
      await p.type(input, word, 230);
      input.classList.add('enter');
      w.style.top = getComputedStyle(w).top;
      w.style.transitionDuration = '0ms';
      w.classList.add('pop');
      score += 10; combo += 1; drawHud();
      await p.sleep(250);
      input.classList.remove('enter');
      input.textContent = '';
    };
    p.cap('하늘에서 떨어지는 단어를 <b>입력하고 Enter!</b>');
    const w1 = drop('사과', 12, 6000);
    await p.sleep(900);
    const w2 = drop('나무', 58, 6500);
    await p.sleep(500);
    await hit(w1, '사과');
    const w3 = drop('구름', 34, 3200);
    await hit(w2, '나무');
    p.cap('땅에 닿으면 하트 💖가 줄어요');
    await p.sleep(2100);
    w3.classList.add('miss');
    hp -= 1; combo = 0; drawHud();
    ground.classList.add('shake');
    await p.sleep(900);
    ground.classList.remove('shake');
    const w4 = drop('바다', 66, 6000);
    const w5 = drop('연필', 20, 7000);
    await p.sleep(600);
    await hit(w4, '바다');
    await hit(w5, '연필');
    p.cap('<b>5콤보</b>마다 상대에게 ⚡공격 단어를 보내요');
    combo = 5; drawHud();
    p.add('pv-zap', '⚡ 공격!');
    await p.sleep(1600);
    p.cap('하트가 먼저 다 떨어지면 패배, 시간이 끝나면 점수 높은 사람이 승리!');
    await p.sleep(2200);
  },

  /* ---------- 짝맞추기 ---------- */
  async memory(p) {
    const faces = ['🐶', '🍎', '🚀', '⭐', '🍎', '🐱', '🐶', '🍓', '🐱', '🚀', '🍓', '⭐'];
    const score = [0, 0];
    let who = 0;
    const bar = p.add('pv-turn');
    const drawBar = () => {
      bar.innerHTML = [PV_A, PV_B].map((n, i) => `<span class="${who === i ? 'on' : ''}">${n} <b>${score[i]}</b></span>`).join('');
    };
    drawBar();
    const grid = p.add('pv-mgrid');
    const cards = faces.map((f) => p.add('pv-mcard', `<span class="back">?</span><span class="face">${f}</span>`, grid));
    const flip = async (i) => { await p.tap(cards[i]); cards[i].classList.add('up'); await p.sleep(350); };
    p.cap('차례대로 카드를 <b>2장씩</b> 뒤집어요');
    await p.sleep(600);
    await flip(0); await flip(1);
    p.cap('그림이 다르면 다시 덮고 <b>상대 차례</b>');
    await p.sleep(1000);
    cards[0].classList.remove('up'); cards[1].classList.remove('up');
    who = 1; drawBar();
    await p.sleep(700);
    await flip(4);
    p.cap('아까 본 🍎 자리를 <b>기억</b>했다면…');
    await p.sleep(500);
    await flip(1);
    cards[1].classList.add('got', 'b'); cards[4].classList.add('got', 'b');
    score[1]++; drawBar();
    p.cap('짝을 맞히면 <b>+1점</b>, 그리고 <b>한 번 더!</b>');
    await p.sleep(900);
    await flip(6); await flip(0);
    cards[0].classList.add('got', 'b'); cards[6].classList.add('got', 'b');
    score[1]++; drawBar();
    await p.sleep(800);
    await flip(2); await flip(3);
    await p.sleep(800);
    cards[2].classList.remove('up'); cards[3].classList.remove('up');
    who = 0; drawBar();
    p.cap('카드가 다 맞춰지면 <b>짝이 많은 사람</b>이 승리!');
    await p.sleep(2400);
  },

  /* ---------- 초성퀴즈 ---------- */
  async chosung(p) {
    const score = [0, 0];
    const top = p.add('pv-qtop');
    const bigq = p.add('pv-qbig');
    const tbar = p.add('pv-tbar', '<i></i>');
    const rows = [PV_A, PV_B].map((n) => {
      const r = p.add('pv-qrow', `<span class="nm">${n}</span><span class="pv-input sm"></span><b class="sc">0</b>`);
      return { r, inp: r.querySelector('.pv-input'), sc: r.querySelector('.sc') };
    });
    const timer = (ms) => {
      const i = tbar.querySelector('i');
      i.style.transition = 'none'; i.style.width = '100%';
      void i.offsetWidth;
      i.style.transition = `width ${ms}ms linear`; i.style.width = '0%';
    };
    const win = async (k, word) => {
      score[k]++;
      rows[k].sc.textContent = score[k];
      rows[k].r.classList.add('ok');
      bigq.innerHTML = `<span class="ans">✅ ${word}</span>`;
      tbar.querySelector('i').style.transition = 'none';
      await p.sleep(1500);
      rows[k].r.classList.remove('ok');
      rows.forEach((x) => { x.inp.textContent = ''; });
    };
    // 1번 문제
    top.innerHTML = '<span class="chip">🐾 동물</span> 1 / 10';
    bigq.textContent = 'ㄱ ㅇ ㅇ';
    timer(9000);
    p.cap('두 사람에게 <b>같은 초성</b>이 동시에 나와요');
    await p.sleep(1400);
    p.type(rows[1].inp, '거위', 420).catch(() => {});
    await p.type(rows[0].inp, '고양이', 330);
    await win(0, '고양이');
    p.cap('낱말을 <b>먼저</b> 입력한 사람이 1점!');
    await p.sleep(400);
    // 2번 문제
    top.innerHTML = '<span class="chip">🍎 과일</span> 2 / 10';
    bigq.textContent = 'ㅂ ㄴ ㄴ';
    timer(5200);
    await p.sleep(2600);
    bigq.innerHTML = '<span class="hint">바</span> ㄴ ㄴ';
    p.cap('시간이 <b>절반</b> 지나면 첫 글자 힌트가 나와요');
    await p.sleep(1000);
    await p.type(rows[1].inp, '바나나', 300);
    await win(1, '바나나');
    p.cap('문제가 끝나면 <b>많이 맞힌 사람</b>이 승리!');
    await p.sleep(1800);
  },

  /* ---------- 국기 퀴즈 ---------- */
  async flag(p) {
    const score = [0, 0];
    const top = p.add('pv-qtop');
    const big = p.add('pv-flag');
    const hint = p.add('pv-fhint');
    const tbar = p.add('pv-tbar', '<i></i>');
    const rows = [PV_A, PV_B].map((n) => {
      const r = p.add('pv-qrow', `<span class="nm">${n}</span><span class="pv-input sm"></span><b class="sc">0</b>`);
      return { r, inp: r.querySelector('.pv-input'), sc: r.querySelector('.sc') };
    });
    const timer = (ms) => {
      const i = tbar.querySelector('i');
      i.style.transition = 'none'; i.style.width = '100%';
      void i.offsetWidth;
      i.style.transition = `width ${ms}ms linear`; i.style.width = '0%';
    };
    const ask = (no, c, region, len) => {
      top.innerHTML = `<span class="chip">🌏 ${region}</span> ${no} / 10`;
      big.innerHTML = `<img src="${flagSrc(c)}" alt="">`;
      hint.textContent = `${len}글자 나라예요`;
    };
    const win = async (k, name) => {
      score[k]++;
      rows[k].sc.textContent = score[k];
      rows[k].r.classList.add('ok');
      hint.innerHTML = `<span class="ans">✅ ${name}</span>`;
      tbar.querySelector('i').style.transition = 'none';
      await p.sleep(1500);
      rows[k].r.classList.remove('ok');
      rows.forEach((x) => { x.inp.textContent = ''; });
    };
    ask(1, 'br', '남아메리카', 3);
    timer(9000);
    p.cap('두 사람에게 <b>같은 국기</b>가 동시에 나와요');
    await p.sleep(1500);
    p.type(rows[1].inp, '아르헨', 420).catch(() => {});
    await p.type(rows[0].inp, '브라질', 330);
    await win(0, '브라질');
    p.cap('나라 이름을 <b>먼저</b> 입력한 사람이 1점!');
    await p.sleep(400);
    ask(2, 'ca', '북·중앙아메리카', 3);
    timer(5200);
    await p.sleep(2600);
    hint.innerHTML = '💡 힌트: <b>ㅋ ㄴ ㄷ</b>';
    p.cap('시간이 <b>절반</b> 지나면 초성 힌트가 나와요');
    await p.sleep(1000);
    await p.type(rows[1].inp, '캐나다', 300);
    await win(1, '캐나다');
    p.cap('쉬운 나라부터 어려운 나라까지 <b>섞여서</b> 나와요');
    await p.sleep(1800);
  },

  /* ---------- 넘버러쉬 ---------- */
  async order(p) {
    const got = [0, 0];
    const bar = p.add('pv-turn');
    const drawBar = () => {
      bar.innerHTML = [PV_A, PV_B].map((n, i) => `<span class="${i === 0 ? 'on' : ''}">${n} <b>${got[i] >= 9 ? '🏁' : `${got[i]}/9`}</b></span>`).join('');
    };
    drawBar();
    const next = p.add('pv-onext');
    const grid = p.add('pv-ogrid');
    const nums = [7, 2, 9, 4, 1, 6, 3, 8, 5];
    const cells = {};
    nums.forEach((n) => { cells[n] = p.add('pv-ocell', String(n), grid); });
    const setNext = (n) => { next.innerHTML = n > 9 ? '🏁 다 찾았어요!' : `찾을 숫자 <b>${n}</b>`; };
    const press = async (n) => {
      await p.tap(cells[n]);
      cells[n].classList.add('got');
      got[0] = n;
      if (Math.random() < 0.8 && got[1] < 8) got[1] += 1;
      drawBar(); setNext(n + 1);
    };
    setNext(1);
    p.cap('섞여 있는 숫자를 <b>1부터 순서대로</b> 눌러요');
    await p.sleep(700);
    for (const n of [1, 2, 3]) await press(n);
    p.cap('친구와 <b>같은 숫자판</b>으로 누가 빠른지 겨뤄요');
    await p.tap(cells[5]);
    cells[5].classList.add('bad');
    grid.classList.add('frozen');
    p.cap('틀린 숫자를 누르면 <b>잠깐 멈춰요</b> ⏸ 정확하게!');
    await p.sleep(1100);
    cells[5].classList.remove('bad');
    grid.classList.remove('frozen');
    for (const n of [4, 5, 6, 7, 8, 9]) await press(n);
    got[0] = 9; drawBar();
    bar.innerHTML = `<span class="on">${PV_A} <b>🟢 1승</b></span><span>${PV_B} <b>0승</b></span>`;
    p.cap('판마다 <b>먼저 다 찾으면 1승!</b> 3판이면 <b>2판</b>을 먼저 이겨요 🏆');
    await p.sleep(2400);
  },

  /* ---------- 버블텐 ---------- */
  async ten(p) {
    const got = [0, 0];
    const bar = p.add('pv-turn');
    const drawBar = () => { bar.innerHTML = [PV_A, PV_B].map((n, i) => `<span class="${i === 0 ? 'on' : ''}">${n} <b>${got[i]}</b>개</span>`).join(''); };
    drawBar();
    const pond = p.add('pv-pond', '<svg class="tn-line"><polyline points=""/></svg>');
    const svg = pond.querySelector('svg'), line = pond.querySelector('polyline');
    const spots = [[3, 14, 28, 'a'], [3, 38, 70, 'b'], [4, 62, 30, 'c'], [7, 86, 66, 'd'], [2, 86, 22, 'e'], [8, 14, 74, 'f'], [5, 62, 76, 'g']];
    const b = {};
    spots.forEach(([n, x, y, id], i) => {
      const el = p.add(`tn-bub c${n}`, `<span>${n}</span>`, pond);
      el.style.left = x + '%'; el.style.top = y + '%';
      el.style.setProperty('--bob', 2.4 + (i % 3) * 0.5 + 's'); el.style.setProperty('--dl', -i * 0.7 + 's');
      b[id] = { el, n };
    });
    const ctr = (el) => {
      const r = pond.getBoundingClientRect(), k = r.width / (pond.offsetWidth || r.width) || 1, q = el.getBoundingClientRect();
      return [(q.left - r.left + q.width / 2) / k, (q.top - r.top + q.height / 2) / k];
    };
    /** 손가락으로 물방울을 차례로 지나가며 잇기 */
    const chain = async (ids) => {
      const list = ids.map((id) => b[id]);
      const pts = [];
      for (let i = 0; i < list.length; i++) {
        await p.tap(list[i].el);
        list[i].el.classList.add('sel'); list[i].el.dataset.k = i + 1;
        pts.push(ctr(list[i].el));
        line.setAttribute('points', pts.map((q) => q.join(',')).join(' '));
        svg.classList.toggle('on', pts.length >= 2);
      }
      const s = list.reduce((a, x) => a + x.n, 0), ok = s === 10;
      svg.classList.toggle('bad', !ok);
      const mx = pts.reduce((a, q) => a + q[0], 0) / pts.length, my = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      const f = p.add(`tn-float ${ok ? 'good' : 'bad'}`, `${list.map((x) => x.n).join(' + ')} = ${s}`, pond);
      f.style.left = mx + 'px'; f.style.top = my + 'px';
      list.forEach((x) => { x.el.classList.remove('sel'); delete x.el.dataset.k; x.el.classList.add(ok ? 'pop' : 'bad'); });
      if (ok) { got[0] += list.length; drawBar(); }
      await p.sleep(650);
      if (ok) list.forEach((x) => x.el.remove()); else list.forEach((x) => x.el.classList.remove('bad'));
      svg.classList.remove('on');
      await p.sleep(350);
      f.remove();
    };
    p.cap('둥둥 떠 있는 물방울을 <b>끌어서 이어요</b>');
    await p.sleep(700);
    await chain(['a', 'd']);
    p.cap('합이 <b>10</b>이 되면 펑! 터져요 💦');
    got[1] = 2; drawBar();
    await p.sleep(400);
    await chain(['b', 'e', 'g']);
    p.cap('<b>3개, 4개</b>를 이어도 10이면 OK!');
    got[1] = 4; drawBar();
    await p.sleep(400);
    await chain(['c', 'f']);
    p.cap('10이 아니면 <b>잠깐 멈춰요</b>');
    await p.sleep(900);
    p.cap('물방울을 <b>먼저 다 터뜨리면</b> 승리! 🎉');
    await p.sleep(2000);
  },
  /* ---------- 낙서 탐정 ---------- */
  async draw(p) {
    p.add('pv-turn', `<span class="on">🖌 ${PV_A} 그리는 중</span><span>🙋 친구들이 맞혀요</span>`);
    const mask = p.add('pv-dmask', drawMaskHtml('○○○') + '<small>3글자</small>');
    const pad = p.add('pv-dpad', `<svg viewBox="0 0 200 140" fill="none" stroke="#222" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${[
      'M60,82 a40,38 0 1,0 80,0 a40,38 0 1,0 -80,0', 'M68,58 L74,28 L92,46', 'M108,46 L126,28 L132,58',
      'M86,76 l0,7', 'M114,76 l0,7', 'M95,92 l5,5 l5,-5 M100,97 l0,6',
      'M58,92 l26,-2 M58,101 l26,0', 'M142,92 l-26,-2 M142,101 l-26,0',
    ].map((d) => `<path d="${d}" pathLength="1"/>`).join('')}</svg>`);
    const feed = p.add('pv-dfeed');
    const say = (html, cls = '') => { const d = p.add('dw-f ' + cls, html, feed); while (feed.children.length > 3) feed.firstChild.remove(); return d; };
    p.cap('뽑힌 친구 한 명이 휴대폰으로 <b>그림</b>을 그려요 🖌');
    for (const path of pad.querySelectorAll('path')) {
      await p.sleep(330);
      path.classList.add('on');
    }
    p.cap('정답은 <b>글자 수</b>와 띄어쓰기만 보여요 ○○○');
    mask.classList.add('pulse');
    await p.sleep(1300);
    say(`<b>${PV_B}</b> 강아지`);
    p.cap('맞히는 친구들은 정답을 써서 <b>외쳐요</b>');
    await p.sleep(1200);
    say('🔥 <b>🦊 민수</b> 아깝다!', 'near');
    await p.sleep(1000);
    say('✅ <b>🐼 지우</b> 정답! <small>+125</small>', 'ok');
    mask.innerHTML = drawMaskHtml('고양이') + '<small>정답!</small>';
    p.cap('<b>빨리</b> 맞힐수록 점수가 커요! 🥇🥈🥉 보너스');
    await p.sleep(1800);
    p.cap('그린 친구도 <b>많이 맞힐수록</b> 점수를 받아요 🎉');
    await p.sleep(2000);
  },
  /* ---------- 브레인벨 ---------- */
  async bell(p) {
    const round = { ms: 'sum10' };
    p.add('bl-mission pv-blm', bellMissionHtml(round));
    const stage = p.add('pv-blg');
    const bell = p.add('pv-bbtn', '🔔 땡!');
    const res = p.add('pv-bres');
    const N = (v, c) => ({ t: 'n', v, c });
    const screens = [
      [N(4, 'b'), N(7, 'r'), N(1, 'g'), N(5, 'y'), N(6, 'b'), N(2, 'r'), N(9, 'g'), N(3, 'y')],
      [N(8, 'g'), N(1, 'r'), N(5, 'b'), N(4, 'r'), N(3, 'y'), N(6, 'g'), N(2, 'b'), N(9, 'r')],
      [N(3, 'r'), N(4, 'b'), N(2, 'g'), N(5, 'r'), N(6, 'g'), N(2, 'r'), N(3, 'b'), N(7, 'y')],
    ];
    p.cap('모두에게 <b>똑같은 카드</b>가 나오고, 몇 초마다 바뀌어요');
    for (let k = 0; k < 2; k++) {
      stage.innerHTML = bellCardsHtml({ cards: screens[k] });
      await p.sleep(1700);
      if (k === 0) p.cap('미션: <b>같은 색 숫자의 합이 10</b>이 되는 순간을 찾아요 👀');
    }
    stage.innerHTML = bellCardsHtml({ cards: screens[2] });
    await p.sleep(900);
    bell.classList.add('ring');
    p.cap('찾았다! 🔴 3 + 5 + 2 = 10 → 🔔 <b>땡!</b>');
    await p.sleep(900);
    stage.innerHTML = bellCardsHtml({ cards: screens[2] }, [0, 3, 5]);
    res.innerHTML = `<span>🥇 ${PV_A} <b>+5</b></span><span>🥈 ${PV_B} <b>+4</b></span><span>🥉 🐼 지우 <b>+3</b></span><span class="bad">❌ 🦊 민수 <b>쉬어요</b></span>`;
    p.cap('빨리 누른 순서로 <b>5·4·3·2·1점</b>, 잘못 누르면 <b>그 라운드는 쉬어요</b>!');
    await p.sleep(2400);
    bell.classList.remove('ring');
    p.cap('🌟 미션 체인지: 라운드마다 <b>미션이 바뀌어요</b> (과일·주사위·동전·시계·글자색·함정 💣…)');
    await p.sleep(2400);
  },
};
