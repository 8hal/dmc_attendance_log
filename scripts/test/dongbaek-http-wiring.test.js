const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// loadDongbaek() 배선 검사 — 두 방향으로 본다.
//
//  (1) 구조분해로 꺼내 쓰는 이름을 return 객체가 실제로 주는가?
//  (2) 도메인 모듈 함수를 호출하면서 구조분해에서 빠뜨리지 않았는가?
//
// 둘 다 어기면 서버가 런타임에 "X is not a function" 500 이 된다. 로컬 단위 테스트는
// dongbaek-http.js 를 로드하지 않아(firebase-admin 필요) 못 잡고, 배포 후 라이브에서 터진다.
// 실제 사례: (1) return 에 ...seasonMod 가 빠져 deriveSeason undefined → week-info/my-weeks 500,
//            (2) 구조분해에 buildRoster 가 없어 roster 500.
//
// '쓸 수 있는 이름' = functions/lib/dongbaek/ 모듈들이 내보내는 이름 전부.
// 모듈 목록은 디렉터리에서 직접 읽는다 — import 문을 정규식으로 긁으면 이스케이프에 따라
// 조용히 0건이 되어 검사가 무력해진다(실제로 그렇게 실패했다).
const HTTP_PATH = process.env.DONGBAEK_HTTP_PATH || path.join(__dirname, "../../functions/lib/dongbaek-http.js");
const DOMAIN_DIR = path.join(__dirname, "../../functions/lib/dongbaek");

function destructuredNames(src) {
  const marker = src.indexOf("} = await loadDongbaek();");
  assert.ok(marker > 0, "loadDongbaek 구조분해를 찾지 못했다(코드 형태가 바뀌었으면 이 테스트도 고칠 것)");
  const open = src.lastIndexOf("const {", marker);
  return src
    .slice(open + "const {".length, marker)
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("//"));
}

describe("dongbaek-http loadDongbaek 배선", () => {
  const src = fs.readFileSync(HTTP_PATH, "utf8");

  async function domainExports() {
    const names = new Set();
    for (const f of fs.readdirSync(DOMAIN_DIR).filter((n) => n.endsWith(".js"))) {
      const mod = await import(pathToFileURL(path.join(DOMAIN_DIR, f)).href);
      for (const key of Object.keys(mod)) names.add(key);
    }
    return names;
  }

  it("구조분해로 꺼내는 이름이 모두 도메인 모듈에 있다", async () => {
    const available = await domainExports();
    const built = new Set(["config", "kstDateKey"]);
    const missing = destructuredNames(src).filter((n) => !available.has(n) && !built.has(n));
    assert.deepEqual(
      missing,
      [],
      `loadDongbaek 이 안 돌려주는 이름: ${missing.join(", ")} — return 블록에 해당 모듈 스프레드를 추가하거나 이름을 고쳐라`
    );
  });

  it("도메인 함수를 쓰면서 구조분해에서 빠뜨리지 않았다", async () => {
    const available = await domainExports();
    const wanted = new Set(destructuredNames(src));

    const locals = new Set();
    for (const m of src.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) locals.add(m[1]);
    for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) locals.add(m[1]);

    const code = src.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const used = new Set();
    for (const m of code.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) used.add(m[1]);

    const missing = [...used].filter((n) => available.has(n) && !wanted.has(n) && !locals.has(n));
    assert.deepEqual(
      missing,
      [],
      `도메인 함수를 부르면서 loadDongbaek 구조분해에서 빠뜨렸다: ${missing.join(", ")}`
    );
  });
});
