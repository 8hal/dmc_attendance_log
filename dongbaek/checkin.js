import {
  buildHomeModel,
  countsTowardAttendance,
  deriveSeason,
  isMemberEditLocked,
} from "./season.js";

export function normalizeNickname(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

// 출석 날짜 규칙 — "오늘만"이 아니라 "그 주 안"(춘백 규칙)이다.
//   · 미래 금지
//   · 휴무일 금지
//   · 회원은 그 날짜가 속한 주의 일요일 마감까지만 (운영진은 잠기지 않음)
export function checkInDateError(requestedDate, serverToday, options = {}) {
  const { restDays, nowMs, admin } = options;
  if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return "날짜(YYYY-MM-DD)가 필요합니다.";
  if (requestedDate > serverToday) return "출석은 오늘 이후로 남길 수 없습니다.";
  const rest = restDays instanceof Set ? restDays : new Set(restDays || []);
  if (rest.has(requestedDate)) return "휴무일은 출석할 수 없습니다.";
  if (!admin && isMemberEditLocked(requestedDate, nowMs)) {
    return "이 주는 마감되어 회원은 출석을 고칠 수 없습니다.";
  }
  return "";
}

export function checkInBlockReason(model) {
  if (model.phase === "prep") return "0주차는 출석 집계에 넣지 않습니다.";
  if (model.phase === "race") return "대회 당일에는 훈련 출석이 없습니다.";
  if (model.phase === "after") return "시즌 훈련이 끝났습니다.";
  if (model.phase === "rest") return "휴무일은 출석할 수 없습니다.";
  if (model.phase !== "training" || !model.currentWeek) return "오늘은 훈련일이 아닙니다.";
  return "";
}

export function summarizeCheckIn(config, todayKey, records, restDays) {
  const model = buildHomeModel(config, todayKey, restDays);
  const derived = deriveSeason(config, restDays);
  const attended = new Set();
  for (const record of records || []) {
    if (record.kind !== "attend") continue;
    if (!countsTowardAttendance(derived, record.date)) continue;
    attended.add(record.date);
  }
  const weekDays = model.currentWeek && model.currentWeek.trainingDates
    ? model.currentWeek.trainingDates
    : (model.currentWeek && model.currentWeek.counted ? model.currentWeek.dates : []);
  const weekDates = new Set(weekDays);
  let weekScore = 0;
  for (const date of attended) {
    if (weekDates.has(date)) weekScore += 1;
  }
  const block = checkInBlockReason(model);
  const already = attended.has(todayKey);
  return {
    canCheckIn: block === "" && !already,
    already,
    reason: already ? "오늘 출석을 남겼습니다." : block,
    weekScore,
    weekGoal: model.currentWeek ? model.currentWeek.goal : null,
    seasonDays: attended.size,
    mileageVisibility: config.mileageVisibility || "private",
  };
}

export function buildAttendanceRecord(config, nickname, dateKey, restDays) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  const summary = summarizeCheckIn(config, dateKey, [], restDays);
  if (!summary.canCheckIn && summary.reason !== "오늘 출석을 남겼습니다.") {
    throw new Error(summary.reason || "cannot check in");
  }
  return {
    seasonId: config.id,
    nickname: name,
    date: dateKey,
    kind: "attend",
    score: 1,
  };
}
