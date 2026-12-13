const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek participant", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../dongbaek/season-config.js"));
  const participant = await import(path.join(__dirname, "../../functions/lib/dongbaek/participant.js"));

  it("builds a participant record with join date", () => {
    const record = participant.buildParticipantRecord(DONGBAEK_SEASON, {
      nickname: "  홍 길동  ",
      joinDate: "2026-12-11",
      team: "T1",
    });
    assert.equal(record.seasonId, "dongbaek-2027");
    assert.equal(record.nickname, "홍 길동");
    assert.equal(record.joinDate, "2026-12-11");
    assert.equal(record.team, "T1");
    assert.equal(record.leaveDate, null);
  });

  it("normalizes nickname whitespace", () => {
    const record = participant.buildParticipantRecord(DONGBAEK_SEASON, {
      nickname: "  홍 길동  ",
      joinDate: "2026-12-11",
    });
    assert.equal(record.nickname, "홍 길동");
  });

  it("rejects missing joinDate", () => {
    assert.throws(
      () => participant.buildParticipantRecord(DONGBAEK_SEASON, { nickname: "홍길동" }),
      /joinDate required/
    );
  });

  it("rejects invalid date format", () => {
    assert.throws(
      () => participant.buildParticipantRecord(DONGBAEK_SEASON, { nickname: "홍길동", joinDate: "2026/12/11" }),
      /joinDate must be YYYY-MM-DD/
    );
  });

  it("accepts leaveDate after joinDate", () => {
    const record = participant.buildParticipantRecord(DONGBAEK_SEASON, {
      nickname: "홍길동",
      joinDate: "2026-12-11",
      leaveDate: "2027-02-01",
    });
    assert.equal(record.leaveDate, "2027-02-01");
  });

  it("rejects leaveDate before joinDate", () => {
    assert.throws(
      () => participant.buildParticipantRecord(DONGBAEK_SEASON, {
        nickname: "홍길동",
        joinDate: "2026-12-11",
        leaveDate: "2026-12-10",
      }),
      /leaveDate must be on or after joinDate/
    );
  });

  it("rejects invalid team", () => {
    assert.throws(
      () => participant.buildParticipantRecord(DONGBAEK_SEASON, {
        nickname: "홍길동",
        joinDate: "2026-12-11",
        team: "T99",
      }),
      /team must be one of/
    );
  });

  it("allows null team", () => {
    const record = participant.buildParticipantRecord(DONGBAEK_SEASON, {
      nickname: "홍길동",
      joinDate: "2026-12-11",
    });
    assert.equal(record.team, null);
  });

  it("detects active participant before leaveDate", () => {
    const p = { nickname: "홍길동", joinDate: "2026-12-11" };
    assert.equal(participant.isActiveParticipant(p, "2027-03-01"), true);
  });

  it("detects inactive participant after leaveDate", () => {
    const p = { nickname: "홍길동", joinDate: "2026-12-11", leaveDate: "2027-02-01" };
    assert.equal(participant.isActiveParticipant(p, "2027-03-01"), false);
  });

  it("detects inactive participant before joinDate", () => {
    const p = { nickname: "홍길동", joinDate: "2026-12-11" };
    assert.equal(participant.isActiveParticipant(p, "2026-12-01"), false);
  });

  it("generates consistent document ID", () => {
    const id = participant.participantDocId("dongbaek-2027", "홍 길동");
    assert.ok(id.startsWith("dongbaek-2027_"));
    assert.ok(id.length > 30);
    // same input produces same output
    const id2 = participant.participantDocId("dongbaek-2027", "홍 길동");
    assert.equal(id, id2);
  });

  it("strips secrets from public participant", () => {
    const p = participant.publicParticipant({
      nickname: "홍길동",
      team: "T1",
      joinDate: "2026-12-11",
      leaveDate: null,
      joinedAt: "2026-11-29T00:00:00Z",
      updatedAt: "2026-11-29T00:00:00Z",
    });
    assert.equal(p.nickname, "홍길동");
    assert.equal(p.active, true);
    assert.equal(Object.keys(p).includes("joinedAt"), false);
    assert.equal(Object.keys(p).includes("updatedAt"), false);
  });

  it("목표 대회는 시즌 문서 옵션 중 하나 — 기본 동아마라톤", () => {
    const opts = DONGBAEK_SEASON.goalRaceOptions;
    assert.deepEqual(opts, ["동아마라톤", "기타"]);
    const def = participant.validateGoal({ goalTime: "3:30:00", pb: "3:00:00", motto: "끝까지", options: opts, defaultRace: DONGBAEK_SEASON.defaultGoalRace });
    assert.equal(def.ok, true);
    assert.equal(def.goalRace, "동아마라톤");
    const etc = participant.validateGoal({ goalTime: "3:30:00", pb: "3:00:00", motto: "끝까지", goalRace: "기타", options: opts, defaultRace: DONGBAEK_SEASON.defaultGoalRace });
    assert.equal(etc.goalRace, "기타");
    const bad = participant.validateGoal({ goalRace: "보스턴", options: opts, defaultRace: DONGBAEK_SEASON.defaultGoalRace });
    assert.equal(bad.ok, false);
    const rec = participant.buildParticipantRecord(DONGBAEK_SEASON, { nickname: "홍길동", joinDate: "2026-12-21", goalRace: "기타" });
    assert.equal(rec.goalRace, "기타");
  });

  it("'기타' 대회는 이름(goalRaceNote)을 함께 받고, 그 외에는 무시한다", () => {
    const opts = DONGBAEK_SEASON.goalRaceOptions;
    const base = { goalTime: "3:30:00", pb: "3:00:00", motto: "끝까지", options: opts, defaultRace: DONGBAEK_SEASON.defaultGoalRace };
    const etc = participant.validateGoal({ ...base, goalRace: "기타", raceNote: "  대구마라톤  " });
    assert.equal(etc.ok, true);
    assert.equal(etc.goalRaceNote, "대구마라톤");
    const etcEmpty = participant.validateGoal({ ...base, goalRace: "기타" });
    assert.equal(etcEmpty.goalRaceNote, null);
    // 동아마라톤을 골랐으면 이름은 저장하지 않는다
    const donga = participant.validateGoal({ ...base, goalRace: "동아마라톤", raceNote: "무시됨" });
    assert.equal(donga.goalRaceNote, null);
    // 기본(대회 미선택)도 동아마라톤 + 이름 없음
    const def = participant.validateGoal({ ...base });
    assert.equal(def.goalRace, "동아마라톤");
    assert.equal(def.goalRaceNote, null);
    // 이름이 너무 길면 거부
    const tooLong = participant.validateGoal({ ...base, goalRace: "기타", raceNote: "가".repeat(participant.RACE_NOTE_MAX + 1) });
    assert.equal(tooLong.ok, false);
    // 기록에도 반영된다
    const rec = participant.buildParticipantRecord(DONGBAEK_SEASON, { nickname: "홍길동", joinDate: "2026-12-21", goalRace: "기타", goalRaceNote: "대구마라톤" });
    assert.equal(rec.goalRaceNote, "대구마라톤");
    const recDonga = participant.buildParticipantRecord(DONGBAEK_SEASON, { nickname: "홍길동", joinDate: "2026-12-21", goalRace: "동아마라톤", goalRaceNote: "무시됨" });
    assert.equal(recDonga.goalRaceNote, null);
  });
});