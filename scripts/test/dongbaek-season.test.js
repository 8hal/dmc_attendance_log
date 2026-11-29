const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");

describe("dongbaek season", async () => {
  const season = await import(path.join(root, "dongbaek/season.js"));
  const { DONGBAEK_SEASON } = await import(path.join(root, "dongbaek/season-config.js"));

  it("derives week 0, 100 training days, and no race-day slot from the placeholder", () => {
    const derived = season.deriveSeason(DONGBAEK_SEASON);
    assert.equal(derived.week0.start, "2026-12-04");
    assert.equal(derived.week0.end, "2026-12-10");
    assert.equal(derived.week0.dates.length, 7);
    assert.equal(derived.trainingDates[0], DONGBAEK_SEASON.day1);
    assert.equal(derived.trainingDates.at(-1), "2027-03-20");
    assert.equal(derived.trainingDates.length, 100);
    assert.equal(derived.trainingDates.includes(DONGBAEK_SEASON.raceDate), false);
  });

  it("keeps week 0 out of attendance, weekly shortfall, and awards", () => {
    const derived = season.deriveSeason(DONGBAEK_SEASON);
    for (const day of derived.week0.dates) {
      assert.equal(season.countsTowardAttendance(derived, day), false);
      assert.equal(season.countsTowardWeeklyShortfall(derived, day), false);
      assert.equal(season.countsTowardAwards(derived, day), false);
    }
    assert.equal(season.countsTowardAttendance(derived, DONGBAEK_SEASON.raceDate), false);
    assert.equal(season.countsTowardAwards(derived, DONGBAEK_SEASON.day1), true);
    assert.equal(season.weekGoal(DONGBAEK_SEASON, derived.week0), null);
  });

  it("shifts every derived date when day 1 changes", () => {
    const original = season.deriveSeason(DONGBAEK_SEASON);
    const shifted = season.deriveSeason({ ...DONGBAEK_SEASON, day1: "2026-12-18" });
    assert.equal(shifted.week0.start, "2026-12-11");
    assert.equal(shifted.week0.end, "2026-12-17");
    assert.equal(shifted.trainingDates[0], "2026-12-18");
    assert.equal(shifted.trainingDates.at(-1), original.trainingDates.at(-1));
    assert.notEqual(shifted.trainingDates.length, original.trainingDates.length);
    assert.equal(shifted.trainingDates.includes(DONGBAEK_SEASON.raceDate), false);
  });

  it("hides week 0 once week 1 has started", () => {
    assert.equal(season.showWeek0("2026-12-10", DONGBAEK_SEASON.day1), true);
    assert.equal(season.showWeek0("2026-12-11", DONGBAEK_SEASON.day1), false);
    const before = season.buildHomeModel(DONGBAEK_SEASON, "2026-12-10");
    const after = season.buildHomeModel(DONGBAEK_SEASON, "2026-12-11");
    assert.equal(before.showWeek0, true);
    assert.equal(after.showWeek0, false);
    assert.equal(after.dday.kind, "dday");
    assert.equal(after.dday.date, DONGBAEK_SEASON.raceDate);
    assert.equal(after.weeks.some((week) => week.dates.includes(DONGBAEK_SEASON.raceDate)), false);
  });

  it("states today as prep week or as a counted training day", () => {
    const prep = season.buildHomeModel(DONGBAEK_SEASON, "2026-12-10");
    assert.equal(prep.statusLine, "0주차 준비 기간");
    assert.equal(prep.ddayLabel, "D-101");
    assert.equal(prep.currentWeek.number, 0);
    assert.equal(prep.showWeek0, true);

    const running = season.buildHomeModel(DONGBAEK_SEASON, "2026-12-15");
    assert.equal(running.statusLine, "1주차 · 100일 중 5일째");
    assert.equal(running.ddayLabel, "D-96");
    assert.equal(running.currentWeek.number, 1);
    assert.equal(running.showWeek0, false);
  });

  it("calls only race day D-day, and the next day after the race", () => {
    const race = season.buildHomeModel(DONGBAEK_SEASON, "2027-03-21");
    assert.equal(race.phase, "race");
    assert.equal(race.statusLine, "D-day");
    assert.equal(season.formatStatus(race), "D-day");
    assert.equal(race.currentWeek, null);

    const after = season.buildHomeModel(DONGBAEK_SEASON, "2027-03-22");
    assert.equal(after.phase, "after");
    assert.equal(after.statusLine, "대회 이후");
    assert.equal(after.ddayLabel, "D+1");
    assert.equal(after.phase === "race", false);
  });

  it("lowers a short week goal to the number of training days", () => {
    const model = season.buildHomeModel(DONGBAEK_SEASON, "2026-12-01");
    const last = model.weeks.at(-1);
    assert.equal(last.dates.length < DONGBAEK_SEASON.weeklyGoal, true);
    assert.equal(last.goal, last.dates.length);
    assert.equal(model.weeks[1].goal, DONGBAEK_SEASON.weeklyGoal);
  });

  it("does not put a name next to an exception reason", () => {
    const row = season.toPublicAttendanceRow({
      nickname: "홍길동",
      attended: false,
      score: 0.5,
      exceptionKind: "부상",
      exceptionNote: "무릎 인대 파열",
    });
    assert.deepEqual(row, {
      nickname: "홍길동",
      attended: false,
      score: 0.5,
      exceptionKind: "부상",
    });
    assert.equal(JSON.stringify(row).includes("무릎"), false);
  });

  it("writes the placeholder date only in the season config", () => {
    const files = ["season.js", "season-config.js", "app.js", "index.html"];
    const hits = files.filter((name) =>
      fs.readFileSync(path.join(root, "dongbaek", name), "utf8").includes("2026-12-11")
    );
    assert.deepEqual(hits, ["season-config.js"]);
  });
});
