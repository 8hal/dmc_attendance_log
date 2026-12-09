// 동백 주차 보드 — 회원의 주차별 출석 점수(시즌 전체). '주차 링' 뷰가 쓴다.
// 출석(attend) 1점 + 승인된 예외 0.5점. 마감(closed)·현재 주(current)·달성 여부를 함께 준다.
// 거리(마일리지)는 이 모듈이 모른다 — 최신 주 1건만 저장되므로 서버가 따로 붙인다.

import { normalizeNickname } from "./checkin.js";
import { deriveSeason, kstDateKey } from "./season.js";
import { exceptionCountsForScore } from "./exception.js";
import { isWeekClosed } from "./fine.js";

export function buildWeekBoard(config, { nickname, attendance, exceptions, todayKey, restDays } = {}) {
  const nick = normalizeNickname(nickname);
  const today = todayKey || kstDateKey();
  const weeks = deriveSeason(config, restDays).weeks.filter((w) => w.number > 0);

  const attended = new Set(
    (attendance || [])
      .filter((a) => a && normalizeNickname(a.nickname) === nick && a.kind === "attend")
      .map((a) => String(a.date || "").slice(0, 10))
  );
  const excused = new Set();
  for (const e of exceptions || []) {
    if (!e || normalizeNickname(e.nickname) !== nick) continue;
    if (!exceptionCountsForScore(e)) continue;
    for (const d of e.dates || []) excused.add(String(d).slice(0, 10));
  }

  const defaultGoal = Number(config.weeklyGoal) || 3;
  return weeks.map((w) => {
    let score = 0;
    for (const d of w.trainingDates || w.dates) {
      if (attended.has(d)) score += 1;
      else if (excused.has(d)) score += 0.5;
    }
    score = Math.round(score * 10) / 10;
    const goal = Math.min(defaultGoal, (w.trainingDates || w.dates).length) || defaultGoal;
    const closed = isWeekClosed(w, today);
    const current = today >= w.start && today <= w.end;
    return {
      number: w.number,
      start: w.start,
      end: w.end,
      goal,
      score,
      closed,
      current,
      achieved: score >= goal,
    };
  });
}
