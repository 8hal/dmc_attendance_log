#!/usr/bin/env node
// 동마클 클럽 명단(members)에서 동백 시즌 참가자를 일괄 등록한다.
//
// 사용법 (운영진은 닉네임+PIN 으로 로그인한다 — 비밀번호를 두지 않는다. 값은 채팅에 남기지 않는다):
//   DONGBAEK_OPS_NICK='게살볶음밥' DONGBAEK_OPS_PIN='1234' node scripts/dongbaek-bulk-participants.mjs            # 미리보기(쓰기 없음)
//   ... --apply    # 실제 등록
//   ... --prune --apply   # 잔재 정리 + 등록
//   ... --base http://127.0.0.1:8778     # 목 서버 대상(기본: 라이브)
//
// 이미 참가자인 사람은 건너뛴다(멱등). 팀은 클럽 명단에서 자동으로 가져온다.
// --prune: 클럽 명단(members)에 없는 참가자를 제거한다(시즌 전 테스트 잔재 정리). --apply 와 함께 써야 실제 반영.

const BASE = (() => {
  const i = process.argv.indexOf("--base");
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1].replace(/\/$/, "");
  const urlArg = process.argv.find((a) => /^https?:\/\//.test(a));
  return urlArg ? urlArg.replace(/\/$/, "") : "https://dmc-attendance.web.app";
})();
const APPLY = process.argv.includes("--apply");
// --prune: 클럽 명단(members)에 없는 참가자를 제거한다(잔재 정리). 기본은 추가만.
const PRUNE = process.argv.includes("--prune");
const OPS_NICK = process.env.DONGBAEK_OPS_NICK || "";
const OPS_PIN = process.env.DONGBAEK_OPS_PIN || "";

if (!OPS_NICK || !OPS_PIN) {
  console.error("DONGBAEK_OPS_NICK / DONGBAEK_OPS_PIN 환경변수가 필요합니다(운영진 닉네임 + PIN).");
  process.exit(2);
}

let TOKEN = "";
const api = async (action, body) => {
  const res = await fetch(`${BASE}/api/dongbaek?action=${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ ...(TOKEN ? { rememberToken: TOKEN } : {}), ...body }),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
};
// 운영진 로그인 — 가입돼 있으면 login, 아니면 join 으로 PIN 을 만든다.
const opsLogin = async () => {
  const j = await api("join", { nickname: OPS_NICK, pin: OPS_PIN, pinConfirm: OPS_PIN });
  if (j.json.rememberToken) return j.json.rememberToken;
  const l = await api("login", { nickname: OPS_NICK, pin: OPS_PIN, remember: true });
  return l.json.rememberToken || "";
};

const main = async () => {
  console.log(`대상: ${BASE}${APPLY ? "" : "  (미리보기 — 쓰기 없음, --apply 로 실행)"}${PRUNE ? "  · 정리(--prune)" : ""}`);
  TOKEN = await opsLogin();
  if (!TOKEN) {
    console.error(`운영진 로그인에 실패했습니다 — 닉네임(${OPS_NICK})/PIN 확인.`);
    process.exit(1);
  }
  const { status, json } = await api("list-members", {});
  if (!json.ok) {
    console.error(`명단을 읽지 못했습니다 (HTTP ${status}): ${json.error || "알 수 없는 오류"}`);
    if (status === 401) console.error("→ 운영진 비밀번호가 맞지 않습니다.");
    process.exit(1);
  }
  const members = json.members || [];
  const clubNames = new Set(members.map((m) => m.nickname));
  const pending = members.filter((m) => !m.participant);

  // 현재 참가자 중 클럽 명단에 없는 사람 = 잔재(정리 대상). list-participants 는 공개(read)다.
  let orphans = [];
  if (PRUNE) {
    const { json: pj } = await api("list-participants", {});
    orphans = (pj.participants || []).filter((p) => !clubNames.has(p.nickname)).map((p) => p.nickname);
  }

  console.log(`클럽 명단 ${members.length}명 · 이미 참가자 ${members.length - pending.length}명 · 등록 대상 ${pending.length}명`);
  if (pending.length) console.log("추가 대상: " + pending.map((m) => `${m.nickname}(${m.team || "팀없음"})`).join(", "));
  if (orphans.length) console.log("정리 대상(명단에 없음): " + orphans.join(", "));

  if (!APPLY) {
    if (!pending.length && !orphans.length) {
      console.log(PRUNE ? "\n할 일이 없습니다 — 명단과 참가자가 이미 일치합니다." : "\n등록할 사람이 없습니다 — 이미 전원 참가자입니다.");
      return;
    }
    console.log("\n미리보기입니다. 실제로 반영하려면 --apply 를 붙여 다시 실행하세요.");
    return;
  }

  let removed = 0;
  const removeFailed = [];
  for (const nickname of orphans) {
    const r = await api("remove-participant", { nickname });
    if (r.json.ok) {
      removed += 1;
      console.log(`  − ${nickname}`);
    } else {
      removeFailed.push(`${nickname}: ${r.json.error || "HTTP " + r.status}`);
      console.log(`  ✗ ${nickname} — ${r.json.error || "HTTP " + r.status}`);
    }
    await new Promise((r) => setTimeout(r, 120));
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
  const allFailed = [...removeFailed, ...failed];
  console.log(`\n완료 — 정리 ${removed}명 · 등록 ${ok}명${allFailed.length ? ` · 실패 ${allFailed.length}명` : ""}`);
  if (allFailed.length) {
    console.log("실패 목록:\n  " + allFailed.join("\n  "));
    process.exit(1);
  }
};

main().catch((err) => {
  console.error("오류:", err.message);
  process.exit(1);
});
