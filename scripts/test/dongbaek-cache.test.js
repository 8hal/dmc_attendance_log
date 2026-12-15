// 동백 캐시 계약 검사 — 읽기(GET)는 공용 캐시(cache.js)를 거치고, 회원 화면이 그걸 불러오는지.
// 탭 전환이 매번 네트워크를 기다려 멈춘 것처럼 보이던 문제를 되돌리지 않도록 지킨다.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const D = path.join(__dirname, "../../dongbaek");
const read = (p) => fs.readFileSync(path.join(D, p), "utf8");

// 캐시를 쓰는 회원 화면(로그인 뒤). join(로그인)·admin(별도 인증)·privacy는 제외.
const PAGES = ["index.html", "my.html", "team.html", "calendar.html", "exception.html", "garmin.html"];

describe("동백 캐시", () => {
  it("cache.js가 공용 DBCache(json/fresh/clear)를 노출한다", () => {
    const src = read("cache.js");
    assert.match(src, /window\.DBCache\s*=/, "window.DBCache 노출");
    assert.match(src, /json\b/, "json()");
    assert.match(src, /fresh\b/, "fresh()");
    assert.match(src, /clear\b/, "clear()");
    assert.match(src, /localStorage/, "localStorage 캐시");
  });

  it("회원 화면이 cache.js를 불러오고 DBCache를 쓴다", () => {
    for (const p of PAGES) {
      const src = read(p);
      assert.match(src, /cache\.js\?v=/, `${p}: cache.js 포함`);
      assert.match(src, /DBCache/, `${p}: DBCache 사용`);
    }
  });

  it("홈(app.js)이 요약·명단·거리 읽기를 캐시로 보낸다", () => {
    const src = read("app.js");
    assert.match(src, /DBCache/, "app.js: DBCache 사용");
    assert.match(src, /cacheJson\(/, "app.js: cacheJson 헬퍼");
    assert.match(src, /dropCache\(\)/, "app.js: 쓰기 뒤 무효화");
  });
});
