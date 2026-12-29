# ⭐ 별별리그 – 오목 · 타자 · 짝맞추기 · 초성퀴즈 · 국기 퀴즈 · 넘버러쉬 · 버블텐 리그 + 🎨 낙서 탐정 · 🔔 브레인벨 (Firebase 버전)

서버 없이 **GitHub Pages(웹사이트) + Firebase Realtime Database(실시간 데이터)** 로 동작하는 학급 게임 리그입니다.
설치 방법은 **[설치안내.md](설치안내.md)** 를 보세요.

- 학생: `index.html` / 선생님: `host.html`
- 종목: **오목**, **타자 대결 "단어 소나기"**, **짝맞추기 기억력 대결**, **초성퀴즈**, **국기 퀴즈**, **넘버러쉬**, **버블텐** (방을 만들 때 선택) + 반 전체가 함께하는 **🎨 낙서 탐정**, **🔔 브레인벨**
- **🏛 명예의 전당**: 라운드가 끝날 때마다 리그 점수를 반(선생님 컴퓨터)별로 누적, 종목별 순위
- **🎬 종목 미리보기**: 선생님이 리그를 만들 때 종목을 고르면 옆(휴대폰은 아래)에 그 게임 장면이 짧게 자동 재생돼요
- **✨ 소개 화면**: 선생님 주소(host.html)에 처음 들어가면 별별리그 소개 페이지가 먼저 나오고, "리그 시작하기"로 방 만들기 화면으로 가요
- **🐣 내 캐릭터 "별별이"**: 캐릭터 아이디·비밀번호로 들어오면 경기할 때마다 코인이 쌓여요. 코인으로 색깔·얼굴·모자·소품·효과·배경(움직이는 배경) 130여 가지 아이템을 사고 (일반·희귀·영웅·전설 등급, 꾸미기 점수 칭호), 모은 코인만큼 아기별 → 꼬마별 → 반짝별 → 슈퍼별로 자라요 (`js/avatar.js`, 기록은 `avatars/{명예의 전당}/{아이디}`)
- **⚔️ 매칭 화면 · 📣 LIVE 소식 띠**: 경기마다 시작 전에 두 캐릭터가 맞붙는 화면(TV는 대진 발표)이 나오고, 경기 중 TV 아래에 결과·연승·대이변 소식이 흘러가요
- **🕹 시즌 2 아케이드 디자인**: 크림색 바탕·굵은 테두리·도현체 숫자. 선생님 화면 위쪽 버튼은 **[☰ 메뉴]** 하나로 모았어요 (학생 관리·명예의 전당·교류전·화면 공유·새 방)
- **🔊 효과음**: 돌 놓기·카드 뒤집기·정답·승리 팡파르 등. 화면 오른쪽 위 스피커 버튼으로 기기마다 켜고 끌 수 있어요
- 리그가 끝나면 둘 중 하나를 골라 마지막 승부 (리그 점수와 별도로 최종 우승자만 결정, 비기면 리그 상위 순위가 올라감)
  - **결승전**: 1위 vs 2위 한 판
  - **4강 토너먼트**: 1위 vs 4위, 2위 vs 3위 4강전 → 이긴 두 사람이 결승전 (접속 학생 4명 이상)
- **📺 화면 공유(보기 전용)**: 선생님 화면 위쪽 **[☰ 메뉴] → [화면 공유]** 의 주소(`host.html?board=코드`)를 다른 반 전자칠판에서 열거나,
  방 만들기 화면 아래 "다른 선생님이 만든 방을 이 화면에 띄우기"에 코드를 넣으면, 대기실 코드·경기 현황·순위·반 대항 점수가 **보기 전용**으로 똑같이 나와요.
  진행·판정 버튼은 숨겨지고 DB에 아무것도 쓰지 않아요. 새 방을 만들면 자동으로 따라가요.
- **⏭ 다음 라운드 자동 시작**(선택): 켜 두면 라운드가 끝나고 정한 시간(5초~1분) 뒤 다음 라운드가 저절로 시작돼요.
  학생 화면에도 카운트다운이 나와요. 경기 중 화면·라운드 결과 화면의 **[⏭ 자동 넘김]** 버튼으로 언제든 켜고 끌 수 있어요 (마지막 라운드 뒤에는 자동으로 넘어가지 않아요)
