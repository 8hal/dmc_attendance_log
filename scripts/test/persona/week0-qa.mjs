// 동백 0주차(시범운영) QA — 준비 기간 전용 TC.
//
//   0주차 목:  MOCK_TODAY=2026-12-16 node scripts/mock-dongbaek-server.mjs &   (day1 = 2026-12-21 기준, 0주차 = 12-14~12-20)
//              node scripts/test/persona/week0-qa.mjs http://127.0.0.1:8778
//   라이브:    node scripts/test/persona/week0-qa.mjs https://dmc-attendance.web.app
//
// 라이브에는 쓰지 않는다(kind:'write' 는 LIVE 에서 SKIP).
// 대상이 실제로 0주차가 아니면(=week-info.currentWeek 가 있으면) 전체를 SKIP 하고 사유를 남긴다.
// 0주차는 시범운영 주다 — 출석은 남길 수 있지만 점수·집계에서는 빠진다(춘백 방식).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const base = (process.argv[2] || "http://127.0.0.1:8778").replace(/\/$/, "");
const isLive = /dmc-attendance\.web\.app/.test(base);
const API = `${base}/api/dongbaek`;
const NICK = "가람";
const W0DAY = "2026-12-16"; // 0주차(12-14~12-20) 안의 하루

async function api(action, { query = {}, body } = {}) {
  const qs = new URLSearchParams({ action, ...query }).toString();
  const opts = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {};
  const res = await fetch(`${API}?${qs}`, opts);
  let data = {};
  try { data = await res.json(); } catch { data = { ok: false, error: "non-json" }; }
  return { status: res.status, ...data };
}
async function page(p) {
  const res = await fetch(`${base}/dongbaek/${p}`);
  return { status: res.status, html: await res.text() };
}
const ok = (cond, expected, actual) => ({ pass: !!cond, expected, actual });

const T = [];
const tc = (id, title, kind, run) => T.push({ id, title, kind, run });

// ── 0. 전제: 지금이 정말 0주차인가 ──────────────────────────────
let prep = false;
tc("W0-0", "대상이 0주차 상태다(week-info.currentWeek 없음 + 0주차 주가 있다)", "read", async () => {
  const r = await api("week-info");
  const w0 = (r.weeks || []).find((w) => w.number === 0);
  prep = r.ok === true && !r.currentWeek && !!w0;
  return ok(prep, "currentWeek null + 0주차 존재", `currentWeek:${r.currentWeek ? JSON.stringify(r.currentWeek) : "null"} w0:${w0 ? w0.start + "~" + w0.end : "없음"}`);
});

