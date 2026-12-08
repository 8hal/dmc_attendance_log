// 동백 가민 마일리지 — 도메인(순수).
// 원본 활동은 회원 본인에게만. 다른 회원에게는 "이번 주 누적 거리"만, 공개 동의자만(문서 06).
// 저장은 회원당 1건(키 = seasonId, nickname). 최신 주 값은 문서 상단에, 지난 주 값은 weeks 맵에 남긴다.
// 주 경계는 시즌 주차와 같다(day1 기준 7일). 0주차(준비 기간)는 집계에서 뺀다.

import { normalizeNickname } from "./checkin.js";

function round1(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

export function monthKey(dateKey) {
  return String(dateKey || "").slice(0, 7); // YYYY-MM
}

export function distanceDocId(seasonId, nickname) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  return `${seasonId}_${encodeURIComponent(name)}`;
}

// activities: [{ date: "YYYY-MM-DD", dist: meters, dur: seconds, type }]
// weekDates: 그 주에 속한 날짜 배열(또는 Set). 주 경계는 호출자가 시즌에서 파생해 넘긴다.
export function summarizeWeek(activities, weekDates) {
  const set = weekDates instanceof Set ? weekDates : new Set(weekDates || []);
  let meters = 0;
  let count = 0;
  for (const a of activities || []) {
    if (!a || !a.date) continue;
    if (!set.has(String(a.date).slice(0, 10))) continue;
    meters += Number(a.dist || 0);
    count += 1;
  }
  return { km: round1(meters / 1000), count };
}

// 지정한 달에 속한 활동만 합산(참고용).
export function summarizeMonth(activities, month) {
  let meters = 0;
  let count = 0;
  for (const a of activities || []) {
    if (!a || !a.date) continue;
    if (monthKey(a.date) !== month) continue;
    meters += Number(a.dist || 0);
    count += 1;
  }
  return { month, km: round1(meters / 1000), count };
}

export function summarizeSeason(activities) {
  let meters = 0;
  let count = 0;
  for (const a of activities || []) {
    if (!a || !a.date) continue;
    meters += Number(a.dist || 0);
    count += 1;
  }
  return { km: round1(meters / 1000), count };
}

// 최신 1주만 저장한다. week = 그 주의 시작일(YYYY-MM-DD), weekNumber = 시즌 주차.
export function buildDistanceRecord(seasonId, nickname, { week, weekNumber, km, count, goalKm, activities }) {
  const record = {
    seasonId,
    nickname: normalizeNickname(nickname),
    week: String(week || ""),
    weekNumber: Number(weekNumber) || 0,
    km: round1(km),
    count: Number(count) || 0,
    goalKm: Number(goalKm) || 0,
    updatedAt: new Date().toISOString(),
  };
  if (Array.isArray(activities)) {
    record.activities = activities.slice(0, 30).map((a) => ({
      date: String((a && a.date) || ""),
      type: String((a && a.type) || "러닝"),
      dist: Number((a && a.dist) || 0),
      dur: Number((a && a.dur) || 0),
    }));
  }
  return record;
}

// 주차별 기록(그 주의 km·목표)을 같은 문서에 남긴다 — 목표는 매주 바뀔 수 있으므로 그 주 값을 고정 저장한다.
// rec = 이전 문서(없으면 null). 반환 = 새 weeks 맵. 지정하지 않은 값은 이전 값을 유지한다.
export function withWeekEntry(rec, { week, km, count, goalKm }) {
  const key = String(week || "").slice(0, 10);
  if (!key) return (rec && rec.weeks) || {};
  const weeks = { ...((rec && rec.weeks) || {}) };
  const prev = weeks[key] || {};
  weeks[key] = {
    km: km === undefined ? round1(prev.km) : round1(km),
    count: count === undefined ? Number(prev.count) || 0 : Number(count) || 0,
    goalKm: goalKm === undefined ? Number(prev.goalKm) || 0 : Number(goalKm) || 0,
  };
  return weeks;
}

// weeks 맵 → { "YYYY-MM-DD": { km, count, goalKm } }. 목표가 없는 주는 fallbackGoalKm로 채운다.
export function weekHistory(rec, { fallbackGoalKm = 0 } = {}) {
  const weeks = (rec && rec.weeks) || {};
  const out = {};
  for (const [k, v] of Object.entries(weeks)) {
    out[k] = {
      km: round1(v && v.km),
      count: Number((v && v.count) || 0),
      goalKm: Number((v && v.goalKm) || fallbackGoalKm) || 0,
    };
  }
  return out;
}

// 다른 회원에게 나가는 형태. goalKm = 회원이 정한 주간 목표 거리(기본값).
// 그 주 기록에 목표가 함께 있으면 그 값을 우선한다(매주 변경 가능).
// currentWeek = 지금 주의 시작일. 기록이 이번 주 것이 아니면(지난 주) 이번 주 0으로 본다.
export function publicDistance(record, { goalKm = 0, currentWeek = null } = {}) {
  const fresh = currentWeek ? String(record.week || "") === currentWeek : true;
  const goal = Number((fresh ? record.goalKm : 0) || goalKm) || 0;
  const km = fresh ? Number(record.km) || 0 : 0;
  const count = fresh ? Number(record.count) || 0 : 0;
  const out = {
    nickname: record.nickname,
    week: record.week || null,
    weekNumber: Number(record.weekNumber) || 0,
    km: round1(km),
    count,
    goalKm: goal,
    achieved: goal > 0 && km >= goal,
    progress: goal > 0 ? Math.min(1, Math.round((km / goal) * 100) / 100) : 0,
    updatedAt: record.updatedAt || null,
  };
  if (fresh && Array.isArray(record.activities)) out.activities = record.activities;
  return out;
}

// 주간 목표 검증. 0이면 "미설정"으로 본다.
export const WEEKLY_KM_MAX = 500;
export function validateWeeklyKmGoal(value) {
  if (value === undefined || value === null || value === "") return { ok: true, weeklyKmGoal: 0 };
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return { ok: false, error: "주간 목표 거리는 0 이상 숫자여야 합니다." };
  if (num > WEEKLY_KM_MAX) return { ok: false, error: `주간 목표 거리는 ${WEEKLY_KM_MAX}km 이하여야 합니다.` };
  return { ok: true, weeklyKmGoal: Math.round(num * 10) / 10 };
}
