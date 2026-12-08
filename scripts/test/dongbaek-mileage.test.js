const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek mileage (weekly)", async () => {
  const {
    monthKey, summarizeWeek, summarizeSeason, buildDistanceRecord, publicDistance,
    distanceDocId, validateWeeklyKmGoal, withWeekEntry, weekHistory,
  } = await import(path.join(__dirname, "../../functions/lib/dongbaek/mileage.js"));

  const weekDates = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
  const acts = [
    { date: "2026-12-15", dist: 10240 },
    { date: "2026-12-13", dist: 8200 },
    { date: "2026-12-11", dist: 15000 },
    { date: "2026-12-04", dist: 5000 },   // 지난 주(0주차)
    { date: "2026-11-30", dist: 3000 },   // 다른 주
  ];

  it("takes the month key from a date", () => {
    assert.equal(monthKey("2026-12-15"), "2026-12");
  });

  it("sums only the requested week's dates", () => {
    const w = summarizeWeek(acts, weekDates);
    assert.equal(w.km, 33.4);
    assert.equal(w.count, 3);
  });

  it("accepts a Set for week dates", () => {
    assert.equal(summarizeWeek(acts, new Set(weekDates)).count, 3);
  });

  it("sums the whole season", () => {
    assert.equal(summarizeSeason(acts).count, 5);
  });

  it("builds a week record keyed by season + nickname", () => {
    assert.equal(distanceDocId("dongbaek-2027", "가 람"), "dongbaek-2027_%EA%B0%80%20%EB%9E%8C");
    const rec = buildDistanceRecord("dongbaek-2027", "가람", { week: "2026-12-11", weekNumber: 1, km: 33.4, count: 3, goalKm: 30 });
    assert.equal(rec.week, "2026-12-11");
    assert.equal(rec.weekNumber, 1);
    assert.equal(rec.goalKm, 30);
  });

  it("marks achievement against the member's weekly goal", () => {
    const rec = buildDistanceRecord("dongbaek-2027", "가람", { week: "2026-12-11", weekNumber: 1, km: 33.4, count: 3, goalKm: 30 });
    const pub = publicDistance(rec, { goalKm: 30, currentWeek: "2026-12-11" });
    assert.equal(pub.km, 33.4);
    assert.equal(pub.goalKm, 30);
    assert.equal(pub.achieved, true);
    assert.equal(pub.progress, 1);
  });

  it("drops a stale (last-week) record to 0 for the current week", () => {
    const rec = buildDistanceRecord("dongbaek-2027", "가람", { week: "2026-12-04", weekNumber: 0, km: 20, count: 2, goalKm: 25 });
    const pub = publicDistance(rec, { goalKm: 25, currentWeek: "2026-12-11" });
    assert.equal(pub.km, 0);
    assert.equal(pub.achieved, false);
    assert.equal(pub.goalKm, 25);
  });

  it("uses the participant's default goal when the week record carries none", () => {
    const rec = { nickname: "가람", week: "", weekNumber: 0, km: 0, count: 0 };
    const pub = publicDistance(rec, { goalKm: 40, currentWeek: "2026-12-11" });
    assert.equal(pub.goalKm, 40);
    assert.equal(pub.achieved, false);
  });

  it("validates the weekly km goal", () => {
    assert.equal(validateWeeklyKmGoal("").weeklyKmGoal, 0);
    assert.equal(validateWeeklyKmGoal(30).weeklyKmGoal, 30);
    assert.equal(validateWeeklyKmGoal(-1).ok, false);
    assert.equal(validateWeeklyKmGoal(9999).ok, false);
  });

  it("stores each week's own goal and km in one record", () => {
    let rec = { weeks: withWeekEntry(null, { week: "2026-12-11", km: 33.4, count: 3, goalKm: 40 }) };
    rec = { weeks: withWeekEntry(rec, { week: "2026-12-18", km: 12, count: 1, goalKm: 25 }) };
    rec = { weeks: withWeekEntry(rec, { week: "2026-12-18", km: 28, count: 2 }) }; // 목표는 유지, km만 갱신
    assert.deepEqual(rec.weeks["2026-12-11"], { km: 33.4, count: 3, goalKm: 40 });
    assert.deepEqual(rec.weeks["2026-12-18"], { km: 28, count: 2, goalKm: 25 });
  });

  it("keeps the goal-only entry written when a member sets a goal", () => {
    const rec = { weeks: withWeekEntry(null, { week: "2026-12-11", goalKm: 30 }) };
    assert.deepEqual(rec.weeks["2026-12-11"], { km: 0, count: 0, goalKm: 30 });
  });

  it("exposes week history with a fallback goal", () => {
    const rec = { weeks: { "2026-12-11": { km: 33.4, count: 3, goalKm: 40 }, "2026-12-18": { km: 5, count: 1, goalKm: 0 } } };
    const h = weekHistory(rec, { fallbackGoalKm: 20 });
    assert.equal(h["2026-12-11"].goalKm, 40);
    assert.equal(h["2026-12-18"].goalKm, 20);
    assert.deepEqual(weekHistory(null), {});
  });
});
