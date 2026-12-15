const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek exception", async () => {
  const config = { id: "dongbaek-2027", day1: "2026-12-11", raceDate: "2027-03-21", weeklyGoal: 3 };
  const exception = await import(path.join(__dirname, "../../functions/lib/dongbaek/exception.js"));

  it("exports six exception kinds", () => {
    assert.deepEqual(exception.EXCEPTION_KINDS, ["부상", "질병", "휴가", "경조사", "일정", "기타"]);
  });

  it("validates a single-day exception", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "  홍 길동  ",
      kind: "부상",
      dates: ["2026-12-15"],
      reason: "무릎 통증",
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, true);
    assert.equal(result.nickname, "홍 길동");
    assert.equal(result.kind, "부상");
    assert.equal(result.dateCount, 1);
  });

  it("rejects unknown kind", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "출장",
      dates: ["2026-12-15"],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("예외 종류"));
  });

  it("rejects empty dates", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "부상",
      dates: [],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, false);
  });

  it("rejects non-training dates even if within lookback", () => {
    // Dec 11 is day1, so Dec 10 is before training starts → no training days
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "질병",
      dates: ["2026-12-10"],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("훈련일"));
  });

  it("accepts an advance (future) date — 예외는 미리 신청", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "기타",
      dates: ["2026-12-20"],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, true);
    assert.equal(result.dateCount, 1);
  });

  it("rejects a date more than a week ahead", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "기타",
      dates: ["2026-12-25"],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("앞까지만"));
  });

  it("rejects a date older than the 7-day lookback", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "휴가",
      dates: ["2026-12-15", "2026-12-30"],
      todayKey: "2026-12-31",
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("7일"));
  });

  it("rejects too long reason", () => {
    const longReason = "가".repeat(exception.EXCEPTION_MAX_REASON + 1);
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "기타",
      dates: ["2026-12-15"],
      reason: longReason,
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, false);
    assert.ok(result.error.includes("200"));
  });

  it("filters non-training dates", () => {
    // race day (2027-03-21) is not in the training dates set
    const result = exception.validateExceptionRequest(config, {
      nickname: "홍길동",
      kind: "일정",
      dates: ["2027-03-21"],  // race day — not a training slot
      todayKey: "2027-03-21",
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, "선택한 날짜 중 훈련일이 없습니다.");
  });

  it("builds exception record with sorted dates", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍 길동",
      kind: "부상",
      dates: ["2026-12-16", "2026-12-15"],
      reason: "무릎",
    });
    assert.equal(record.nickname, "홍 길동");
    assert.deepEqual(record.dates, ["2026-12-15", "2026-12-16"]);
    assert.equal(record.seasonId, "dongbaek-2027");
  });

  it("public exception omits reason", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍길동", kind: "부상", dates: ["2026-12-15"], reason: "감기",
    });
    record.createdAt = "2026-11-29T00:00:00Z";
    const pub = exception.publicException(exception.approveException(record));
    assert.equal(pub.kind, "부상");
    assert.equal(pub.score, 0.5);
    assert.equal(Object.keys(pub).includes("reason"), false);
  });

  it("admin exception includes reason", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍길동", kind: "부상", dates: ["2026-12-15"], reason: "감기",
    });
    record.id = "test_id";
    const admin = exception.adminException(exception.approveException(record));
    assert.equal(admin.reason, "감기");
    assert.equal(admin.score, 0.5);
  });

  it("normalizes whitespace in nickname", () => {
    const result = exception.validateExceptionRequest(config, {
      nickname: "  홍 길동  ",
      kind: "부상",
      dates: ["2026-12-15"],
      todayKey: "2026-12-15",
    });
    assert.equal(result.ok, true);
    assert.equal(result.nickname, "홍 길동");
  });

  it("generates deterministic document ID", () => {
    const docId = exception.exceptionDocId("dongbaek-2027", "홍길동", "2026-12-15");
    assert.ok(docId.includes("dongbaek-2027"));
    assert.ok(docId.includes("2026-12-15"));
  });

  it("starts a new request as pending, so it does not score yet", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍길동", kind: "부상", dates: ["2026-12-15"], reason: "감기",
    });
    assert.equal(record.status, "pending");
    assert.equal(record.approvedBy, null);
    assert.equal(exception.exceptionCountsForScore(record), false);
    assert.equal(exception.publicException(record).score, 0);
    assert.equal(exception.publicException(record).counts, false);
  });

  it("counts an exception only after operator approval", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍길동", kind: "부상", dates: ["2026-12-15"], reason: "감기",
    });
    const approved = exception.approveException(record, { by: "operator", at: "2026-12-16T00:00:00Z" });
    assert.equal(approved.status, "approved");
    assert.equal(approved.approvedBy, "operator");
    assert.equal(exception.exceptionCountsForScore(approved), true);
    assert.equal(exception.publicException(approved).score, 0.5);
    assert.equal(exception.adminException(approved).approvedAt, "2026-12-16T00:00:00Z");
  });

  it("keeps a rejected exception out of the score", () => {
    const record = exception.buildExceptionRecord(config, {
      nickname: "홍길동", kind: "부상", dates: ["2026-12-15"],
    });
    const rejected = exception.rejectException(record, { by: "operator", note: "증빙 없음" });
    assert.equal(rejected.status, "rejected");
    assert.equal(exception.exceptionCountsForScore(rejected), false);
    assert.equal(exception.publicException(rejected).score, 0);
    assert.equal(exception.adminException(rejected).reviewNote, "증빙 없음");
  });

  it("treats a legacy record without status as approved", () => {
    const legacy = { nickname: "홍길동", kind: "부상", dates: ["2026-12-15"], reason: "감기" };
    assert.equal(exception.exceptionCountsForScore(legacy), true);
  });
});