/* ===========================================================
   효과음 — 소리 파일 없이 브라우저에서 바로 만들어요 (Web Audio)
   SFX.play('이름'), 상단 🔊 버튼으로 켜고 끄기 (기기마다 기억)
   =========================================================== */
const SFX = (() => {
  const KEY = 'byeol.sound';
  let ctx = null, master = null;
  let on = localStorage.getItem(KEY) !== 'off';
  const last = {};

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // 브라우저는 사용자가 한 번 누른 뒤에야 소리를 허락해요
  const unlock = () => { if (on) ac(); };
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));

  /** 짧은 음 하나: f 주파수, d 길이(초), 파형, 크기, 시작 지연, 끝 주파수 */
  function tone(f, d, type = 'sine', vol = 0.3, at = 0, f2 = null) {
    const c = ac();
    if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + d + 0.02);
  }
  /** 잡음 (탁, 쉭) */
  function noise(d, vol = 0.25, at = 0, freq = 1800, q = 1) {
    const c = ac();
    if (!c) return;
    const t = c.currentTime + at;
    const len = Math.max(1, Math.floor(c.sampleRate * d));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; fl.type = 'bandpass'; fl.frequency.value = freq; fl.Q.value = q;
    g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(master);
    s.start(t);
  }
  const notes = (list, type = 'triangle', vol = 0.22, gap = 0.09, len = 0.16) =>
    list.forEach((f, i) => tone(f, len, type, vol, i * gap));

  const SOUNDS = {
    click: () => tone(880, 0.05, 'sine', 0.12),
    join: () => notes([660, 990], 'sine', 0.2, 0.08, 0.14),
    stone: () => { noise(0.06, 0.5, 0, 2400, 2); tone(320, 0.07, 'sine', 0.18); },
    tick: () => tone(740, 0.08, 'square', 0.07),
    go: () => notes([523, 784, 1047], 'square', 0.08, 0.07, 0.14),
    pop: () => tone(520, 0.1, 'sine', 0.28, 0, 1100),
    wrong: () => tone(180, 0.16, 'square', 0.08, 0, 140),
    lose1: () => { noise(0.14, 0.4, 0, 300, 0.7); tone(150, 0.2, 'sine', 0.25, 0, 70); },
    zap: () => tone(1400, 0.22, 'sawtooth', 0.07, 0, 300),
    incoming: () => notes([300, 260], 'sawtooth', 0.06, 0.08, 0.12),
    flip: () => noise(0.05, 0.35, 0, 3200, 1.5),
    match: () => notes([784, 1175], 'triangle', 0.22, 0.07, 0.18),
    nomatch: () => notes([392, 330], 'triangle', 0.14, 0.09, 0.14),
    question: () => tone(660, 0.09, 'sine', 0.14),
    hint: () => notes([1047, 1319], 'sine', 0.12, 0.06, 0.2),
    correct: () => notes([659, 880, 1319], 'triangle', 0.22, 0.07, 0.18),
    oppScore: () => notes([440, 370], 'triangle', 0.14, 0.08, 0.16),
    timeout: () => tone(300, 0.25, 'triangle', 0.12, 0, 220),
    found: () => notes([880, 1319], 'sine', 0.22, 0.06, 0.2),
    oppFound: () => tone(500, 0.1, 'triangle', 0.1),
    win: () => { notes([523, 659, 784, 1047], 'triangle', 0.22, 0.1, 0.22); tone(1047, 0.5, 'sine', 0.12, 0.4); },
    lose: () => notes([392, 349, 311, 262], 'triangle', 0.16, 0.14, 0.22),
    draw: () => notes([523, 523], 'triangle', 0.16, 0.14, 0.18),
    fanfare: () => {
      notes([523, 523, 523, 659], 'square', 0.07, 0.12, 0.12);
      [784, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.2, 0.5 + i * 0.16));
    },
    // 물방울: 뽁! (짧게 위로 미끄러지는 음 + 작은 물방울 하나 더)
    bubble: () => {
      tone(240, 0.07, 'sine', 0.4, 0, 1300); noise(0.03, 0.22, 0, 5000, 1.4);
      tone(520, 0.05, 'sine', 0.2, 0.07, 1900); tone(820, 0.04, 'sine', 0.1, 0.13, 2400);
    },
    link1: () => tone(523, 0.06, 'sine', 0.16), link2: () => tone(659, 0.06, 'sine', 0.16), link3: () => tone(784, 0.06, 'sine', 0.16),
    link4: () => tone(988, 0.06, 'sine', 0.16), link5: () => tone(1175, 0.06, 'sine', 0.16),
    bubbleUp: () => tone(420, 0.09, 'sine', 0.07, 0, 760),
    blub: () => { tone(200, 0.13, 'sine', 0.3, 0, 120); tone(160, 0.16, 'sine', 0.22, 0.11, 95); },
    // 🔔 브레인벨 종소리: 맑은 소리 두 겹 + 긴 여운
    vs: () => { noise(0.25, 0.4, 0, 900, 0.8); notes([196, 262, 392], 'sawtooth', 0.09, 0.06, 0.12); tone(784, 0.35, 'square', 0.06, 0.3); },
    coin: () => notes([988, 1319], 'square', 0.07, 0.05, 0.12),
    levelup: () => notes([523, 659, 784, 1047, 1319], 'square', 0.09, 0.06, 0.14),
    bell: () => { tone(1568, 0.9, 'sine', 0.22); tone(2093, 0.6, 'sine', 0.1, 0.005); tone(3136, 0.25, 'sine', 0.05, 0.01); },
    roundStart: () => { tone(392, 0.25, 'triangle', 0.2); tone(784, 0.4, 'triangle', 0.18, 0.18); },
  };

  return {
    play(name) {
      if (!on || !SOUNDS[name] || document.hidden) return;
      const now = performance.now();
      if (now - (last[name] || 0) < 45) return; // 같은 소리가 겹쳐 울리지 않게
      last[name] = now;
      try { SOUNDS[name](); } catch (e) { /* 소리는 실패해도 괜찮아요 */ }
    },
    /** 넘버러쉬 누르기: 누를수록 음이 한 칸씩 올라가요 (도레미솔라 → 한 옥타브 위 …) */
    step(i) {
      if (!on || document.hidden) return;
      const scale = [0, 2, 4, 7, 9];
      const st = scale[i % 5] + 12 * Math.min(2, Math.floor(i / 5));
      const f = 392 * Math.pow(2, st / 12);
      try { tone(f, 0.11, 'triangle', 0.2); tone(f * 2, 0.06, 'sine', 0.06, 0.01); } catch (e) { /* 무시 */ }
    },
    get on() { return on; },
    toggle() {
      on = !on;
      localStorage.setItem(KEY, on ? 'on' : 'off');
      if (on) { ac(); SOUNDS.click(); }
      return on;
    },
    /** 켜고 끄는 버튼 붙이기 */
    button(el) {
      if (!el) return;
      const draw = () => {
        el.innerHTML = on ? SFX_ICON.on : SFX_ICON.off;
        el.title = on ? '효과음 끄기' : '효과음 켜기';
        el.setAttribute('aria-label', el.title);
        el.classList.toggle('off', !on);
      };
      el.onclick = () => { SFX.toggle(); draw(); };
      draw();
    },
  };
})();
const SFX_ICON = {
  on: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6M22 9l-6 6"/></svg>',
};
/** 게임 안에서 부르는 짧은 이름 — 선생님 화면(관전용)에서는 게임 속 작은 소리는 안 내요 */
function sfx(name, hostToo = false) {
  if (!hostToo && document.body.classList.contains('host')) return;
  SFX.play(name);
}
