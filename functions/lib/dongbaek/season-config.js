// 동백 시즌 문서. 날짜를 적는 곳은 이 파일뿐이다.
// 1일째(day1)는 2026-12-21(월)로 확정됐다. 시범운영 주(0주차)는 12-14~12-20, 정식 오픈(1주차)이 12-21.
// 이 값을 바꾸면 0주차·주차·훈련일 수가 따라온다.
// 테스트/미리보기에서 다른 날짜로 돌려보려면 DONGBAEK_DAY1=YYYY-MM-DD (브라우저엔 process가 없어 무시된다).
// dongbaek/season-config.js 와 functions/lib/dongbaek/season-config.js 는 바이트 동일이어야 한다.

const DAY1 = "2026-12-21";

function day1Override() {
  try {
    if (typeof process === "undefined" || !process.env) return "";
    const value = String(process.env.DONGBAEK_DAY1 || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  } catch (_) {
    return "";
  }
}

const override = day1Override();

export const DONGBAEK_SEASON = {
  id: "dongbaek-2027",
  name: "동백",
  label: "동백 시즌 2027",
  raceName: "2027 서울마라톤 겸 제97회 동아마라톤",
  // 회원마다 목표 대회가 다를 수 있다(춘백도 춘천/JTBC/기타였다). 가입 때 2가지 중 고른다.
  goalRaceOptions: ["동아마라톤", "기타"],
  defaultGoalRace: "동아마라톤",
  day1: override || DAY1,
  day1Confirmed: DAY1,
  day1Status: override ? "override" : "confirmed",
  raceDate: "2027-03-21",
  weeklyGoal: 3,
  recordDeadline: "2027-03-28",
  recordDeadlineTime: "24:00",
  recordDeadlineZone: "Asia/Seoul",
  status: "open",
  mileageVisibility: "private",

  // 주간 마일리지 — 회원이 정하는 주간 목표 거리(km). 가입 기본값 50km(2026-12 결정), 회원이 0으로 두면 "미설정".
  defaultWeeklyKmGoal: 50,

  // 예외는 운영진 승인 뒤에만 점수(0.5)로 인정된다.
  exceptionApprovalRequired: true,

  // 벌금 정책 — 가안. 주 마감 시점에 미달 주 수 × perWeek 를 회원에게 전달한다.
  // account 는 운영진이 채운다(빈 값이면 화면은 "계좌 미등록").
  finePolicy: {
    enabled: true,
    perWeek: 5000,
    currency: "KRW",
    settle: "week-close",
    channels: ["app"],
    account: { bank: "", number: "", holder: "" },
  },
};
