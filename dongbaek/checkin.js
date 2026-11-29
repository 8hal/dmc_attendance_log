import {
  buildHomeModel,
  countsTowardAttendance,
  deriveSeason,
} from "./season.js";

export function normalizeNickname(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function checkInDateError(requestedDate, serverToday) {
  if (requestedDate !== serverToday) return "출석은 오늘만 남길 수 있습니다.";
  return "";
}

export function checkInBlockReason(model) {
  if (model.phase === "prep") return "0주차는 출석 집계에 넣지 않습니다.";
  if (model.phase === "race") return "대회 당일에는 훈련 출석이 없습니다.";
  if (model.phase === "after") return "시즌 훈련이 끝났습니다.";
  if (model.phase !== "training" || !model.currentWeek) return "오늘은 훈련일이 아닙니다.";
  return "";
}

export function summarizeCheckIn(config, todayKey, records) {
  const model = buildHomeModel(config, todayKey);
  const derived = deriveSeason(config);
  const attended = new Set();
  for (const record of records || []) {
    if (record.kind !== "attend") continue;
    if (!countsTowardAttendance(derived, record.date)) continue;
    attended.add(record.date);
  }
  const weekDates = new Set(model.currentWeek && model.currentWeek.counted ? model.currentWeek.dates : []);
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

export function buildAttendanceRecord(config, nickname, dateKey) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  const summary = summarizeCheckIn(config, dateKey, []);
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
