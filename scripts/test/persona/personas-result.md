# 동백 페르소나 QA 결과

- 대상: `http://127.0.0.1:8778` (LOCAL MOCK(전체))
- 실행: 2026-12-08T12:06:50.487Z
- 합계 32 · 통과 32 · 실패 0 · 건너뜀 0

| TC | 페르소나 | 항목 | 종류 | 판정 | 실제 |
|---|---|---|---|---|---|
| TC1-1 | P1 비회원 | 홈·주간·팀·더보기·주차 링 페이지가 모두 열린다 | read | PASS | index:200 my.html:200 team.html:200 more.html:200 calendar.html:200 join.html:200 exception.html:200 garmin.html:200 |
| TC1-2 | P1 비회원 | 주차 링 화면에 4탭이 아닌 '더보기 ›' 진입 표시가 있다 | read | PASS | calendar.html 내용 확인 |
| TC1-3 | P1 비회원 | 주간 마일리지 주차 정보(week-info)는 공개다 | read | PASS | {"status":200,"ok":true,"today":"2026-12-15","defaultWeeklyKmGoal":0,"currentWeek":{"numbe |
| TC1-4 | P1 비회원 | 개인 액션은 닉네임 없이 호출하면 400 | read | PASS | 400 닉네임을 입력해 주세요. |
| TC1-5 | P1 비회원 | 목록성 액션(훈련표·기록·예외목록)은 닉네임 없이도 열린다 | read | PASS | slots:true records:true exceptions:true |
| TC2-1 | P2 신규회원 | 명단 조회가 열린다(list-participants) | read | PASS | ok:true n=6 |
| TC2-2 | P2 신규회원 | 명단에 없는 닉네임으로 가입하면 404 | read | PASS | 404 명단에 없는 닉네임입니다. 운영진에게 문의해 주세요. |
| TC2-3 | P2 신규회원 | PIN 확인 불일치면 400 | write | PASS | 400 PIN이 서로 다릅니다. |
| TC2-4 | P2 신규회원 | 정상 가입 → rememberToken 발급 | write | PASS | {"status":200,"ok":true,"rememberToken":"5065bc46595b4bce9378366e62a5fcb2","nickname":"바다","goal":{" |
| TC2-5 | P2 신규회원 | 이미 가입된 닉네임 재가입은 409 | write | PASS | 409 이미 가입돼 있습니다. PIN으로 로그인해 주세요. |
| TC2-6 | P2 신규회원 | 가입 후 my-status 가 registered:true | write | PASS | registered:true |
| TC3-1 | P3 기존회원 | 로그인(기기 기억) → rememberToken | write | PASS | true token:발급 |
| TC3-2 | P3 기존회원 | 오늘 상태 조회(summary) — 점수·목표 | read | PASS | {"status":200,"ok":true,"needsSetup":false,"already":false,"canCheckIn":true,"weekGoal":3,"weekScore":0,"seaso |
| TC3-3 | P3 기존회원 | 출석하기 → 성공하고 already 로 바뀐다 | write | PASS | before:0 after:1 err:- |
| TC3-4 | P3 기존회원 | 같은 날 재출석은 거부된다 | write | PASS | {"status":400,"ok":false,"error":"오늘 출석을 남겼습니다."} |
| TC3-5 | P3 기존회원 | 오늘이 아닌 날짜 출석은 거부된다 | write | PASS | {"status":400,"ok":false,"error":"출석은 오늘만 남길 수 있습니다."} |
| TC3-6 | P3 기존회원 | 팀 명단(roster)에 내 출석이 반영된다 | read | PASS | attendedToday:true |
| TC4-1 | P4 가민회원 | 주간 목표 설정(save-goal weeklyKmGoal=40) | write | PASS | {"goalTime":null,"pb":null,"motto":null,"weeklyKmGoal":40} |
| TC4-2 | P4 가민회원 | 거리 저장(save-distance) → 주차 링에 반영 | write | PASS | km:33.4 goal:40 |
| TC4-3 | P4 가민회원 | 지난 주 목표가 주차별로 보존된다(weeks 맵) | write | PASS | 1주:40 2주:25 |
| TC4-4 | P4 가민회원 | 거리 공개 동의 → distance-board 에 노출 | write | PASS | km:0 goal:40 |
| TC4-5 | P4 가민회원 | 주차 링이 시즌 전체 주차를 돌려준다 | read | PASS | 15주 |
| TC5-1 | P5 예외신청 | 예외 신청(submit-exception) | write | PASS | {"status":"pending","ok":true,"dates":["2026-12-18"]} |
| TC5-2 | P5 예외신청 | 본인 예외 목록이 조회된다 | write | PASS | 1건 |
| TC5-3 | P5 예외신청 | 승인 전 예외는 점수에 안 들어간다(0.5점 미반영) | write | PASS | 2주차 score:0 |
| TC6-1 | P6 운영진 | 운영진 액션을 adminPw 없이 호출하면 401 | read | PASS | 401 운영진 비밀번호가 필요합니다. |
| TC6-2 | P6 운영진 | 운영 화면이 부르는 목록 액션은 닉네임 없이 통과한다 | read | PASS | snapshot:200 slots:200 |
| TC6-3 | P6 운영진 | 관리 페이지가 열린다 | read | PASS | 200 |
| TC6-4 | P6 운영진 | 운영진이 훈련표(슬롯)를 저장하고 조회된다 | write | PASS | set:true got:{"2026-12-19":{"kind":"training","label":"토요 훈련","start":"07 |
| TC6-5 | P6 운영진 | 운영진이 명단에 회원을 추가하면 명단에 뜬다 | write | PASS | add:true n=7 |
| TC6-6 | P6 운영진 | 예외를 승인하면 그 주 점수에 0.5점이 반영된다 | write | PASS | before:0 after:0.5 rev:true |
| TC6-7 | P6 운영진 | 스냅샷 생성 → get-snapshot 으로 조회 | write | PASS | made:true got:true |