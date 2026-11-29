// 동백 대회 기록 관리 (Must-have #6)
// 상태: 미입력, 예정, 완주, DNF, DNS, 기타
// 완주는 넷타임이 있고 2:00:00이 아니다.
// 기록 마감: 대회일(2027-03-21) + 7일 = 2027-03-28 24:00 KST
// 마감 후 회원 수정은 거부, 운영자 수정은 로그 보존

import { normalizeNickname } from "./checkin.js";
import { deriveSeason } from "./season.js";

export const RECORD_STATUSES = ["미입력", "예정", "완주", "DNF", "DNS", "기타"];
export const RECORD_DEADLINE = "2027-03-28";
export const RECORD_DEADLINE_TIME = "24:00";
export const RECORD_DEADLINE_ZONE = "Asia/Seoul";

const RACE_DATE = "2027-03-21";

export function recordDocId(seasonId, nickname) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  return `${seasonId}_${encodeURIComponent(name)}`;
}

export function parseTime(s) {
  // "2:30:45" or "2:30" → seconds
  if (!s || typeof s !== "string") return null;
  const parts = s.trim().split(":").map(Number);
  if (parts.some(isNaN) || parts.length > 3) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 3600 + parts[1] * 60;
  return null;
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function validateRecord({ nickname, status, netTime, goalTime, adminPw, todayKey }) {
  const name = normalizeNickname(nickname);
  if (!name) return { ok: false, error: "닉네임을 입력해 주세요." };

  if (!status || !RECORD_STATUSES.includes(status)) {
    return { ok: false, error: `상태는 ${RECORD_STATUSES.join(", ")} 중 하나여야 합니다.` };
  }

  if (status === "완주") {
    const net = parseTime(netTime);
    if (!net || net < 60) return { ok: false, error: "완주는 넷타임이 필요합니다 (최소 1분)." };
    if (net === 7200) return { ok: false, error: "완주 시간은 2:00:00이 아닙니다." };
  }

  const goal = parseTime(goalTime);
  if (goalTime && !goal) return { ok: false, error: "목표 시간 형식이 올바르지 않습니다." };

  // 마감 검사 (운영자 제외)
  if (!adminPw && todayKey) {
    const deadline = new Date(`${RECORD_DEADLINE}T${RECORD_DEADLINE_TIME}:00+09:00`);
    const today = new Date(`${todayKey}T00:00:00+09:00`);
    if (today > deadline) {
      return { ok: false, error: "기록 마감이 지났습니다. 운영자에게 문의해 주세요." };
    }
  }

  return { ok: true, nickname: name, status, netTime: status === "완주" ? parseTime(netTime) : null, goalTime: goal };
}

export function buildRecord(config, { nickname, status, netTime, goalTime, adminPw }) {
  const record = {
    seasonId: config.id,
    nickname,
    raceDate: RACE_DATE,
    status,
    netTime: netTime || null,
    goalTime: goalTime || null,
    goalMet: netTime && goalTime ? netTime <= goalTime : null,
    updatedAt: new Date().toISOString(),
  };
  if (adminPw) record.updatedBy = "operator";
  return record;
}

export function publicRecord(record) {
  return {
    nickname: record.nickname,
    status: record.status,
    netTime: record.netTime,
    netTimeDisplay: formatTime(record.netTime),
    goalTime: record.goalTime,
    goalMet: record.goalMet,
  };
}