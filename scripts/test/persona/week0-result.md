# 동백 0주차(시범운영) QA 결과

- 대상: `http://127.0.0.1:8778` (LOCAL MOCK(0주차)) · 0주차 판정: 예
- 실행: 2026-12-11T00:57:58.303Z
- 합계 12 · 통과 12 · 실패 0 · 건너뜀 0

| TC | 항목 | 종류 | 판정 | 실제 |
|---|---|---|---|---|
| W0-0 | 대상이 0주차 상태다(week-info.currentWeek 없음 + 0주차 주가 있다) | read | PASS | currentWeek:null w0:2026-12-14~2026-12-20 |
| W0-1 | 페이지 8종이 모두 열린다 | read | PASS | index:200 my.html:200 team.html:200 more.html:200 calendar.html:200 join.html:200 exception.html:200 garmin.html:200 |
| W0-2 | 홈이 0주차를 준비 기간으로 안다(배포된 시즌 설정 + 서버 오늘) | read | PASS | day1=2026-12-21 오늘=2026-12-16 → 0주차 |
| W0-3 | 오늘 상태(summary)가 0주차에도 출석을 허용한다(집계 제외) | read | PASS | canCheckIn:true weekGoal:null |
| W0-4 | 0주차에는 주간 목표가 없다(weekGoal null) | read | PASS | null |
| W0-5 | 팀 명단이 0주차(집계 제외)를 표시한다 | read | PASS | week:{"number":0,"start":"2026-12-14","end":"2026-12-20","goal":null} |
| W0-6 | 주차 링에 0주차가 없다(1주차부터) | read | PASS | 주차:1,2,3… |
| W0-7 | 1주차 점수는 아직 0이다(시작 전) | read | PASS | 1주차 score:0 |
| W0-8 | 0주차 날짜는 어떤 주차에도 들어가지 않는다 | read | PASS | 0주차 7일 / 1주차와 분리 |
| W0-9 | 0주차에도 출석을 남길 수 있다(점수·집계 제외) | write | PASS | ok:true already:true 총점:0 |
| W0-10 | 0주차에도 가입은 막지 않는다(명단에 있으면) | write | PASS | joined:true |
| W0-11 | 0주차 날짜는 예외 신청 대상이 아니다(훈련일 아님) — 점수 영향 없음 | write | PASS | sub.ok:false err:선택한 날짜 중 훈련일이 없습니다. before:0 after:0 |