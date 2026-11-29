const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek check-in", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../dongbaek/season-config.js"));
  const { summarizeCheckIn, buildAttendanceRecord, checkInDateError } = await import(path.join(__dirname, "../../dongbaek/checkin.js"));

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

  it("rejects a check-in date that is not server today", () => {
    assert.equal(checkInDateError("2026-12-15", "2026-11-29"), "출석은 오늘만 남길 수 있습니다.");
    assert.equal(checkInDateError("2026-11-29", "2026-11-29"), "");
  });

  it("keeps the function copy inside the functions package", () => {
    const fs = require("node:fs");
    for (const name of ["season-config.js", "season.js", "checkin.js"]) {
      const hosted = fs.readFileSync(path.join(__dirname, "../../dongbaek", name));
      const deployed = fs.readFileSync(path.join(__dirname, "../../functions/lib/dongbaek", name));
      assert.equal(hosted.equals(deployed), true, name);
    }
  });

  it("refuses race day", () => {
    assert.throws(
      () => buildAttendanceRecord(DONGBAEK_SEASON, "홍길동", "2027-03-21"),
      /훈련 출석이 없습니다/
    );
  });
});
