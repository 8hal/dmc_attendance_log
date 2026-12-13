#!/usr/bin/env node
/**
 * 동백 사용자 시나리오 러너 — docs/dongbaek/scenarios.json 을 따라가며
 *   단계마다 ① 스크린샷 ② 사용자가 보는 모든 문자열(innerText) ③ 기대 문구 대조
 * 를 모아 리뷰 시트(qa-output/scenarios.html)를 만든다.
 * 목 서버(`npm run mock:dongbaek`, 기본 8778)가 떠 있어야 한다.
 * 의존성 없음(Node 22+ 내장 WebSocket/fetch) — dongbaek-runtime-smoke.mjs 의 CDP 배관 재사용.
 *
 *   node scripts/dongbaek-scenarios.mjs [baseUrl] [--out qa-output] [--only S1,S2]
 *   baseUrl 기본 http://127.0.0.1:8778, 페이지는 <baseUrl>/dongbaek/<url>
 *   회원 단계는 SCENARIO_NICK(기본 별하)/PIN(2468)으로 목에서 토큰을 받아 심는다.
 * 종료코드: 기대 문구 누락 0 → 0, 있으면 1 (CI 연결용).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
let BASE = (args.find((a) => /^https?:\/\//.test(a)) || process.env.SCENARIO_BASE || "http://127.0.0.1:8778").replace(/\/$/, "");
const outIdx = args.indexOf("--out");
const OUT = outIdx !== -1 ? args[outIdx + 1] : "qa-output";
const onlyIdx = args.indexOf("--only");
const ONLY = onlyIdx !== -1 ? args[onlyIdx + 1].split(",").map((s) => s.trim()) : null;
const CHROME = process.env.CHROME_BIN || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = Number(process.env.CDP_PORT || 9334);
const NICK = process.env.SCENARIO_NICK || "별하";
const PIN = process.env.SCENARIO_PIN || "2468";
// 운영진도 닉네임+PIN 으로 로그인해 기기 토큰을 심는다(비번 없음).
const OPS_NICK = process.env.SCENARIO_OPS_NICK || "게살볶음밥";
const OPS_TOKEN = process.env.SCENARIO_OPS_TOKEN || "";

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
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  });
  return (method, params = {}, sessionId) => new Promise((res) => {
    const mid = ++id; pending.set(mid, res);
    ws.send(JSON.stringify(sessionId ? { id: mid, method, params, sessionId } : { id: mid, method, params }));
  });
}

// 단계 동작 — 이름으로만 (임의 JS 주입 금지)
const ACTIONS = {
  checkin: "(()=>{const b=document.querySelector('#checkin-button'); if(b) b.click();})()",
  joinStart: "(()=>{const b=document.querySelector('#btn-start'); if(b) b.click();})()",
  joinPickFirst: "(()=>{const it=document.querySelector('.roster-item'); if(it) it.click(); const b=document.querySelector('#btn-pick-next'); if(b&&!b.disabled) b.click();})()",
  openDay: "(()=>{const d=document.querySelector('button.wd2'); if(d) d.click();})()",
};

async function memberToken(nick = NICK) {
  const post = async (action, body) => {
    try {
      const r = await fetch(`${BASE}/api/dongbaek?action=${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return await r.json();
    } catch { return {}; }
  };
  let j = await post("login", { nickname: nick, pin: PIN, remember: true });
  if (!j.rememberToken) j = await post("join", { nickname: nick, pin: PIN, pinConfirm: PIN });
  return j.rememberToken || "";
}
const tokenCache = {};
const tokenFor = async (nick) => {
  if (nick in tokenCache) return tokenCache[nick];
  let t = await memberToken(nick);
  if (!t) { await sleep(1200); t = await memberToken(nick); }
  if (!t) console.error(`⚠ ${nick} 토큰을 못 받았습니다 — 목 서버가 떠 있는지 확인하세요.`);
  return (tokenCache[nick] = t);
};

const spec = JSON.parse(fs.readFileSync("docs/dongbaek/scenarios.json", "utf8"));
const scenarios = (spec.scenarios || []).filter((s) => !ONLY || ONLY.includes(s.id));
// 페이지는 시스템 시계를 쓴다 — 시나리오 날짜로 Date 를 고정 주입한다(안 하면 D-day·주차가 실제 날짜로 나온다).
const TODAY = process.env.SCENARIO_TODAY || spec.today || "2026-12-15";
const clockSrc = `(()=>{try{const _D=Date;const FIXED=new _D(${JSON.stringify(TODAY + "T09:00:00+09:00")}).getTime();function FD(...a){return a.length?new _D(...a):new _D(FIXED);}FD.now=()=>FIXED;FD.parse=_D.parse;FD.UTC=_D.UTC;FD.prototype=_D.prototype;window.Date=FD;}catch(e){}})()`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dongbaek-scen-"));
const outDir = path.resolve(OUT);
const screensDir = path.join(outDir, "scenarios");
fs.mkdirSync(screensDir, { recursive: true });

const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${tmp}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu",
  "--window-size=430,900", "about:blank",
], { stdio: "ignore" });

let ws, session, results = [];
try {
  const ver = await waitForDevtools();
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = cdp(ws);
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const attach = await send("Target.attachToTarget", { targetId, flatten: true });
  session = attach.result.sessionId;
  await send("Runtime.enable", {}, session);
  await send("Page.enable", {}, session);
  await send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 2, mobile: true }, session);

  const clockReady = await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSrc }, session);
  const inject = async (as, nick) => {
    let src;
    if (as === "admin") {
      // 운영진 = 그 닉네임의 기기 토큰을 심는다(비번 없음).
      const token = OPS_TOKEN || (await tokenFor(OPS_NICK));
      src = token
        ? `try{localStorage.setItem('dongbaek-device',JSON.stringify({nickname:${JSON.stringify(OPS_NICK)},token:${JSON.stringify(token)}}))}catch(e){}`
        : `try{localStorage.removeItem('dongbaek-device')}catch(e){}`;
    } else if (as === "member") {
      const token = await tokenFor(nick);
      src = token
        ? `try{localStorage.setItem('dongbaek-device',JSON.stringify({nickname:${JSON.stringify(nick)},token:${JSON.stringify(token)}}))}catch(e){}`
        : `try{localStorage.removeItem('dongbaek-device')}catch(e){}`;
    } else {
      src = `try{localStorage.removeItem('dongbaek-device')}catch(e){}`;
    }
    await send("Page.addScriptToEvaluateOnNewDocument", { source: src }, session);
  };

  // 목 준비 대기 — 준비 전에 돌면 모든 화면이 빈 상태로 찍힌다.
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(`${BASE}/api/dongbaek?action=week-info`);
      if (r.ok) break;
    } catch {}
    await sleep(500);
  }

  for (const sc of scenarios) {
    await inject(sc.as || "member", sc.nick || NICK);
    const steps = [];
    let i = 0;
    for (const st of sc.steps) {
      i += 1;
      if (!st.stay) {
        const url = `${BASE}/dongbaek/${st.url}`;
        await send("Page.navigate", { url }, session);
        await sleep(st.wait || 1800);
      }
      if (st.action) {
        const [an, arg] = String(st.action).split(":");
        const setVal = (sel, v) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(e){e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input',{bubbles:true}));}})()`;
        const fillTime = (sel, h, m, s) => `(()=>{const g=document.querySelector(${JSON.stringify(sel)}); if(!g)return; const b=[...g.querySelectorAll('input')]; [[0,${JSON.stringify(h)}],[1,${JSON.stringify(m)}],[2,${JSON.stringify(s)}]].forEach(([i,v])=>{if(b[i]){b[i].value=v; b[i].dispatchEvent(new Event('input',{bubbles:true}));}});})()`;
        let expr = null;
        if (an === "adminTab") expr = `(()=>{const b=document.querySelector('[data-tab=${JSON.stringify(arg)}]'); if(b) b.click();})()`;
        else if (an === "joinPick") expr = `(()=>{const it=document.querySelector('.roster-item[data-nick=${JSON.stringify(arg)}]'); if(it) it.click(); const n=document.getElementById('btn-pick-next'); if(n && !n.disabled) n.click();})()`;
        else if (an === "joinPin") expr = `(()=>{const set=(s,v)=>{const e=document.querySelector(s); if(e){e.value=v; e.dispatchEvent(new Event('input',{bubbles:true}));}}; set('#pin1',${JSON.stringify(arg)}); set('#pin2',${JSON.stringify(arg)}); const b=document.getElementById('btn-pin'); if(b) b.click();})()`;
        else if (an === "joinGoal") expr = [fillTime("#goal-time", "4", "0", "0"), fillTime("#goal-pb", "4", "30", "0"), setVal("#goal-motto", "끝까지"), setVal("#goal-week-km", "50"), "(()=>{const b=document.getElementById('btn-goal'); if(b) b.click();})()"].join(";");
        else expr = ACTIONS[an];
        if (expr) {
          const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }, session);
          if (r.result?.exceptionDetails) {
            console.error(`⚠ ${sc.id} ${an} 동작 오류: ${r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text || ""}`);
          }
          await sleep(st.after || 1200);
        }
      }
      const ev = await send("Runtime.evaluate", { expression: "document.body.innerText", returnByValue: true }, session);
      const text = (ev.result?.result?.value || "").replace(/\n{3,}/g, "\n\n").trim();
      const pv = await send("Runtime.evaluate", { expression: `[...document.querySelectorAll('input[placeholder],textarea[placeholder]')].map(e=>e.placeholder).filter(Boolean).join('\\n')`, returnByValue: true }, session);
      const placeholders = (pv.result?.result?.value || "").trim();
      let shot = null;
      try {
        const ss = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, session);
        if (ss.result?.data) {
          const name = `${sc.id}_${i}.png`;
          fs.writeFileSync(path.join(screensDir, name), Buffer.from(ss.result.data, "base64"));
          shot = `scenarios/${name}`;
        }
      } catch {}
      const expect = st.expect || [];
      const haystack = placeholders ? text + "\n" + placeholders : text;
      const missing = st.gap ? [] : expect.filter((s) => !haystack.includes(s));
      steps.push({ screen: st.screen, url: st.url, action: st.action || "", expect, missing, gap: st.gap || "", text, placeholders, shot });
    }
    results.push({ id: sc.id, title: sc.title, as: sc.as, steps });
  }
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}

// ---- 콘솔 ----
let fail = 0;
console.log(`동백 시나리오 리뷰 — ${BASE}\n`);
for (const r of results) {
  const bad = r.steps.filter((s) => s.missing.length).length;
  const gaps = r.steps.filter((s) => s.gap).length;
  fail += bad;
  console.log(`${bad ? "✗" : gaps ? "⚠" : "✓"} ${r.id} ${r.title}  (${r.steps.length}단계)`);
  for (const s of r.steps) {
    if (s.gap) console.log(`    ⚠ 알려진 갭 — ${s.screen}: ${s.gap}`);
    if (s.missing.length) console.log(`    ⛔ ${s.screen}: 빠진 문구 ${s.missing.map((x) => `'${x}'`).join(", ")}`);
  }
}
console.log(`\n기대 문구 누락이 있는 시나리오: ${fail ? fail + "개" : "없음"}`);

// ---- HTML 리뷰 시트 ----
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const now = new Date().toISOString().replace("T", " ").slice(0, 16);
const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>동백 시나리오 리뷰</title>
<style>
 body{font-family:"Malgun Gothic",system-ui,sans-serif;background:#0a0e13;color:#e6edf3;margin:0;padding:24px;line-height:1.6}
 h1{font-size:20px} h2{font-size:17px;margin:28px 0 6px;border-bottom:1px solid #223;padding-bottom:6px}
 h3{font-size:14px;margin:20px 0 6px;color:#9fb3c8}
 .meta{color:#8b98a5;font-size:12px}
 .step{display:flex;gap:16px;margin:10px 0 18px;align-items:flex-start}
 .step img{width:240px;border:1px solid #223;border-radius:8px;background:#000}
 .txt{flex:1;min-width:0}
 pre{white-space:pre-wrap;background:#0f151d;border:1px solid #223;border-radius:8px;padding:10px;font-size:12px;max-height:340px;overflow:auto}
 .ok{color:#4ade80}.no{color:#f87171}
 .chip{display:inline-block;background:#0f151d;border:1px solid #223;border-radius:999px;padding:2px 10px;font-size:12px;margin:0 6px 6px 0}
</style></head><body>
<h1>동백 시나리오 리뷰 시트</h1>
<p class="meta">대상 ${esc(BASE)} · 생성 ${now} · scripts/dongbaek-scenarios.mjs · 스펙 docs/dongbaek/scenarios.json</p>
${results.map((r) => {
  const bad = r.steps.filter((s) => s.missing.length).length;
  return `<h2>${esc(r.id)}. ${esc(r.title)} <span class="${bad ? "no" : "ok"}">${bad ? "문구 누락 " + bad + "단계" : "정상"}</span></h2>`
    + r.steps.map((s, i) => `<h3>${i + 1}. ${esc(s.screen)} <span class="meta">${esc(s.url)}${s.action ? " · " + esc(s.action) : ""}</span></h3>
<div class="step">${s.shot ? `<img src="${esc(s.shot)}" alt="${esc(s.screen)}">` : ""}<div class="txt">
<div>${s.expect.map((x) => `<span class="chip ${s.missing.includes(x) ? "no" : "ok"}">${s.missing.includes(x) ? "✗" : "✓"} ${esc(x)}</span>`).join("")}</div>
<pre>${esc(s.text)}</pre>${s.placeholders ? `<div class="meta">입력칸 안내문(placeholder): ${esc(s.placeholders).split("\\n").join(" · ")}</div>` : ""}</div></div>`).join("");
}).join("")}
</body></html>`;
fs.writeFileSync(path.join(outDir, "scenarios.html"), html);
console.log(`\n리뷰 시트: ${path.join(outDir, "scenarios.html")}`);
console.log(`스크린샷: ${screensDir}/`);
process.exit(fail ? 1 : 0);
