const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.join(__dirname, "../..");

describe("dongbaek weekly achievements (주 풀출석)", async () => {
  const ach = await import(path.join(root, "functions/lib/dongbaek/achievements.js"));
  const season = await import(path.join(root, "functions/lib/dongbaek/season.js"));
  const { DONGBAEK_SEASON: cfg } = await import(path.join(root, "functions/lib/dongbaek/season-config.js"));

  const day1 = cfg.day1;
  const add = (n) => season.addDays(day1, n);
  const week1 = [0, 1, 2, 3, 4, 5, 6].map(add); // 1주차 7일
  const run = (attended, todayKey, extra = {}) =>
    ach.computeWeeklyAchievements(cfg, { attendedDates: new Set(attended), todayKey, ...extra });

  it("blooms only when every elapsed day of the week is attended", () => {
    // 1주차 3일째까지: 3일 다 나옴 → 이번 주 풀출석(진행 중)
    const three = run(week1.slice(0, 3), add(2));
    assert.equal(three.currentPerfect, true);
    assert.equal(three.currentMissing, 0);
    assert.equal(three.perfectWeeks, 0); // 아직 주가 안 끝났다
    assert.equal(three.hasBadge, true);

    // 하루 빠지면 꽃이 사라진다
    const missed = run([week1[0], week1[2]], add(2));
    assert.equal(missed.currentPerfect, false);
    assert.equal(missed.currentMissing, 1);
    assert.equal(missed.hasBadge, false);
  });

  it("counts a perfect week once the week has closed", () => {
    // 1주차 7일 전부 출석, 2주차 시작 전
    const closed = run(week1, add(7));
    assert.equal(closed.perfectWeeks, 1);
    assert.equal(closed.badge, "camellia");

    // 6일만 나오면 풀출석이 아니다
    const six = run(week1.slice(0, 6), add(7));
    assert.equal(six.perfectWeeks, 0);
    assert.equal(six.badge, null);
  });

  it("accumulates perfect weeks across the season", () => {
    const week2 = [7, 8, 9, 10, 11, 12, 13].map(add);
    const r = run([...week1, ...week2], add(14));
    assert.equal(r.perfectWeeks, 2);
    assert.equal(r.currentWeekNumber, 3); // 3주차가 진행 중
  });

  it("does not count days before the member joined", () => {
    // 1주차 3일째에 합류, 그날부터 4일 연속 출석 → 1주차 풀출석(합류 이후 기준)
    const joined = [2, 3, 4, 5, 6].map(add);
    const r = run(joined, add(6), { joinDate: add(2) });
    assert.equal(r.currentPerfect, true);
    assert.equal(r.currentMissing, 0);

    const r2 = run(joined, add(7), { joinDate: add(2) });
    assert.equal(r2.perfectWeeks, 1); // 합류 이후 1주차는 풀출석
  });

  it("exposes a public shape for the home badge", () => {
    const pub = ach.publicAchievements(run(week1, add(7)));
    assert.equal(pub.badge, "camellia");
    assert.equal(pub.label, "풀출석");
    assert.equal(pub.perfectWeeks, 1);
    assert.equal(pub.hasBadge, true);
    assert.equal(ach.publicAchievements(null), null);
  });
});
