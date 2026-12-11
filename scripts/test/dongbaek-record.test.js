const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek record", async () => {
  const record = await import(path.join(__dirname, "../../functions/lib/dongbaek/record.js"));

  it("exports valid statuses", () => {
    assert.deepEqual(record.RECORD_STATUSES, ["미입력", "예정", "완주", "DNF", "DNS", "기타"]);
  });

  it("parses time strings to seconds", () => {
    assert.equal(record.parseTime("2:30:45"), 2 * 3600 + 30 * 60 + 45);
    assert.equal(record.parseTime("3:45:00"), 3 * 3600 + 45 * 60);
    assert.equal(record.parseTime(""), null);
    assert.equal(record.parseTime("abc"), null);
  });

  it("formats seconds to time string", () => {
    assert.equal(record.formatTime(0), "");
    assert.equal(record.formatTime(2 * 3600 + 30 * 60 + 45), "2:30:45");
    assert.equal(record.formatTime(3 * 3600 + 45 * 60), "3:45:00");
  });

  it("validates a complete record", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "완주", netTime: "3:15:00", todayKey: "2027-03-22" });
    assert.equal(result.ok, true);
    assert.equal(result.nickname, "홍길동");
    assert.equal(result.status, "완주");
  });

  it("rejects unknown status", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "완주안함" });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("상태"));
  });

  it("rejects incomplete without netTime", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "완주" });
    assert.equal(result.ok, false);
  });

  it("rejects 2:00:00 exactly", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "완주", netTime: "2:00:00" });
    assert.equal(result.ok, false);
  });

  it("accepts DNF without time", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "DNF", todayKey: "2027-03-22" });
    assert.equal(result.ok, true);
  });

  it("builds record with goal met calculation", () => {
    const r = record.buildRecord({ id: "dongbaek-2027" }, { nickname: "홍길동", status: "완주", netTime: 10000, goalTime: 10800 });
    assert.equal(r.goalMet, true);
    assert.equal(r.status, "완주");
  });

  it("builds record with goal not met", () => {
    const r = record.buildRecord({ id: "dongbaek-2027" }, { nickname: "홍길동", status: "완주", netTime: 12000, goalTime: 10800 });
    assert.equal(r.goalMet, false);
  });

  it("public record omits internal fields", () => {
    const r = record.buildRecord({ id: "dongbaek-2027" }, { nickname: "홍길동", status: "DNF" });
    const pub = record.publicRecord(r);
    assert.equal(pub.nickname, "홍길동");
    assert.equal(pub.status, "DNF");
    assert.equal(Object.keys(pub).includes("updatedAt"), false);
    assert.equal(Object.keys(pub).includes("seasonId"), false);
  });

  it("generates deterministic document ID", () => {
    const id = record.recordDocId("dongbaek-2027", "홍길동");
    assert.ok(id.startsWith("dongbaek-2027_"));
  });

  it("accepts DNS and does not require time", () => {
    const result = record.validateRecord({ nickname: "홍길동", status: "DNS", todayKey: "2027-03-22" });
    assert.equal(result.ok, true);
  });

  it("기록 마감은 시즌 문서에서 온다 — 소스 상수가 아니다", async () => {
    const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../dongbaek/season-config.js"));
    // 확정 시즌 마감(2027-03-28 24:00 KST) 뒤는 거부, 앞은 허용
    assert.equal(record.validateRecord({ nickname: "홍길동", status: "DNS", todayKey: "2027-04-01", config: DONGBAEK_SEASON }).ok, false);
    assert.equal(record.validateRecord({ nickname: "홍길동", status: "DNS", todayKey: "2027-03-22", config: DONGBAEK_SEASON }).ok, true);
    // 다른 시즌 설정을 주면 그 마감을 따른다(상수가 박혀 있지 않다는 증거)
    const other = { ...DONGBAEK_SEASON, recordDeadline: "2027-01-31" };
    assert.equal(record.validateRecord({ nickname: "홍길동", status: "DNS", todayKey: "2027-02-01", config: other }).ok, false);
    assert.equal(record.validateRecord({ nickname: "홍길동", status: "DNS", todayKey: "2027-01-30", config: other }).ok, true);
  });
});