/* ===========================================================
   명화 틀린그림찾기 🖼️
   - 두 선수에게 같은 명화 + 같은 위치의 '달라진 곳'(seed)이 나와요
   - 오른쪽(또는 아래) 그림에서 달라진 곳을 눌러 찾기. 아무 데나 누르면 1초 쉬기
   - 먼저 다 찾으면 승리! 시간이 끝나면 더 많이 찾은 사람 승리 (같으면 먼저 찾은 사람)
   기록: spot/{경기}/{uid} = { n: 찾은 개수, f: '0,3', x: 헛손질, t: 마지막으로 찾은 서버 시각 }

   ▶ 그림 바꾸기/추가: 아래 SPOT_ARTS 목록에 줄을 추가하세요.
     직접 받은 그림은 images 폴더에 올리고  { title: '씨름', artist: '김홍도', src: 'images/ssireum.jpg' }  처럼 쓰면 돼요.
   =========================================================== */
const WM = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';
const SPOT_ARTS = [
  { title: '별이 빛나는 밤', artist: '빈센트 반 고흐', src: WM + 'e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg/960px-Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg' },
  { title: '가나가와 해변의 높은 파도', artist: '가쓰시카 호쿠사이', src: WM + 'a/a5/Tsunami_by_hokusai_19th_century.jpg/960px-Tsunami_by_hokusai_19th_century.jpg' },
  { title: '모나리자', artist: '레오나르도 다빈치', src: WM + 'e/ec/Mona_Lisa,_by_Leonardo_da_Vinci,_from_C2RMF_retouched.jpg/960px-Mona_Lisa,_by_Leonardo_da_Vinci,_from_C2RMF_retouched.jpg' },
  { title: '진주 귀걸이를 한 소녀', artist: '요하네스 페르메이르', src: WM + '0/0f/1665_Girl_with_a_Pearl_Earring.jpg/960px-1665_Girl_with_a_Pearl_Earring.jpg' },
  { title: '그랑드자트섬의 일요일 오후', artist: '조르주 쇠라', src: WM + '7/7d/A_Sunday_on_La_Grande_Jatte,_Georges_Seurat,_1884.jpg/960px-A_Sunday_on_La_Grande_Jatte,_Georges_Seurat,_1884.jpg' },
  { title: '눈 속의 사냥꾼', artist: '피터르 브뤼헐', src: WM + 'd/d8/Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_(Winter)_-_Google_Art_Project.jpg/960px-Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_(Winter)_-_Google_Art_Project.jpg' },
  { title: '아를의 침실', artist: '빈센트 반 고흐', src: WM + '7/76/Vincent_van_Gogh_-_De_slaapkamer_-_Google_Art_Project.jpg/960px-Vincent_van_Gogh_-_De_slaapkamer_-_Google_Art_Project.jpg' },
  { title: '인상, 해돋이', artist: '클로드 모네', src: WM + '5/54/Claude_Monet,_Impression,_soleil_levant.jpg/960px-Claude_Monet,_Impression,_soleil_levant.jpg' },
  { title: '우유 따르는 여인', artist: '요하네스 페르메이르', src: WM + '2/20/Johannes_Vermeer_-_Het_melkmeisje_-_Google_Art_Project.jpg/960px-Johannes_Vermeer_-_Het_melkmeisje_-_Google_Art_Project.jpg' },
  { title: '해바라기', artist: '빈센트 반 고흐', src: WM + '4/46/Vincent_Willem_van_Gogh_127.jpg/960px-Vincent_Willem_van_Gogh_127.jpg' },
  { title: '양산을 든 여인', artist: '클로드 모네', src: WM + '1/1b/Claude_Monet_-_Woman_with_a_Parasol_-_Madame_Monet_and_Her_Son_-_Google_Art_Project.jpg/960px-Claude_Monet_-_Woman_with_a_Parasol_-_Madame_Monet_and_Her_Son_-_Google_Art_Project.jpg' },
  { title: '바벨탑', artist: '피터르 브뤼헐', src: WM + 'f/fc/Pieter_Bruegel_the_Elder_-_The_Tower_of_Babel_(Vienna)_-_Google_Art_Project_-_edited.jpg/960px-Pieter_Bruegel_the_Elder_-_The_Tower_of_Babel_(Vienna)_-_Google_Art_Project_-_edited.jpg' },
  { title: '물랭 드 라 갈레트의 무도회', artist: '피에르오귀스트 르누아르', src: WM + '2/21/Pierre-Auguste_Renoir,_Le_Moulin_de_la_Galette.jpg/960px-Pierre-Auguste_Renoir,_Le_Moulin_de_la_Galette.jpg' },
];
const SPOT_STICKERS = [...'🐱🐶🐰🐤🦋🐞🍎🍓🍩⭐🎈🌼🍄🐟🎀👑🐸🌙'.match(/\p{Extended_Pictographic}/gu)];
const SPOT_LOCK_MS = 1000;       // 헛손질하면 잠깐 못 누름

