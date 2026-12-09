#!/usr/bin/env node
/**
 * 동백 회원 홈 QA — "이번 주 요일 도트로 출석 남기기/취소"가 실제로 동작하는지 본다.
 *   MOCK_TODAY=2026-12-15 node scripts/mock-dongbaek-server.mjs &
 *   MOCK_TODAY=2026-12-15 node scripts/qa-member-home.mjs http://127.0.0.1:8795/dongbaek
 * 로그인(기기 토큰) 상태를 localStorage 에 심고, 도트를 눌러 출석이 남는지 확인한다.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.argv.slice(2).find((a) => !a.startsWith("--")) || "http://127.0.0.1:8795/dongbaek").replace(/\/$/, "");
const API = BASE.replace(/\/dongbaek$/, "") + "/api/dongbaek";
const TODAY = process.env.QA_TODAY || process.env.MOCK_TODAY || "2026-12-15";
const NICK = process.env.QA_NICK || "바다";
const PIN = "1234";
const CHROME = process.env.CHROME_BIN || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = Number(process.env.CDP_PORT || 9335);
const OUT = process.env.QA_OUT || "qa-output";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(action, body) {
  const res = await fetch(`${API}?action=${action}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  return res.json().catch(() => ({}));
}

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

// 1) 기기 토큰 확보(가입돼 있으면 로그인)
let token = (await api("join", { nickname: NICK, pin: PIN, pinConfirm: PIN })).rememberToken;
if (!token) token = (await api("login", { nickname: NICK, pin: PIN, remember: true })).rememberToken;
if (!token) { console.error("토큰 발급 실패 — 목이 떠 있는지 확인"); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dongbaek-home-"));
fs.mkdirSync(path.join(path.resolve(OUT), "screens"), { recursive: true });
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--window-size=430,1100", "about:blank"], { stdio: "ignore" });

let ws, session, fail = 0;
const evalJS = async (c, expr, awaitP = false) => {
  const r = await c.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: awaitP }, session);
  return r.result?.result?.value;
};
try {
  const ver = await waitForDevtools();
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const c = cdp(ws);
  const { result: { targetId } } = await c.send("Target.createTarget", { url: "about:blank" });
  session = (await c.send("Target.attachToTarget", { targetId, flatten: true })).result.sessionId;
  for (const d of ["Runtime.enable", "Page.enable"]) await c.send(d, {}, session);
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      const F = new Date(${JSON.stringify(TODAY + "T12:00:00+09:00")}).getTime(); const R = Date;
      class D extends R { constructor(...a){ if (a.length === 0) super(F); else super(...a); } static now(){ return F; } }
      window.Date = D;
      localStorage.setItem('dongbaek-device', JSON.stringify({ nickname: ${JSON.stringify(NICK)}, token: ${JSON.stringify(token)} }));
    })();`,
  }, session);

  await c.send("Page.navigate", { url: `${BASE}/index.html?today=${TODAY}` }, session);
  await evalJS(c, `new Promise(res=>{const t0=Date.now();(function p(){if(document.readyState==='complete'&&document.querySelectorAll('#week-dots button').length||Date.now()-t0>9000)return res(1);setTimeout(p,200);})();})`, true);
  const dots = await evalJS(c, `[...document.querySelectorAll('#week-dots button')].map(b=>b.className+'|'+b.textContent).join('\\n')`);
  console.log("=== 요일 도트 ===\n" + dots + "\n");
  const n = await evalJS(c, `document.querySelectorAll('#week-dots button').length`);
  if (n !== 7) { console.log(`✗ 도트가 7개가 아님 (${n})`); fail++; }

  // 아직 출석 전인 지난 날짜 하나를 눌러 출석을 남긴다.
  // 그 주 일요일이 아직 안 지난 날짜를 고른다(오늘 우선, 없으면 가장 늦은 날).
  const pick = `(() => { const bs=[...document.querySelectorAll('#week-dots button:not([disabled])')].filter(x=>/none/.test(x.className)); const b=bs.find(x=>/today/.test(x.className))||bs[bs.length-1]; return b?b.title.replace(/ .*/,''):null; })()`;
  const target = await evalJS(c, pick);
  if (!target) { console.log("✗ 누를 수 있는(출석 전) 날짜가 없음"); fail++; }
  else {
    const before = await api("summary", null);
    await evalJS(c, `(() => { const bs=[...document.querySelectorAll('#week-dots button:not([disabled])')].filter(x=>/none/.test(x.className)); const b=bs.find(x=>/today/.test(x.className))||bs[bs.length-1]; b&&b.click(); return 1; })()`);
    await sleep(1200);
    const after = await evalJS(c, `[...document.querySelectorAll('#week-dots button')].filter(b=>/attend/.test(b.className)).length`);
    console.log(`클릭한 날짜: ${target} → 출석 상태 도트 ${after}개`);
    if (after < 1) { console.log("✗ 클릭 후 출석으로 바뀌지 않음"); fail++; }
    // 취소도 확인
    await evalJS(c, `[...document.querySelectorAll('#week-dots button')].find(x=>/attend/.test(x.className)).click()`);
    await sleep(1200);
    const afterCancel = await evalJS(c, `[...document.querySelectorAll('#week-dots button')].filter(b=>/attend/.test(b.className)).length`);
    console.log(`취소 후 출석 도트 ${afterCancel}개`);
    if (afterCancel >= after) { console.log("✗ 취소가 안 됨"); fail++; }
  }

  const ss = await c.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, session);
  if (ss.result?.data) {
    const p = path.join(path.resolve(OUT), "screens", "member-home-week.png");
    fs.writeFileSync(p, Buffer.from(ss.result.data, "base64"));
    console.log(`\n스크린샷: ${p}`);
  }
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
console.log(fail ? `\n✗ 실패 ${fail}건` : "\n✓ 회원 홈 요일 도트로 출석 남기기/취소 동작");
process.exit(fail ? 1 : 0);
