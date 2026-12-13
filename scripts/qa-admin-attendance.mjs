#!/usr/bin/env node
/**
 * 동백 운영 "출석부" 렌더 QA — 헤드리스 크롬(CDP)으로 실제 화면을 확인한다.
 *   · 운영 화면에 비밀번호로 들어가 출석 탭을 열고, 주차별 출석·날짜 검색이
 *     실제로 렌더되는지(훈련/휴무 표시 포함) 본다.
 *   · 의존성 없음(Node 내장 WebSocket/fetch). 목 서버와 함께 쓴다:
 *       MOCK_TODAY=2026-12-15 node scripts/mock-dongbaek-server.mjs &
 *       node scripts/qa-admin-attendance.mjs http://127.0.0.1:8791
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.argv.slice(2).find((a) => !a.startsWith("--")) || "http://127.0.0.1:8791").replace(/\/$/, "");
const OPS_NICK = process.env.DONGBAEK_OPS_NICK || "게살볶음밥";
const OPS_PIN = process.env.DONGBAEK_OPS_PIN || "1357";
const CITY_DATE = process.env.QA_DATE || "2026-12-15";
const CHROME = process.env.CHROME_BIN || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = Number(process.env.CDP_PORT || 9334);
const OUT = process.env.QA_OUT || "qa-output";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevtools(t = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < t) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return await r.json(); } catch {}
    await sleep(200);
  }
  throw new Error("devtools endpoint not ready");
}
function cdp(ws) {
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  return { send: (method, params = {}, sessionId) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify(sessionId ? { id: mid, method, params, sessionId } : { id: mid, method, params })); }) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dongbaek-att-"));
fs.mkdirSync(path.join(path.resolve(OUT), "screens"), { recursive: true });
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--window-size=430,1000", "about:blank"], { stdio: "ignore" });

let ws, session, fail = 0;
const evalJS = async (c, expr, awaitP = false) => {
  const r = await c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: awaitP }, session);
  if (r.result?.exceptionDetails) return "__EXC__" + (r.result.exceptionDetails.exception?.description || "");
  return r.result?.result?.value;
};
try {
  const ver = await waitForDevtools();
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const c = cdp(ws);
  const { result: { targetId } } = await c.send("Target.createTarget", { url: "about:blank" });
  const att = await c.send("Target.attachToTarget", { targetId, flatten: true });
  session = att.result.sessionId;
  for (const d of ["Runtime.enable", "Page.enable", "Network.enable"]) await c.send(d, {}, session);
  // 페이지 시계를 목(MOCK_TODAY)에 맞춘다 — 프로덕션에선 실제 브라우저 시계가 쓰인다.
  const FAKE_TODAY = process.env.QA_TODAY || CITY_DATE;
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const F = new Date(${JSON.stringify(FAKE_TODAY + "T12:00:00+09:00")}).getTime(); const R = Date; class D extends R { constructor(...a){ if (a.length === 0) super(F); else super(...a); } static now(){ return F; } } window.Date = D; })();`,
  }, session);

  await c.send("Page.navigate", { url: `${BASE}/admin.html` }, session);
  await sleep(1500);
  // 운영진 로그인 — 목에서 닉네임+PIN 으로 토큰을 받아 기기에 심는다(비번 없음).
  const postApi = (action, body) => fetch(`${BASE}/api/dongbaek?action=${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({}));
  let opsTok = "";
  { const j = await postApi("join", { nickname: OPS_NICK, pin: OPS_PIN, pinConfirm: OPS_PIN });
    opsTok = j.rememberToken || (await postApi("login", { nickname: OPS_NICK, pin: OPS_PIN, remember: true })).rememberToken || ""; }
  if (!opsTok) console.log("⚠ 운영진 토큰을 못 받았습니다(목 서버/닉네임 확인)");
  await evalJS(c, `localStorage.setItem('dongbaek-device', JSON.stringify({nickname: ${JSON.stringify(OPS_NICK)}, token: ${JSON.stringify(opsTok)}}))`);
  await c.send("Page.navigate", { url: `${BASE}/admin.html?r=1` }, session);
  await evalJS(c, `new Promise(res=>{const t0=Date.now();(function p(){if(document.readyState==='complete'||Date.now()-t0>9000) return res(document.readyState);setTimeout(p,200);})();})`, true);
  console.log(`위치: ${await evalJS(c, "location.href")}`);
  console.log(`readyState: ${await evalJS(c, "document.readyState")}  pwGate 존재: ${await evalJS(c, "!!document.getElementById('pwGate')")}  타이틀: ${await evalJS(c, "document.title")}`);
  const gate = await evalJS(c, `document.getElementById('pwGate') ? getComputedStyle(document.getElementById('pwGate')).display : '(엘리먼트 없음)'`);
  console.log(`인증 모달 표시: ${gate}  (none 이어야 정상 — 운영진 토큰으로 자동 통과)`);
  if (gate !== "none") fail++;

  const weeks = await evalJS(c, `[...((document.getElementById('attWeek')||{}).options||[])].map(o=>o.textContent).join(' | ')`);
  console.log(`주차 선택지: ${weeks || "(없음)"}`);
  if (!weeks) fail++;

  await evalJS(c, `[...document.querySelectorAll('#tabs button')].find(b=>b.dataset.tab==='attendance').click()`);
  const grid = await evalJS(c, `new Promise(res=>{const t0=Date.now();(function p(){const el=document.getElementById('weekGrid');const done=(el&&el.querySelector('table'))||Date.now()-t0>8000;if(done) return res(el?el.innerText:'(null)');setTimeout(p,200);})();})`, true);
  console.log("\n=== 주차별 출석(#weekGrid) ===\n" + grid);
  if (!/훈련/.test(grid) || !/\d{4}-\d{2}-\d{2}/.test(grid)) { console.log("✗ 주차별 출석이 렌더되지 않음"); fail++; }

  await evalJS(c, `document.getElementById('searchDate').value=${JSON.stringify(CITY_DATE)}`);
  await evalJS(c, `[...document.querySelectorAll('#panel-attendance button')].find(b=>b.textContent.includes('조회')).click()`);
  const day = await evalJS(c, `new Promise(res=>{const t0=Date.now();(function p(){const el=document.getElementById('dateResult');const done=(el&&el.querySelector('table'))||Date.now()-t0>8000;if(done) return res(el?el.innerText:'(null)');setTimeout(p,200);})();})`, true);
  console.log(`\n=== 날짜 검색 ${CITY_DATE} (#dateResult) ===\n` + day);
  if (!/출석/.test(day) || !/훈련|휴무/.test(day)) { console.log("✗ 날짜 출석부가 렌더되지 않음"); fail++; }

  const ss = await c.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, session);
  if (ss.result?.data) {
    const p = path.join(path.resolve(OUT), "screens", "admin-attendance.png");
    fs.writeFileSync(p, Buffer.from(ss.result.data, "base64"));
    console.log(`\n스크린샷: ${p}`);
  }
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
console.log(fail ? `\n✗ 실패 ${fail}건` : "\n✓ 출석부(주차별·날짜 검색) 정상 렌더 — 훈련/휴무 표시 포함");
process.exit(fail ? 1 : 0);
