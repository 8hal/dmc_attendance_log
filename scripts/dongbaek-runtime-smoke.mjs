#!/usr/bin/env node
/**
 * 동백 런타임 QA — 헤드리스 크롬(CDP)으로 각 페이지를 실제 로드해
 *   ① 콘솔/예외 에러  ② 실패 요청(404 등)  ③ 무동작 핸들러(런타임)  ④ 빈 영역(미구현 의심)
 * 을 모으고, 페이지별 스크린샷 + 마크다운 리포트를 만든다. (dogfood 방식의 자동화)
 * 의존성 없음(Node 22+ 내장 WebSocket/fetch 사용).
 *
 *   node scripts/dongbaek-runtime-smoke.mjs [baseUrl] [--out <dir>]
 *   기본 baseUrl = http://127.0.0.1:8791, --out = qa-output
 *   페이지 목록은 docs/dongbaek/ssot.json 의 pages 를 따른다.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
let BASE = args.find((a) => !a.startsWith("--")) || "http://127.0.0.1:8791";
BASE = BASE.replace(/\/$/, "");
const outIdx = args.indexOf("--out");
const OUT = (outIdx !== -1 ? args[outIdx + 1] : process.env.QA_OUT) || "qa-output";
const CHROME = process.env.CHROME_BIN || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = Number(process.env.CDP_PORT || 9333);

let PAGES = ["index.html", "my.html", "team.html", "more.html", "calendar.html",
  "exception.html", "join.html", "garmin.html", "admin.html", "privacy.html", "privacy-en.html"];
try { PAGES = JSON.parse(fs.readFileSync("docs/dongbaek/ssot.json", "utf8")).pages; } catch {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevtools(timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return await r.json(); } catch {}
    await sleep(200);
  }
  throw new Error("devtools endpoint not ready");
}

function cdp(ws) {
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  });
  const send = (method, params = {}, sessionId) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify(sessionId ? { id: mid, method, params, sessionId } : { id: mid, method, params }));
  });
  return { send, events };
}

const PROBE = `(() => {
  const KW = ["if","for","while","return","switch","typeof","new","function","catch","do","else","void"];
  const undef = [];
  document.querySelectorAll("*").forEach(el => {
    for (const a of el.attributes) {
      if (/^on/.test(a.name)) for (const m of a.value.matchAll(/([A-Za-z_$][\\w$]*)\\s*\\(/g)) {
        if (!KW.includes(m[1]) && typeof window[m[1]] === "undefined") undef.push(a.name + "->" + m[1] + "()");
      }
    }
  });
  const empty = [];
  document.querySelectorAll("[id]").forEach(el => {
    const skip = ["INPUT","IMG","SVG","BR","CANVAS","PATH","CIRCLE","TEXTAREA","SELECT"];
    if (el.children.length === 0 && !el.textContent.trim() && !skip.includes(el.tagName)) empty.push(el.id);
  });
  return { title: document.title, undef: [...new Set(undef)], empty };
})()`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dongbaek-smoke-"));
const outDir = path.resolve(OUT);
const screensDir = path.join(outDir, "screens");
fs.mkdirSync(screensDir, { recursive: true });

const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu",
  "--window-size=430,900", "about:blank",
], { stdio: "ignore" });

let ws, session, report = [];
try {
  const ver = await waitForDevtools();
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const c = cdp(ws);
  const { result: { targetId } } = await c.send("Target.createTarget", { url: "about:blank" });
  const attach = await c.send("Target.attachToTarget", { targetId, flatten: true });
  session = attach.result.sessionId;
  await c.send("Runtime.enable", {}, session);
  await c.send("Log.enable", {}, session);
  await c.send("Network.enable", {}, session);
  await c.send("Page.enable", {}, session);
  // 회원 화면은 로그인 가드(auth-guard.js)가 토큰 없으면 join.html로 보낸다.
  // 회원 화면을 실제로 검수하려면 SMOKE_NICK + SMOKE_TOKEN 을 넘긴다(목에서 join/login 토큰).
  if (process.env.SMOKE_TOKEN) {
    await c.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try{localStorage.setItem('dongbaek-device',JSON.stringify({nickname:${JSON.stringify(process.env.SMOKE_NICK || "")},token:${JSON.stringify(process.env.SMOKE_TOKEN)}}))}catch(e){}`,
    }, session);
  }
  await c.send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 2, mobile: true }, session);

  for (const p of PAGES) {
    c.events.length = 0;
    const url = `${BASE}/${p}`;
    await c.send("Page.navigate", { url }, session);
    await sleep(1800);
    const errs = [], net = [];
    for (const e of c.events) {
      if (e.method === "Runtime.exceptionThrown") errs.push(e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
      else if (e.method === "Runtime.consoleAPICalled" && e.params.type === "error") errs.push((e.params.args || []).map(a => a.value || a.description || "").join(" "));
      else if (e.method === "Log.entryAdded" && e.params.entry.level === "error" && !/Failed to load resource/.test(e.params.entry.text)) errs.push(e.params.entry.text);
      else if (e.method === "Network.responseReceived" && e.params.response.status >= 400 && !/favicon/.test(e.params.response.url)) net.push(`${e.params.response.status} ${e.params.response.url}`);
    }
    let probe = { title: "", undef: [], empty: [] };
    const ev = await c.send("Runtime.evaluate", { expression: PROBE, returnByValue: true }, session);
    if (ev.result?.result?.value) probe = ev.result.result.value;
    let shot = null;
    try {
      const ss = await c.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, session);
      if (ss.result?.data) {
        shot = `screens/${p.replace(/\.html$/, "")}.png`;
        fs.writeFileSync(path.join(screensDir, p.replace(/\.html$/, "") + ".png"), Buffer.from(ss.result.data, "base64"));
      }
    } catch {}
    const bad = errs.length + net.length + probe.undef.length;
    report.push({ page: p, title: probe.title, errs: [...new Set(errs)], net: [...new Set(net)], undef: probe.undef, empty: probe.empty, bad, shot });
  }
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}

// ---- 콘솔 출력 ----
const badPages = report.filter((r) => r.bad).length;
console.log(`동백 런타임 QA — ${BASE}, ${report.length}페이지\n`);
for (const r of report) {
  const lines = [];
  if (r.errs.length) lines.push(`  ⛔ 콘솔/예외 ${r.errs.length}: ${r.errs.slice(0, 3).join(" | ")}`);
  if (r.net.length) lines.push(`  ⛔ 실패 요청 ${r.net.length}: ${r.net.slice(0, 3).join(" | ")}`);
  if (r.undef.length) lines.push(`  ⛔ 무동작 핸들러: ${r.undef.join(", ")}`);
  if (r.empty.length) lines.push(`  ⚠ 빈 영역(미구현 의심): ${r.empty.join(", ")}`);
  console.log(`${r.bad ? "✗" : "✓"} ${r.page}  (${r.title})`);
  lines.forEach((l) => console.log(l));
}
console.log(`\n에러 있는 페이지: ${badPages ? badPages + "개" : "없음"}`);

// ---- 마크다운 리포트 ----
const now = new Date().toISOString().replace("T", " ").slice(0, 16);
const md = [
  `# 동백 런타임 QA 리포트`,
  ``,
  `- 대상: ${BASE}`,
  `- 생성: ${now}  (scripts/dongbaek-runtime-smoke.mjs)`,
  `- 요약: ${report.length}페이지 중 에러 ${badPages}개`,
  ``,
  `| 페이지 | 콘솔/예외 | 실패요청 | 무동작 | 빈 영역 | 스크린샷 |`,
  `|---|---|---|---|---|---|`,
  ...report.map((r) => `| ${r.page} | ${r.errs.length} | ${r.net.length} | ${r.undef.length} | ${r.empty.length} | ${r.shot ? "`" + r.shot + "`" : "—"} |`),
  ``,
  `## 상세`,
  ``,
  ...report.flatMap((r) => {
    const b = [];
    b.push(`### ${r.page} — ${r.bad ? "⚠ 이슈 " + r.bad : "정상"}`);
    if (r.title) b.push(`- 제목: ${r.title}`);
    r.errs.forEach((e) => b.push(`- ⛔ 콘솔/예외: \`${e}\``));
    r.net.forEach((e) => b.push(`- ⛔ 실패 요청: \`${e}\``));
    r.undef.forEach((e) => b.push(`- ⛔ 무동작 핸들러: \`${e}\``));
    if (r.empty.length) b.push(`- ⚠ 빈 영역(미구현 의심): ${r.empty.map((x) => "`" + x + "`").join(", ")}`);
    b.push("");
    return b;
  }),
].join("\n");
fs.writeFileSync(path.join(outDir, "report.md"), md);
console.log(`\n리포트: ${path.join(outDir, "report.md")}`);
console.log(`스크린샷: ${screensDir}/`);
process.exit(0);
