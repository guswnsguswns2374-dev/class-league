# ⭐ 별별리그 – 오목 · 타자 · 짝맞추기 · 초성퀴즈 · 틀린그림찾기 리그 (Firebase 버전)

서버 없이 **GitHub Pages(웹사이트) + Firebase Realtime Database(실시간 데이터)** 로 동작하는 학급 게임 리그입니다.
설치 방법은 **[설치안내.md](설치안내.md)** 를 보세요.

- 학생: `index.html` / 선생님: `host.html`
- 종목: **오목**, **타자 대결 "단어 소나기"**, **짝맞추기 기억력 대결**, **초성퀴즈**, **명화 틀린그림찾기** (방을 만들 때 선택)
- **🏛 명예의 전당**: 라운드가 끝날 때마다 리그 점수를 반(선생님 컴퓨터)별로 누적, 종목별 순위
- **🎬 종목 미리보기**: 선생님이 리그를 만들 때 종목을 고르면 옆(휴대폰은 아래)에 그 게임 장면이 짧게 자동 재생돼요
- **✨ 소개 화면**: 선생님 주소(host.html)에 처음 들어가면 별별리그 소개 페이지가 먼저 나오고, "리그 시작하기"로 방 만들기 화면으로 가요
- **🔊 효과음**: 돌 놓기·카드 뒤집기·정답·승리 팡파르 등. 화면 오른쪽 위 스피커 버튼으로 기기마다 켜고 끌 수 있어요
- 리그가 끝나면 둘 중 하나를 골라 마지막 승부 (리그 점수와 별도로 최종 우승자만 결정, 비기면 리그 상위 순위가 올라감)
  - **결승전**: 1위 vs 2위 한 판
  - **4강 토너먼트**: 1위 vs 4위, 2위 vs 3위 4강전 → 이긴 두 사람이 결승전 (접속 학생 4명 이상)
- 선생님 화면이 심판 역할(매칭, 승패 판정, 시간 초과, 점수)을 합니다.
- 보안 규칙(`database.rules.json`): 학생은 자기 이름, 접속 상태, 자기 경기의 수·카드·정답·찾은 곳, 기권, 자기 타자 점수만 쓸 수 있어요.
  (짝맞추기 차례 어기기, 초성퀴즈 엉터리 정답은 선생님 화면이 검사해서 지워요. 틀린그림찾기는 한 번에 1곳씩만 늘릴 수 있어요)
  타자 점수는 하트가 늘어나거나 점수가 줄어드는 쓰기가 막혀 있어요. 점수표와 경기 결과는 방을 만든 선생님만 쓸 수 있어요.

## 파일

```
index.html, host.html     화면
css/style.css
js/firebase-config.js     ← Firebase 설정값 (설치안내 6단계)
js/fb.js                  Firebase 연결 (SDK는 gstatic CDN 사용)
js/common.js              오목판, 순위표, 매칭, 점수 계산 로직
js/typing.js              타자 대결 게임(단어 목록, 떨어지는 단어 엔진, 점수판)
js/memory.js              짝맞추기 (카드판, 기록 다시 따라가기)
js/quiz.js                초성퀴즈 (낱말 목록 QUIZ_BANK, 문제 시간표)
js/hall.js                명예의 전당 (누적 순위 계산·화면)
js/preview.js             종목 미리보기 (움직이는 예시 장면, 소개 화면·리그 만들기)
js/sfx.js                 효과음 (소리 파일 없이 브라우저에서 합성, 스피커 버튼으로 켜고 끄기)
js/spot.js                틀린그림찾기 (명화 목록 SPOT_ARTS, 달라진 곳 만들기, 대신 그림)
js/student.js, js/host.js
database.rules.json       Realtime Database 보안 규칙
```

## 데이터 구조

```
rooms/{코드}/meta          상태(lobby/playing/roundEnd/final/finished), 라운드, 설정(game 포함), 방장 uid, final(우승자)
rooms/{코드}/players/{uid} 이름
rooms/{코드}/presence/{uid} 접속 여부 (연결이 끊기면 자동 삭제)
rooms/{코드}/stats/{uid}   점수와 전적 (선생님만 기록)
rooms/{코드}/matches/{id}  이번 라운드 경기 (선생님만 기록, 4강전은 id = sf1·sf2, 결승전은 id = final)
rooms/{코드}/meta/bracket   4강 토너먼트 대진 (seeds: 1~4위, sf1·sf2: 4강 결과)
                           오목 외 종목은 seed(같은 문제·카드·그림), startAt 포함 (+ limit, level, pairs, qcount, qtime, count, art)
rooms/{코드}/moves/{id}/{000..} 오목 수 기록 (자기 차례인 학생만 기록, 덮어쓰기 불가)
rooms/{코드}/typing/{id}/{uid}  타자 점수·하트·콤보·공격 수 (본인만 기록)
rooms/{코드}/flips/{id}/{000..}  짝맞추기 뒤집은 카드 {c, t, by} (c=-1: 시간 초과로 선생님 화면이 차례 넘김)
rooms/{코드}/quiz/{id}/{00..}    초성퀴즈 먼저 맞힌 기록 {by, t, w} (먼저 쓴 사람만, 덮어쓰기 불가)
rooms/{코드}/spot/{id}/{uid}     틀린그림찾기 찾은 개수·번호·헛손질 {n, f, x, t}
rooms/{코드}/resign/{id}   기권
rooms/{코드}/kicked/{uid}  내보낸 학생
halls/{hid}/info, owners/{uid}, leagues/{리그id}  명예의 전당 (방장 컴퓨터만 기록, 누구나 읽기, 이름 기준 합산)
hallKeys/{hid}             다른 컴퓨터 연결용 비밀 키 (방장만 읽기)
hallJoin/{hid}/{uid}       연결 코드 입력 (쓰기만 가능, 키와 같으면 owners에 추가 가능)
```

## 개발용

`?emu` 를 붙이면 로컬 Firebase 에뮬레이터(auth 9099, database 9000)에 연결합니다.
`?test` 를 붙이면 탭마다 다른 학생으로 인식합니다.
