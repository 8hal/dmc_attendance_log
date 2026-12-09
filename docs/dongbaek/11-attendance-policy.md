# 동백 출석 정책 (2026-12 확정/가안)

점수를 만드는 규칙과, 시즌을 열기 전에 정해야 할 것. 근거는 [05-PRD.md](05-PRD.md)·[02-must-have-features.md](02-must-have-features.md)·[10-states-and-flows.md](10-states-and-flows.md).

## 1. 1일째 — 가안(자리표시)으로 테스트한다

1일째 실제 날짜는 **아직 미결**이다. 대회일은 2027-03-21로 확정이다.

- **가안: 2026-12-11.** 이 날은 대회일과 **정확히 100일** 차이다(`daysUntil(day1, raceDate) === 100`). 시즌 문서 `season-config.js`의 `day1`에 있고 `day1Status: "placeholder"`로 표시된다.
- 0주차(1일째 직전 7일), 주차, 훈련일 수는 이 값에서만 파생한다. 소스에 두 번째 시작일을 적지 않는다.
- **다른 날짜로 테스트하려면 코드를 고치지 않고 env로 돌린다.**
  ```
  DONGBAEK_DAY1=2027-01-02 npm run test:dongbaek
  MOCK_TODAY=<오늘> DONGBAEK_DAY1=2027-01-02 node scripts/mock-dongbaek-server.mjs   # 프론트 미리보기
  ```
  `season-config.js`가 `process.env.DONGBAEK_DAY1`(형식 `YYYY-MM-DD`)을 읽는다. 브라우저엔 `process`가 없어 무시되고 가안이 쓰인다. 오버라이드 시 `day1Status: "override"`가 된다.
- **테스트는 day1 상대다.** 시즌·체크인·사진·명단 테스트가 기대값을 `day1`에서 파생하므로 어떤 가안으로도 통과한다(110개).
- 실제 날짜가 정해지면 `DAY1_PLACEHOLDER` 한 곳만 바꾸고, 시즌을 열 때 `status: "preparing"` → `"open"`.

## 2. 예외는 운영진이 승인한다

- 회원이 예외를 신청하면 문서 상태는 `pending`. **승인돼야 0.5점으로 인정된다.**
- 운영진이 `review-exception`(decision `approve`/`reject`)으로 처리한다. `approvedBy`·`approvedAt`·`reviewNote`가 남는다.
- 상태: `pending` → `approved` | `rejected`. 상태 필드가 없던 옛 기록은 승인으로 본다(마이그레이션 호환).
- 점수·마감 스냅샷·팀 피드·벌금 계산은 **승인된 예외만** 센다.
- 사유 문장은 여전히 운영자만 본다(팀 피드·공개 조회에 없음).
- 신청 창: 오늘부터 7일 전까지(훈련일만). 종류 6개.

## 3. 벌금 — 주 마감 시점에 자동 정산·전달

주 3점 미달이면 벌금을 낸다. **주가 닫히는 시점**(그 주 마지막 훈련일 다음날 00:00 KST)에 정산해 회원에게 알린다.

- **금액** = `finePolicy.perWeek` × **닫힌 주**의 미달 주 수. 아직 안 닫힌 주는 미달로 세지 않는다.
- **계좌** = `finePolicy.account`. 화면 문구는 `미달 n주 · 12,000원 · 국민은행 123-456 (총무)` 형태.
- 자동 정산: 매일 00:10 KST 스케줄 함수 `settleDongbaekFines`가 닫힌 주를 회원별 `dongbaek_fines` 문서로 만든다(멱등, 납부 완료 건은 유지).
- 운영진 수동 실행: `POST action=settle-fines`(adminPw). 회원 조회: `GET action=my-fine&nickname=`.
- 상태: `due` → `paid`(`pay-fine`). 납부 여부는 운영진이 관리한다.

시즌 문서에 있는 값:
```js
finePolicy: {
  enabled: true,
  perWeek: 5000,          // 미달 1주당 (가안)
  currency: "KRW",
  settle: "week-close",
  channels: ["app"],      // 전달 채널 (현재 앱 내 카드만)
  account: { bank: "", number: "", holder: "" },  // 운영진이 채운다
}
```

**아직 정해야 할 것(가안 상태):**
- `perWeek` 실제 금액(주당 고정인지, 미달 점수 비례인지).
- `account` 실제 계좌(은행·번호·예금주).
- 전달 채널: 지금은 앱 내 카드. 푸시·카톡·문자는 미정.

## 4. 확정된 점수 규칙 (요약)

- 출석 1점 · 예외 0.5점 · **주 목표 3점**(그 주 훈련일이 더 적으면 그 수로 내려감).
- 습관 단위는 주. 일일 스트릭 없음.
- 합류·이탈일이 분모를 자른다(합류 전 주는 미달 아님).
- 0주차는 화면엔 있고 집계에서 제외.
- 출석은 회원이 직접 누른 기록. 워치 활동은 출석이 아니다.
- 대회 당일은 슬롯 없음(D-day만). 기록 마감 2027-03-28 24:00 KST.
- 동점: 출석 일수 → 예외 일수 적은 사람 위 → 공동.

## 5. 구현 위치

| 것 | 파일 |
|---|---|
| 시즌 문서(day1·finePolicy) | `dongbaek/season-config.js` = `functions/lib/dongbaek/season-config.js` (바이트 동일) |
| 예외 상태·승인 | `functions/lib/dongbaek/exception.js` |
| 벌금 계산(순수) | `functions/lib/dongbaek/fine.js` |
| 벌금 정산(Firestore) | `functions/lib/dongbaek/fine-store.js` |
| HTTP 액션 | `functions/lib/dongbaek-http.js` (`review-exception`·`settle-fines`·`my-fine`) |
| 자동 정산 스케줄 | `functions/index.js` (`settleDongbaekFines`, 매일 00:10 KST) |
| 테스트 | `scripts/test/dongbaek-{season,checkin,exception,fine,roster,photo}.test.js` |
