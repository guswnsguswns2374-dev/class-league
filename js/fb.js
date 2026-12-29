/* Firebase 연결 (공용) */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, signInAnonymously, setPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, onValue, onDisconnect, serverTimestamp, runTransaction, increment,
  goOnline, goOffline,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import * as CFG from './firebase-config.js';

export const params = new URLSearchParams(location.search);
export const EMU = params.has('emu');                  // 개발용: 로컬 에뮬레이터 (?emu=3 이면 서버 3개)
export const TEST = params.has('test') || EMU;         // ?test : 탭마다 다른 학생으로 테스트

function okConfig(c) {
  return !!c && typeof c.apiKey === 'string' && c.apiKey.length > 10 && !c.apiKey.includes('여기에')
    && typeof c.databaseURL === 'string' && c.databaseURL.startsWith('https://');
}
export function isConfigured() { return EMU || okConfig(CFG.firebaseConfig); }

/* ===========================================================
   서버(Firebase 프로젝트) 여러 개
   - 서버 1 = firebaseConfig (기본, 명예의 전당이 있는 곳)
   - 서버 2·3 = firebaseConfig2·firebaseConfig3 (있을 때만)
   - 참가 코드 첫 자리로 서버가 정해져요: 1~3 → 서버 1, 4~6 → 서버 2, 7~9 → 서버 3
     (그 서버가 없으면 서버 1)  → 학생은 코드만 쓰면 알아서 맞는 서버로 들어가요
   =========================================================== */
const EMU_N = EMU ? Math.min(3, Math.max(1, Number(params.get('emu')) || 1)) : 0;
const CONFIGS = EMU
  ? [0, 1, 2].map((i) => (i < EMU_N ? { apiKey: 'demo-key', projectId: 'demo-league', databaseURL: `http://127.0.0.1:9000/?ns=${i ? `demo-league-${i + 1}` : 'demo-league-default-rtdb'}` } : null))
  : [CFG.firebaseConfig, CFG.firebaseConfig2, CFG.firebaseConfig3].map((c) => (okConfig(c) ? c : null));
export const SERVERS = CONFIGS.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);   // 쓸 수 있는 서버 번호 (0부터)
export const serverName = (i) => `서버 ${i + 1}`;

/** 참가 코드 → 서버 번호 */
export function serverOfCode(code) {
  const d = Number(String(code || '')[0]) || 1;
  const i = d <= 3 ? 0 : d <= 6 ? 1 : 2;
  return CONFIGS[i] ? i : 0;
}
/** 이 서버에서 쓸 새 참가 코드 */
export function randomCodeFor(i) {
  const lo = (i * 3 + 1) * 1000;
  return String(lo + Math.floor(Math.random() * 3000));
}

let sessionOnly = false;
/** 익명 로그인을 탭마다 따로 할지 (학생 테스트용) */
export function setSessionOnly(v) { sessionOnly = !!v; }

const S = [];      // 서버별 { app, auth, db, uid, signing, online }
function srv(i) {
  if (S[i]) return S[i];
  const app = initializeApp(CONFIGS[i], i === 0 ? undefined : `server${i + 1}`);
  const o = { app, auth: getAuth(app), db: getDatabase(app), uid: null, signing: null, tracking: false, online: true };
  if (EMU) {
    connectAuthEmulator(o.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectDatabaseEmulator(o.db, '127.0.0.1', 9000);
  }
  S[i] = o;
  // 연결 상태 지켜보기 (끊김 표시·바로 다시 연결하기용)
  o.connected = false;
  onValue(ref(o.db, '.info/connected'), (snap) => {
    o.connected = snap.val() === true;
    if (i === cur) emitConn();
  });
  return o;
}

/* ===========================================================
   연결 안정화
   - watchConn(cb): 지금 쓰는 서버의 연결 상태가 바뀔 때마다 cb(true|false)
   - 화면으로 돌아오거나 인터넷이 다시 잡히면 기다리지 않고 바로 다시 연결
     (휴대폰은 화면이 꺼지면 연결이 끊기고, 그냥 두면 다시 붙기까지 수십 초 걸릴 수 있어요)
   - 오래 가려져 있다 돌아왔는데 '연결됨'으로 보이면, 진짜 살아 있는지 짧게 확인하고 아니면 다시 연결
   =========================================================== */
const connCbs = new Set();
function emitConn() { const o = S[cur]; const on = !!(o && o.connected); connCbs.forEach((cb) => cb(on)); }
export function watchConn(cb) { connCbs.add(cb); if (S[cur]) cb(!!S[cur].connected); return () => connCbs.delete(cb); }
export function isConnected() { return !!(S[cur] && S[cur].connected); }
function restart(o) { goOffline(o.db); goOnline(o.db); }
/** 쓰고 있는 서버들 중 끊긴 곳을 바로 다시 연결 */
export function nudge(probe) {
  S.forEach((o) => {
    if (!o || !o.online) return;
    if (!o.connected) return restart(o);
    if (!probe || !o.uid) return;
    // 연결됨으로 보여도 실제로는 죽은 연결일 수 있어요 → 4초 안에 서버가 답하지 않으면 다시 연결
    let done = false;
    get(ref(o.db, `online/${o.uid}`)).then(() => { done = true; }, () => { done = true; });
    setTimeout(() => { if (!done && o.online) restart(o); }, 4000);
  });
}
let hiddenAt = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    nudge(hiddenAt && Date.now() - hiddenAt > 15000);
    hiddenAt = 0;
  });
  window.addEventListener('online', () => nudge(true));
}
export let db = null;      // 지금 쓰는 서버의 DB (예전 코드 호환)
let cur = 0, offsetUnsub = null;
if (isConfigured()) db = srv(0).db;

