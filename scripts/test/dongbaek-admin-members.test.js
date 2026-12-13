const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// 참가자 추가는 동마클 회원 명단(members)에서 고른다 — 닉네임 자유 입력·팀 입력란 금지.
//
// 실제 사고: 닉네임을 손으로 치면 오타·중복이 생기고, 팀 드롭다운은 화면에만 있고
// 전송되지도 않았다(추가 요청에 team 이 없었다). 팀은 클럽 명단(members.team)에서 온다.
// 그리고 명단을 못 불러온 상태(운영진 비밀번호 미입력)의 빈 결과를 캐시하면,
// 비밀번호를 입력한 뒤에도 datalist 가 영영 비어 있었다.
const ADMIN = path.join(__dirname, "../../dongbaek/admin.html");
const HTTP = path.join(__dirname, "../../functions/lib/dongbaek-http.js");

describe("참가자 추가 = 동마클 클럽 명단에서 선택", () => {
  const admin = fs.readFileSync(ADMIN, "utf8");
  const http = fs.readFileSync(HTTP, "utf8");

  it("모달에 팀 입력란이 없다", () => {
    assert.ok(!/modalTeam/.test(admin), "팀 선택 UI(modalTeam)가 남아 있다 — 팀은 명단에서 온다");
  });

  it("닉네임은 회원 명단(datalist)에서 고른다", () => {
    assert.ok(/id="modalNick"[^>]*list="memberOptions"/.test(admin), "닉네임이 명단 피커가 아니다");
    assert.ok(/<datalist id="memberOptions">/.test(admin), "datalist 가 없다");
    assert.ok(/api\("list-members"/.test(admin), "명단 로드(list-members) 호출이 없다");
  });

  it("명단에 없는 닉네임은 저장을 막는다", () => {
    assert.ok(/some\(m => m\.nickname === nickname\)/.test(admin), "명단 검증이 없다");
  });

  it("빈 명단을 캐시하지 않는다(비밀번호 입력 후 다시 채우도록)", () => {
    assert.ok(/if \(clubMembers && !force\) return clubMembers/.test(admin), "빈 결과를 캐시한다");
    assert.ok(/if \(!data\.ok\) \{ clubMembers = null; return \[\]; \}/.test(admin));
  });

  it("서버 list-members 는 클럽 명단을 주고 운영진 인증을 요구한다", () => {
    assert.ok(/action === "list-members"/.test(http), "list-members 액션이 없다");
    assert.ok(/collection\("members"\)/.test(http), "members 컬렉션을 읽지 않는다");
    assert.ok(/hidden/.test(http), "hidden 회원을 걸러내지 않는다");
    const m = http.match(/const nonPersonal = new Set\(\[([\s\S]*?)\]\)/);
    assert.ok(m && /list-members/.test(m[1]), "nickname 가드보다 앞에서 인증해야 클라이언트가 게이트를 띄운다");
    // 운영진 인증은 비밀번호가 아니라 닉네임 허용목록 + 기기 토큰(opsAuth)이다.
    assert.ok(/OPS_NICKNAMES\s*=\s*\[/.test(http), "운영진 닉네임 허용목록이 없다");
    assert.ok(/opsAuth\(body\.rememberToken\)/.test(http), "운영진 기기 토큰 인증이 없다");
  });

  it("add-participant 의 팀은 클럽 명단에서 파생한다", () => {
    assert.ok(/teamForNewProfile/.test(http), "클럽 명단 팀 변환(teamForNewProfile)을 쓰지 않는다");
    assert.ok(/where\("nickname", "==", nickname\)/.test(http), "명단에서 회원을 찾지 않는다");
  });

  it("예외 목록은 dates 가 없어도 렌더된다(레거시 문서 방어)", () => {
    assert.ok(/\(e\.dates \|\| \[e\.date\]\)/.test(admin), "e.dates.join 은 dates 없는 문서에서 화면을 통째로 죽인다");
  });
});