- **🏫 반 대항전**(선택): 방을 만들 때 "반 대항전"을 켜고 겨룰 학급(2~6개)마다 학교·학년·반(1반~10반)을 정하면, 학생은 들어와서 자기 반을 고르고
  **서로 다른 반 친구끼리만** 매칭돼요(같은 상대 반복 최소화·흑백 균형은 그대로). 반 인원이 달라 짝이 없는 학생은 그 라운드를 **쉬어요(0점)**,
  쉬는 학생은 돌아가며 정해져요. 다른 학교·다른 학년끼리도 돼요(예: 별빛초 5학년 1반 vs 달빛초 6학년 2반). 승부는 **🏐 세트제**(라운드마다 이긴 반이 세트 1점, 마지막 ⭐골든 라운드는 2점, 라운드마다 랜덤 🌟보너스 매치 1경기는 반 점수 2배 · 세트가 같으면 경기당 평균 점수)라서 점수가 벌어져도 따라잡을 수 있고, 반 인원이 달라도 공평해요(개인 순위는 1:1 게임이면 경기당 평균 점수). 🎲 랜덤 종목: 리그 끝 화면 [🎲 랜덤 종목으로 이어서](meta/played = 이 방에서 한 종목), 올림픽 settings.olyRnd(다음 종목 룰렛), 룰렛은 meta/spin {g, p 후보, at, t}. 경기 기록 results[].x=2 보너스 매치, results[].gr=1 골든 라운드, matches/{id}.star·gold. 점수판(막대)이 선생님·학생 화면에 나와요. 결승·4강은 개인전이에요.
- **🏅 여러 종목 이어서**(선택, 개인전·반 대항전 모두): [🗺️ 코스 짜기] 창에서 종목을 순서대로 고르거나, 🎲 후보 중 몇 종목을 랜덤(룰렛)으로 뽑고, 종목마다 라운드 수를 정해요.
  반 대항전이면 종목마다 딴 **세트를 모두 더해서** 우승 반을 정하고, 개인전이면 종목마다 🥇🥈🥉 메달을 모아 종합 순위를 정해요.
- 선생님 화면이 심판 역할(매칭, 승패 판정, 시간 초과, 점수)을 합니다.
- 보안 규칙(`database.rules.json`): 학생은 자기 이름, 접속 상태, 자기 경기의 수·카드·정답, 기권, 자기 타자 점수만 쓸 수 있어요.
  (짝맞추기 차례 어기기, 초성퀴즈 엉터리 정답은 선생님 화면이 검사해서 지워요)
  타자 점수는 하트가 늘어나거나 점수가 줄어드는 쓰기가 막혀 있어요. 점수표와 경기 결과는 방을 만든 선생님만 쓸 수 있어요.

## 파일

```
index.html, host.html     화면
css/style.css             기본 화면 배치
css/arcade.css            🕹 시즌 2 아케이드 디자인 (색·테두리·글꼴, style.css 다음에 불러와요)
js/firebase-config.js     ← Firebase 설정값 (설치안내 6단계)
js/fb.js                  Firebase 연결 (SDK는 gstatic CDN 사용)
js/common.js              오목판, 순위표, 매칭, 점수 계산 로직
js/typing.js              타자 대결 게임(단어 목록, 떨어지는 단어 엔진, 점수판)
js/memory.js              짝맞추기 (카드판, 기록 다시 따라가기)
js/quiz.js                초성퀴즈 (낱말 목록 QUIZ_BANK, 문제 시간표) — 국기 퀴즈도 같은 엔진
js/flags.js               국기 퀴즈 나라 목록 (이름·다른 이름·난이도·대륙), 문제 뽑기
js/avatar.js              🐣 캐릭터 그림(SVG)·아이템·레벨·코인 규칙
js/order.js               넘버러쉬 (같은 숫자판 만들기, 누르기·멈춤, 관전용 작은 판)
js/ten.js                 버블텐 (물방울 순서, 끌어서/눌러서 잇기, 터지는 효과)
js/draw.js                낙서 탐정 (제시어 주제·속담, ○ 모양 정답, 점수 계산, 그림판 DrawBoard)
js/bell.js                브레인벨 (미션 27가지, seed로 모두 같은 카드 화면 만들기, 정답 판정·채점, 카드 그리기)
img/flags/                국기 그림 SVG 192개 + LICENSE (flag-icons, MIT)
js/hall.js                명예의 전당 (누적 순위 계산·화면)
js/match.js               🤝 교류전 매칭 (약속 올리기·찾기·신청·수락, 캘린더 파일, 당일 방 열기·상대 화면 연결)
js/preview.js             종목 미리보기 (움직이는 예시 장면, 소개 화면·리그 만들기)
js/sfx.js                 효과음 (소리 파일 없이 브라우저에서 합성, 스피커 버튼으로 켜고 끄기)
js/student.js, js/host.js
database.rules.json       Realtime Database 보안 규칙
```