/** 서버 i 에 익명 로그인 (한 번만). uid 를 돌려줘요 */
export function ready(i = 0) {
  const o = srv(i);
  if (!o.signing) {
    o.signing = (async () => {
      await setPersistence(o.auth, sessionOnly ? browserSessionPersistence : browserLocalPersistence);
      await o.auth.authStateReady();
      const user = o.auth.currentUser || (await signInAnonymously(o.auth)).user;
      o.uid = user.uid;
      trackOnline(i);
      return o.uid;
    })();
    o.signing.catch(() => { o.signing = null; });
  }
  return o.signing;
}
export function uidOf(i) { return S[i] ? S[i].uid : null; }

/** 지금 쓰는 서버 바꾸기 (방에 들어갈 때). 그 서버의 uid 를 돌려줘요 */
export async function use(i) {
  const id = await ready(i);
  setServerOnline(i, true);
  if (cur !== i || !offsetUnsub) {
    cur = i; db = srv(i).db;
    emitConn();
    if (offsetUnsub) offsetUnsub();
    offsetUnsub = onValue(ref(db, '.info/serverTimeOffset'), (s) => setServerOffset(s.val()));
  }
  return id;
}
export function current() { return cur; }

/** 예전 방식: 서버 1에 로그인 */
export async function signIn(only) { setSessionOnly(only); return use(0); }

/**
 * 경로에 맞는 서버의 ref
 *  rooms/{코드}/... → 코드의 서버,  halls·hallKeys·hallJoin·classHall·matchBoard → 서버 1,  그 밖(.info 등) → 지금 서버
 */
export function r(path) {
  const p = String(path || '');
  let i = cur;
  const m = /^rooms\/(\d{4})/.exec(p);
  if (m) i = serverOfCode(m[1]);
  else if (/^(hall(s|Keys|Join)|classHall|matchBoard|avatar(s|Pins|Claim))(\/|$)/.test(p)) i = 0;
  return ref(srv(i).db, path);
}

/** 쓰지 않는 서버 연결 잠시 끊기 (동시 접속 수 아끼기) */
export function setServerOnline(i, on) {
  const o = S[i];
  if (!o || o.online === on) return;
  o.online = on;
  (on ? goOnline : goOffline)(o.db);
}

/** 이 서버들만 연결해 두고 나머지는 끊기 (이미 열어 본 서버만 해당) */
export function keepOnly(list) {
  S.forEach((o, i) => { if (o) setServerOnline(i, list.includes(i)); });
}

/** 지금 접속 중 표시 (서버별 동시 접속 세기용). 창(탭)마다 하나, 연결이 끊기면 서버가 지워요 */
function trackOnline(i) {
  const o = srv(i);
  if (o.tracking || !o.uid) return;
  o.tracking = true;
  const me = ref(o.db, `online/${o.uid}/${Math.random().toString(36).slice(2, 10)}`);
  onValue(ref(o.db, '.info/connected'), (s) => {
    if (s.val() !== true) return;
    onDisconnect(me).remove().then(() => set(me, serverTimestamp())).catch(() => {});
  });
}

/** 서버 i 의 동시 접속 수 지켜보기: cb(숫자) / 읽을 권한이 없으면 cb(null) (보안 규칙을 새로 게시하기 전) */
export function watchOnline(i, cb) {
  return onValue(ref(srv(i).db, 'online'), (s) => { let n = 0; s.forEach((u) => { n += u.size; }); cb(n); }, () => cb(null));
}

export function showConfigError() {
  document.body.innerHTML = `<main><section class="card narrow">
    <h1>⚙️ Firebase 설정이 필요해요</h1>
    <p><b>js/firebase-config.js</b> 파일에 Firebase 설정값이 아직 들어있지 않아요.</p>
    <p>설치안내의 <b>3단계</b>를 따라 설정값을 붙여넣은 뒤 1~2분 기다렸다가 새로고침 해 주세요.</p>
    <p class="muted small">databaseURL 줄이 빠져 있으면 이 화면이 나와요. Realtime Database를 만든 뒤 설정값을 다시 복사해 주세요.</p>
  </section></main>`;
}

export function friendlyError(e) {
  const msg = String((e && (e.code || e.message)) || e);
  if (/PERMISSION_DENIED|permission/i.test(msg)) return '권한이 없어요. (보안 규칙이 적용됐는지 확인해 주세요)';
  if (/admin-restricted|operation-not-allowed/i.test(msg)) return 'Firebase에서 "익명 로그인"이 꺼져 있어요. (설치안내 4단계)';
  if (/network/i.test(msg)) return '인터넷 연결을 확인해 주세요.';
  return msg;
}

export { ref, get, set, update, remove, onValue, onDisconnect, serverTimestamp, runTransaction, increment };
