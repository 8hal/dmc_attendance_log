const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek check-in", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../dongbaek/season-config.js"));
  const season = await import(path.join(__dirname, "../../dongbaek/season.js"));
  const { summarizeCheckIn, buildAttendanceRecord, checkInDateError } = await import(path.join(__dirname, "../../dongbaek/checkin.js"));

  // day1은 가안/오버라이드일 수 있다 — 날짜는 day1에서 파생한다.
  const day1 = DONGBAEK_SEASON.day1;
  const add = (n) => season.addDays(day1, n);
  const week0Day = add(-1);
  const trainingDay = add(4);

  it("allows week 0 check-in (shown in the beta ring, excluded from scoring)", () => {
    const prep = summarizeCheckIn(DONGBAEK_SEASON, week0Day, []);
    assert.equal(prep.canCheckIn, true);
    assert.equal(prep.weekGoal, 3); // 0주차(베타)에도 링이 보이도록 목표를 준다
    assert.equal(prep.weekScore, 0);

    // 0주차에 남긴 출석은 링(표시)에는 반영되지만, 시즌 일수·집계·벌금에는 안 들어간다.
    const prepAfter = summarizeCheckIn(DONGBAEK_SEASON, week0Day, [{ date: week0Day, kind: "attend" }]);
    assert.equal(prepAfter.already, true);
    assert.equal(prepAfter.canCheckIn, false);
    assert.equal(prepAfter.seasonDays, 0);
    assert.equal(prepAfter.weekScore, 1);

    const day = summarizeCheckIn(DONGBAEK_SEASON, trainingDay, []);
    assert.equal(day.canCheckIn, true);
    assert.equal(day.weekGoal, 3);
    assert.equal(day.weekScore, 0);
  });

  it("counts a saved attendance day once and ignores week 0", () => {
    const summary = summarizeCheckIn(DONGBAEK_SEASON, trainingDay, [
      { date: trainingDay, kind: "attend" },
      { date: trainingDay, kind: "attend" },
      { date: week0Day, kind: "attend" },
    ]);
    assert.equal(summary.already, true);
    assert.equal(summary.canCheckIn, false);
    assert.equal(summary.weekScore, 1);
    assert.equal(summary.seasonDays, 1);
  });

  it("stores attendance without an exception note", () => {
    const record = buildAttendanceRecord(DONGBAEK_SEASON, "  홍 길동  ", trainingDay);
    assert.deepEqual(record, {
      seasonId: "dongbaek-2027",
      nickname: "홍 길동",
      date: trainingDay,
      kind: "attend",
      score: 1,
    });
    assert.equal(DONGBAEK_SEASON.mileageVisibility, "private");
  });

  it("allows a date within the week; blocks future, rest days, and closed weeks", () => {
    const today = add(4); // 1주차 안(day1+4)
    const restDay = add(1);
    const rest = new Set([restDay]);
    const beforeClose = season.weekSundayDeadlineKst(add(2)).getTime() - 1000;
    const afterClose = season.weekSundayDeadlineKst(add(2)).getTime() + 1000;
    // 같은 주의 지난 날짜 — 마감 전이면 허용("오늘만"이 아니다)
    assert.equal(checkInDateError(add(2), today, { restDays: rest, nowMs: beforeClose }), "");
    // 미래 금지
    assert.equal(checkInDateError(add(5), today, { restDays: rest, nowMs: beforeClose }), "출석은 오늘 이후로 남길 수 없습니다.");
    // 휴무 금지
    assert.equal(checkInDateError(restDay, today, { restDays: rest, nowMs: beforeClose }), "휴무일은 출석할 수 없습니다.");
    // 주(일요일) 마감 뒤에는 회원 잠금
    assert.equal(checkInDateError(add(2), today, { restDays: rest, nowMs: afterClose }), "이 주는 마감되어 회원은 출석을 고칠 수 없습니다.");
    // 운영진은 잠기지 않는다
    assert.equal(checkInDateError(add(2), today, { restDays: rest, nowMs: afterClose, admin: true }), "");
  });

  it("treats a rest day as not a training day and shrinks the week goal", () => {
    const rest = new Set([add(0), add(1), add(2), add(3), add(4)]);
    const s = summarizeCheckIn(DONGBAEK_SEASON, add(5), [], rest);
    assert.equal(s.canCheckIn, true);
    assert.equal(s.weekGoal, 2); // 그 주 훈련일이 2일로 줄었다

    const restDay = summarizeCheckIn(DONGBAEK_SEASON, add(1), [], new Set([add(1)]));
    assert.equal(restDay.canCheckIn, false);
    assert.equal(restDay.reason, "휴무일은 출석할 수 없습니다.");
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
      () => buildAttendanceRecord(DONGBAEK_SEASON, "홍길동", DONGBAEK_SEASON.raceDate),
      /훈련 출석이 없습니다/
    );
  });
});
