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
    this.cursor.style.left = (t.left - s.left + t.width / 2) + 'px';
    this.cursor.style.top = (t.top - s.top + t.height / 2) + 'px';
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

  /* ---------- 명화 틀린그림찾기 ---------- */
  async spot(p) {
    const base = [
      ['☀️', 14, 16], ['☁️', 58, 14], ['🐦', 38, 30], ['🏠', 22, 62],
      ['🌳', 74, 56], ['🌷', 46, 82], ['🐶', 82, 84],
    ];
    const diffs = { 2: null, 4: '🌲', 5: '🌻' }; // 🐦 사라짐, 🌳→🌲, 🌷→🌻
    const head = p.add('pv-spothead', '찾은 곳 <b>0</b> / 3');
    const pics = p.add('pv-pics');
    const mk = (right) => {
      const fr = p.add('pv-pic', '', pics);
      base.forEach(([e, x, y], i) => {
        const em = right && i in diffs ? diffs[i] : e;
        const s = p.add('pv-em', em || '', fr);
        s.style.left = x + '%'; s.style.top = y + '%';
        if (right && i in diffs) s.dataset.diff = i;
      });
      return fr;
    };
    const L = mk(false), R = mk(true);
    let found = 0;
    const ring = (i) => {
      const [, x, y] = base[i];
      for (const fr of [L, R]) {
        const g = p.add('pv-ring', '', fr);
        g.style.left = x + '%'; g.style.top = y + '%';
      }
      found++;
      head.innerHTML = `찾은 곳 <b>${found}</b> / 3`;
    };
    p.cap('똑같아 보이는 두 그림… <b>달라진 곳</b>을 찾아요');
    await p.sleep(1600);
    await p.tap(R.querySelector('[data-diff="5"]'));
    ring(5);
    p.cap('찾으면 동그라미! (실제 게임은 <b>명화</b>로 해요 🖼️)');
    await p.sleep(1300);
    await p.tap(R.querySelector('[data-diff="2"]'));
    ring(2);
    await p.sleep(700);
    const wrong = R.querySelectorAll('.pv-em')[3];
    await p.tap(wrong);
    const x = p.add('pv-x', '❌', R);
    x.style.left = wrong.style.left; x.style.top = wrong.style.top;
    R.classList.add('shake');
    p.cap('아무 데나 누르면 <b>1초 동안</b> 못 눌러요');
    await p.sleep(1300);
    R.classList.remove('shake');
    x.remove();
    await p.tap(R.querySelector('[data-diff="4"]'));
    ring(4);
    head.innerHTML = '🏆 다 찾았어요!';
    p.cap('달라진 곳을 <b>먼저 다 찾으면</b> 승리! 🎉');
    await p.sleep(2600);
  },
};