## 데이터 구조

```
rooms/{코드}/meta          상태(lobby/playing/roundEnd/final/finished), 라운드, 설정(game 포함), 방장 uid, final(우승자)
rooms/{코드}/players/{uid} 이름, team(반 대항전일 때 고른 반)
rooms/{코드}/presence/{uid} 접속 여부 (연결이 끊기면 자동 삭제)
rooms/{코드}/stats/{uid}   점수와 전적 (선생님만 기록)
rooms/{코드}/matches/{id}  이번 라운드 경기 (선생님만 기록, 4강전은 id = sf1·sf2, 결승전은 id = final)
rooms/{코드}/meta/bracket   4강 토너먼트 대진 (seeds: 1~4위, sf1·sf2: 4강 결과)
rooms/{코드}/meta/autoNextAt 다음 라운드 자동 시작 시각 (settings.autoNext 켜짐, settings.autoDelay 초)
rooms/{코드}/meta/oly       🏅 여러 종목(올림픽) {idx: 지금 몇 번째 종목(0부터), res: [{g 종목, t [반 이름 또는 학생 id], n [학생 이름(개인전)], r [등수], s [딴 세트(반 대항)]}]}
                           (settings.oly = 1, settings.olyGames = 'bell,typing,draw' 순서 · olyRnd = 1 이면 후보 목록, olyN = 뽑을 종목 수)
rooms/{코드}/meta/restIds   반 대항전에서 이번 라운드 쉬는 학생 (settings.teamMode, settings.teams = 반 이름 목록, settings.teamInfo = [{sc 학교, g 학년, c 반}] 학급마다, settings.school·grade = 첫 학급의 학교·학년)
                           오목 외 종목은 seed(같은 문제·카드), startAt 포함 (+ limit, level, pairs, qcount, qtime, size·boards = 넘버러쉬, tpairs = 버블텐)
rooms/{코드}/moves/{id}/{000..} 오목 수 기록 (자기 차례인 학생만 기록, 덮어쓰기 불가)
rooms/{코드}/typing/{id}/{uid}  타자 점수·하트·콤보·공격 수 (본인만 기록)
                           넘버러쉬도 같은 자리 {score: 맞게 누른 수, hp: 5, miss, bd: 지금 판, c: 그 판에서 찾은 개수, f: {판: 다 찾은 서버 시각}} → 판마다 먼저 다 찾은 사람 1승 (3판 2선승)
                           버블텐도 같은 자리 {score: 터뜨린 쌍, hp: 5, miss, done: 다 끝낸 서버 시각}
rooms/{코드}/flips/{id}/{000..}  짝맞추기 뒤집은 카드 {c, t, by} (c=-1: 시간 초과로 선생님 화면이 차례 넘김)
rooms/{코드}/quiz/{id}/{00..}    초성퀴즈·국기 퀴즈 먼저 맞힌 기록 {by, t, w} (먼저 쓴 사람만, 덮어쓰기 불가)
rooms/{코드}/resign/{id}   기권
rooms/{코드}/kicked/{uid}  내보낸 학생
halls/{hid}/info, owners/{uid}, leagues/{리그id}  명예의 전당 (방장 컴퓨터만 기록, 누구나 읽기, 이름 기준 합산 · 반 대항전은 기록 안 함)
rooms/{코드}/draw/turn      🎨 낙서 탐정 지금 차례 {tid, n, drawer, topic, mask(○ 모양), hint, phase(ready/draw/reveal), startAt, endAt, solved{uid:{o 순서, p 점수}}, pen{답 key: uid (틀린 답 감점한 기록)}, answer, drawerPts, why}
rooms/{코드}/draw/secret/{tid}  제시어 {w, alts, topic} (선생님 화면이 쓰고, 그리는 학생·선생님 화면만 받아 봐요)
rooms/{코드}/draw/strokes/{tid}/{0000..}  그림 조각 {s 획 번호, c 색, w 굵기, p 'x,y x,y'} 또는 {k: clear|undo} (그리는 학생만, 그리는 동안만, 덮어쓰기 불가)
rooms/{코드}/draw/guess/{tid}/{id}  학생이 외친 답 {by, w, t} (그리는 학생 빼고 본인만, 그리는 동안만) → 선생님 화면이 채점해서 stats에 점수
rooms/{코드}/draw/skip/{tid}    그리는 학생의 '문제 바꾸기' (차례마다 한 번)
rooms/{코드}/draw/feed · log · used · order   큰 화면 정답 목록 · 차례별 기록 · 나온 제시어 · 그리는 순서 (선생님만)
                           stats의 wins = 맞힌 횟수, drew = 그린 횟수 · meta/drawGoal = 몇 바퀴(또는 몇 개) 그릴지
rooms/{코드}/bell/round     🔔 브레인벨 지금 라운드 {rk, n, ms(미션), seed, lv(난이도 0~1), tg(목표: 곱셈·동전·시계), step(기준 간격), ds(화면마다 보이는 시간), hit(정답 화면 번호), tail, dec(함정 💣 화면),
                           startAt, hitEnd, endAt, phase(play/reveal), res{uid:{p 점수, o 순서, rt 반응 ms, bad 실수 수}}, nextAt} — 카드 화면은 seed로 모든 기기가 똑같이 만들어요
rooms/{코드}/bell/press/{rk}/{uid}_{화면}  학생이 종을 누른 기록 {rt: 내 화면에 카드가 나온 뒤 누를 때까지(ms), t: 서버 시각} (본인만, 화면마다 한 번, 라운드 중에만)
rooms/{코드}/bell/log       라운드별 기록 {n, ms, ok 맞힌 수, bad 실수한 수, top[1~3등]} · stats의 wins = 정답, losses = 실수, winTimes = 반응 시간(같은 점수면 빠른 순)
matchBoard/slots/{id}      🤝 교류전 약속 {by 올린 선생님, sc 학교, g 학년, c 반, n 학생 수, at 시작 시각, dur 분, games, msg, st(open/booked/cancel),
                           p{uid, sc, g, c, n} 상대 반, srv 쓸 서버(같은 시간 교류전이 덜 몰린 곳), os·ps 그날 상태, room·proom 그날 연 방 코드} (올린 선생님만 고치기, 상대는 ps·proom만)
matchBoard/reqs/{id}/{uid}  매칭 신청 {sc, g, c, n, at} (신청한 선생님 본인만 쓰기, 올린 선생님은 지우기만) · 늘 서버 1
classHall/{리그id}         🏫 학급 명예의 전당: 반 대항전 결과 {school, grade, game, rounds, teams:[{n, sc(학교), gr(학년), r, pg, s, g, c}], hid, by, at}
                           (사이트 전체 학급 순위 · 명예의 전당 방장만 쓰기, 쓴 사람만 고치기/지우기 · 늘 서버 1)
online/{uid}/{창id}       지금 접속 중인 화면 (창마다 하나, 연결이 끊기면 서버가 자동 삭제) → 선생님 화면 위 "🌐 전체 접속 N/100"
hallKeys/{hid}             다른 컴퓨터 연결용 비밀 키 (방장만 읽기)
hallJoin/{hid}/{uid}       연결 코드 입력 (쓰기만 가능, 키와 같으면 owners에 추가 가능)
```

