// 동백 마감 스냅샷 (Must-have #7)
// 시즌 마감 시 출석 일수, 주간 미달, 목표 달성, PB 단축을 한 문서에 기록
// 카페인상은 재미 집계로 표시, CSV 내보내기 지원

import { buildHomeModel, deriveSeason, countsTowardAttendance } from "./season.js";
import { exceptionCountsForScore } from "./exception.js";
import { formatTime } from "./record.js";

export function snapshotDocId(seasonId) {
  return `${seasonId}_close`;
}

export function computeSnapshot(config, participants, attendanceRecords, exceptionRecords, raceRecords, restDays) {
  const derived = deriveSeason(config, restDays);
  const trainingSet = new Set(derived.trainingDates);

  // 출석 집계
  const byNickname = {};
  for (const p of participants) {
    const nick = p.nickname;
    byNickname[nick] = {
      nickname: nick,
      team: p.team || "",
      joinDate: p.joinDate,
      leaveDate: p.leaveDate || null,
      attendanceDays: 0,
      exceptionDays: 0,
      exceptionScore: 0,
      weekShortfalls: 0,
      raceStatus: "미입력",
      netTime: null,
      goalMet: null,
    };
  }

  // 출석 기록
  for (const a of attendanceRecords || []) {
    const nick = a.nickname;
    if (!byNickname[nick] || a.kind !== "attend") continue;
    if (!countsTowardAttendance(derived, a.date)) continue;
    byNickname[nick].attendanceDays += 1;
  }

  // 예외 기록 (승인된 예외만 점수로 센다). 예외는 날짜별 문서라 닉네임+날짜로 중복을 막는다.
  const seenExc = new Set();
  for (const e of exceptionRecords || []) {
    const nick = e.nickname;
    if (!byNickname[nick]) continue;
    if (!exceptionCountsForScore(e)) continue;
    for (const d of e.dates || []) {
      const key = nick + "|" + String(d).slice(0, 10);
      if (seenExc.has(key)) continue;
      seenExc.add(key);
      byNickname[nick].exceptionDays += 1;
      byNickname[nick].exceptionScore += 0.5;
    }
  }

  // 주간 미달 계산
  for (const week of derived.weeks) {
    if (week.number === 0) continue;
    for (const [nick, data] of Object.entries(byNickname)) {
      const weekAttends = (attendanceRecords || []).filter(
        (a) => a.nickname === nick && a.kind === "attend" && (week.trainingDates || week.dates).includes(a.date)
      ).length;
      const weekExceptions = (exceptionRecords || []).filter(
        (e) => e.nickname === nick && exceptionCountsForScore(e) && e.dates?.some((d) => week.dates.includes(d))
      ).length;
      const weekScore = weekAttends + weekExceptions * 0.5;
      const goal = Math.min(config.weeklyGoal, (week.trainingDates || week.dates).length);
      if (weekScore < goal) data.weekShortfalls += 1;
    }
  }

  // 대회 기록
  for (const r of raceRecords || []) {
    const nick = r.nickname;
    if (!byNickname[nick]) continue;
    byNickname[nick].raceStatus = r.status;
    byNickname[nick].netTime = r.netTime;
    byNickname[nick].goalMet = r.goalMet;
  }

  const rows = Object.values(byNickname);
  const sorted = rows.sort((a, b) => {
    // 출석 일수 내림차순 → 예외 일수 오름차순
    if (a.attendanceDays !== b.attendanceDays) return b.attendanceDays - a.attendanceDays;
    return (a.exceptionDays || 0) - (b.exceptionDays || 0);
  });

  return {
    seasonId: config.id,
    seasonName: config.name,
    raceName: config.raceName,
    raceDate: config.raceDate,
    day1: config.day1,
    recordDeadline: config.recordDeadline,
    computedAt: new Date().toISOString(),
    totalParticipants: participants.length,
    rows: sorted,
  };
}

export function snapshotToCsv(snapshot) {
  const headers = ["순위", "닉네임", "팀", "출석일", "예외일", "예외점수", "주간미달", "대회상태", "넷타임", "목표달성"];
  const rows = snapshot.rows.map((r, i) => [
    i + 1,
    r.nickname,
    r.team,
    r.attendanceDays,
    r.exceptionDays,
    r.exceptionScore,
    r.weekShortfalls,
    r.raceStatus,
    r.netTime ? formatTime(r.netTime) : "",
    r.goalMet === true ? "달성" : r.goalMet === false ? "미달성" : "",
  ]);
  return [headers, ...rows];
}

export function publicSnapshot(snapshot) {
  return {
    seasonId: snapshot.seasonId,
    seasonName: snapshot.seasonName,
    raceName: snapshot.raceName,
    computedAt: snapshot.computedAt,
    totalParticipants: snapshot.totalParticipants,
    rows: snapshot.rows.map((r) => ({
      nickname: r.nickname,
      team: r.team,
      attendanceDays: r.attendanceDays,
      exceptionDays: r.exceptionDays,
      exceptionScore: r.exceptionScore,
      weekShortfalls: r.weekShortfalls,
      raceStatus: r.raceStatus,
      netTimeDisplay: r.netTime ? formatTime(r.netTime) : "",
      goalMet: r.goalMet,
    })),
  };
}