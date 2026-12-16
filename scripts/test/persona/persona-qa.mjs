// 동백 페르소나 QA — 실제 HTTP 로 각 사용자 페르소나의 TC 를 실행한다.
//
//   node scripts/test/persona/persona-qa.mjs [baseUrl]
//   node scripts/test/persona/persona-qa.mjs https://dmc-attendance.web.app   # 라이브(읽기/부정만)
//   node scripts/test/persona/persona-qa.mjs http://127.0.0.1:8778            # 로컬 목(쓰기 여정 전부)
//
// 라이브에는 쓰지 않는다: kind:'write' TC 는 LIVE 모드에서 SKIP(사유 기록)된다.
// 결과는 personas-result.json + personas-result.md 로 저장된다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const base = (process.argv[2] || "http://127.0.0.1:8778").replace(/\/$/, "");
const isLive = /dmc-attendance\.web\.app/.test(base);
const API = `${base}/api/dongbaek`;

async function api(action, { query = {}, body } = {}) {
  const qs = new URLSearchParams({ action, ...query }).toString();
  const opts = body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : {};
  const res = await fetch(`${API}?${qs}`, opts);
  let data = {};
  try { data = await res.json(); } catch { data = { ok: false, error: "non-json" }; }
  return { status: res.status, ...data };
}
async function page(p) {
  const res = await fetch(`${base}/dongbaek/${p}`);
  return { status: res.status, html: await res.text() };
}