/* ---------- 그림 불러오기 (한 번 불러온 그림은 기억) ---------- */
const spotImgCache = {};
function loadSpotArt(i) {
  if (!SPOT_ARTS[i]) return Promise.reject(new Error('no art'));
  if (!spotImgCache[i]) {
    spotImgCache[i] = new Promise((res, rej) => {
      const img = new Image();
      const to = setTimeout(() => rej(new Error('timeout')), 15000);
      img.onload = () => { clearTimeout(to); img.naturalWidth ? res(img) : rej(new Error('empty')); };
      img.onerror = () => { clearTimeout(to); rej(new Error('load')); };
      img.src = SPOT_ARTS[i].src;
    });
    spotImgCache[i].catch(() => { setTimeout(() => { delete spotImgCache[i]; }, 30000); });
  }
  return spotImgCache[i];
}
/** 불러올 수 있는 그림 번호 목록 (선생님 화면에서 경기 만들 때 사용) */
const spotOk = new Set();
function probeSpotArts(onEach) {
  return Promise.all(SPOT_ARTS.map((a, i) => loadSpotArt(i)
    .then(() => { spotOk.add(i); if (onEach) onEach(i, true); })
    .catch(() => { spotOk.delete(i); if (onEach) onEach(i, false); })));
}

/** 그림을 못 불러올 때 쓰는 그림 (seed로 그려서 두 사람이 같아요) */
function drawFallbackScene(ctx, W, H, seed) {
  const rnd = mulberry32(seed ^ 0x5bd1e995);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec8ff'); sky.addColorStop(1, '#e6f6ff');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(W * (0.1 + rnd() * 0.2), H * 0.16, H * 0.08, 0, Math.PI * 2); ctx.fill();
  const hills = ['#8fd18a', '#6fbf73', '#56a85c'];
  hills.forEach((c, k) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 8) ctx.lineTo(x, H * (0.45 + k * 0.12) + Math.sin(x / W * 6 + rnd() * 3) * H * 0.05);
    ctx.lineTo(W, H); ctx.fill();
  });
  const things = [...'🏠🌳🌲🌷🐄🐑🐓🌻🚜🏡🌳🐕🦆🌲⛲🚲🍄🐿'.match(/\p{Extended_Pictographic}/gu)];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = 0; k < 26; k++) {
    const y = H * (0.45 + rnd() * 0.5);
    ctx.font = `${Math.round(H * (0.05 + (y / H - 0.4) * 0.14))}px serif`;
    ctx.fillText(things[Math.floor(rnd() * things.length)], W * (0.05 + rnd() * 0.9), y);
  }
  ctx.font = `${Math.round(H * 0.07)}px serif`;
  for (let k = 0; k < 4; k++) ctx.fillText('☁️', W * (0.3 + rnd() * 0.65), H * (0.06 + rnd() * 0.2));
}

/** 달라진 곳 만들기: [{ x, y, r, type, ... }] (픽셀 좌표) */
function spotDiffs(seed, count, W, H) {
  const rnd = mulberry32(seed);
  const R = Math.max(16, Math.round(Math.min(W, H) * 0.065));
  const types = ['sticker', 'color', 'clone', 'flip', 'sticker', 'color', 'bright', 'clone'];
  const out = [];
  for (let tries = 0; out.length < count && tries < 3000; tries++) {
    const x = R * 1.3 + rnd() * (W - R * 2.6), y = R * 1.3 + rnd() * (H - R * 2.6);
    if (out.some((d) => Math.hypot(d.x - x, d.y - y) < R * 2.8)) continue;
    const ang = rnd() * Math.PI * 2;
    out.push({
      x, y, r: R, type: types[Math.floor(rnd() * types.length)],
      hue: Math.floor(rnd() * 360), sticker: SPOT_STICKERS[Math.floor(rnd() * SPOT_STICKERS.length)],
      dx: Math.cos(ang) * R * 2.3, dy: Math.sin(ang) * R * 2.3,
    });
  }
  return out;
}

