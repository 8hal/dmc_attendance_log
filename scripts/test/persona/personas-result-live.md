# 동백 페르소나 QA 결과

- 대상: `https://dmc-attendance.web.app` (LIVE(읽기/부정))
- 실행: 2026-12-09T06:44:04.198Z
- 합계 47 · 통과 16 · 실패 0 · 건너뜀 31

| TC | 페르소나 | 항목 | 종류 | 판정 | 실제 |
|---|---|---|---|---|---|
| TC1-1 | P1 비회원 | 홈·주간·팀·더보기·주차 링 페이지가 모두 열린다 | read | PASS | index:200 my.html:200 team.html:200 more.html:200 calendar.html:200 join.html:200 exception.html:200 garmin.html:200 |
| TC1-2 | P1 비회원 | 주차 링 화면에 4탭이 아닌 '더보기 ›' 진입 표시가 있다 | read | PASS | calendar.html 내용 확인 |
| TC1-3 | P1 비회원 | 주간 마일리지 주차 정보(week-info)는 공개다 | read | PASS | {"status":200,"ok":true,"today":"2026-12-09","defaultWeeklyKmGoal":0,"currentWeek":null,"w |
| TC1-4 | P1 비회원 | 개인 액션은 닉네임 없이 호출하면 400 | read | PASS | 400 닉네임을 입력해 주세요. |
| TC1-5 | P1 비회원 | 목록성 액션(훈련표·기록·예외목록)은 닉네임 없이도 열린다 | read | PASS | slots:true records:true exceptions:true |
| TC2-1 | P2 신규회원 | 명단 조회가 열린다(list-participants) | read | PASS | ok:true n=10 |
| TC2-2 | P2 신규회원 | 명단에 없는 닉네임으로 가입하면 404 | read | PASS | 404 명단에 없는 닉네임입니다. 운영진에게 문의해 주세요. |
| TC2-3 | P2 신규회원 | PIN 확인 불일치면 400 | write | SKIP | - |
| TC2-4 | P2 신규회원 | 정상 가입 → rememberToken 발급 | write | SKIP | - |
| TC2-5 | P2 신규회원 | 이미 가입된 닉네임 재가입은 409 | write | SKIP | - |
| TC2-6 | P2 신규회원 | 가입 후 my-status 가 registered:true | write | SKIP | - |
| TC3-1 | P3 기존회원 | 로그인(기기 기억) → rememberToken | write | SKIP | - |
| TC3-2 | P3 기존회원 | 오늘 상태 조회(summary) — 점수·목표 | read | PASS | {"status":200,"ok":true,"canCheckIn":false,"already":false,"reason":"0주차는 출석 집계에 넣지 않습니다.","weekScore":0,"week |
| TC3-3 | P3 기존회원 | 출석하기 → 성공하고 already 로 바뀐다 | write | SKIP | - |
| TC3-4 | P3 기존회원 | 같은 날 재출석은 중복 기록을 만들지 않는다(멱등) | write | SKIP | - |
| TC3-5 | P3 기존회원 | 미래 날짜 출석은 거부된다 | write | SKIP | - |
| TC3-5b | P3 기존회원 | 마감된 주의 출석은 회원이 못 고친다 | write | SKIP | - |
| TC3-6 | P3 기존회원 | 팀 명단(roster)에 내 출석이 반영된다 | read | SKIP | 대상에 페르소나(바다) 데이터가 없음(라이브) |
| TC4-1 | P4 가민회원 | 주간 목표 설정(save-goal weeklyKmGoal=40) | write | SKIP | - |
| TC4-2 | P4 가민회원 | 거리 저장(save-distance) → 주차 링에 반영 | write | SKIP | - |
| TC4-3 | P4 가민회원 | 지난 주 목표가 주차별로 보존된다(weeks 맵) | write | SKIP | - |
| TC4-4 | P4 가민회원 | 거리 공개 동의 → distance-board 에 노출 | write | SKIP | - |
| TC4-5 | P4 가민회원 | 주차 링이 시즌 전체 주차를 돌려준다 | read | PASS | 15주 |
| TC5-1 | P5 예외신청 | 예외 신청(submit-exception) | write | SKIP | - |
| TC5-2 | P5 예외신청 | 본인 예외 목록이 조회된다 | write | SKIP | - |
| TC5-3 | P5 예외신청 | 승인 전 예외는 점수에 안 들어간다(0.5점 미반영) | write | SKIP | - |
| TC6-1 | P6 운영진 | 운영진 액션을 adminPw 없이 호출하면 401 | read | PASS | 401 운영진 비밀번호가 필요합니다. |
| TC6-2 | P6 운영진 | 운영 화면이 부르는 목록 액션은 닉네임 없이 통과한다 | read | PASS | snapshot:200 slots:200 |
| TC6-3 | P6 운영진 | 관리 페이지가 열린다 | read | PASS | 200 |
| TC6-4 | P6 운영진 | 운영진이 훈련표(슬롯)를 저장하고 조회된다 | write | SKIP | - |
| TC6-5 | P6 운영진 | 운영진이 명단에 회원을 추가하면 명단에 뜬다 | write | SKIP | - |
| TC6-6 | P6 운영진 | 예외를 승인하면 그 주 점수에 0.5점이 반영된다 | write | SKIP | - |
| TC6-7 | P6 운영진 | 스냅샷 생성 → get-snapshot 으로 조회 | write | SKIP | - |
| TC6-8 | P6 운영진 | 클럽 명단(list-members)은 비밀번호 없으면 거부, 주면 명단을 준다 | write | SKIP | - |
| TC6-9 | P6 운영진 | 참가자 추가는 명단에서 팀을 가져온다(팀 입력 불필요) | write | SKIP | - |
| TC5-4 | P5 예외신청 | 7일을 넘긴 날짜 예외는 거부된다 | read | PASS | 400 예외는 오늘부터 7일 전까지만 신청할 수 있습니다. |
| TC5-5 | P5 예외신청 | 미래 날짜 예외는 거부된다 | read | PASS | 400 예외 날짜는 오늘 이후로 할 수 없습니다. |
| TC5-6 | P5 예외신청 | 허용되지 않은 예외 종류는 거부된다 | read | PASS | 400 예외 종류는 부상, 질병, 휴가, 경조사, 일정, 기타 중 하나여야 합니다. |
| TC3-7 | P3 기존회원 | PIN 없이 출석하면 처음 출석 안내(needsSetup) | read | PASS | 400 {"status":400,"ok":false,"error":"처음 출석입니다. PIN을 두 번 입력해 주세요.","needsSetup":true |
| TC7-1 | P7 기록제출 | 대회 기록(완주+넷타임)을 제출한다 | write | SKIP | - |
| TC7-2 | P7 기록제출 | 운영진이 기록 현황을 본다(records-status) | write | SKIP | - |
| TC6-10 | P6 운영진 | 주차 훈련을 일괄 저장한다(bulk-slots) | write | SKIP | - |
| TC3-8 | P3 기존회원 | 휴무로 지정한 날은 출석이 거부된다 | write | SKIP | - |
| TC3-9 | P3 기존회원 | 같은 주의 지난 날짜에도 출석을 남길 수 있다 | write | SKIP | - |
| TC3-10 | P3 기존회원 | 남긴 출석을 취소한다(삭제) | write | SKIP | - |
| TC6-11 | P6 운영진 | 지난 날짜는 휴무로 지정할 수 없다 | write | SKIP | - |
| TC6-12 | P6 운영진 | 운영진이 지난 날짜 출석을 대신 남기고 취소한다 | write | SKIP | - |