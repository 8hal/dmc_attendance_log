const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek join / goal", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../functions/lib/dongbaek/season-config.js"));
  const { validateGoal, buildParticipantRecord, publicParticipant, MOTTO_MAX } = await import(
    path.join(__dirname, "../../functions/lib/dongbaek/participant.js")
  );

  it("parses goal time and PB, keeps motto", () => {
    const g = validateGoal({ goalTime: "3:30:00", pb: "2:54:53", motto: "  서브 3  " });
    assert.equal(g.ok, true);
    assert.equal(g.goalTime, 3 * 3600 + 30 * 60);
    assert.equal(g.pb, 2 * 3600 + 54 * 60 + 53);
    assert.equal(g.motto, "서브 3");
  });

  it("accepts an empty goal (all optional)", () => {
    const g = validateGoal({});
    assert.equal(g.ok, true);
    assert.equal(g.goalTime, null);
    assert.equal(g.pb, null);
    assert.equal(g.motto, "");
  });

  it("rejects a bad time format and a long motto", () => {
    assert.equal(validateGoal({ goalTime: "3시간" }).ok, false);
    assert.equal(validateGoal({ pb: "빠름" }).ok, false);
    assert.equal(validateGoal({ motto: "x".repeat(MOTTO_MAX + 1) }).ok, false);
  });

  it("stores the goal on the participant and exposes it publicly", () => {
    const rec = buildParticipantRecord(DONGBAEK_SEASON, {
      nickname: "가람", joinDate: "2026-12-11", goalTime: 12600, pb: 10493, motto: "서브 3",
    });
    assert.equal(rec.goalTime, 12600);
    assert.equal(rec.distancePublic, false);
    const pub = publicParticipant(rec);
    assert.equal(pub.goalTime, 12600);
    assert.equal(pub.motto, "서브 3");
    assert.equal(pub.distancePublic, false);
  });
});
