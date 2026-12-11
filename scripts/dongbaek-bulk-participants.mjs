#!/usr/bin/env node
// 동마클 클럽 명단(members)에서 동백 시즌 참가자를 일괄 등록한다.
//
// 사용법 (비밀번호는 채팅에 남기지 않는다 — 환경변수로만):
//   DMC_ADMIN_PW='...' node scripts/dongbaek-bulk-participants.mjs            # 미리보기(쓰기 없음)
//   DMC_ADMIN_PW='...' node scripts/dongbaek-bulk-participants.mjs --apply    # 실제 등록
//   ... --base http://127.0.0.1:8778     # 목 서버 대상(기본: 라이브)
//
// 이미 참가자인 사람은 건너뛴다(멱등). 팀은 클럽 명단에서 자동으로 가져온다.

const BASE = (() => {
  const i = process.argv.indexOf("--base");
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1].replace(/\/$/, "");
  const urlArg = process.argv.find((a) => /^https?:\/\//.test(a));
  return urlArg ? urlArg.replace(/\/$/, "") : "https://dmc-attendance.web.app";
})();
const APPLY = process.argv.includes("--apply");
const PW = process.env.DMC_ADMIN_PW || "";

if (!PW) {
  console.error("DMC_ADMIN_PW 환경변수가 필요합니다. 예: DMC_ADMIN_PW='...' node scripts/dongbaek-bulk-participants.mjs");
  process.exit(2);
}

const api = async (action, body) => {
  const res = await fetch(`${BASE}/api/dongbaek?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ adminPw: PW, ...body }),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
};

const main = async () => {
  console.log(`대상: ${BASE}${APPLY ? "" : "  (미리보기 — 쓰기 없음, --apply 로 실행)"}`);
  const { status, json } = await api("list-members", {});
  if (!json.ok) {
    console.error(`명단을 읽지 못했습니다 (HTTP ${status}): ${json.error || "알 수 없는 오류"}`);
    if (status === 401) console.error("→ 운영진 비밀번호가 맞지 않습니다.");
    process.exit(1);
  }
  const members = json.members || [];
  const pending = members.filter((m) => !m.participant);
  console.log(`클럽 명단 ${members.length}명 · 이미 참가자 ${members.length - pending.length}명 · 등록 대상 ${pending.length}명`);
  if (!pending.length) {
    console.log("등록할 사람이 없습니다 — 이미 전원 참가자입니다.");
    return;
  }
  console.log("등록 대상: " + pending.map((m) => `${m.nickname}(${m.team || "팀없음"})`).join(", "));
  if (!APPLY) {
    console.log("\n미리보기입니다. 실제로 등록하려면 --apply 를 붙여 다시 실행하세요.");
    return;
  }
  let ok = 0;
  const failed = [];
  for (const m of pending) {
    const r = await api("add-participant", { nickname: m.nickname });
    if (r.json.ok) {
      ok += 1;
      console.log(`  ✓ ${m.nickname}`);
    } else {
      failed.push(`${m.nickname}: ${r.json.error || "HTTP " + r.status}`);
      console.log(`  ✗ ${m.nickname} — ${r.json.error || "HTTP " + r.status}`);
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  console.log(`\n완료 — 등록 ${ok}명${failed.length ? ` · 실패 ${failed.length}명` : ""}`);
  if (failed.length) {
    console.log("실패 목록:\n  " + failed.join("\n  "));
    process.exit(1);
  }
};

main().catch((err) => {
  console.error("오류:", err.message);
  process.exit(1);
});
