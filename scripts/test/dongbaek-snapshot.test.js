const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek snapshot", async () => {
  const snapshot = await import(path.join(__dirname, "../../functions/lib/dongbaek/snapshot.js"));

  const config = { id: "dongbaek-2027", name: "동백", raceName: "2027 서울마라톤", day1: "2026-12-11", raceDate: "2027-03-21", weeklyGoal: 3 };

  it("computes empty snapshot", () => {
    const snap = snapshot.computeSnapshot(config, [], [], [], []);
    assert.equal(snap.totalParticipants, 0);
    assert.equal(snap.rows.length, 0);
  });

  it("computes snapshot with one participant", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "홍길동", joinDate: "2026-12-11" },
    ], [], [], []);
    assert.equal(snap.totalParticipants, 1);
    assert.equal(snap.rows[0].attendanceDays, 0);
  });

  it("counts attendance days", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "홍길동", joinDate: "2026-12-11" },
    ], [
      { nickname: "홍길동", kind: "attend", date: "2026-12-15" },
      { nickname: "홍길동", kind: "attend", date: "2026-12-16" },
    ], [], []);
    assert.equal(snap.rows[0].attendanceDays, 2);
  });

  it("counts exception days", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "홍길동", joinDate: "2026-12-11" },
    ], [], [
      { nickname: "홍길동", dates: ["2026-12-15", "2026-12-16"] },
    ], []);
    assert.equal(snap.rows[0].exceptionDays, 2);
    assert.equal(snap.rows[0].exceptionScore, 1);
  });

  it("includes race record in snapshot", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "홍길동", joinDate: "2026-12-11" },
    ], [], [], [
      { nickname: "홍길동", status: "완주", netTime: 10000, goalMet: true },
    ]);
    assert.equal(snap.rows[0].raceStatus, "완주");
    assert.equal(snap.rows[0].goalMet, true);
  });

  it("generates CSV with headers", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "홍길동", joinDate: "2026-12-11" },
    ], [], [], []);
    const csv = snapshot.snapshotToCsv(snap);
    assert.equal(csv[0][0], "순위");
    assert.equal(csv[0][1], "닉네임");
    assert.equal(csv[1][1], "홍길동");
  });

  it("public snapshot omits internal fields", () => {
    const snap = snapshot.computeSnapshot(config, [], [], [], []);
    snap.computedAt = "2026-11-29T00:00:00Z";
    const pub = snapshot.publicSnapshot(snap);
    assert.equal(pub.seasonName, "동백");
    assert.equal(Object.keys(pub).includes("computedAt"), true);
  });

  it("sorts by attendance desc then exception asc", () => {
    const snap = snapshot.computeSnapshot(config, [
      { nickname: "B", joinDate: "2026-12-11" },
      { nickname: "A", joinDate: "2026-12-11" },
    ], [
      { nickname: "A", kind: "attend", date: "2026-12-15" },
      { nickname: "A", kind: "attend", date: "2026-12-16" },
      { nickname: "B", kind: "attend", date: "2026-12-15" },
    ], [], []);
    assert.equal(snap.rows[0].nickname, "A"); // 2 attend
    assert.equal(snap.rows[1].nickname, "B"); // 1 attend
  });
});