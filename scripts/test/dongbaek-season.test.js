const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");

describe("dongbaek season", async () => {
  const season = await import(path.join(root, "dongbaek/season.js"));
  const { DONGBAEK_SEASON } = await import(path.join(root, "dongbaek/season-config.js"));

  // day1은 가안(자리표시)이거나 DONGBAEK_DAY1 오버라이드일 수 있다.
  // 기대값은 항상 day1에서 파생한다 — 그래야 어떤 가안으로도 테스트가 돈다.
  const day1 = DONGBAEK_SEASON.day1;
  const raceDate = DONGBAEK_SEASON.raceDate;
  const add = (key, n) => season.addDays(key, n);

  it("derives week 0, training days up to the day before the race, and no race-day slot", () => {
    const derived = season.deriveSeason(DONGBAEK_SEASON);
    assert.equal(derived.week0.start, add(day1, -7));
    assert.equal(derived.week0.end, add(day1, -1));
    assert.equal(derived.week0.dates.length, 7);
    assert.equal(derived.trainingDates[0], day1);
    assert.equal(derived.trainingDates.at(-1), add(raceDate, -1));
    assert.equal(derived.trainingDates.length, season.daysUntil(day1, raceDate));
    assert.equal(derived.trainingDates.includes(raceDate), false);
  });

  it("keeps week 0 out of attendance, weekly shortfall, and awards", () => {
    const derived = season.deriveSeason(DONGBAEK_SEASON);
    for (const day of derived.week0.dates) {
      assert.equal(season.countsTowardAttendance(derived, day), false);
      assert.equal(season.countsTowardWeeklyShortfall(derived, day), false);
      assert.equal(season.countsTowardAwards(derived, day), false);
    }
    assert.equal(season.countsTowardAttendance(derived, raceDate), false);
    assert.equal(season.countsTowardAwards(derived, day1), true);
    assert.equal(season.weekGoal(DONGBAEK_SEASON, derived.week0), null);
  });

  it("shifts every derived date when day 1 changes", () => {
    const original = season.deriveSeason(DONGBAEK_SEASON);
    const later = add(day1, 7);
    const shifted = season.deriveSeason({ ...DONGBAEK_SEASON, day1: later });
    assert.equal(shifted.week0.start, day1);
    assert.equal(shifted.week0.end, add(day1, 6));
    assert.equal(shifted.trainingDates[0], later);
    assert.equal(shifted.trainingDates.at(-1), original.trainingDates.at(-1));
    assert.equal(shifted.trainingDates.length, original.trainingDates.length - 7);
    assert.equal(shifted.trainingDates.includes(raceDate), false);
  });

  it("hides week 0 once week 1 has started", () => {
    assert.equal(season.showWeek0(add(day1, -1), day1), true);
    assert.equal(season.showWeek0(day1, day1), false);
    const before = season.buildHomeModel(DONGBAEK_SEASON, add(day1, -1));
    const after = season.buildHomeModel(DONGBAEK_SEASON, day1);
    assert.equal(before.showWeek0, true);
    assert.equal(after.showWeek0, false);
    assert.equal(after.dday.kind, "dday");
    assert.equal(after.dday.date, raceDate);
    assert.equal(after.weeks.some((week) => week.dates.includes(raceDate)), false);
  });

  it("states today as prep week or as a counted training day", () => {
    const prepDay = add(day1, -1);
    const prep = season.buildHomeModel(DONGBAEK_SEASON, prepDay);
    assert.equal(prep.statusLine, "0주차 · 베타 운영 기간");
    assert.equal(prep.ddayLabel, `D-${season.daysUntil(prepDay, raceDate)}`);
    assert.equal(prep.currentWeek.number, 0);
    assert.equal(prep.showWeek0, true);

    const runningDay = add(day1, 4);
    const running = season.buildHomeModel(DONGBAEK_SEASON, runningDay);
    assert.equal(running.statusLine, `1주차 · ${running.trainingDayCount}일 중 5일째`);
    assert.equal(running.ddayLabel, `D-${season.daysUntil(runningDay, raceDate)}`);
    assert.equal(running.currentWeek.number, 1);
    assert.equal(running.showWeek0, false);
  });

  it("calls only race day D-day, and the next day after the race", () => {
    const race = season.buildHomeModel(DONGBAEK_SEASON, raceDate);
    assert.equal(race.phase, "race");
    assert.equal(race.statusLine, "D-day");
    assert.equal(season.formatStatus(race), "D-day");
    assert.equal(race.currentWeek, null);

    const after = season.buildHomeModel(DONGBAEK_SEASON, add(raceDate, 1));
    assert.equal(after.phase, "after");
    assert.equal(after.statusLine, "대회 이후");
    assert.equal(after.ddayLabel, "D+1");
    assert.equal(after.phase === "race", false);
  });

  it("lowers a short week goal to the number of training days", () => {
    const short = { number: 1, dates: ["a", "b"], trainingDates: ["a", "b"] };
    assert.equal(season.weekGoal(DONGBAEK_SEASON, short), 2);
    const full = { number: 1, dates: ["a", "b", "c", "d", "e", "f", "g"], trainingDates: ["a", "b", "c", "d", "e", "f", "g"] };
    assert.equal(season.weekGoal(DONGBAEK_SEASON, full), DONGBAEK_SEASON.weeklyGoal);
    assert.equal(season.weekGoal(DONGBAEK_SEASON, { number: 0, dates: [], trainingDates: [] }), null);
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

  it("writes the day1 date only in the season config", () => {
    const files = ["season.js", "season-config.js", "app.js", "index.html"];
    const hits = files.filter((name) =>
      fs.readFileSync(path.join(root, "dongbaek", name), "utf8").includes("2026-12-21")
    );
    assert.deepEqual(hits, ["season-config.js"]);
  });

  it("pins the confirmed day1 and accepts a DONGBAEK_DAY1 override", () => {
    assert.match(DONGBAEK_SEASON.day1Confirmed, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(["confirmed", "override"].includes(DONGBAEK_SEASON.day1Status));
    assert.equal(DONGBAEK_SEASON.raceDate, "2027-03-21");
    // 1일째는 2026-12-21(월) 확정 — 시범운영 주(0주차)가 12-14~12-20, 정식 오픈이 12-21.
    assert.equal(DONGBAEK_SEASON.day1Confirmed, "2026-12-21");
    // 시즌 길이는 대회일까지 90일이다(춘백처럼 100일이 아니다).
    assert.equal(season.daysUntil(DONGBAEK_SEASON.day1Confirmed, DONGBAEK_SEASON.raceDate), 90);
  });
});
