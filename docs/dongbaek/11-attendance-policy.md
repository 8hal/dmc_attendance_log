# 동백 출석 정책 (2026-12 확정/가안)

점수를 만드는 규칙과, 시즌을 열기 전에 정해야 할 것. 근거는 [05-PRD.md](05-PRD.md)·[02-must-have-features.md](02-must-have-features.md)·[10-states-and-flows.md](10-states-and-flows.md).

## 1. 1일째 — 2026-12-21 확정

1일째 실제 날짜는 **2026-12-21(월)로 확정**됐다. 시범운영 주(0주차)는 12-14~12-20, 정식 오픈(1주차)이 12-21이다. 대회일은 2027-03-21로 확정이다.

- **확정: 2026-12-21.** 이 날은 대회일과 **90일** 차이다(`daysUntil(day1, raceDate) === 90`). 시즌 문서 `season-config.js`의 `day1`에 있고 `day1Status: "confirmed"`로 표시된다. (이전 가안 2026-12-11은 대회일과 100일 차였다.)
- 0주차(1일째 직전 7일), 주차, 훈련일 수는 이 값에서만 파생한다. 소스에 두 번째 시작일을 적지 않는다.
- **다른 날짜로 테스트하려면 코드를 고치지 않고 env로 돌린다.**
  ```
  DONGBAEK_DAY1=2027-01-02 npm run test:dongbaek
  MOCK_TODAY=<오늘> DONGBAEK_DAY1=2027-01-02 node scripts/mock-dongbaek-server.mjs   # 프론트 미리보기
  ```
  `season-config.js`가 `process.env.DONGBAEK_DAY1`(형식 `YYYY-MM-DD`)을 읽는다. 브라우저엔 `process`가 없어 무시되고 확정 날짜가 쓰인다. 오버라이드 시 `day1Status: "override"`가 된다.
- **테스트는 day1 상대다.** 시즌·체크인·사진·명단 테스트가 기대값을 `day1`에서 파생하므로 어떤 가안으로도 통과한다(141개).
- 날짜는 `DAY1` 한 곳만 바꾼다(현재 2026-12-21 확정). 시즌 상태는 `status: "open"`이다.

## 2. 예외는 운영진이 승인한다

- 회원이 예외를 신청하면 문서 상태는 `pending`. **승인돼야 0.5점으로 인정된다.**
- 운영진이 `review-exception`(decision `approve`/`reject`)으로 처리한다. `approvedBy`·`approvedAt`·`reviewNote`가 남는다.
- 상태: `pending` → `approved` | `rejected`. 상태 필드가 없던 옛 기록은 승인으로 본다(마이그레이션 호환).
- 점수·마감 스냅샷·팀 피드·벌금 계산은 **승인된 예외만** 센다.
- 사유 문장은 여전히 운영자만 본다(팀 피드·공개 조회에 없음).
- 신청 창: 최근 7일(오늘 포함)부터 1주 앞까지(훈련일만, 한 번에 최대 14일). 종류 6개. **예외는 미리 신청한다** — 앞으로의 훈련일도 신청할 수 있다(춘백 정책).

## 3. 벌금 — 주 마감 시점에 자동 정산·전달

주 3점 미달이면 벌금을 낸다. **주가 닫히는 시점**(그 주 마지막 훈련일 다음날 00:00 KST)에 정산해 회원에게 알린다.

- **금액** = `finePolicy.perWeek` × **닫힌 주**의 미달 주 수. 아직 안 닫힌 주는 미달로 세지 않는다.
- **계좌** = `finePolicy.account`. 화면 문구는 `미달 n주 · 12,000원 · 국민은행 123-456 (총무)` 형태.
- 자동 정산: 매일 00:10 KST 스케줄 함수 `settleDongbaekFines`가 닫힌 주를 회원별 `dongbaek_fines` 문서로 만든다(멱등, 납부 완료 건은 유지).
- 운영진 수동 실행: `POST action=settle-fines`(운영진 토큰). 회원 조회: `GET action=my-fine&nickname=`.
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
- 0주차(시범운영)는 화면엔 있고 집계에서 제외 — 출석은 남길 수 있으나 점수·시즌 일수에 안 들어간다.
- 출석은 회원이 직접 누른 기록. 워치 활동은 출석이 아니다. **휴무일은 훈련일이 아니라 분모·목표에서 빠진다(§7).**
- 대회 당일은 슬롯 없음(D-day만). 기록 마감 2027-03-28 24:00 KST.
- 동점: 출석 일수 → 예외 일수 적은 사람 위 → 공동.

## 6. 출석 기록·수정 창 — **해당 주 내** (2026-12 결정)

춘백 정책을 그대로 가져온다. 춘백은 `isMemberEditLocked(slotDate)` 로 **그 슬롯이 속한 주의
일요일 23:59:59 KST** 까지 회원 수정을 허용하고, 이후 403 `week deadline passed` 로 잠근다
(`functions/lib/chunbaek-stats.js` — `weekSundayDeadlineKst`). 동백 주 경계는 day1부터 7일씩이므로
동백은 날짜가 속한 **그 주의 일요일 23:59:59 KST**를 마감으로 쓴다(`weekSundayDeadlineKst`).