// ── 준비 기간 표시 ────────────────────────────────────────────
tc("W0-1", "페이지 8종이 모두 열린다", "read", async () => {
  const ps = ["", "my.html", "team.html", "more.html", "calendar.html", "join.html", "exception.html", "garmin.html"];
  const codes = [];
  for (const p of ps) codes.push(`${p || "index"}:${(await page(p)).status}`);
  return ok(codes.every((c) => c.endsWith(":200")), "전부 200", codes.join(" "));
});
tc("W0-2", "홈이 0주차를 준비 기간으로 안다(배포된 시즌 설정 + 서버 오늘)", "read", async () => {
  const r = await page("season-config.js");
  const m = r.html.match(/\bconst DAY1\s*=\s*"(\d{4}-\d{2}-\d{2})"/);
  if (!m) return ok(false, "day1 노출", "season-config.js 에서 day1 을 찾지 못함");
  const day1 = m[1];
  const d = (s, n) => { const x = new Date(s + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const w0s = d(day1, -7), w0e = d(day1, -1);
  const wi = await api("week-info");
  const today = wi.today || new Date().toISOString().slice(0, 10);
  return ok(w0s <= today && today <= w0e, `${w0s}~${w0e} 안`, `day1=${day1} 오늘=${today} → ${w0s <= today && today <= w0e ? "0주차" : "0주차 아님"}`);
});
tc("W0-3", "오늘 상태(summary)가 0주차에도 출석을 허용한다(집계 제외)", "read", async () => {
  const r = await api("summary", { query: { nickname: NICK, date: W0DAY } });
  return ok(r.ok && r.canCheckIn === true && r.weekGoal === null, "canCheckIn true + weekGoal null", `canCheckIn:${r.canCheckIn} weekGoal:${r.weekGoal}`);
});
tc("W0-4", "0주차에는 주간 목표가 없다(weekGoal null)", "read", async () => {
  const r = await api("summary", { query: { nickname: NICK, date: W0DAY } });
  return ok(r.weekGoal === null || r.weekGoal === undefined, "weekGoal null", String(r.weekGoal));
});
tc("W0-5", "팀 명단이 0주차(집계 제외)를 표시한다", "read", async () => {
  const r = await api("roster", { query: { date: W0DAY } });
  const w = r.week || {};
  return ok(r.ok && w.number === 0 && (w.goal === null || w.goal === undefined), "week.number 0 + goal null", `week:${JSON.stringify(w)}`);
});
tc("W0-6", "주차 링에 0주차가 없다(1주차부터)", "read", async () => {
  const r = await api("my-weeks", { query: { nickname: NICK } });
  const nums = (r.weeks || []).map((x) => x.number);
  return ok(r.ok && nums.length > 0 && Math.min(...nums) === 1, "최소 주차 1", `주차:${nums.slice(0, 3).join(",")}…`);
});
tc("W0-7", "1주차 점수는 아직 0이다(시작 전)", "read", async () => {
  const r = await api("my-weeks", { query: { nickname: NICK } });
  const w1 = (r.weeks || []).find((x) => x.number === 1);
  return ok(w1 && Number(w1.score) === 0, "1주차 0점", `1주차 score:${w1 && w1.score}`);
});
tc("W0-8", "0주차 날짜는 어떤 주차에도 들어가지 않는다", "read", async () => {
  const r = await api("week-info");
  const w1 = (r.weeks || []).find((x) => x.number === 1);
  const w0 = (r.weeks || []).find((x) => x.number === 0);
  const w1dates = new Set(w1 ? w1.dates : []);
  const bleed = (w0 ? w0.dates : []).filter((d) => w1dates.has(d));
  return ok(bleed.length === 0, "겹침 없음", bleed.length ? `겹침:${bleed.join(",")}` : `0주차 ${(w0 ? w0.dates : []).length}일 / 1주차와 분리`);
});

// ── 쓰기(목 전용) ─────────────────────────────────────────────
tc("W0-9", "0주차에도 출석을 남길 수 있다(점수·집계 제외)", "write", async () => {
  const join = await api("join", { body: { nickname: "바다", pin: "1357", pinConfirm: "1357" } });
  const tok = join.rememberToken || "";
  const r = await api("check-in", { body: { nickname: "바다", date: W0DAY, rememberToken: tok } });
  const s = await api("summary", { query: { nickname: "바다", date: W0DAY } });
  const w = await api("my-weeks", { query: { nickname: "바다" } });
  const total = (w.weeks || []).reduce((a, x) => a + Number(x.score || 0), 0);
  return ok(r.ok === true && s.already === true && total === 0, "출석 남김 + 총점 0", `ok:${r.ok} already:${s.already} 총점:${total}`);
});
tc("W0-10", "0주차에도 가입은 막지 않는다(명단에 있으면)", "write", async () => {
  const list = await api("list-participants");
  const joined = (list.participants || []).some((p) => p.nickname === "바다" && p.joined);
  return ok(joined, "가입 완료 상태", `joined:${joined}`);
});
tc("W0-11", "0주차 날짜는 예외 신청 대상이 아니다(훈련일 아님) — 점수 영향 없음", "write", async () => {
  const before = await api("my-weeks", { query: { nickname: "바다" } });
  const sub = await api("submit-exception", { body: { nickname: "바다", kind: "일정", dates: ["2026-12-15"], reason: "QT" } });
  const after = await api("my-weeks", { query: { nickname: "바다" } });
  const s1 = (x) => (x.weeks || []).reduce((a, w) => a + Number(w.score || 0), 0);
  return ok(sub.ok === false && /훈련일/.test(sub.error || "") && s1(before) === 0 && s1(after) === 0, "거부(훈련일 아님) + 총점 0", `sub.ok:${sub.ok} err:${sub.error} before:${s1(before)} after:${s1(after)}`);
});

// ── 실행 ────────────────────────────────────────────────────
const results = [];
for (const t of T) {
  const row = { id: t.id, title: t.title, kind: t.kind };
  if (t.id !== "W0-0" && !prep) {
    Object.assign(row, { verdict: "SKIP", actual: "0주차 아님 — 준비 기간 전용 TC" });
  } else if (isLive && t.kind === "write") {
    Object.assign(row, { verdict: "SKIP", actual: "라이브 쓰기 금지(실 시즌 데이터 보호)" });
  } else {
    try {
      const r = await t.run();
      if (r && r.skip) Object.assign(row, { verdict: "SKIP", actual: r.skip });
      else Object.assign(row, { verdict: r.pass ? "PASS" : "FAIL", actual: String(r.actual).slice(0, 220) });
    } catch (e) {
      Object.assign(row, { verdict: "FAIL", actual: "예외: " + String(e.message).slice(0, 160) });
    }
  }
  results.push(row);
  const icon = row.verdict === "PASS" ? "✓" : row.verdict === "SKIP" ? "–" : "✗";
  console.log(`${icon} ${row.id} ${row.title}${row.verdict === "PASS" ? "" : ` → ${row.actual}`}`);
}
const by = (v) => results.filter((r) => r.verdict === v).length;
const summary = { base, mode: isLive ? "LIVE" : "LOCAL MOCK(0주차)", prep, total: results.length, pass: by("PASS"), fail: by("FAIL"), skip: by("SKIP") };
fs.writeFileSync(path.join(HERE, "week0-result.json"), JSON.stringify({ summary, results }, null, 1));
fs.writeFileSync(path.join(HERE, "week0-result.md"), [
  "# 동백 0주차(시범운영) QA 결과", "",
  `- 대상: \`${summary.base}\` (${summary.mode}) · 0주차 판정: ${summary.prep ? "예" : "아니오"}`,
  `- 실행: ${new Date().toISOString()}`,
  `- 합계 ${summary.total} · 통과 ${summary.pass} · 실패 ${summary.fail} · 건너뜀 ${summary.skip}`, "",
  "| TC | 항목 | 종류 | 판정 | 실제 |", "|---|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.title} | ${r.kind} | ${r.verdict} | ${String(r.actual).replace(/\|/g, "/")} |`),
].join("\n"));
console.log(`\n${summary.total} TC · PASS ${summary.pass} · FAIL ${summary.fail} · SKIP ${summary.skip}  (0주차: ${summary.prep ? "예" : "아니오"})`);
process.exitCode = summary.fail ? 1 : 0;
