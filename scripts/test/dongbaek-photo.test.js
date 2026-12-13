const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek photo", async () => {
  const { DONGBAEK_SEASON } = await import(path.join(__dirname, "../../functions/lib/dongbaek/season-config.js"));
  const season = await import(path.join(__dirname, "../../functions/lib/dongbaek/season.js"));
  const {
    validatePhotoUpload, photoDocId, photoStoragePath, parseImageBase64, buildPhotoRecord, publicPhoto,
    PHOTO_MAX_PER_DATE, PHOTO_UPLOAD_MAX_BYTES,
  } = await import(path.join(__dirname, "../../functions/lib/dongbaek/photo.js"));

  // day1은 가안/오버라이드일 수 있다 — 검증용 날짜는 day1에서 파생한다.
  const day1 = DONGBAEK_SEASON.day1;
  const add = (n) => season.addDays(day1, n);
  const trainingDay = add(4);
  const week0Day = add(-1);
  const nextDay = add(5);

  it("accepts a training day and normalizes the caption", () => {
    const v = validatePhotoUpload(DONGBAEK_SEASON, { nickname: "  가 람 ", date: trainingDay, caption: "  오늘  ", todayKey: trainingDay });
    assert.equal(v.ok, true);
    assert.equal(v.nickname, "가 람");
    assert.equal(v.date, trainingDay);
    assert.equal(v.index, 0);
    assert.equal(v.caption, "오늘");
  });

  it("훈련일이 아니어도 시즌 기간이면 올릴 수 있고, 시즌 밖·미래는 거부한다", () => {
    // 0주차(훈련일 아님)도 허용 — 날짜가 시즌 안이면 된다.
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: week0Day, todayKey: trainingDay }).ok, true);
    // 대회일도 시즌 안이면 허용
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: DONGBAEK_SEASON.raceDate, todayKey: DONGBAEK_SEASON.raceDate }).ok, true);
    // 시즌 시작(0주차 시작) 이전은 거부
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: season.addDays(DONGBAEK_SEASON.day1, -8), todayKey: trainingDay }).ok, false);
    // 미래는 거부
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: nextDay, todayKey: trainingDay }).ok, false);
  });

  it("caps photos per date and caption length", () => {
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: trainingDay, index: PHOTO_MAX_PER_DATE, todayKey: trainingDay }).ok, false);
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: trainingDay, caption: "x".repeat(101), todayKey: trainingDay }).ok, false);
    assert.equal(validatePhotoUpload(DONGBAEK_SEASON, { nickname: "가람", date: trainingDay, index: PHOTO_MAX_PER_DATE - 1, todayKey: trainingDay }).ok, true);
  });

  it("builds deterministic doc ids and storage paths", () => {
    assert.equal(photoDocId("dongbaek-2027", "가 람", "2026-12-15", 2), "dongbaek-2027_%EA%B0%80%20%EB%9E%8C_2026-12-15_2");
    assert.equal(photoStoragePath("dongbaek-2027", "가람", "2026-12-15", 0), "dongbaek/attendance/dongbaek-2027/2026-12-15/%EA%B0%80%EB%9E%8C_0.jpg");
  });

  it("parses a base64 image and rejects oversize", () => {
    const dataUrl = "data:image/jpeg;base64," + Buffer.from("hello").toString("base64");
    const parsed = parseImageBase64({ imageBase64: dataUrl });
    assert.equal(parsed.buffer.toString("utf-8"), "hello");

    const big = "x".repeat(Math.ceil((PHOTO_UPLOAD_MAX_BYTES + 8) * 4 / 3));
    assert.equal(Boolean(parseImageBase64({ imageBase64: "data:image/jpeg;base64," + big }).error), true);
    assert.equal(Boolean(parseImageBase64({}).error), true);
  });

  it("builds a public photo without internal fields", () => {
    const rec = buildPhotoRecord(DONGBAEK_SEASON, { nickname: "가람", date: "2026-12-15", index: 1, caption: "출석", path: "dongbaek/attendance/x.jpg", url: "https://e/x.jpg" });
    const pub = publicPhoto({ ...rec, id: "doc1" });
    assert.deepEqual(Object.keys(pub).sort(), ["caption", "createdAt", "date", "id", "index", "nickname", "url"].sort());
    assert.equal(pub.url, "https://e/x.jpg");
  });
});
