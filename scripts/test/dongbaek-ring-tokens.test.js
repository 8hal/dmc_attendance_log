// 주차 링(동심 2겹) 토큰 드리프트 검사.
// 두께·반지름·호 구조가 화면마다 달라지던 문제(홈 vs 팀 vs 주차 링)를 막는다.
// 단일 진실 = dongbaek/theme.css의 --ring-* 토큰. 화면 코드는 하드코딩하지 않고 토큰을 읽는다.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const DONGBAEK = path.join(__dirname, "../../dongbaek");
const read = (p) => fs.readFileSync(path.join(DONGBAEK, p), "utf8");

function token(css, name) {
  const m = css.match(new RegExp(`--${name}:\\s*([0-9.]+)`));
  return m ? Number(m[1]) : null;
}
function numIn(src, name) {
  const m = src.match(new RegExp(`${name}\\s*=\\s*([0-9.]+)`));
  return m ? Number(m[1]) : null;
}

describe("동백 주차 링 토큰", () => {
  const theme = read("theme.css");

  it("theme.css가 링 기하·두께 토큰을 정의한다", () => {
    assert.equal(token(theme, "ring-vb"), 48);
    assert.equal(token(theme, "ring-in-r"), 12.3);
    assert.equal(token(theme, "ring-out-r"), 16.5);
    assert.equal(token(theme, "ring-w"), 3.6); // 안쪽·바깥 공통 두께(하나로 통일)
    assert.equal(token(theme, "ring-arc-span"), 114);
    assert.equal(token(theme, "ring-arc-gap"), 3);
    assert.equal(token(theme, "ring-flower-rx"), 2.3);
    assert.equal(token(theme, "ring-flower-ry"), 4.0);
    assert.equal(token(theme, "ring-flower-cy"), 19.4);
    assert.equal(token(theme, "ring-flower-core"), 1.7);
    // 안쪽/바깥 두께를 따로 두지 않는다 — 다시 갈라지면 드리프트가 시작된다.
    assert.equal(token(theme, "ring-in-w"), null, "--ring-in-w를 두면 안 된다(공통 --ring-w 사용)");
    assert.equal(token(theme, "ring-out-w"), null, "--ring-out-w를 두면 안 된다(공통 --ring-w 사용)");
  });

  it("app.css(홈 히어로)가 링 두께를 공통 토큰으로 쓴다 — 숫자 하드코딩 없음", () => {
    const css = read("app.css");
    for (const cls of ["ring-base", "ring-c1", "ring-c2", "mile-base", "mile-c1", "mile-c2"]) {
      const m = css.match(new RegExp(`\\.${cls}\\s*\\{[^}]*\\}`));
      assert.ok(m, `${cls} 규칙이 있어야 한다`);
      assert.match(m[0], /stroke-width:\s*var\(--ring-w\)/, `${cls} 두께는 --ring-w`);
    }
  });

  it("app.js(홈)·ring.js(공용)가 기하를 토큰에서 읽는다 — 상수 하드코딩 금지", () => {
    for (const file of ["app.js", "ring.js"]) {
      const src = read(file);
      assert.match(src, /--ring-in-r/, `${file}: --ring-in-r 참조`);
      assert.match(src, /--ring-out-r/, `${file}: --ring-out-r 참조`);
      assert.match(src, /--ring-arc-span/, `${file}: --ring-arc-span 참조`);
      assert.doesNotMatch(src, /RING_R\s*=\s*9|R_IN\s*=\s*9\b/, `${file}: 반지름을 9로 하드코딩하면 안 된다`);
    }
    // 두께는 app.js가 아니라 app.css 클래스로 준다(홈). 공용 ring.js는 --ring-w를 직접 읽는다.
    assert.match(read("ring.js"), /--ring-w/, "ring.js: --ring-w 참조");
  });

  it("팀 탭·주차 링이 공용 ring.js를 쓰고 자체 기하를 정의하지 않는다", () => {
    for (const file of ["team.html", "calendar.html"]) {
      const src = read(file);
      assert.match(src, /ring\.js/, `${file}: ring.js를 불러야 한다`);
      assert.match(src, /DBRing\.(render|html)/, `${file}: DBRing 사용`);
      assert.doesNotMatch(src, /R_OUT\s*=\s*1[0-9]/, `${file}: 반지름 하드코딩 금지`);
    }
  });

  it("앱 아이콘 생성기가 토큰 값과 같다", () => {
    const icon = fs.readFileSync(path.join(__dirname, "../../docs/icon/dongbaek-icon.html"), "utf8");
    assert.equal(numIn(icon, "R_IN"), token(theme, "ring-in-r"));
    assert.equal(numIn(icon, "R_OUT"), token(theme, "ring-out-r"));
    assert.equal(numIn(icon, "SPAN"), token(theme, "ring-arc-span"));
    assert.equal(numIn(icon, "GAP"), token(theme, "ring-arc-gap"));
    assert.equal(numIn(icon, "W"), token(theme, "ring-w"));
    // 아이콘도 안쪽·바깥 두께를 따로 두지 않는다.
    assert.equal(numIn(icon, "W_IN"), null);
    assert.equal(numIn(icon, "W_OUT"), null);
    // 동백꽃 꽃잎도 토큰과 일치.
    assert.equal(numIn(icon, "F_RX"), token(theme, "ring-flower-rx"));
    assert.equal(numIn(icon, "F_RY"), token(theme, "ring-flower-ry"));
    assert.equal(numIn(icon, "F_CY"), token(theme, "ring-flower-cy"));
    assert.equal(numIn(icon, "F_CORE"), token(theme, "ring-flower-core"));
  });
});
