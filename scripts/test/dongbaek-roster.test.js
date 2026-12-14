const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek roster (다른 회원 출석 확인)", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../functions/lib/dongbaek/season-config.js"));
  const season = await import(path.join(__dirname, "../../functions/lib/dongbaek/season.js"));
  const { buildRoster } = await import(path.join(__dirname, "../../functions/lib/dongbaek/roster.js"));

  // day1은 가안/오버라이드일 수 있다 — 날짜는 day1에서 파생한다.
  const day1 = DONGBAEK_SEASON.day1;
  const add = (n) => season.addDays(day1, n);
  const day = add(4);      // 1주차 안의 훈련일
  const nextDay = add(5);  // 같은 주 다음날

  const participants = [
    { seasonId: "dongbaek-2027", nickname: "가람", joinDate: day1 },
    { seasonId: "dongbaek-2027", nickname: "나래", joinDate: day1 },
    { seasonId: "dongbaek-2027", nickname: "다온", joinDate: day1 },
  ];
  const attendance = [
    { seasonId: "dongbaek-2027", nickname: "가람", date: day, kind: "attend" },
    { seasonId: "dongbaek-2027", nickname: "나래", date: day, kind: "attend" },
    { seasonId: "dongbaek-2027", nickname: "나래", date: nextDay, kind: "attend" },
  ];
  const exceptions = [
    { seasonId: "dongbaek-2027", nickname: "다온", kind: "질병", dates: [day], reason: "속이 안 좋았음", status: "approved" },
  ];
  const base = { date: day, participants, attendance, exceptions, photos: [], todayKey: day };

  it("counts today's attendance and the week score per member", () => {
    const r = buildRoster(DONGBAEK_SEASON, base);
    assert.equal(r.week.number, 1);
    assert.equal(r.week.goal, 3);
    const by = Object.fromEntries(r.members.map((m) => [m.nickname, m]));
    assert.equal(by["가람"].attendedToday, true);
    assert.equal(by["가람"].weekScore, 1);
    assert.equal(by["나래"].weekScore, 2);
    assert.equal(by["나래"].seasonDays, 2);
    assert.equal(by["다온"].attendedToday, false);
    assert.equal(by["다온"].exceptionToday, "질병");
    assert.equal(by["다온"].weekScore, 0.5);
  });

  it("0주차(베타)도 요일 상태와 표시용 점수를 보여준다 — 집계는 제외", () => {
    const w0 = add(-5); // 0주차(day1 7일 전~1일 전) 안의 하루
    const r = buildRoster(DONGBAEK_SEASON, {
      date: w0,
      participants: [{ seasonId: "dongbaek-2027", nickname: "가람", joinDate: add(-6) }],
      attendance: [{ seasonId: "dongbaek-2027", nickname: "가람", date: w0, kind: "attend" }],
      exceptions: [],
      photos: [],
      todayKey: w0,
    });
    assert.equal(r.week.number, 0);
    assert.equal(r.week.goal, null); // 0주차엔 목표가 없다(집계 제외)
    const m = r.members.find((x) => x.nickname === "가람");
    assert.equal(m.weekScore, 1); // 표시용 점수엔 반영된다
    assert.equal(m.weekDays.length, 7); // 0주차도 7일 상태를 그린다
    assert.equal(m.weekDays.find((d) => d.date === w0).state, "attend");
  });

  it("keeps a pending exception out of the feed until it is approved", () => {
    const pending = exceptions.map((e) => ({ ...e, status: "pending" }));
    const r = buildRoster(DONGBAEK_SEASON, { ...base, exceptions: pending });
    const by = Object.fromEntries(r.members.map((m) => [m.nickname, m]));
    assert.equal(by["다온"].exceptionToday, null);
    assert.equal(by["다온"].weekScore, 0);
  });

  it("never leaks an exception reason", () => {
    const json = JSON.stringify(buildRoster(DONGBAEK_SEASON, base));
    assert.equal(json.includes("속이 안 좋았음"), false);
    assert.equal(json.includes("reason"), false);
  });

  it("reports the day summary and keeps nickname order (no ranking)", () => {
    const r = buildRoster(DONGBAEK_SEASON, base);
    assert.deepEqual(r.summary, { attended: 2, total: 3, weekGoal: 3 });
    assert.deepEqual(r.members.map((m) => m.nickname), ["가람", "나래", "다온"]);
  });

  it("drops members who already left before the day", () => {
    const withLeave = participants.concat([
      { seasonId: "dongbaek-2027", nickname: "라온", joinDate: day1, leaveDate: add(2) },
    ]);
    const r = buildRoster(DONGBAEK_SEASON, { ...base, participants: withLeave });
    assert.equal(r.members.some((m) => m.nickname === "라온"), false);
  });

  it("counts photos per member", () => {
    const photos = [
      { seasonId: "dongbaek-2027", nickname: "가람", date: day },
      { seasonId: "dongbaek-2027", nickname: "가람", date: day },
    ];
    const r = buildRoster(DONGBAEK_SEASON, { ...base, photos });
    const by = Object.fromEntries(r.members.map((m) => [m.nickname, m]));
    assert.equal(by["가람"].photoCount, 2);
  });
});
