const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const root = path.join(__dirname, "../..");

describe("dongbaek weeks", async () => {
  const weeks = await import(path.join(root, "functions/lib/dongbaek/weeks.js"));
  const season = await import(path.join(root, "functions/lib/dongbaek/season.js"));
  const { DONGBAEK_SEASON: cfg } = await import(path.join(root, "functions/lib/dongbaek/season-config.js"));

  const day1 = cfg.day1;
  const add = (n) => season.addDays(day1, n);
  const week1Close = add(7);
  const attend = (nickname, dates) => dates.map((d) => ({ nickname, seasonId: cfg.id, kind: "attend", date: d }));
  const exception = (nickname, dates, status) => ({ nickname, seasonId: cfg.id, kind: "부상", dates, status });

  it("counts one point per attendance in the week", () => {
    const board = weeks.buildWeekBoard(cfg, {
      nickname: "가람", attendance: attend("가람", [add(0), add(1), add(2)]), exceptions: [], todayKey: week1Close,
    });
    assert.equal(board[0].number, 1);
    assert.equal(board[0].score, 3);
    assert.equal(board[0].goal, 3);
    assert.equal(board[0].achieved, true);
  });

  it("counts only an approved exception (0.5)", () => {
    const pending = weeks.buildWeekBoard(cfg, {
      nickname: "가람", attendance: [], exceptions: [exception("가람", [add(0)], "pending")], todayKey: week1Close,
    });
    assert.equal(pending[0].score, 0);

    const approved = weeks.buildWeekBoard(cfg, {
      nickname: "가람", attendance: [], exceptions: [exception("가람", [add(0)], "approved")], todayKey: week1Close,
    });
    assert.equal(approved[0].score, 0.5);
    assert.equal(approved[0].achieved, false);
  });

  it("ignores other members' records", () => {
    const board = weeks.buildWeekBoard(cfg, {
      nickname: "가람", attendance: attend("나래", [add(0), add(1), add(2)]), exceptions: [], todayKey: week1Close,
    });
    assert.equal(board[0].score, 0);
  });

  it("marks closed and current flags against todayKey", () => {
    const during = weeks.buildWeekBoard(cfg, { nickname: "가람", attendance: [], exceptions: [], todayKey: add(3) });
    const w1 = during.find((w) => w.number === 1);
    assert.equal(w1.closed, false);
    assert.equal(w1.current, true);

    const after = weeks.buildWeekBoard(cfg, { nickname: "가람", attendance: [], exceptions: [], todayKey: week1Close });
    const w1b = after.find((w) => w.number === 1);
    assert.equal(w1b.closed, true);
    assert.equal(w1b.current, false);
  });

  it("returns every counted week of the season", () => {
    const board = weeks.buildWeekBoard(cfg, { nickname: "가람", attendance: [], exceptions: [], todayKey: add(0) });
    assert.ok(board.length >= 1);
    assert.ok(board.every((w) => w.number > 0));
    assert.ok(board.every((w) => typeof w.start === "string" && typeof w.end === "string"));
  });
});
