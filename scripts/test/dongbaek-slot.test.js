const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek slot", async () => {
  const slot = await import(path.join(__dirname, "../../functions/lib/dongbaek/slot.js"));

  it("generates deterministic document ID", () => {
    const id = slot.slotDocId("dongbaek-2027", "2026-12-15");
    assert.equal(id, "dongbaek-2027_2026-12-15");
  });

  it("rejects invalid date format", () => {
    assert.throws(
      () => slot.slotDocId("dongbaek-2027", "2026/12/15"),
      /date \(YYYY-MM-DD\) required/,
    );
  });

  it("builds a slot record with default values", () => {
    const r = slot.buildSlotRecord("dongbaek-2027", { date: "2026-12-15" });
    assert.equal(r.seasonId, "dongbaek-2027");
    assert.equal(r.date, "2026-12-15");
    assert.equal(r.isRestDay, false);
    assert.equal(r.title, "");
    assert.equal(r.content, "");
  });

  it("builds a slot record with rest day and title", () => {
    const r = slot.buildSlotRecord("dongbaek-2027", {
      date: "2026-12-15",
      isRestDay: true,
      title: "휴식",
      content: "개인 사정으로 쉽니다",
    });
    assert.equal(r.isRestDay, true);
    assert.equal(r.title, "휴식");
    assert.equal(r.content, "개인 사정으로 쉽니다");
  });

  it("merges slots into week structure", () => {
    // dates are strings, mergeSlots replaces them with slot objects
    const dates = ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14",
      "2026-12-15", "2026-12-16", "2026-12-17"];
    const weeks = [
      { number: 1, start: "2026-12-11", end: "2026-12-17", dates: [...dates] },
    ];
    const slotMap = {
      "2026-12-15": { isRestDay: true, title: "휴식", content: "" },
      "2026-12-16": { isRestDay: false, title: "강남", content: "7시" },
    };
    const merged = slot.mergeSlots(weeks, slotMap);
    // merged dates should now be slot objects
    const dec15 = merged[0].dates.find(d => typeof d === "object" && d.date === "2026-12-15");
    const dec16 = merged[0].dates.find(d => typeof d === "object" && d.date === "2026-12-16");
    const dec11 = merged[0].dates.find(d => typeof d === "object" && d.date === "2026-12-11");
    assert.ok(dec15, "Dec 15 should be an object");
    assert.equal(dec15.isRestDay, true);
    assert.equal(dec15.title, "휴식");
    assert.ok(dec16, "Dec 16 should be an object");
    assert.equal(dec16.title, "강남");
    assert.equal(dec16.content, "7시");
    assert.ok(dec11, "Dec 11 should be an object");
    assert.equal(dec11.isRestDay, false);
    assert.equal(dec11.title, "");
  });

  it("public slot omits seasonId and updatedAt", () => {
    const r = slot.buildSlotRecord("dongbaek-2027", { date: "2026-12-15", isRestDay: true });
    const pub = slot.publicSlot(r);
    assert.equal(pub.date, "2026-12-15");
    assert.equal(pub.isRestDay, true);
    assert.equal(Object.keys(pub).includes("seasonId"), false);
    assert.equal(Object.keys(pub).includes("updatedAt"), false);
  });

  it("trims title and content", () => {
    const r = slot.buildSlotRecord("dongbaek-2027", { date: "2026-12-15", title: "  강남  ", content: "  7시  " });
    assert.equal(r.title, "강남");
    assert.equal(r.content, "7시");
  });
});