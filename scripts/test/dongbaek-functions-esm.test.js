const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// functions/lib/dongbaek/ 은 package.json({"type":"module"})으로 ESM 고정이다.
// 이 폴더에 CJS 문법(require/module.exports)이 들어오면 firebase deploy 의 소스 분석 단계가 죽는다.
// 실제 배포 실패: "ReferenceError: require is not defined in ES module scope" →
// "Functions codebase could not be analyzed successfully."
// 서버 전용 I/O(firebase-admin 등)는 CJS 영역인 functions/lib/ 에 둔다.
const dir = path.join(__dirname, "../../functions/lib/dongbaek");

describe("dongbaek functions dir (ESM 고정)", () => {
  it("는 type:module 패키지로 표시되어 있다", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    assert.equal(pkg.type, "module");
  });

  it("의 모든 .js 는 ESM 문법만 쓴다", () => {
    const bad = [];
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".js"))) {
      const src = fs.readFileSync(path.join(dir, f), "utf8");
      if (/\brequire\s*\(/.test(src)) bad.push(f + ": require()");
      if (/\bmodule\.exports\b/.test(src)) bad.push(f + ": module.exports");
    }
    assert.deepEqual(bad, [], "ESM 폴더에 CJS 문법 — 서버 전용 I/O는 functions/lib/ 로 옮겨라: " + bad.join(", "));
  });

  it("서버 전용 스토리지 I/O 는 CJS 영역(functions/lib/)에 있다", () => {
    assert.ok(fs.existsSync(path.join(dir, "../dongbaek-photo-storage.js")));
  });
});