/** 원본(src 캔버스)에서 달라진 곳을 그려 넣기 */
function applyDiff(ctx, src, d) {
  const R = d.r, S = Math.ceil(R * 2);
  if (d.type === 'sticker') {
    ctx.save();
    ctx.font = `${Math.round(R * 1.35)}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = R * 0.15;
    ctx.fillText(d.sticker, d.x, d.y);
    ctx.restore();
    return;
  }
  const t = document.createElement('canvas');
  t.width = S; t.height = S;
  const c = t.getContext('2d');
  const ox = d.x - R, oy = d.y - R;
  if (d.type === 'flip') {           // 위아래 뒤집기
    c.translate(0, S); c.scale(1, -1);
    c.drawImage(src, -ox, -oy);
  } else if (d.type === 'clone') {   // 옆 부분 그림 옮겨 오기
    let sx = d.x + d.dx, sy = d.y + d.dy;
    sx = Math.min(src.width - R, Math.max(R, sx)); sy = Math.min(src.height - R, Math.max(R, sy));
    c.drawImage(src, -(sx - R), -(sy - R));
  } else {
    c.drawImage(src, -ox, -oy);
    if (d.type === 'color') {
      c.globalCompositeOperation = 'color';
      c.fillStyle = `hsl(${d.hue}, 90%, 50%)`;
      c.fillRect(0, 0, S, S);
    } else {                          // bright
      c.globalCompositeOperation = 'screen';
      c.fillStyle = 'rgba(255, 250, 200, 0.7)';
      c.fillRect(0, 0, S, S);
    }
  }
  // 가장자리를 부드럽게
  c.globalCompositeOperation = 'destination-in';
  const g = c.createRadialGradient(R, R, R * 0.55, R, R, R);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  ctx.drawImage(t, ox, oy);
}

function parseFound(f) {
  if (Array.isArray(f)) return f.map(Number).filter(Number.isInteger);
  return String(f || '').split(',').filter((x) => x !== '').map(Number).filter(Number.isInteger);
}

function buildSpotView(id, m, data, players, presence, settings) {
  const v = baseView(id, m, players, presence);
  const st = (uid) => {
    const s = (data || {})[uid] || {};
    return { n: Number(s.n) || 0, f: parseFound(s.f), x: Number(s.x) || 0, t: Number(s.t) || 0 };
  };
  const a = st(m.black), b = st(m.white);
  const count = m.count || settings.spotCount;
  const art = Number.isInteger(m.art) && SPOT_ARTS[m.art] ? m.art : -1;
  return {
    ...v, a, b, sa: a.n, sb: b.n, count, art,
    artInfo: art >= 0 ? SPOT_ARTS[art] : null,
    endAt: v.startAt + (m.limit || settings.spotTime) * 1000,
    pendingDone: v.status === 'playing' && (a.n >= count || b.n >= count),
  };
}

function spotPanelsHtml(v, meId) {
  return duelPanelsHtml(v, meId, {
    sa: v.sa, sb: v.sb, unit: ` / ${v.count}`,
    subA: v.a.x ? `헛손질 ${v.a.x}` : '', subB: v.b.x ? `헛손질 ${v.b.x}` : '',
  });
}

/**
 * 틀린그림찾기 화면.
 * opts: { mode: 'play'|'watch', onReport(state) }
 * update(v, meId): 경기 데이터가 바뀔 때마다
 */
class SpotGame {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts; this.key = ''; this.mine = null; this.lockUntil = 0;
    el.innerHTML = `<div class="sp-title"></div>
      <div class="sp-pair">
        <div class="sp-pic"><div class="sp-tag">원래 그림</div><canvas></canvas><div class="sp-marks"></div></div>
        <div class="sp-pic"><div class="sp-tag">달라진 그림</div><canvas></canvas><div class="sp-marks"></div></div>
      </div>
      <div class="sp-countdown"></div>
      <div class="sp-legend"></div>`;
    this.pics = [...el.querySelectorAll('.sp-pic')];
    this.canvases = this.pics.map((p) => p.querySelector('canvas'));
    this.marks = this.pics.map((p) => p.querySelector('.sp-marks'));
    this.cd = el.querySelector('.sp-countdown');
    this.pics.forEach((p) => p.addEventListener('pointerdown', (e) => this.tap(e, p)));
    this.timer = setInterval(() => this.paintCountdown(), 250);
  }
  destroy() { this.destroyed = true; clearInterval(this.timer); this.el.innerHTML = ''; }

  async prepare(v) {
    const key = `${v.id}|${v.seed}|${v.art}|${v.count}`;
    if (key === this.key) return;
    this.key = key;
    this.ready = false;
    let img = null;
    if (v.art >= 0) { try { img = await loadSpotArt(v.art); } catch (e) { img = null; } }
    if (this.destroyed || this.key !== key) return;
    let W = 960, H = 640;
    if (img) {
      const sc = Math.min(1, 960 / img.naturalWidth, 960 / img.naturalHeight);
      W = Math.round(img.naturalWidth * sc); H = Math.round(img.naturalHeight * sc);
    }
    const [A, B] = this.canvases;
    for (const c of this.canvases) { c.width = W; c.height = H; }
    const a = A.getContext('2d');
    if (img) a.drawImage(img, 0, 0, W, H); else drawFallbackScene(a, W, H, v.seed);
    const b = B.getContext('2d');
    b.drawImage(A, 0, 0);
    this.diffs = spotDiffs(v.seed, v.count, W, H);
    for (const d of this.diffs) applyDiff(b, A, d);
    this.W = W; this.H = H;
    this.el.querySelector('.sp-pair').classList.toggle('wide', W / H > 1.15);
    const info = v.artInfo;
    this.el.querySelector('.sp-title').innerHTML = img && info
      ? `🖼️ <b>${esc(info.title)}</b> <small>· ${esc(info.artist)}</small>`
      : `🖼️ <b>마을 그림</b> <small>${v.art >= 0 ? '· 명화를 불러오지 못해서 대신 그린 그림이에요' : ''}</small>`;
    this.ready = true;
    this.paint();
  }

  update(v, meId) {
    if (this.destroyed) return;
    this.v = v; this.meId = meId;
    const mineSt = meId === v.black.id ? v.a : meId === v.white.id ? v.b : null;
    if (this.o.mode === 'play' && mineSt) {
      // 처음이거나 서버 쪽이 더 앞서 있으면(다시 접속) 서버 기록으로
      // (저장이 거절돼 서버 쪽이 더 적으면 3초 뒤 서버 기록으로 맞춤)
      const behind = mineSt.n < (this.mine ? this.mine.f.length : 0) && Date.now() - (this.lastReport || 0) > 3000;
      if (!this.mine || this.mine.id !== v.id || mineSt.n > this.mine.f.length || behind) {
        this.mine = { id: v.id, f: [...mineSt.f], x: mineSt.x };
      }
      const oppN = (meId === v.black.id ? v.b : v.a).n || 0;
      if (this.oppN != null && oppN > this.oppN && v.status === 'playing') sfx('oppFound');
      this.oppN = oppN;
    }
    this.prepare(v);
    this.paint();
  }

  canTap() {
    const v = this.v;
    if (!v || !this.ready || this.o.mode !== 'play' || !this.mine || v.status !== 'playing') return false;
    const now = serverNow();
    return now >= v.startAt && now < v.endAt && this.mine.f.length < this.diffs.length && Date.now() >= this.lockUntil;
  }

  tap(e, pic) {
    if (!this.canTap()) return;
    e.preventDefault();
    const c = pic.querySelector('canvas');
    const rc = c.getBoundingClientRect();
    const x = (e.clientX - rc.left) / rc.width * this.W, y = (e.clientY - rc.top) / rc.height * this.H;
    const hit = this.diffs.findIndex((d, i) => !this.mine.f.includes(i) && Math.hypot(d.x - x, d.y - y) <= d.r * 1.35);
    if (hit >= 0) {
      this.mine.f.push(hit);
      this.pop(hit);
      sfx('found');
      this.report(true);
    } else {
      this.mine.x += 1;
      this.lockUntil = Date.now() + SPOT_LOCK_MS;
      sfx('wrong');
      this.missMark(pic, (e.clientX - rc.left) / rc.width, (e.clientY - rc.top) / rc.height);
      this.report(false);
    }
    this.paint();
  }

  report(found) {
    if (found) this.lastReport = Date.now();
    if (this.o.onReport) this.o.onReport({ n: this.mine.f.length, f: this.mine.f.join(','), x: this.mine.x }, found);
  }

  pop(i) {
    const d = this.diffs[i];
    this.marks.forEach((mk) => {
      const p = document.createElement('div');
      p.className = 'sp-pop';
      p.textContent = '⭕';
      p.style.left = (d.x / this.W * 100) + '%'; p.style.top = (d.y / this.H * 100) + '%';
      mk.appendChild(p);
      setTimeout(() => p.remove(), 700);
    });
  }

  missMark(pic, fx, fy) {
    const mk = pic.querySelector('.sp-marks');
    const p = document.createElement('div');
    p.className = 'sp-miss';
    p.textContent = '✖';
    p.style.left = (fx * 100) + '%'; p.style.top = (fy * 100) + '%';
    mk.appendChild(p);
    setTimeout(() => p.remove(), SPOT_LOCK_MS);
    pic.closest('.sp-pair').classList.add('locked');
    setTimeout(() => { if (!this.destroyed) pic.closest('.sp-pair').classList.remove('locked'); }, SPOT_LOCK_MS);
  }

  paint() {
    const v = this.v;
    if (!v || !this.ready) return;
    // 찾은 곳 동그라미: 하는 사람은 내 것만, 관전은 두 선수 모두 (색으로 구분)
    let rings = [];
    if (this.o.mode === 'play' && this.mine) rings = this.mine.f.map((i) => ({ i, cls: 'me' }));
    else rings = [...v.a.f.map((i) => ({ i, cls: 'pa' })), ...v.b.f.map((i) => ({ i, cls: 'pb', off: v.a.f.includes(i) }))];
    // 경기가 끝나면 못 찾은 곳도 보여 주기
    if (v.status === 'done') {
      const got = new Set(rings.map((r) => r.i));
      this.diffs.forEach((d, i) => { if (!got.has(i)) rings.push({ i, cls: 'left' }); });
    }
    const html = rings.filter((r) => this.diffs[r.i]).map((r) => {
      const d = this.diffs[r.i];
      const s = (d.r * 2.3) / this.W * 100;
      return `<div class="sp-ring ${r.cls} ${r.off ? 'off' : ''}" style="left:${d.x / this.W * 100}%;top:${d.y / this.H * 100}%;width:${s}%"></div>`;
    }).join('');
    this.marks.forEach((mk) => {
      mk.querySelectorAll('.sp-ring').forEach((x) => x.remove());
      mk.insertAdjacentHTML('beforeend', html);
    });
    this.el.querySelector('.sp-pair').classList.toggle('can', this.canTap());
    const lg = this.el.querySelector('.sp-legend');
    lg.innerHTML = this.o.mode === 'watch'
      ? `<span class="dot pa"></span>${esc(v.black.name)} <span class="dot pb"></span>${esc(v.white.name)}${v.status === 'done' ? ' <span class="dot left"></span>아무도 못 찾은 곳' : ''}`
      : (v.status === 'done' ? '<span class="dot left"></span>못 찾은 곳' : '두 그림을 비교해서 <b>달라진 곳</b>을 눌러요! (아무 데나 누르면 1초 쉬어요)');
    this.paintCountdown();
  }

  paintCountdown() {
    const v = this.v;
    if (!v) return;
    const wait = v.startAt - serverNow();
    if (v.status === 'playing' && wait > 0) { this.cd.textContent = Math.ceil(wait / 1000); this.cd.className = 'sp-countdown show'; }
    else if (v.status === 'playing' && this.mine && this.diffs && this.mine.f.length >= this.diffs.length) { this.cd.textContent = '다 찾았어요! 🎉'; this.cd.className = 'sp-countdown show end'; }
    else if (v.status === 'playing' && serverNow() >= v.endAt) { this.cd.textContent = '시간 끝! ⏰'; this.cd.className = 'sp-countdown show end'; }
    else this.cd.className = 'sp-countdown';
    const pair = this.el.querySelector('.sp-pair');
    if (pair) pair.classList.toggle('can', this.canTap());
    // 카운트다운 동안은 그림을 가려 미리 찾지 못하게
    if (pair) pair.classList.toggle('veil', v.status === 'playing' && wait > 0);
  }
}
