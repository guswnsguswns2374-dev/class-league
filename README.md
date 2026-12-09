# 학급리그전 – 오목 리그 (Firebase 버전)

서버 없이 **GitHub Pages(웹사이트) + Firebase Realtime Database(실시간 데이터)** 로 동작하는 학급 오목 리그전입니다.
설치 방법은 **[설치안내.md](설치안내.md)** 를 보세요.

- 학생: `index.html` / 선생님: `host.html`
- 선생님 화면이 심판 역할(매칭, 승패 판정, 시간 초과, 점수)을 합니다. 학생은 자기 차례의 수만 기록할 수 있어요.
- 보안 규칙(`database.rules.json`): 학생은 자기 이름, 접속 상태, 자기 차례의 수, 기권만 쓸 수 있어요. 점수와 경기 결과는 방을 만든 선생님만 쓸 수 있어요.

## 파일

```
index.html, host.html     화면
css/style.css
js/firebase-config.js     ← Firebase 설정값 (설치안내 6단계)
js/fb.js                  Firebase 연결 (SDK는 gstatic CDN 사용)
js/common.js              오목판, 순위표, 매칭, 점수 계산 로직
js/student.js, js/host.js
database.rules.json       Realtime Database 보안 규칙
```

## 데이터 구조

```
rooms/{코드}/meta          상태, 라운드, 설정, 방장 uid
rooms/{코드}/players/{uid} 이름
rooms/{코드}/presence/{uid} 접속 여부 (연결이 끊기면 자동 삭제)
rooms/{코드}/stats/{uid}   점수와 전적 (선생님만 기록)
rooms/{코드}/matches/{id}  이번 라운드 경기 (선생님만 기록)
rooms/{코드}/moves/{id}/{000..} 수 기록 (자기 차례인 학생만 기록, 덮어쓰기 불가)
rooms/{코드}/resign/{id}   기권
rooms/{코드}/kicked/{uid}  내보낸 학생
```

## 개발용

`?emu` 를 붙이면 로컬 Firebase 에뮬레이터(auth 9099, database 9000)에 연결합니다.
`?test` 를 붙이면 탭마다 다른 학생으로 인식합니다.
