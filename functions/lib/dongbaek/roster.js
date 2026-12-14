// 동백 명단(roster) — "다른 회원 출석 확인"용 공개 집계.
// 순위는 만들지 않는다. 닉네임·오늘 출석 여부·이번 주 점수·출석 일수·사진 수만 낸다.
// 예외는 종류(kind)만 내보내고 사유 문장은 절대 넣지 않는다.

import { normalizeNickname } from "./checkin.js";
import { deriveSeason, weekGoal, kstDateKey } from "./season.js";
import { exceptionCountsForScore } from "./exception.js";

function weekContaining(weeks, key) {
  return weeks.find((week) => key >= week.start && key <= week.end) || null;
}

export function buildRoster(config, { date, participants, attendance, exceptions, photos, todayKey, restDays } = {}) {
  const today = todayKey || kstDateKey();
  const day = date || today;
  const derived = deriveSeason(config, restDays);
  const rest = restDays instanceof Set ? restDays : new Set(restDays || []);
  const week = weekContaining(derived.weeks, day);
  const goal = week ? weekGoal(config, week) : null;
  // 이번 주 점수에 쓸 날짜 — 0주차(베타)도 7일을 그대로 쓴다(표시용).
  // 시즌 일수·벌금 같은 집계는 0주차를 계속 제외한다 — 여기선 weekScore(표시)만 살린다.
  const weekDates = new Set(week ? (week.number > 0 ? (week.trainingDates || week.dates) : week.dates) : []);

  const attByNick = new Map();
  for (const row of attendance || []) {
    if (!row || row.seasonId !== config.id || row.kind !== "attend") continue;
    const set = attByNick.get(row.nickname) || new Set();
    set.add(row.date);
    attByNick.set(row.nickname, set);
  }

  const excByNick = new Map();
  for (const ex of exceptions || []) {
    if (!ex || ex.seasonId !== config.id) continue;
    if (!exceptionCountsForScore(ex)) continue; // 승인된 예외만 팀 피드에 보인다
    const map = excByNick.get(ex.nickname) || new Map();
    for (const d of ex.dates || []) map.set(d, ex.kind);
    excByNick.set(ex.nickname, map);
  }

  const photoByNick = new Map();
  for (const p of photos || []) {
    if (!p || p.seasonId !== config.id) continue;
    photoByNick.set(p.nickname, (photoByNick.get(p.nickname) || 0) + 1);
  }

  const members = (participants || [])
    .filter((p) => p && p.seasonId === config.id)
    .filter((p) => !p.leaveDate || p.leaveDate >= day)
    .map((p) => {
      const nickname = normalizeNickname(p.nickname);
      const dates = attByNick.get(nickname) || new Set();
      const exc = excByNick.get(nickname) || new Map();
      let weekScore = 0;
      for (const d of weekDates) {
        if (dates.has(d)) weekScore += 1;
        else if (exc.has(d)) weekScore += 0.5;
      }
      // 이번 주 지금까지 지난 훈련일을 모두 출석했나 (주 풀출석)
      const weekElapsed = [...weekDates].filter((d) => d <= day);
      const weekPerfect = weekElapsed.length > 0 && weekElapsed.every((d) => dates.has(d));
      // 주간 출석 카드용 — 이번 주 요일별 상태(attend/exception/none/future).
      // 0주차(베타)도 요일 상태(weekDays)와 표시용 점수(weekScore)를 보여준다 — 집계는 제외.
      const weekDays = (week ? week.dates : []).map((d) => ({
        date: d,
        state: d > day ? "future" : rest.has(d) ? "rest" : dates.has(d) ? "attend" : exc.has(d) ? "exception" : "none",
      }));
      return {
        nickname,
        attendedToday: dates.has(day),
        exceptionToday: exc.has(day) ? exc.get(day) : null,
        weekScore,
        weekGoal: goal,
        weekPerfect,
        weekDays,
        seasonDays: dates.size,
        photoCount: photoByNick.get(nickname) || 0,
      };
    })
    .sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));

  const attended = members.filter((m) => m.attendedToday).length;
  return {
    date: day,
    week: week ? { number: week.number, start: week.start, end: week.end, goal } : null,
    members,
    summary: { attended, total: members.length, weekGoal: goal },
  };
}
