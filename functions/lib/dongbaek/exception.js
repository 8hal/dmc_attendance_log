// 동백 예외 관리
// 예외 종류: 부상, 질병, 휴가, 경조사, 일정, 기타
// 예외는 0.5점. 사유 문장은 신청 문서에만 있고 운영자만 읽는다.
// 출석 문서와 팀 피드에는 종류와 0.5점만 있다.

import { normalizeNickname } from "./checkin.js";
import { deriveSeason, kstDateKey } from "./season.js";

export const EXCEPTION_KINDS = ["부상", "질병", "휴가", "경조사", "일정", "기타"];
export const EXCEPTION_MAX_SPAN = 14;
export const EXCEPTION_MAX_REASON = 200;
export const EXCEPTION_LOOKBACK = 7;
export const EXCEPTION_AHEAD = 7;

// 예외는 운영진 승인 뒤에만 점수(0.5)로 인정된다.
export const EXCEPTION_STATUS = ["pending", "approved", "rejected"];

// 승인된 예외만 점수로 센다. 상태 필드가 없던 옛 기록은 승인으로 본다(마이그레이션 호환).
export function exceptionCountsForScore(record) {
  if (!record) return false;
  return (record.status || "approved") === "approved";
}

export function approveException(record, { by, at } = {}) {
  return {
    ...record,
    status: "approved",
    approvedBy: by || "operator",
    approvedAt: at || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function rejectException(record, { by, at, note } = {}) {
  return {
    ...record,
    status: "rejected",
    approvedBy: by || "operator",
    approvedAt: at || new Date().toISOString(),
    reviewNote: note || null,
    updatedAt: new Date().toISOString(),
  };
}

export function exceptionDocId(seasonId, nickname, date) {
  const name = normalizeNickname(nickname);
  if (!name || !date) throw new Error("nickname and date required");
  return `${seasonId}_${encodeURIComponent(name)}_${date}`;
}

export function calendarDays(a, b) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export function shiftDate(iso, days) {
  const [y, m, d] = String(iso).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function validateExceptionRequest(config, { nickname, kind, dates, reason, todayKey, restDays }) {
  const name = normalizeNickname(nickname);
  if (!name) return { ok: false, error: "닉네임을 입력해 주세요." };

  if (!kind || !EXCEPTION_KINDS.includes(kind)) {
    return { ok: false, error: `예외 종류는 ${EXCEPTION_KINDS.join(", ")} 중 하나여야 합니다.` };
  }

  if (!Array.isArray(dates) || dates.length === 0) {
    return { ok: false, error: "예외 날짜를 하나 이상 선택해 주세요." };
  }

  const today = todayKey || kstDateKey();

  // 날짜 정렬 및 유효성 검사
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const sorted = [...new Set(dates)].filter((d) => iso.test(d)).sort();
  if (sorted.length === 0) return { ok: false, error: "유효한 날짜가 없습니다." };

  // 신청 창: 최근 7일(오늘 포함)부터 1주 앞까지 — 예외는 미리 신청한다(춘백 정책).
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first < shiftDate(today, -(EXCEPTION_LOOKBACK - 1))) {
    return { ok: false, error: `예외는 오늘부터 ${EXCEPTION_LOOKBACK}일 전까지만 신청할 수 있습니다.` };
  }
  if (last > shiftDate(today, EXCEPTION_AHEAD)) {
    return { ok: false, error: `예외는 오늘부터 ${EXCEPTION_AHEAD}일 앞까지만 신청할 수 있습니다.` };
  }

  // 최대 14일 범위
  const span = calendarDays(first, last);
  if (span > EXCEPTION_MAX_SPAN) return { ok: false, error: `예외 기간은 최대 ${EXCEPTION_MAX_SPAN}일입니다.` };

  // 사유 길이
  const rsn = String(reason || "").trim();
  if (rsn.length > EXCEPTION_MAX_REASON) return { ok: false, error: `사유는 최대 ${EXCEPTION_MAX_REASON}자입니다.` };

  // 훈련일만 허용
  const derived = deriveSeason(config, restDays);
  const trainingSet = new Set(derived.trainingDates);
  const validDates = sorted.filter((d) => trainingSet.has(d));
  if (validDates.length === 0) return { ok: false, error: "선택한 날짜 중 훈련일이 없습니다." };

  return { ok: true, nickname: name, kind, dates: validDates, reason: rsn, dateCount: validDates.length };
}

export function buildExceptionRecord(config, { nickname, kind, dates, reason }) {
  return {
    seasonId: config.id,
    nickname,
    kind,
    dates: [...dates].sort(),
    reason: reason || null,
    status: "pending",
    approvedBy: null,
    approvedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function publicException(record) {
  const counts = exceptionCountsForScore(record);
  return {
    id: record.id || null,
    nickname: record.nickname,
    kind: record.kind,
    dates: record.dates,
    dateCount: record.dates.length,
    status: record.status || "approved",
    counts,
    score: counts ? record.dates.length * 0.5 : 0,
    createdAt: record.createdAt,
  };
}

export function adminException(record) {
  return {
    ...publicException(record),
    reason: record.reason || null,
    approvedBy: record.approvedBy || null,
    approvedAt: record.approvedAt || null,
    reviewNote: record.reviewNote || null,
  };
}