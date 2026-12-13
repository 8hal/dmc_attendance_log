// 동백 참가 관리
// 참가 문서는 seasonId, 닉네임, 합류일, 이탈일(선택), 팀을 가진다.
// 출석률 분모와 주간 미달 주는 합류 다음 훈련일부터 이탈 전날까지다.

import { normalizeNickname } from "./checkin.js";
import { parseTime } from "./record.js";

export const MOTTO_MAX = 60;
// '기타' 대회 이름 입력 최대 길이 (춘백 goalRaceNote 와 같은 규칙).
export const RACE_NOTE_MAX = 80;

// 가입 때 작성하는 목표. 목표 기록·PB는 "H:MM:SS" 또는 "MM:SS" 문자열, 각오는 한 줄.
// 목표 대회는 회원마다 다를 수 있다 — 시즌 문서의 goalRaceOptions 중 하나(기본 동아마라톤).
// goalRace 가 '기타'면 raceNote 에 대회 이름을 받는다(그 외에는 무시).
export function validateGoal({ goalTime, pb, motto, goalRace, raceNote, options, defaultRace } = {}) {
  const goal = goalTime ? parseTime(goalTime) : null;
  if (goalTime && !goal) return { ok: false, error: "목표 기록 형식이 올바르지 않습니다. 예: 3:30:00" };
  const pbSec = pb ? parseTime(pb) : null;
  if (pb && !pbSec) return { ok: false, error: "PB 형식이 올바르지 않습니다. 예: 2:54:53" };
  const text = String(motto || "").trim();
  if (text.length > MOTTO_MAX) return { ok: false, error: `각오는 최대 ${MOTTO_MAX}자입니다.` };
  const opts = Array.isArray(options) && options.length ? options : ["동아마라톤", "기타"];
  const fallback = defaultRace || opts[0];
  const race = String(goalRace || "").trim() || fallback;
  if (!opts.includes(race)) return { ok: false, error: `목표 대회는 ${opts.join(", ")} 중 하나여야 합니다.` };
  const note = String(raceNote || "").trim();
  if (note.length > RACE_NOTE_MAX) return { ok: false, error: `대회 이름은 최대 ${RACE_NOTE_MAX}자입니다.` };
  return { ok: true, goalTime: goal, pb: pbSec, motto: text, goalRace: race, goalRaceNote: race === "기타" ? note || null : null };
}

export function participantDocId(seasonId, nickname) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  return `${seasonId}_${encodeURIComponent(name)}`;
}

export function buildParticipantRecord(config, { nickname, joinDate, team, leaveDate, goalTime, pb, motto, goalRace, goalRaceNote, distancePublic, weeklyKmGoal }) {
  const name = normalizeNickname(nickname);
  if (!name) throw new Error("nickname required");
  if (!joinDate) throw new Error("joinDate required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(joinDate)) throw new Error("joinDate must be YYYY-MM-DD");
  if (leaveDate && !/^\d{4}-\d{2}-\d{2}$/.test(leaveDate)) throw new Error("leaveDate must be YYYY-MM-DD");
  if (leaveDate && leaveDate < joinDate) throw new Error("leaveDate must be on or after joinDate");
  const validTeams = ["T1", "T2", "T3", "T4", "T5", "S"];
  if (team && !validTeams.includes(team)) throw new Error(`team must be one of ${validTeams.join(", ")}`);
  return {
    seasonId: config.id,
    nickname: name,
    joinDate,
    team: team || null,
    leaveDate: leaveDate || null,
    goalTime: goalTime || null,
    pb: pb || null,
    motto: motto || null,
    goalRace: goalRace || config.defaultGoalRace || "동아마라톤",
    goalRaceNote: goalRace === "기타" && goalRaceNote ? String(goalRaceNote).trim() : null,
    distancePublic: distancePublic === true,
    weeklyKmGoal: Number(weeklyKmGoal) || 0,
    joinedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function isActiveParticipant(participant, referenceDate) {
  if (!participant) return false;
  if (participant.leaveDate && participant.leaveDate <= referenceDate) return false;
  if (participant.joinDate > referenceDate) return false;
  return true;
}

export function publicParticipant(record) {
  return {
    nickname: record.nickname,
    team: record.team || null,
    joinDate: record.joinDate,
    leaveDate: record.leaveDate || null,
    goalTime: record.goalTime || null,
    pb: record.pb || null,
    motto: record.motto || null,
    goalRace: record.goalRace || null,
    goalRaceNote: record.goalRaceNote || null,
    distancePublic: record.distancePublic === true,
    weeklyKmGoal: Number(record.weeklyKmGoal) || 0,
    active: !record.leaveDate || record.leaveDate >= record.joinDate,
  };
}