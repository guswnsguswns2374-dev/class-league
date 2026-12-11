// Firebase 설정값 (class-league-b2825)
// 이 값은 웹페이지에 공개되는 값이며 비밀번호가 아닙니다. 데이터 보호는 Realtime Database 보안 규칙이 담당합니다.
export const firebaseConfig = {
  apiKey: "AIzaSyBf6UxroqUDtA5ddzxdINZHh5R5ABIDaHk",
  authDomain: "class-league-b2825.firebaseapp.com",
  databaseURL: "https://class-league-b2825-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "class-league-b2825",
  storageBucket: "class-league-b2825.firebasestorage.app",
  messagingSenderId: "514156648111",
  appId: "1:514156648111:web:50ccf905c332d367ef265a"
};

// ───────────────────────────────────────────────────────────
// 서버 2·3 (선택): 동시 접속이 100명을 넘을 것 같을 때 Firebase 프로젝트를 더 만들어 여기에 붙여넣어요.
// null 이면 그 서버는 안 써요. 붙여넣는 방법은 설치안내의 "🌐 서버 늘리기" 를 보세요.
// 참가 코드 첫 자리로 서버가 정해져요: 1~3 → 서버 1, 4~6 → 서버 2, 7~9 → 서버 3
// ───────────────────────────────────────────────────────────
export const firebaseConfig2 = null;

export const firebaseConfig3 = null;
