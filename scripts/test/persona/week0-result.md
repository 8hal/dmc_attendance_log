# 동백 0주차(준비 기간) QA 결과

- 대상: `https://dmc-attendance.web.app` (LIVE) · 0주차 판정: 예
- 실행: 2026-12-08T13:15:30.341Z
- 합계 12 · 통과 9 · 실패 0 · 건너뜀 3

| TC | 항목 | 종류 | 판정 | 실제 |
|---|---|---|---|---|
| W0-0 | 대상이 0주차 상태다(week-info.currentWeek 없음 + 0주차 주가 있다) | read | PASS | currentWeek:null w0:2026-12-04~2026-12-10 |
| W0-1 | 페이지 8종이 모두 열린다 | read | PASS | index:200 my.html:200 team.html:200 more.html:200 calendar.html:200 join.html:200 exception.html:200 garmin.html:200 |
| W0-2 | 홈이 0주차를 준비 기간으로 안다(배포된 시즌 설정 + 오늘) | read | PASS | day1=2026-12-11 오늘=2026-12-08 → 0주차 |
| W0-3 | 오늘 상태(summary)가 출석을 막고 0주차 사유를 준다 | read | PASS | canCheckIn:false reason:0주차는 출석 집계에 넣지 않습니다. |
| W0-4 | 0주차에는 주간 목표가 없다(weekGoal null) | read | PASS | null |
| W0-5 | 팀 명단이 0주차(집계 제외)를 표시한다 | read | PASS | week:{"number":0,"start":"2026-12-04","end":"2026-12-10","goal":null} |
| W0-6 | 주차 링에 0주차가 없다(1주차부터) | read | PASS | 주차:1,2,3… |
| W0-7 | 1주차 점수는 아직 0이다(시작 전) | read | PASS | 1주차 score:0 |
| W0-8 | 0주차 날짜는 어떤 주차에도 들어가지 않는다 | read | PASS | 0주차 7일 / 1주차와 분리 |
| W0-9 | 0주차에 출석을 시도하면 거부된다 | write | SKIP | 라이브 쓰기 금지(실 시즌 데이터 보호) |
| W0-10 | 0주차에도 가입은 막지 않는다(명단에 있으면) | write | SKIP | 라이브 쓰기 금지(실 시즌 데이터 보호) |
| W0-11 | 0주차 예외 신청은 접수돼도 점수에 영향이 없다 | write | SKIP | 라이브 쓰기 금지(실 시즌 데이터 보호) |