const T = [];
const tc = (persona, id, title, kind, run) => T.push({ persona, id, title, kind, run });
const ok = (cond, expected, actual) => ({ pass: !!cond, expected, actual });
const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const TODAY = process.env.MOCK_TODAY || (isLive ? kstToday() : "2026-12-22"); // 목은 MOCK_TODAY, 라이브는 실제 오늘 (day1=2026-12-21 → 1주차)
const daysAgo = (n) => { const d = new Date(Date.UTC(+TODAY.slice(0, 4), +TODAY.slice(5, 7) - 1, +TODAY.slice(8, 10))); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
// 주 시작일은 서버(week-info)에서 온다 — day1이 바뀌어도 하드코딩이 깨지지 않는다.
const WI = await api("week-info");
const weekStart = (n) => { const w = (WI.weeks || []).find((x) => x.number === n); return w ? w.start : null; };

// ─── P1. 비회원 방문자 (기기 토큰 없음) ──────────────────────────────
tc("P1 비회원", "TC1-1", "홈·주간·팀·더보기·주차 링 페이지가 모두 열린다", "read", async () => {
  const ps = ["", "my.html", "team.html", "more.html", "calendar.html", "join.html", "exception.html", "garmin.html"];
  const codes = [];
  for (const p of ps) codes.push(`${p || "index"}:${(await page(p)).status}`);
  return ok(codes.every((c) => c.endsWith(":200")), "전부 200", codes.join(" "));
});
tc("P1 비회원", "TC1-2", "주차 링 화면에 4탭이 아닌 '더보기 ›' 진입 표시가 있다", "read", async () => {
  const r = await page("calendar.html");
  return ok(r.html.includes("more.html") && r.html.includes("주차 링"), "주차 링 + 더보기 링크", "calendar.html 내용 확인");
});
tc("P1 비회원", "TC1-3", "주간 마일리지 주차 정보(week-info)는 공개다", "read", async () => {
  const r = await api("week-info");
  return ok(r.ok === true && Array.isArray(r.weeks), "ok:true + weeks[]", JSON.stringify(r).slice(0, 90));
});
tc("P1 비회원", "TC1-4", "개인 액션은 닉네임 없이 호출하면 400", "read", async () => {
  const r = await api("my-status");
  return ok(r.status === 400 && /닉네임/.test(r.error || ""), "400 닉네임 요구", `${r.status} ${r.error}`);
});
tc("P1 비회원", "TC1-5", "목록성 액션(훈련표·기록·예외목록)은 닉네임 없이도 열린다", "read", async () => {
  const [s, rec, exc] = [await api("list-slots", { query: { dates: "2026-12-11" } }), await api("list-records"), await api("list-exceptions")];
  return ok(s.ok && rec.ok && exc.ok, "셋 다 ok", `slots:${s.ok} records:${rec.ok} exceptions:${exc.ok}`);
});

// ─── P2. 신규 회원 (가입) ─────────────────────────────────────────
tc("P2 신규회원", "TC2-1", "명단 조회가 열린다(list-participants)", "read", async () => {
  const r = await api("list-participants");
  return ok(r.ok === true && Array.isArray(r.participants), "ok + participants[]", `ok:${r.ok} n=${(r.participants || []).length}`);
});
tc("P2 신규회원", "TC2-2", "명단에 없는 닉네임으로 가입하면 404", "read", async () => {
  const r = await api("join", { body: { nickname: "없는사람_QA", pin: "9999", pinConfirm: "9999" } });
  return ok(r.status === 404, "404 명단에 없음", `${r.status} ${r.error}`);
});
tc("P2 신규회원", "TC2-3", "PIN 확인 불일치면 400", "write", async () => {
  const r = await api("join", { body: { nickname: "바다", pin: "1111", pinConfirm: "2222" } });
  return ok(r.status === 400, "400 PIN 불일치", `${r.status} ${r.error}`);
});
tc("P2 신규회원", "TC2-4", "정상 가입 → rememberToken 발급", "write", async () => {
  const r = await api("join", { body: { nickname: "바다", pin: "1357", pinConfirm: "1357", goalTime: "3:00:00", motto: "함께 달려요", weeklyKmGoal: 30 } });
  return ok(r.ok && !!r.rememberToken, "ok + rememberToken", JSON.stringify(r).slice(0, 100));
});
tc("P2 신규회원", "TC2-5", "이미 가입된 닉네임 재가입은 409", "write", async () => {
  const r = await api("join", { body: { nickname: "바다", pin: "1357", pinConfirm: "1357" } });
  return ok(r.status === 409 || r.ok === false, "409", `${r.status} ${r.error}`);
});
tc("P2 신규회원", "TC2-6", "가입 후 my-status 가 registered:true", "write", async () => {
  const r = await api("my-status", { query: { nickname: "바다" } });
  return ok(r.ok && r.registered === true, "registered:true", `registered:${r.registered}`);
});

// ─── P3. 기존 회원 (출석) ────────────────────────────────────────
let token = "";
tc("P3 기존회원", "TC3-1", "로그인(기기 기억) → rememberToken", "write", async () => {
  const r = await api("login", { body: { nickname: "바다", pin: "1357", remember: true } });
  token = r.rememberToken || "";
  return ok(r.ok && !!token, "ok + token", `${r.ok} token:${token ? "발급" : "없음"}`);
});
tc("P3 기존회원", "TC3-2", "오늘 상태 조회(summary) — 점수·목표", "read", async () => {
  const r = await api("summary", { query: { nickname: "바다", date: TODAY } });
  return ok(r.ok === true && "canCheckIn" in r && "weekScore" in r, "canCheckIn/weekScore", JSON.stringify(r).slice(0, 110));
});
tc("P3 기존회원", "TC3-3", "출석하기 → 성공하고 already 로 바뀐다", "write", async () => {
  const before = await api("summary", { query: { nickname: "바다", date: TODAY } });
  const r = await api("check-in", { body: { nickname: "바다", date: TODAY, rememberToken: token } });
  const after = await api("summary", { query: { nickname: "바다", date: TODAY } });
  return ok(r.ok === true && after.already === true && after.weekScore >= before.weekScore, "출석 반영", `before:${before.weekScore} after:${after.weekScore} err:${r.error || "-"}`);
});
tc("P3 기존회원", "TC3-4", "같은 날 재출석은 중복 기록을 만들지 않는다(멱등)", "write", async () => {
  const r = await api("check-in", { body: { nickname: "바다", date: TODAY, rememberToken: token } });
  // ⚠️ docs 15 §U2 는 재출석을 400 으로 적었지만 현재 구현은 멱등(중복 기록 없음)이다 — 정책 확인 필요.
  return ok(r.already === true && r.canCheckIn === false, "멱등: 이미 출석·중복 기록 없음", `ok:${r.ok} already:${r.already} weekScore:${r.weekScore}`);
});
tc("P3 기존회원", "TC3-5", "미래 날짜 출석은 거부된다", "write", async () => {
  const r = await api("check-in", { body: { nickname: "바다", date: daysAgo(-1), rememberToken: token } });
  return ok(r.ok === false && /오늘 이후/.test(r.error || ""), "거부(미래)", JSON.stringify(r).slice(0, 90));
});
tc("P3 기존회원", "TC3-5b", "마감된 주의 출석은 회원이 못 고친다", "write", async () => {
  const closed = daysAgo(7); // 그 주 일요일이 이미 지난 날짜
  const r = await api("check-in", { body: { nickname: "바다", date: closed, rememberToken: token } });
  return ok(r.ok === false && /마감|훈련일이 아닙니다/.test(r.error || ""), "거부(마감 주)", `${closed} → ${r.error}`);
});
tc("P3 기존회원", "TC3-6", "팀 명단(roster)에 내 출석이 반영된다", "read", async () => {
  const r = await api("roster", { query: { date: TODAY } });
  if (!r.ok) return ok(false, "roster ok", JSON.stringify(r).slice(0, 80));
  if (!(r.members || []).length) return { skip: "회원 0명(시즌 시작 전) — 반영을 확인할 데이터가 없음" };
  const me = (r.members || []).find((m) => m.nickname === "바다");
  if (!me) return { skip: "대상에 페르소나(바다) 데이터가 없음(라이브)" };
  return ok(me.attendedToday === true, "명단에 포함 + 오늘 출석", `attendedToday:${me.attendedToday}`);
});

// ─── P4. 가민 연동 회원 (거리·주차 링) ────────────────────────────
tc("P4 가민회원", "TC4-1", "주간 목표 설정(save-goal weeklyKmGoal=40)", "write", async () => {
  const r = await api("save-goal", { body: { nickname: "바다", weeklyKmGoal: 40, rememberToken: token } });
  return ok(r.ok === true && r.goal.weeklyKmGoal === 40, "40 반영", JSON.stringify(r.goal || r).slice(0, 90));
});
tc("P4 가민회원", "TC4-2", "저장된 가민 활동이 주차 링 km에 반영된다(캐시 아님)", "write", async () => {
  // 거리는 클라이언트 캐시(save-distance)가 아니라 서버에 쌓인 가민 활동에서 파생된다.
  // 목은 1주차 하루를 33.4km 활동으로 심어 둔다(mock-dongbaek-server.mjs).
  const w = await api("my-weeks", { query: { nickname: "바다" } });
  const wk1 = (w.weeks || []).find((x) => x.number === 1);
  return ok(wk1 && Number(wk1.km) === 33.4, "1주차 km 33.4(가민 활동 파생)", wk1 ? `km:${wk1.km} goal:${wk1.goalKm}` : "주차 없음");
});
tc("P4 가민회원", "TC4-3", "지난 주 목표가 주차별로 보존된다(weeks 맵)", "write", async () => {
  await api("save-distance", { body: { nickname: "바다", week: weekStart(2), weekNumber: 2, km: 12, count: 1, goalKm: 25, rememberToken: token } });
  const w = await api("my-weeks", { query: { nickname: "바다" } });
  const w1 = (w.weeks || []).find((x) => x.number === 1);
  const w2 = (w.weeks || []).find((x) => x.number === 2);
  return ok(w1 && w2 && Number(w1.goalKm) === 40 && Number(w2.goalKm) === 25, "1주 40 / 2주 25", `1주:${w1?.goalKm} 2주:${w2?.goalKm}`);
});
tc("P4 가민회원", "TC4-4", "거리 공개 동의 → distance-board 에 노출", "write", async () => {
  await api("set-distance-public", { body: { nickname: "바다", distancePublic: true, rememberToken: token } });
  const b = await api("distance-board");
  const me = (b.distances || []).find((d) => d.nickname === "바다");
  return ok(b.ok && !!me, "공개 목록에 포함", me ? `km:${me.km} goal:${me.goalKm}` : "미포함");
});
tc("P4 가민회원", "TC4-5", "주차 링이 시즌 전체 주차를 돌려준다", "read", async () => {
  const w = await api("my-weeks", { query: { nickname: "바다" } });
  const nums = (w.weeks || []).map((x) => x.number);
  return ok(w.ok && nums.length >= 10 && nums[0] > 0, "1주차부터 여러 주", `${nums.length}주`);
});

// ─── P8. 미연동 회원 — 수동 거리 (2026-12) ────────────────────────
let manualTok = "";
tc("P8 수동거리", "TC8-1", "미연동 회원(별하)이 수동 거리를 직접 남긴다", "write", async () => {
  const j = await api("join", { body: { nickname: "별하", pin: "2468", pinConfirm: "2468" } });
  manualTok = j.rememberToken || (await api("login", { body: { nickname: "별하", pin: "2468", remember: true } })).rememberToken || "";
  const r = await api("save-manual-distance", { body: { nickname: "별하", date: TODAY, km: 5.2, dur: 1800, rememberToken: manualTok } });
  return ok(r.ok === true && r.manual && r.manual[TODAY] && r.manual[TODAY].km === 5.2, "수동 저장", JSON.stringify(r).slice(0, 90));
});
tc("P8 수동거리", "TC8-2", "수동 거리는 팀 보드에 기본 공개된다", "write", async () => {
  const b = await api("distance-board");
  const me = (b.distances || []).find((d) => d.nickname === "별하");
  return ok(!!me && me.source === "manual" && me.km === 5.2, "별하 manual 공개", me ? `km:${me.km}` : "미포함");
});
tc("P8 수동거리", "TC8-3", "가민 연동 회원은 수동 입력을 거부한다(409)", "write", async () => {
  const r = await api("save-manual-distance", { body: { nickname: "바다", date: TODAY, km: 3, rememberToken: token } });
  return ok(r.status === 409, "409 거부", JSON.stringify(r).slice(0, 80));
});
tc("P8 수동거리", "TC8-4", "사진 인식(OCR)은 키가 없으면 no-key 로 알린다", "read", async () => {
  const r = await api("extract-distance", { body: { nickname: "별하", imageBase64: "data:image/png;base64,iVBORw0KGgo=", rememberToken: manualTok } });
  return ok(r.ok === false && r.reason === "no-key", "no-key", JSON.stringify(r).slice(0, 80));
});

// ─── P5. 예외 신청 회원 ──────────────────────────────────────────
tc("P5 예외신청", "TC5-1", "예외 신청(submit-exception)", "write", async () => {
  const r = await api("submit-exception", {
    body: { nickname: "바다", kind: "부상", dates: [daysAgo(-2)], reason: "발목", rememberToken: token },
  });
  return ok(r.ok === true, "접수 ok", JSON.stringify(r).slice(0, 100));
});
tc("P5 예외신청", "TC5-2", "본인 예외 목록이 조회된다", "write", async () => {
  const r = await api("list-exceptions", { query: { nickname: "바다" } });
  return ok(r.ok && (r.exceptions || []).length > 0, "1건 이상", `${(r.exceptions || []).length}건`);
});
tc("P5 예외신청", "TC5-3", "승인 전 예외는 점수에 안 들어간다(0.5점 미반영)", "write", async () => {
  const w = await api("my-weeks", { query: { nickname: "바다" } });
  const w1 = (w.weeks || []).find((x) => x.number === 1);
  return ok(!!w1 && Number(w1.score) === 1, "1주차 점수 1(출석만, 예외 미승인)", `1주차 score:${w1?.score}`);
});

// ─── P6. 운영진 ────────────────────────────────────────────────
tc("P6 운영진", "TC6-1", "운영진 액션을 인증 없이 호출하면 401", "read", async () => {
  const r = await api("review-exception", { body: { nickname: "바다", dates: ["2026-12-16"], decision: "approve" } });
  return ok(r.status === 401, "401 운영진 인증 필요", `${r.status} ${r.error}`);
});
tc("P6 운영진", "TC6-2", "운영 화면이 부르는 목록 액션은 닉네임 없이 통과한다", "read", async () => {
  const [snap, slots] = [await api("get-snapshot"), await api("list-slots", { query: { dates: "2026-12-11" } })];
  return ok(snap.status !== 400 && slots.ok === true, "400 아님(가드 통과)", `snapshot:${snap.status} slots:${slots.status}`);
});
tc("P6 운영진", "TC6-3", "관리 페이지가 열린다", "read", async () => {
  const r = await page("admin.html");
  return ok(r.status === 200, "200", String(r.status));
});

// ─── P6. 운영진 (쓰기: 목 전용 / 라이브는 SKIP) ──────────────────
// 운영진 = 닉네임 허용목록 + 기기 토큰(비번 없음). 목 시드의 운영진 닉네임(롸져)으로 로그인한다.
const OPS_NICK = process.env.DONGBAEK_OPS_NICK || "롸져";
const OPS_PIN = process.env.DONGBAEK_OPS_PIN || "1357";
let opsToken = "";
tc("P6 운영진", "TC6-0", "운영진이 본인 닉네임으로 로그인해 기기 토큰을 받는다", "write", async () => {
  const j = await api("join", { body: { nickname: OPS_NICK, pin: OPS_PIN, pinConfirm: OPS_PIN } });
  opsToken = j.rememberToken || (await api("login", { body: { nickname: OPS_NICK, pin: OPS_PIN, remember: true } })).rememberToken || "";
  return ok(!!opsToken, "토큰 발급", opsToken ? "발급" : "없음");
});
const adminApi = (action, body = {}, query = {}) => api(action, { query, body: { ...body, rememberToken: opsToken } });
tc("P6 운영진", "TC6-4", "운영진이 훈련표(슬롯)를 저장하고 조회된다", "write", async () => {
  const set = await adminApi("update-slot", { date: weekStart(1), title: "토요 훈련" });
  const got = await api("list-slots", { query: { dates: weekStart(1) } });
  return ok(set.ok && got.ok && got.slots && got.slots[weekStart(1)], "저장·조회", `set:${set.ok} got:${JSON.stringify(got.slots || {}).slice(0, 60)}`);
});
tc("P6 운영진", "TC6-5", "운영진이 명단에 회원을 추가하면 명단에 뜬다", "write", async () => {
  const add = await adminApi("add-participant", { nickname: "QA_신규" });
  const list = await api("list-participants");
  return ok(add.ok && (list.participants || []).some((p) => p.nickname === "QA_신규"), "명단 반영", `add:${add.ok} n=${(list.participants || []).length}`);
});
tc("P6 운영진", "TC6-6", "예외를 승인하면 그 주 점수에 0.5점이 반영된다", "write", async () => {
  const before = await api("my-weeks", { query: { nickname: "바다" } });
  const b1 = (before.weeks || []).find((w) => w.number === 1);
  const rev = await adminApi("review-exception", { nickname: "바다", dates: [daysAgo(-2)], decision: "approve" });
  const after = await api("my-weeks", { query: { nickname: "바다" } });
  const a1 = (after.weeks || []).find((w) => w.number === 1);
  return ok(rev.ok && Number(a1?.score) > Number(b1?.score || 0), "0.5 반영(1주차)", `before:${b1?.score} after:${a1?.score} rev:${rev.ok}`);
});
tc("P6 운영진", "TC6-7", "스냅샷 생성 → get-snapshot 으로 조회", "write", async () => {
  const made = await adminApi("snapshot");
  const got = await api("get-snapshot");
  return ok(made.ok && got.ok && !!got.snapshot, "생성·조회", `made:${made.ok} got:${got.ok}`);
});

// 참가자는 손으로 치지 않는다 — 동마클 회원 명단에서 고른다. 팀은 명단에서 자동으로 온다.
tc("P6 운영진", "TC6-8", "클럽 명단(list-members)은 인증 없으면 거부, 운영진 토큰이면 명단을 준다", "write", async () => {
  const noTok = await api("list-members", {});
  const withTok = await adminApi("list-members");
  const rows = withTok.members || [];
  const hidden = rows.some((m) => m.nickname === "감춤");
  return ok(noTok.ok === false && withTok.ok === true && rows.length > 0 && !hidden,
    "무인증 거부 + 명단 반환(hidden 제외)", `noTok:${noTok.status}/${noTok.ok} n:${rows.length} hidden노출:${hidden}`);
});
tc("P6 운영진", "TC6-9", "참가자 추가는 명단에서 팀을 가져온다(팀 입력 불필요)", "write", async () => {
  const add = await adminApi("add-participant", { nickname: "별하" });
  const list = await api("list-participants");
  const me = (list.participants || []).find((p) => p.nickname === "별하");
  return ok(add.ok && !!me && me.team === "T1", "별하 추가 + 팀 T1(명단값)", `add:${add.ok} team:${me && me.team}`);
});

// ─── 실행 ────────────────────────────────────────────────────
// ─── P5. 예외 규칙 경계 ────────────────────────────────────────
tc("P5 예외신청", "TC5-4", "7일을 넘긴 날짜 예외는 거부된다", "read", async () => {
  const r = await api("submit-exception", { body: { nickname: "바다", kind: "일정", dates: [daysAgo(8)], reason: "x" } });
  return ok(r.ok === false && /7일/.test(r.error || ""), "거부(7일 초과)", `${r.status} ${r.error}`);
});
tc("P5 예외신청", "TC5-5", "미래(앞으로) 날짜 예외는 접수된다 — 예외는 미리 신청", "write", async () => {
  const r = await api("submit-exception", { body: { nickname: "바다", kind: "일정", dates: [daysAgo(-1)], reason: "x" } });
  return ok(r.ok === true, "접수(미래)", `${r.status} ${r.error || "ok"}`);
});
tc("P5 예외신청", "TC5-6", "허용되지 않은 예외 종류는 거부된다", "read", async () => {
  const r = await api("submit-exception", { body: { nickname: "바다", kind: "감기", dates: [daysAgo(1)], reason: "x" } });
  return ok(r.ok === false && /종류/.test(r.error || ""), "거부(종류)", `${r.status} ${r.error}`);
});
tc("P5 예외신청", "TC5-7", "여러 날짜를 신청해도 날짜마다 1건만 저장된다(중복 없음)", "write", async () => {
  const d1 = daysAgo(-3), d2 = daysAgo(-4);
  const sub = await api("submit-exception", { body: { nickname: "바다", kind: "부상", dates: [d1, d2], reason: "여러 날" } });
  const list = await api("list-exceptions", { query: { nickname: "바다" } });
  const mine = (list.exceptions || []).filter((e) => (e.dates || []).includes(d1) || (e.dates || []).includes(d2));
  const entries = mine.reduce((s, e) => s + (e.dates || []).length, 0);
  return ok(sub.ok === true && mine.length === 2 && entries === 2, "2 날짜 → 2건·날짜 2", `docs:${mine.length} dates:${entries}`);
});
tc("P5 예외신청", "TC5-8", "이미 신청한 날짜를 다시 신청하면 거부된다(삭제 후 재신청)", "write", async () => {
  const d = daysAgo(-1); // TC5-5 에서 이미 pending
  const r = await api("submit-exception", { body: { nickname: "바다", kind: "부상", dates: [d], reason: "x" } });
  return ok(r.ok === false && /이미/.test(r.error || ""), "거부(중복)", `${r.status} ${r.error}`);
});
tc("P5 예외신청", "TC5-9", "본인 예외를 삭제하면 목록에서 사라진다", "write", async () => {
  const d = daysAgo(-1);
  const del = await api("delete-exception", { body: { nickname: "바다", date: d, rememberToken: token } });
  const list = await api("list-exceptions", { query: { nickname: "바다" } });
  const still = (list.exceptions || []).some((e) => (e.dates || []).includes(d));
  return ok(del.ok === true && !still, "삭제 ok · 목록에서 사라짐", `del:${del.ok} still:${still}`);
});

// ─── P3. 인증 경계 ─────────────────────────────────────────────
tc("P3 기존회원", "TC3-7", "PIN 없이 출석하면 처음 출석 안내(needsSetup)", "read", async () => {
  const r = await api("check-in", { body: { nickname: "가람", date: TODAY } });
  return ok(r.ok === false && r.needsSetup === true, "needsSetup", `${r.status} ${JSON.stringify(r).slice(0, 80)}`);
});

// ─── P7. 기록 제출(시즌 말) ────────────────────────────────────
tc("P7 기록제출", "TC7-1", "대회 기록(완주+넷타임)을 제출한다", "write", async () => {
  const r = await api("save-record", { body: { nickname: "바다", status: "완주", netTime: "2:54:53" } });
  return ok(r.ok === true && !!r.record, "ok + record", JSON.stringify(r).slice(0, 110));
});
tc("P7 기록제출", "TC7-2", "운영진이 기록 현황을 본다(records-status)", "write", async () => {
  const r = await adminApi("records-status");
  return ok(r.ok === true && r.total >= 1, "total>=1", `total:${r.total} by:${JSON.stringify(r.byStatus || {})}`);
});

tc("P6 운영진", "TC6-10", "주차 훈련을 일괄 저장한다(bulk-slots)", "write", async () => {
  const past = daysAgo(1), future = daysAgo(-2); // 휴무는 지난 날짜에 못 준다 → 미래 날짜에 준다
  const set = await adminApi("bulk-slots", { slots: [{ date: past, title: "지난 훈련" }, { date: future, isRestDay: true, title: "휴무" }] });
  const got = await api("list-slots", { query: { dates: `${past},${future}` } });
  const okRows = got.ok && got.slots && got.slots[future] && got.slots[future].isRestDay === true && got.slots[past].title === "지난 훈련";
  return ok(set.ok && set.count === 2 && okRows, "2일 저장·조회", `set:${set.ok}/${set.count} rest:${got.slots && got.slots[future] && got.slots[future].isRestDay}`);
});

// ─── P3. 주 내 수정 · 휴무 (2026-12 정책) ─────────────────────
tc("P3 기존회원", "TC3-8", "휴무로 지정한 날은 출석이 거부된다", "write", async () => {
  await adminApi("update-slot", { date: TODAY, isRestDay: true });
  const r = await api("check-in", { body: { nickname: "바다", date: TODAY, rememberToken: token } });
  await adminApi("update-slot", { date: TODAY, isRestDay: false }); // 원복
  return ok(r.ok === false && /휴무/.test(r.error || ""), "거부(휴무)", `${r.status} ${r.error}`);
});

tc("P3 기존회원", "TC3-9", "같은 주의 지난 날짜에도 출석을 남길 수 있다", "write", async () => {
  const d = daysAgo(1);
  const r = await api("check-in", { body: { nickname: "바다", date: d, rememberToken: token } });
  return ok(r.ok === true && r.already === true, "ok + already", `ok:${r.ok} already:${r.already} week:${r.weekScore}`);
});

tc("P3 기존회원", "TC3-10", "남긴 출석을 취소한다(삭제)", "write", async () => {
  const d = daysAgo(1);
  const r = await api("check-in", { body: { nickname: "바다", date: d, rememberToken: token, remove: true } });
  const s = await api("summary", { query: { nickname: "바다", date: d } });
  return ok(r.ok === true && r.removed === true && s.already === false, "removed + 사라짐", `removed:${r.removed} already:${s.already}`);
});

tc("P6 운영진", "TC6-11", "지난 날짜는 휴무로 지정할 수 없다", "write", async () => {
  const r = await adminApi("update-slot", { date: daysAgo(1), isRestDay: true });
  return ok(r.ok === false && /지난 날짜/.test(r.error || ""), "거부(지난 날짜)", `${r.status} ${r.error}`);
});

tc("P6 운영진", "TC6-12", "운영진이 지난 날짜 출석을 대신 남기고 취소한다", "write", async () => {
  const d = daysAgo(3); // 시즌 안 지난 날짜(회원이면 마감됐을 수 있음)
  const set = await adminApi("check-in", { nickname: "가람", date: d });
  const sum = await api("summary", { query: { nickname: "가람", date: d } });
  const del = await adminApi("check-in", { nickname: "가람", date: d, remove: true });
  const sum2 = await api("summary", { query: { nickname: "가람", date: d } });
  return ok(set.ok && sum.already === true && del.ok && del.removed === true && sum2.already === false, "대신 남기기/취소", `set:${set.ok} already:${sum.already} del:${del.removed} after:${sum2.already}`);
});

// ─── P3. 예외 날짜 출석 확인 ──────────────────────────────
tc("P3 기존회원", "TC3-11", "예외가 있는 날에 출석하면 예외 취소를 묻는다", "write", async () => {
  const d = daysAgo(1); // 12-21
  await api("submit-exception", { body: { nickname: "바다", kind: "부상", dates: [d], reason: "확인 테스트", rememberToken: token } });
  const r = await api("check-in", { body: { nickname: "바다", date: d, rememberToken: token } });
  return ok(r.ok === false && r.needsExceptionCancel === true, "needsExceptionCancel", `${r.status} ${JSON.stringify(r).slice(0, 90)}`);
});
tc("P3 기존회원", "TC3-12", "확인하면 예외를 취소하고 출석한다", "write", async () => {
  const d = daysAgo(1);
  const r = await api("check-in", { body: { nickname: "바다", date: d, rememberToken: token, cancelException: true } });
  const list = await api("list-exceptions", { query: { nickname: "바다" } });
  const still = (list.exceptions || []).some((e) => (e.dates || []).includes(d));
  return ok(r.ok === true && !still, "출석 ok · 예외 삭제됨", `ok:${r.ok} still:${still}`);
});

const results = [];
for (const t of T) {
  const row = { persona: t.persona, id: t.id, title: t.title, kind: t.kind };
  if (isLive && t.kind === "write") {
    Object.assign(row, { verdict: "SKIP", reason: "라이브 쓰기 금지(실 시즌 데이터 보호)", expected: "-", actual: "-" });
  } else {
    try {
      const r = await t.run();
      if (r && r.skip) {
        Object.assign(row, { verdict: "SKIP", reason: r.skip, expected: "-", actual: r.skip });
      } else {
        Object.assign(row, { verdict: r.pass ? "PASS" : "FAIL", expected: r.expected, actual: String(r.actual).slice(0, 200) });
      }
    } catch (e) {
      Object.assign(row, { verdict: "FAIL", expected: "-", actual: "예외: " + String(e.message).slice(0, 160) });
    }
  }
  results.push(row);
  const icon = row.verdict === "PASS" ? "✓" : row.verdict === "SKIP" ? "–" : "✗";
  console.log(`${icon} ${row.id} [${row.persona}] ${row.title}${row.verdict === "PASS" ? "" : ` → ${row.actual}`}`);
}

const by = (v) => results.filter((r) => r.verdict === v).length;
const summary = { base, mode: isLive ? "LIVE(읽기/부정)" : "LOCAL MOCK(전체)", total: results.length, pass: by("PASS"), fail: by("FAIL"), skip: by("SKIP") };
const suffix = isLive ? "-live" : "";
fs.writeFileSync(path.join(HERE, `personas-result${suffix}.json`), JSON.stringify({ summary, results }, null, 1));
const md = [
  `# 동백 페르소나 QA 결과`,
  ``,
  `- 대상: \`${summary.base}\` (${summary.mode})`,
  `- 실행: ${new Date().toISOString()}`,
  `- 합계 ${summary.total} · 통과 ${summary.pass} · 실패 ${summary.fail} · 건너뜀 ${summary.skip}`,
  ``,
  `| TC | 페르소나 | 항목 | 종류 | 판정 | 실제 |`,
  `|---|---|---|---|---|---|`,
  ...results.map((r) => `| ${r.id} | ${r.persona} | ${r.title} | ${r.kind} | ${r.verdict} | ${String(r.actual).replace(/\|/g, "/")} |`),
].join("\n");
fs.writeFileSync(path.join(HERE, `personas-result${suffix}.md`), md);
console.log(`\n${summary.total} TC · PASS ${summary.pass} · FAIL ${summary.fail} · SKIP ${summary.skip}`);
if (process.exitCode === undefined) process.exitCode = summary.fail ? 1 : 0;