**서버 여러 개(선택):** `js/firebase-config.js` 의 `firebaseConfig2`·`firebaseConfig3` 에 Firebase 프로젝트를 더 붙이면 서버마다 동시 접속 100.
참가 코드 첫 자리로 서버가 정해져요 (1~3 서버 1, 4~6 서버 2, 7~9 서버 3). 명예의 전당(`halls…`)은 늘 서버 1에 있어요.
학생 화면은 코드를 알고 나서 그 서버에만 연결하고, 선생님 화면은 방 만들기 화면에서만 모든 서버에 연결(접속 수 보기)해요.

## 개발용

`?emu` 를 붙이면 로컬 Firebase 에뮬레이터(auth 9099, database 9000)에 연결합니다.
`?test` 를 붙이면 탭마다 다른 학생으로 인식합니다.

## 출처
- 국기 그림: [flag-icons](https://github.com/lipis/flag-icons) — MIT License, © 2013 Panayiotis Lipiridis (`img/flags/LICENSE`)
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) — SIL Open Font License 1.1, jsDelivr CDN에서 불러옴
- Firebase JavaScript SDK — Apache License 2.0, Google CDN(gstatic)에서 불러옴
- 효과음은 Web Audio로 직접 합성(파일 없음), 로고·아이콘·낱말 목록은 이 프로젝트에서 직접 만든 것이에요.
