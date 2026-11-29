const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek check-in", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../dongbaek/season-config.js"));
  const { summarizeCheckIn, buildAttendanceRecord } = await import(path.join(__dirname, "../../dongbaek/checkin.js"));

  it("blocks week 0 and allows a counted training day", () => {
    const prep = summarizeCheckIn(DONGBAEK_SEASON, "2026-12-10", []);
    assert.equal(prep.canCheckIn, false);
    assert.equal(prep.weekGoal, null);

    const day = summarizeCheckIn(DONGBAEK_SEASON, "2026-12-15", []);
    assert.equal(day.canCheckIn, true);
    assert.equal(day.weekGoal, 3);
    assert.equal(day.weekScore, 0);
  });

  it("counts a saved attendance day once and ignores week 0", () => {
    const summary = summarizeCheckIn(DONGBAEK_SEASON, "2026-12-15", [
      { date: "2026-12-15", kind: "attend" },
      { date: "2026-12-15", kind: "attend" },
      { date: "2026-12-10", kind: "attend" },
    ]);
    assert.equal(summary.already, true);
    assert.equal(summary.canCheckIn, false);
    assert.equal(summary.weekScore, 1);
    assert.equal(summary.seasonDays, 1);
  });

  it("stores attendance without an exception note", () => {
    const record = buildAttendanceRecord(DONGBAEK_SEASON, "  홍 길동  ", "2026-12-15");
    assert.deepEqual(record, {
      seasonId: "dongbaek-2027",
      nickname: "홍 길동",
      date: "2026-12-15",
      kind: "attend",
      score: 1,
    });
    assert.equal(DONGBAEK_SEASON.mileageVisibility, "private");
  });

  it("refuses race day", () => {
    assert.throws(
      () => buildAttendanceRecord(DONGBAEK_SEASON, "홍길동", "2027-03-21"),
      /훈련 출석이 없습니다/
    );
  });
});
