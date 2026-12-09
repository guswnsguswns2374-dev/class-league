# 학급리그전 – 오목 · 타자 대결 리그 (Firebase 버전)

서버 없이 **GitHub Pages(웹사이트) + Firebase Realtime Database(실시간 데이터)** 로 동작하는 학급 리그전입니다.
설치 방법은 **[설치안내.md](설치안내.md)** 를 보세요.

- 학생: `index.html` / 선생님: `host.html`
- 종목: **오목**, **타자 대결 "단어 소나기"** (방을 만들 때 선택)
- 리그가 끝나면 1위 vs 2위 **결승전** (리그 점수와 별도로 최종 우승자만 결정, 무승부면 리그 상위 순위 우승)
- 선생님 화면이 심판 역할(매칭, 승패 판정, 시간 초과, 점수)을 합니다.
- 보안 규칙(`database.rules.json`): 학생은 자기 이름, 접속 상태, 자기 차례의 수, 기권, 자기 타자 점수만 쓸 수 있어요.
  타자 점수는 하트가 늘어나거나 점수가 줄어드는 쓰기가 막혀 있어요. 점수표와 경기 결과는 방을 만든 선생님만 쓸 수 있어요.

## 파일

```
index.html, host.html     화면
css/style.css
js/firebase-config.js     ← Firebase 설정값 (설치안내 6단계)
js/fb.js                  Firebase 연결 (SDK는 gstatic CDN 사용)
js/common.js              오목판, 순위표, 매칭, 점수 계산 로직
js/typing.js              타자 대결 게임(단어 목록, 떨어지는 단어 엔진, 점수판)
js/student.js, js/host.js
database.rules.json       Realtime Database 보안 규칙
```

## 데이터 구조

```
rooms/{코드}/meta          상태(lobby/playing/roundEnd/final/finished), 라운드, 설정(game 포함), 방장 uid, final(우승자)
rooms/{코드}/players/{uid} 이름
rooms/{코드}/presence/{uid} 접속 여부 (연결이 끊기면 자동 삭제)
rooms/{코드}/stats/{uid}   점수와 전적 (선생님만 기록)
rooms/{코드}/matches/{id}  이번 라운드 경기 (선생님만 기록, 결승전은 id = final)
                           타자 경기는 seed(단어 순서), startAt, limit(초), level 포함
rooms/{코드}/moves/{id}/{000..} 오목 수 기록 (자기 차례인 학생만 기록, 덮어쓰기 불가)
rooms/{코드}/typing/{id}/{uid}  타자 점수·하트·콤보·공격 수 (본인만 기록)
rooms/{코드}/resign/{id}   기권
rooms/{코드}/kicked/{uid}  내보낸 학생
```

## 개발용

`?emu` 를 붙이면 로컬 Firebase 에뮬레이터(auth 9099, database 9000)에 연결합니다.
`?test` 를 붙이면 탭마다 다른 학생으로 인식합니다.