> 주의: 동백 시즌 주차는 1일째(2026-12-21, 월)부터 7일씩이라 **달력 주(월~일)와 같다.** 그래서 한 시즌 주차 =
> 한 달력 주 = 한 마감(그 주 일요일 23:59:59 KST)으로 떨어진다. (1일째가 금요일이던 가안 2026-12-11에서는
> 주차가 금~목이라 마감이 갈렸다 — 확정 날짜가 월요일이라 해소됨.)

- **출석은 오늘만이 아니다.** 그 주의 훈련일(휴무 아님)이면 어느 날이든 남기거나 지울 수 있다.
  (당일 사정으로 못 누른 경우, 잘못 누른 경우를 모두 처리.)
- **"재출석"이라는 개념은 없다.** 같은 날 다시 누르면 새 기록을 만들지 않고 "이미 남김"으로 응답한다(멱등).
  기록을 없애려면 **취소(삭제)** 를 쓴다 — 이것이 "출석을 다시 하는 것"과 다른 점이다.
- **주 마감 뒤에는 회원이 못 고친다.** 필요한 수정은 운영진이 한다(사유 남김).
- 미래 날짜에는 남길 수 없다. 0주차·대회일도 아니다.
- 예외(0.5)와 겹치지 않는다: 출석이 있으면 1점, 없고 승인된 예외면 0.5점.

## 7. 휴무 — 훈련일이 아니면 출석할 수 없다 (2026-12 결정)

- 운영진이 훈련표에서 `isRestDay` 로 지정한 날은 **훈련일이 아니다**: 출석을 남길 수 없고
  (사유 `오늘은 훈련일이 아닙니다`), 그 주의 분모·목표에서 빠진다.
- 이미 남은 출석이 있는 날을 휴무로 바꾸면 그 기록은 집계에서 제외한다.
- 구현 메모: 지금은 슬롯이 **표시용**이라 집계에 닿지 않는다(`season.js` 의 `trainingDates` 는
  day1~대회 전날 전부). 춘백의 `isProgramOff` 처럼 슬롯(휴무)을 시즌 파생에 반영해야 한다.

## 8. 아직 정할 것

- **주 마감**: 춘백 그대로 "그 날짜가 속한 달력 주의 일요일 23:59:59 KST"(2026-12 결정). 시즌 주차가 월~일이라 시즌 주차 = 달력 주 = 한 마감이다(위 주의).
- 주 마감 뒤 운영진 수정 범위(그 주만 / 시즌 전체).
- 휴무로 바꿀 때 그날 기존 출석 처리(즉시 무효 vs 경고 후 확인).

## 9. 거리(마일리지) — 출석과 별개 (2026-12 확정)

거리는 출석 점수와 분리한다. 점수·순위에 들어가지 않는다.

- **러닝만 인정(2026-12).** 가민 활동 중 **러닝 계열(RUNNING·TRAIL_RUNNING·TREADMILL_RUNNING·TRACK_RUNNING·ULTRA_RUN·OBSTACLE_RUN)** 만 주간 km에 넣는다. 수영·근력·사이클·걷기는 활동 기록에는 남지만 마일리지 합산·팀 탭 거리·주차 링 km에서 빠진다(`mileage.js` `isRunningActivity`, 클라이언트 `normGarmin` 동일 규칙). 수동 입력은 회원이 적은 러닝 거리로 본다.
- **입력 경로는 배타적.** 가민 **미연동 = 수동 입력만** / 가민 **연동 = 가민만** 신뢰(연동하면 수동 UI 숨김).
- **공개 기본값.** 수동 = **기본 공개**(팀 탭), 가민 = **기본 비공개**(opt-in 동의).
- **사진 선택** + 있으면 OCR(Google Gemini)로 km·시간 자동 채움. 실패·미첨부면 수동 그대로.
- 입력 위치: '그 날' 시트 "이 날 거리". **가입 화면에서 주간 목표(km)를 계속 묻는다**(2026-12 번복 — 수동 입력으로 시계 없어도 채울 수 있다).
- 자세히: [06-watch-integration.md](06-watch-integration.md).

## 5. 구현 위치

| 것 | 파일 |
|---|---|
| 시즌 문서(day1·finePolicy) | `dongbaek/season-config.js` = `functions/lib/dongbaek/season-config.js` (바이트 동일) |
| 예외 상태·승인 | `functions/lib/dongbaek/exception.js` |
| 벌금 계산(순수) | `functions/lib/dongbaek/fine.js` |
| 벌금 정산(Firestore) | `functions/lib/dongbaek/fine-store.js` |
| HTTP 액션 | `functions/lib/dongbaek-http.js` (`review-exception`·`settle-fines`·`my-fine`) |
| 자동 정산 스케줄 | `functions/index.js` (`settleDongbaekFines`, 매일 00:10 KST) |
| 출석 기록·수정 창 | `functions/lib/dongbaek/checkin.js` (`checkInDateError` → 오늘만 → **주 내**) |
| 휴무(훈련일 제외) | `functions/lib/dongbaek/season.js` 파생 + 슬롯(`slot.js`) |
| 테스트 | `scripts/test/dongbaek-{season,checkin,exception,fine,roster,photo}.test.js` |
