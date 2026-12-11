/* Firebase 연결 (공용) */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, signInAnonymously, setPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, onValue, onDisconnect, serverTimestamp, runTransaction,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import { firebaseConfig } from './firebase-config.js';

export const params = new URLSearchParams(location.search);
export const EMU = params.has('emu');                  // 개발용: 로컬 에뮬레이터
export const TEST = params.has('test') || EMU;         // ?test : 탭마다 다른 학생으로 테스트

export function isConfigured() {
  if (EMU) return true;
  const c = firebaseConfig || {};
  return typeof c.apiKey === 'string' && c.apiKey.length > 10 && !c.apiKey.includes('여기에')
    && typeof c.databaseURL === 'string' && c.databaseURL.startsWith('https://');
}

let app = null, auth = null;
export let db = null;
if (isConfigured()) {
  app = initializeApp(EMU
    ? { apiKey: 'demo-key', projectId: 'demo-league', databaseURL: 'http://127.0.0.1:9000/?ns=demo-league-default-rtdb' }
    : firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
  if (EMU) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
}

/** 익명 로그인. sessionOnly=true 이면 탭마다 다른 사용자 */
export async function signIn(sessionOnly) {
  await setPersistence(auth, sessionOnly ? browserSessionPersistence : browserLocalPersistence);
  await auth.authStateReady();
  const user = auth.currentUser || (await signInAnonymously(auth)).user;
  onValue(ref(db, '.info/serverTimeOffset'), (s) => setServerOffset(s.val()));
  return user.uid;
}

export function r(path) { return ref(db, path); }

/** 지금 접속 중 표시 (모든 반을 합친 동시 접속 세기용). 창(탭)마다 하나, 연결이 끊기면 서버가 지워요 */
export function trackOnline(uid) {
  const me = ref(db, `online/${uid}/${Math.random().toString(36).slice(2, 10)}`);
  onValue(ref(db, '.info/connected'), (s) => {
    if (s.val() !== true) return;
    onDisconnect(me).remove().then(() => set(me, serverTimestamp())).catch(() => {});
  });
}

/** 동시 접속 수 지켜보기: cb(숫자) / 읽을 권한이 없으면 cb(null) (보안 규칙을 새로 게시하기 전) */
export function watchOnline(cb) {
  return onValue(ref(db, 'online'), (s) => { let n = 0; s.forEach((u) => { n += u.size; }); cb(n); }, () => cb(null));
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

export { ref, get, set, update, remove, onValue, onDisconnect, serverTimestamp, runTransaction };
