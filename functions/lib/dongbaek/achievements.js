// 동백 주 풀출석 배지 — 그 주의 훈련일을 하루도 빠지지 않고 모두 출석한 주에 주는 동백꽃.
// perfectWeeks: 끝난 주 중 풀출석한 주 수(확정된 보상). currentPerfect: 이번 주 지금까지 빠짐없음.
// 그래픽 보상용 순수 계산.

import { deriveSeason } from "./season.js";

export const BADGE_LABEL = "풀출석";

export function computeWeeklyAchievements(config, { joinDate, leaveDate, attendedDates, todayKey, restDays } = {}) {
  const derived = deriveSeason(config, restDays);
  const attended = attendedDates instanceof Set ? attendedDates : new Set(attendedDates || []);
  const weeks = derived.weeks.filter((w) => w.number > 0);

  let perfectWeeks = 0;
  let currentWeekNumber = null;
  let currentPerfect = false;
  let currentMissing = 0;

  for (const week of weeks) {
    const dates = (week.trainingDates || week.dates).filter(
      (d) => (!joinDate || d >= joinDate) && (!leaveDate || d <= leaveDate)
    );
    if (dates.length === 0) continue;
    const elapsed = dates.filter((d) => d <= todayKey);
    if (elapsed.length === 0) continue;

    const missed = elapsed.filter((d) => !attended.has(d)).length;
    const isCurrent = todayKey >= week.start && todayKey <= week.end;
    const closed = todayKey > week.end;

    if (isCurrent) {
      currentWeekNumber = week.number;
      currentMissing = missed;
      currentPerfect = missed === 0;
    }
    if (closed && missed === 0) perfectWeeks += 1;
  }

  return {
    perfectWeeks,
    currentWeekNumber,
    currentPerfect,
    currentMissing,
    hasBadge: perfectWeeks > 0 || currentPerfect,
    badge: perfectWeeks > 0 ? "camellia" : null,
  };
}

export function publicAchievements(a) {
  if (!a) return null;
  return {
    badge: a.badge,
    label: BADGE_LABEL,
    perfectWeeks: a.perfectWeeks,
    currentWeekPerfect: a.currentPerfect === true,
    currentMissing: a.currentMissing,
    hasBadge: a.hasBadge === true,
  };
}
