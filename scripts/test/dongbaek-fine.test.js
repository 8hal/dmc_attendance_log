const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.join(__dirname, "../..");

describe("dongbaek fine", async () => {
  const fine = await import(path.join(root, "functions/lib/dongbaek/fine.js"));
  const season = await import(path.join(root, "functions/lib/dongbaek/season.js"));
  const { DONGBAEK_SEASON: cfg } = await import(path.join(root, "functions/lib/dongbaek/season-config.js"));

  // day1은 가안/오버라이드일 수 있다 — 기대값은 day1에서 파생한다.
  const day1 = cfg.day1;
  const add = (n) => season.addDays(day1, n);
  const week1Close = add(7); // 1주차는 day1~day1+6, 그 다음날 닫힌다

  const person = (nickname, extra = {}) => ({ nickname, seasonId: cfg.id, joinDate: null, ...extra });
  const attend = (nickname, dates) =>
    dates.map((d) => ({ nickname, seasonId: cfg.id, kind: "attend", date: d }));
  const exception = (nickname, dates, status) => ({ nickname, seasonId: cfg.id, kind: "부상", dates, status });

  it("closes a week the day after its last training day", () => {
    const derived = season.deriveSeason(cfg);
    const w1 = derived.weeks.find((w) => w.number === 1);
    assert.equal(w1.start, day1);
    assert.equal(w1.end, add(6));
    assert.equal(fine.weekCloseKey(w1), week1Close);
    assert.equal(fine.isWeekClosed(w1, add(6)), false);
    assert.equal(fine.isWeekClosed(w1, week1Close), true);
  });

  it("counts a shortfall only after the week has closed", () => {
    const before = fine.calculateFines(cfg, [], [], [person("가람")], { todayKey: add(6) });
    assert.equal(before.members[0].shortfallWeeks, 0);

    const after = fine.calculateFines(cfg, [], [], [person("가람")], { todayKey: week1Close });
    assert.equal(after.members[0].weeklyScores[1], 0);
    assert.equal(after.members[0].shortfallWeeks, 1);
    assert.equal(after.members[0].amount, cfg.finePolicy.perWeek);
  });

  it("meets the goal with three attendances in a week", () => {
    const atts = attend("가람", [add(0), add(1), add(2)]);
    const r = fine.calculateFines(cfg, atts, [], [person("가람")], { todayKey: week1Close });
    assert.equal(r.members[0].weeklyScores[1], 3);
    assert.equal(r.members[0].shortfallWeeks, 0);
    assert.equal(r.members[0].amount, 0);
  });

  it("counts only approved exceptions toward the score", () => {
    const dates = [0, 1, 2, 3, 4, 5].map(add); // 6일 × 0.5 = 3점
    const approved = fine.calculateFines(cfg, [], [exception("가람", dates, "approved")], [person("가람")], { todayKey: week1Close });
    assert.equal(approved.members[0].weeklyScores[1], 3);
    assert.equal(approved.members[0].shortfallWeeks, 0);

    const pending = fine.calculateFines(cfg, [], [exception("가람", dates, "pending")], [person("가람")], { todayKey: week1Close });
    assert.equal(pending.members[0].weeklyScores[1], 0);
    assert.equal(pending.members[0].shortfallWeeks, 1);

    const rejected = fine.calculateFines(cfg, [], [exception("가람", dates, "rejected")], [person("가람")], { todayKey: week1Close });
    assert.equal(rejected.members[0].shortfallWeeks, 1);
  });

  it("counts only the days inside the join/leave window", () => {
    const joined = [person("나래", { joinDate: add(4) })]; // 1주차 안에서 day1+4~day1+6 (3일)만
    const r = fine.calculateFines(cfg, [], [], joined, { todayKey: week1Close });
    assert.equal(r.members[0].weeklyScores[1], 0);
    assert.equal(r.members[0].shortfallWeeks, 1);
    assert.equal(r.members[0].weeklyScores[0], undefined); // 0주차는 집계 목록에 없다
  });

  it("skips a week that lies entirely outside the participant window", () => {
    const left = [person("다온", { joinDate: day1, leaveDate: add(2) })];
    const r = fine.calculateFines(cfg, [], [], left, { todayKey: week1Close });
    assert.equal(r.members[0].weeklyScores[1], 0); // 3일 구간, 목표 3점 → 미달
    assert.equal(r.members[0].shortfallWeeks, 1);
    assert.equal(r.members[0].weeklyScores[2], null); // 이탈 뒤 주는 집계 제외
  });

  it("builds a due record with amount and account, and a payable notice", () => {
    const rec = fine.buildFineRecord(cfg, { nickname: "가람", shortfallWeeks: 1, amount: 5000, weeks: [1] });
    assert.equal(rec.status, "due");
    assert.equal(rec.paid, false);
    const notice = fine.fineNotice(rec);
    assert.equal(notice.amountDisplay, "5,000원");
    assert.equal(notice.accountDisplay, "계좌 미등록");
    assert.match(notice.message, /미달 1주/);
    assert.match(notice.message, /5,000원/);

    const paid = fine.markPaid(rec, "2026-12-19T00:00:00.000Z");
    assert.equal(paid.paid, true);
    assert.equal(paid.status, "paid");
    assert.equal(fine.fineNotice(paid).message, "납부 완료 · 5,000원");
  });

  it("prints the account when the season config has one", () => {
    const cfg2 = {
      ...cfg,
      finePolicy: { ...cfg.finePolicy, account: { bank: "국민은행", number: "123-456", holder: "총무" } },
    };
    const rec = fine.buildFineRecord(cfg2, { nickname: "가람", shortfallWeeks: 2, amount: 10000, weeks: [1, 2] });
    const notice = fine.fineNotice(rec);
    assert.equal(notice.accountDisplay, "국민은행 123-456 (총무)");
    assert.equal(notice.amountDisplay, "10,000원");
    assert.match(notice.message, /국민은행 123-456 \(총무\)/);
  });

  it("reports which week closes on a given day", () => {
    const closed = fine.weeksClosedOn(cfg, week1Close);
    assert.deepEqual(closed.map((w) => w.number), [1]);
    assert.deepEqual(fine.weeksClosedOn(cfg, add(0)).map((w) => w.number), []);
  });

  it("exposes the fine policy from the season config", () => {
    const policy = fine.publicFinePolicy(cfg);
    assert.equal(policy.enabled, true);
    assert.equal(policy.perWeek, cfg.finePolicy.perWeek);
    assert.equal(policy.settle, "week-close");
    assert.deepEqual(policy.channels, ["app"]);
  });
});
