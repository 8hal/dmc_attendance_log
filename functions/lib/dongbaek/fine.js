// 동백 벌금 관리
// 주간 3점 미달 = 벌금 1회. 운영자가 금액과 납부 상태를 관리한다.

import { normalizeNickname } from "./checkin.js";

export function fineDocId(seasonId, nickname) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  return `${seasonId}_${encodeURIComponent(name)}`;
}

export function calculateFines(config, attendanceRecords, exceptionRecords, participants) {
  // 주간별 출석 점수 계산
  const byNick = {};

  for (const p of participants) {
    byNick[p.nickname] = {
      nickname: p.nickname,
      team: p.team || "",
      weeklyScores: {},
      shortfallWeeks: 0,
      totalFine: 0,
    };
  }

  // 날짜별 week number를 찾기 위한 season 계산
  // 간단한 주차 계산: day1 기준
  const trainingDays = [];
  let d = new Date(config.day1);
  const raceD = new Date(config.raceDate);
  while (d < raceD) {
    const key = d.toISOString().slice(0, 10);
    trainingDays.push(key);
    d.setDate(d.getDate() + 1);
  }

  // 주차별로 그룹핑
  const weeks = [];
  for (let i = 0; i < trainingDays.length; i += 7) {
    const dates = trainingDays.slice(i, i + 7);
    weeks.push({ number: weeks.length + 1, dates, goal: Math.min(config.weeklyGoal || 3, dates.length) });
  }

  // 각 참가자의 주간 점수 계산
  for (const [nick, data] of Object.entries(byNick)) {
    const myAttends = new Set(
      (attendanceRecords || []).filter((a) => a.nickname === nick && a.kind === "attend").map((a) => a.date)
    );
    const myExceptions = new Set();
    for (const e of exceptionRecords || []) {
      if (e.nickname === nick) {
        for (const d of e.dates || []) myExceptions.add(d);
      }
    }

    for (const week of weeks) {
      let score = 0;
      for (const date of week.dates) {
        if (myAttends.has(date)) score += 1;
        else if (myExceptions.has(date)) score += 0.5;
      }
      data.weeklyScores[week.number] = score;
      if (score < week.goal) data.shortfallWeeks += 1;
    }
  }

  return {
    seasonId: config.id,
    computedAt: new Date().toISOString(),
    weeklyGoal: config.weeklyGoal || 3,
    weeks,
    members: Object.values(byNick),
  };
}

export function buildFineRecord(config, { nickname, shortfallWeeks, amount, note, adminPw }) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  if (!amount || amount <= 0) throw new Error("amount must be positive");

  const record = {
    seasonId: config.id,
    nickname: name,
    shortfallWeeks: shortfallWeeks || 0,
    amount,
    paid: false,
    paidAt: null,
    note: note || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (adminPw) record.createdBy = "operator";
  return record;
}

export function markPaid(record, paidAt) {
  return {
    ...record,
    paid: true,
    paidAt: paidAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function publicFine(record) {
  return {
    nickname: record.nickname,
    shortfallWeeks: record.shortfallWeeks,
    amount: record.amount,
    paid: record.paid === true,
    paidAt: record.paidAt || null,
    note: record.note || "",
  };
}