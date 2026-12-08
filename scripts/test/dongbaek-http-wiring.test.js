const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// loadDongbaek() 이 돌려주는 객체에, 구조분해로 꺼내 쓰는 이름이 전부 있는지 정적으로 검사한다.
//
// 왜: 없으면 서버가 런타임에 "X is not a function" 으로 500 을 낸다 — 로컬 단위 테스트는
// dongbaek-http.js 를 로드하지 않아(firebase-admin 필요) 못 잡고, 배포 후 라이브에서 터진다.
// 실제 사례: return 블록에 `...seasonMod` 가 빠져 deriveSeason 이 undefined 였다
// (week-info / my-weeks 가 500). 이 검사가 그걸 로컬에서 잡는다.
const HTTP_PATH = path.join(__dirname, "../../functions/lib/dongbaek-http.js");

function destructuredNames(src) {
  const marker = src.indexOf("} = await loadDongbaek();");
  assert.ok(marker > 0, "loadDongbaek 구조분해를 찾지 못했다(코드 형태가 바뀌었으면 이 테스트도 고칠 것)");
  const open = src.lastIndexOf("const {", marker);
  const block = src.slice(open + "const {".length, marker);
  return block
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("//"));
}

function returnedShape(src) {
  const fnStart = src.indexOf("async function loadDongbaek()");
  const retStart = src.indexOf("return {", fnStart);
  const retEnd = src.indexOf("};", retStart);
  const body = src.slice(retStart + "return {".length, retEnd);
  const keys = new Set();
  const spreads = [];
  for (const raw of body.split("\n")) {
    const line = raw.replace(/\/\/.*$/, "").trim().replace(/,$/, "");
    if (!line) continue;
    if (line.startsWith("...")) { spreads.push(line.slice(3).trim()); continue; }
    const m = line.match(/^([A-Za-z_$][\w$]*)\s*:/);
    if (m) keys.add(m[1]);
  }
  return { keys, spreads };
}

describe("dongbaek-http loadDongbaek 배선", () => {
  const src = fs.readFileSync(HTTP_PATH, "utf8");

  it("구조분해로 꺼내는 이름이 모두 return 객체에 있다", async () => {
    const wanted = destructuredNames(src);
    const { keys, spreads } = returnedShape(src);

    const available = new Set(keys);
    for (const modVar of spreads) {
      const imp = src.match(new RegExp(`const ${modVar} = await import\\("([^"]+)"\\)`));
      assert.ok(imp, `${modVar} 의 import 문을 찾지 못했다`);
      const modPath = path.join(path.dirname(HTTP_PATH), imp[1]);
      const mod = await import(require("node:url").pathToFileURL(modPath).href);
      for (const name of Object.keys(mod)) available.add(name);
    }

    const missing = wanted.filter((n) => !available.has(n));
    assert.deepEqual(missing, [], `loadDongbaek 이 안 돌려주는 이름: ${missing.join(", ")} — return 블록에 해당 모듈 스프레드를 추가하라`);
  });
});
