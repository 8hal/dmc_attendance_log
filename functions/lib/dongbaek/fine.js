// 동백 벌금 관리
// 주간 3점 미달 = 벌금. 주 마감 시점(마지막 훈련일 다음날 00:00 KST)에 정산해 회원에게 알린다.
// 금액 = 시즌 문서 finePolicy.perWeek × 미달 주 수. 계좌도 시즌 문서에서 온다.
// 승인된 예외(0.5점)만 센다. 아직 닫히지 않은 주는 미달로 세지 않는다.

import { normalizeNickname } from "./checkin.js";
import { deriveSeason, weekGoal, addDays, kstDateKey } from "./season.js";
import { exceptionCountsForScore } from "./exception.js";

export function fineDocId(seasonId, nickname) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  return `${seasonId}_${encodeURIComponent(name)}`;
}

// 그 주가 닫히는 날(마지막 훈련일 다음날). 이 날 00:00 KST 부터 정산 대상이다.
export function weekCloseKey(week) {
  return addDays(week.end, 1);
}

export function isWeekClosed(week, todayKey) {
  return todayKey >= weekCloseKey(week);
}

// 참가자 구간(합류~이탈)에 드는 날짜인가
function inWindow(dateKey, joinDate, leaveDate) {
  if (joinDate && dateKey < joinDate) return false;
  if (leaveDate && dateKey > leaveDate) return false;
  return true;
}

// 시즌 전체 정산 — 참가자별 주간 점수·미달 주 수·청구액.
export function calculateFines(config, attendanceRecords, exceptionRecords, participants, { todayKey } = {}) {
  const today = todayKey || kstDateKey();
  const derived = deriveSeason(config);
  const weeks = derived.weeks.filter((w) => w.number > 0);
  const policy = config.finePolicy || {};
  const perWeek = Number(policy.perWeek) || 0;

  const members = (participants || []).map((p) => {
    const nick = normalizeNickname(p.nickname);
    const joinDate = p.joinDate || null;
    const leaveDate = p.leaveDate || null;

    const attendDates = new Set(
      (attendanceRecords || [])
        .filter((a) => a.nickname === nick && a.kind === "attend")
        .map((a) => a.date)
    );
    const exceptionDates = new Set();
    for (const e of exceptionRecords || []) {
      if (e.nickname !== nick) continue;
      if (!exceptionCountsForScore(e)) continue; // 승인된 예외만 점수로 센다
      for (const d of e.dates || []) exceptionDates.add(d);
    }

    const weeklyScores = {};
    const shortfallWeekNumbers = [];
    for (const week of weeks) {
      const dates = week.dates.filter((d) => inWindow(d, joinDate, leaveDate));
      if (dates.length === 0) {
        weeklyScores[week.number] = null; // 이 회원의 구간 밖 주는 집계하지 않는다
        continue;
      }
      let score = 0;
      for (const d of dates) {
        if (attendDates.has(d)) score += 1;
        else if (exceptionDates.has(d)) score += 0.5;
      }
      weeklyScores[week.number] = score;
      if (!isWeekClosed(week, today)) continue; // 아직 안 닫힌 주는 미달로 세지 않는다
      const goal = Math.min(config.weeklyGoal || 3, dates.length);
      if (score < goal) shortfallWeekNumbers.push(week.number);
    }

    const shortfallWeeks = shortfallWeekNumbers.length;
    return {
      nickname: nick,
      team: p.team || "",
      joinDate,
      leaveDate,
      weeklyScores,
      shortfallWeekNumbers,
      shortfallWeeks,
      amount: shortfallWeeks * perWeek,
    };
  });

  return {
    seasonId: config.id,
    computedAt: new Date().toISOString(),
    weeklyGoal: config.weeklyGoal || 3,
    perWeek,
    currency: policy.currency || "KRW",
    account: policy.account || { bank: "", number: "", holder: "" },
    weeks: weeks.map((w) => ({
      number: w.number,
      start: w.start,
      end: w.end,
      goal: weekGoal(config, w),
      closed: isWeekClosed(w, today),
    })),
    members,
  };
}

// 방금 닫힌 주(오늘 닫힌 주)만 골라낸다 — 정산 함수가 쓴다.
export function weeksClosedOn(config, todayKey) {
  const derived = deriveSeason(config);
  return derived.weeks.filter((w) => w.number > 0 && weekCloseKey(w) === todayKey);
}

export function buildFineRecord(config, { nickname, shortfallWeeks, amount, weeks, note, account, adminPw }) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error("amount must be positive");
  const policy = config.finePolicy || {};
  const record = {
    seasonId: config.id,
    nickname: name,
    shortfallWeeks: shortfallWeeks || 0,
    amount: amt,
    currency: policy.currency || "KRW",
    account: account || policy.account || { bank: "", number: "", holder: "" },
    weeks: Array.isArray(weeks) ? weeks : [],
    status: "due", // due | paid
    paid: false,
    paidAt: null,
    notifiedAt: null,
    note: note || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (adminPw) record.createdBy = "operator";
  return record;
}

export function markNotified(record, at) {
  return { ...record, notifiedAt: at || new Date().toISOString(), updatedAt: new Date().toISOString() };
}

export function markPaid(record, paidAt) {
  return { ...record, paid: true, status: "paid", paidAt: paidAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}

export function publicFine(record) {
  return {
    nickname: record.nickname,
    shortfallWeeks: record.shortfallWeeks,
    shortfallWeekNumbers: record.shortfallWeekNumbers || [],
    amount: record.amount,
    currency: record.currency || "KRW",
    account: record.account || null,
    weeks: record.weeks || [],
    status: record.status || (record.paid ? "paid" : "due"),
    paid: record.paid === true,
    paidAt: record.paidAt || null,
    notifiedAt: record.notifiedAt || null,
    note: record.note || "",
  };
}

export function publicFinePolicy(config) {
  const p = config.finePolicy || {};
  return {
    enabled: p.enabled !== false,
    perWeek: Number(p.perWeek) || 0,
    currency: p.currency || "KRW",
    settle: p.settle || "week-close",
    channels: p.channels || ["app"],
    account: p.account || { bank: "", number: "", holder: "" },
  };
}

// 회원 화면에 그대로 쓸 수 있는 안내(금액·계좌 문구 포함)
export function fineNotice(record) {
  const p = publicFine(record);
  const a = p.account || {};
  const accountDisplay = a.number ? `${a.bank || ""} ${a.number}${a.holder ? ` (${a.holder})` : ""}`.trim() : "계좌 미등록";
  const amountDisplay = `${Number(p.amount || 0).toLocaleString("ko-KR")}원`;
  return {
    ...p,
    amountDisplay,
    accountDisplay,
    message: p.paid
      ? `납부 완료 · ${amountDisplay}`
      : `미달 ${p.shortfallWeeks}주 · ${amountDisplay} · ${accountDisplay}`,
  };
}
