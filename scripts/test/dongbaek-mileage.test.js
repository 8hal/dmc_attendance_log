const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek mileage (weekly)", async () => {
  const {
    monthKey, summarizeWeek, summarizeSeason, buildDistanceRecord, publicDistance,
    distanceDocId, validateWeeklyKmGoal, withWeekEntry, weekHistory,
    validateManualDistance, withManualDay, manualWeek, publicManual, garminToActivities, isRunningActivity,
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

  it("normalizes garmin activity docs into activities (date = startTimeLocal 앞 10자)", () => {
    const rows = [
      { startTimeLocal: "2026-12-22T05:21:59.000Z", activityType: "RUNNING", distanceInMeters: 33400, durationInSeconds: 5857 },
      { startTimeInSeconds: 1797193319, distanceInMeters: 18238.51, durationInSeconds: 5857 },
      { startTimeLocal: "bad", distanceInMeters: 1 }, // 날짜 없음 → 제외
    ];
    const a = garminToActivities(rows);
    assert.equal(a.length, 2);
    assert.equal(a[0].date, "2026-12-22");
    assert.equal(a[0].dist, 33400);
    assert.equal(a[0].type, "RUNNING");
    assert.equal(a[1].date, new Date(1797193319 * 1000).toISOString().slice(0, 10));
    assert.equal(a[1].type, "러닝"); // 종목 없으면 기본
  });

  it("counts running activities only — swimming·strength·cycling are excluded", () => {
    assert.equal(isRunningActivity("RUNNING"), true);
    assert.equal(isRunningActivity("TRAIL_RUNNING"), true);
    assert.equal(isRunningActivity("TREADMILL_RUNNING"), true);
    assert.equal(isRunningActivity("ULTRA_RUN"), true);
    assert.equal(isRunningActivity("LAP_SWIMMING"), false);
    assert.equal(isRunningActivity("STRENGTH_TRAINING"), false);
    assert.equal(isRunningActivity("CYCLING"), false);
    assert.equal(isRunningActivity(""), true); // 종류 미기록(옛 문서)은 러닝으로 본다

    const a = garminToActivities([
      { startTimeLocal: "2026-12-15T05:00:00.000Z", activityType: "RUNNING", distanceInMeters: 12140, durationInSeconds: 3506 },
      { startTimeLocal: "2026-12-15T21:00:00.000Z", activityType: "LAP_SWIMMING", distanceInMeters: 600, durationInSeconds: 734 },
      { startTimeLocal: "2026-12-14T21:00:00.000Z", activityType: "LAP_SWIMMING", distanceInMeters: 300, durationInSeconds: 281 },
      { startTimeLocal: "2026-12-14T09:00:00.000Z", activityType: "STRENGTH_TRAINING", distanceInMeters: 0, durationInSeconds: 1764 },
      { startTimeLocal: "2026-12-16T06:00:00.000Z", activityType: "TRAIL_RUNNING", distanceInMeters: 8000, durationInSeconds: 3600 },
    ]);
    assert.equal(a.length, 2);
    const wk = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];
    const sum = summarizeWeek(a, wk);
    assert.equal(sum.km, 20.1);
    assert.equal(sum.count, 2);
  });

  it("derives the week km from garmin activities only for that week", () => {
    const a = garminToActivities([
      { startTimeLocal: "2026-12-22T05:00:00.000Z", distanceInMeters: 33400 },
      { startTimeLocal: "2026-12-29T05:00:00.000Z", distanceInMeters: 5000 }, // 다음 주
    ]);
    const wk = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
    assert.equal(summarizeWeek(a, wk).km, 33.4);
    assert.equal(summarizeWeek(a, wk).count, 1);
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

  // ─── 수동 거리 (가민 미연동) ───
  it("validates manual distance input", () => {
    assert.equal(validateManualDistance({ km: 5.2, dur: 1800 }).ok, true);
    assert.equal(validateManualDistance({ km: 5.2, dur: 1800 }).km, 5.2);
    assert.equal(validateManualDistance({ km: -1 }).ok, false);
    assert.equal(validateManualDistance({ km: 999 }).ok, false);
  });

  it("adds, updates, and clears a manual day", () => {
    let rec = { manual: withManualDay(null, "2026-12-15", { km: 5.2, dur: 1800 }) };
    assert.equal(rec.manual["2026-12-15"].km, 5.2);
    rec = { manual: withManualDay(rec, "2026-12-15", { km: 7 }) };
    assert.equal(rec.manual["2026-12-15"].km, 7);
    assert.equal(rec.manual["2026-12-15"].dur, 0);
    rec = { manual: withManualDay(rec, "2026-12-15", { km: 0 }) };
    assert.equal(rec.manual["2026-12-15"], undefined);
  });

  it("sums manual days within the week only", () => {
    const manual = {
      "2026-12-15": { km: 5.2, dur: 1800 },
      "2026-12-13": { km: 8, dur: 2400 },
      "2026-12-04": { km: 10 },
    };
    const w = manualWeek(manual, weekDates);
    assert.equal(w.km, 13.2);
    assert.equal(w.count, 2);
    assert.equal(w.activities[0].type, "직접 입력");
  });

  it("exports manual distance as public by default", () => {
    const rec = { nickname: "가람", manual: { "2026-12-15": { km: 5.2, dur: 1800 } }, updatedAt: "x" };
    const pm = publicManual(rec, { weekDates, goalKm: 10 });
    assert.equal(pm.source, "manual");
    assert.equal(pm.km, 5.2);
    assert.equal(pm.achieved, false);
    assert.equal(pm.progress, 0.52);
  });
});
