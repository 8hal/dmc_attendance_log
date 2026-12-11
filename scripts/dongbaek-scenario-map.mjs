#!/usr/bin/env node
/**
 * 동백 시나리오 흐름도 생성 — docs/dongbaek/scenarios.json(기계용 스펙)에서 사람용 다이어그램을 뽑는다.
 *   (1) docs/dongbaek/17-scenario-map.md   — Mermaid flowchart(깃허브가 그림으로 렌더) + 단계 표
 *   (2) qa-output/scenario-map.html        — 같은 내용의 스타일 흐름도(스크린샷·열람용)
 * 스펙이 단일 진실이라 다이어그램과 검사(scripts/dongbaek-scenarios.mjs)가 어긋나지 않는다.
 *
 *   node scripts/dongbaek-scenario-map.mjs
 */
import fs from "node:fs";
import path from "node:path";

const spec = JSON.parse(fs.readFileSync("docs/dongbaek/scenarios.json", "utf8"));
const scenarios = spec.scenarios || [];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mmEsc = (s) => String(s).replace(/"/g, "'");

// ─── (1) Mermaid + 표 마크다운 ───────────────────────────────
const md = [];
md.push("# 동백 시나리오 맵 (자동 생성)");
md.push("");
md.push("> 이 문서는 **자동 생성**입니다 — 손으로 고치지 마세요. 진실은 `docs/dongbaek/scenarios.json` 이고,");
md.push("> `node scripts/dongbaek-scenario-map.mjs` 가 다시 그립니다. 같은 스펙을 `scripts/dongbaek-scenarios.mjs` 가 따라가며");
md.push("> 화면·문자열을 검사합니다(사람이 보는 그림 = 기계가 검사하는 스펙).");
md.push(">");
md.push("> 시나리오를 고치려면 `scenarios.json` 을 고치고 두 스크립트를 다시 돌립니다: `npm run map:dongbaek && npm run scenarios:dongbaek`.");
md.push("");
md.push(`- 날짜 기준: \`${spec.today || "—"}\``);
md.push(`- 시나리오: ${scenarios.length}개`);
md.push("");
for (const sc of scenarios) {
  md.push(`## ${sc.id}. ${sc.title}`);
  md.push("");
  md.push(`**목표** — ${sc.goal || "—"}`);
  md.push("");
  md.push("```mermaid");
  md.push("flowchart LR");
  sc.steps.forEach((st, i) => {
    const nid = `${sc.id.replace(/[^A-Za-z0-9]/g, "")}${i}`;
    const label = `${st.screen}<br/>${st.url}${st.expect && st.expect.length ? "<br/>" + st.expect.join(" · ") : ""}`;
    md.push(`  ${nid}["${mmEsc(label)}"]`);
    if (i > 0) {
      const prev = `${sc.id.replace(/[^A-Za-z0-9]/g, "")}${i - 1}`;
      md.push(`  ${prev} -->|"${mmEsc(st.do || "다음")}"| ${nid}`);
    }
  });
  md.push(`  goal(["🎯 ${mmEsc(sc.goal || "목표")}"])`);
  md.push(`  ${sc.id.replace(/[^A-Za-z0-9]/g, "")}${sc.steps.length - 1} -.-> goal`);
  md.push("```");
  md.push("");
  md.push("| 단계 | 화면 | 파일 | 사용자가 하는 일 | 이 화면에서 봐야 할 문구 | 비고 |");
  md.push("|---|---|---|---|---|---|");
  sc.steps.forEach((st, i) => {
    md.push(`| ${i + 1} | ${st.screen} | \`${st.url}\` | ${st.do || "—"} | ${(st.expect || []).map((x) => `\`${x}\``).join(" ")} | ${st.gap ? "⚠ " + st.gap : ""} |`);
  });
  md.push("");
}
fs.writeFileSync("docs/dongbaek/17-scenario-map.md", md.join("\n") + "\n");

// ─── (2) 스타일 흐름도 HTML ──────────────────────────────────
const card = (st, i) => `<div class="card">
  <div class="card-num">${i + 1}</div>
  <div class="card-body">
    <div class="screen">${esc(st.screen)}</div>
    <div class="file">${esc(st.url)}</div>
    <div class="chips">${(st.expect || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
    ${st.gap ? `<div class="gap">⚠ ${esc(st.gap)}</div>` : ""}
  </div>
</div>`;
const arrow = (label) => `<div class="arrow"><span>${esc(label || "다음")}</span><div class="line"></div></div>`;

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>동백 시나리오 맵</title>
<style>
 body{font-family:"Malgun Gothic",system-ui,sans-serif;background:#0a0e13;color:#e6edf3;margin:0;padding:28px;line-height:1.6}
 h1{font-size:22px;margin:0 0 4px} .meta{color:#8b98a5;font-size:12px;margin-bottom:24px}
 .sc{margin:0 0 34px;padding:18px;border:1px solid #1d2733;border-radius:14px;background:#0d141c}
 .sc-head{display:flex;align-items:baseline;gap:10px;margin-bottom:14px}
 .sc-id{font-weight:800;color:#22d3ee} .sc-title{font-weight:700;font-size:16px}
 .flow{display:flex;align-items:stretch;flex-wrap:wrap;gap:6px}
 .card{display:flex;gap:10px;min-width:190px;max-width:240px;padding:12px;border:1px solid #263445;border-radius:12px;background:#111a24}
 .card-num{font-weight:800;color:#22d3ee;font-size:13px;background:#0a0e13;border:1px solid #263445;border-radius:999px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;flex:0 0 auto}
 .screen{font-weight:700;font-size:14px} .file{color:#8b98a5;font-size:11px;font-family:monospace}
 .chips{margin-top:6px} .chip{display:inline-block;background:#0a0e13;border:1px solid #263445;border-radius:999px;padding:1px 8px;font-size:11px;margin:2px 4px 0 0;color:#9fe8f5}
 .arrow{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:96px;gap:2px}
 .arrow span{font-size:11px;color:#fbbf24;text-align:center}
 .arrow .line{width:100%;height:2px;background:#2b3a4b;position:relative}
 .arrow .line:after{content:"";position:absolute;right:-1px;top:-4px;border-left:8px solid #2b3a4b;border-top:5px solid transparent;border-bottom:5px solid transparent}
 .goal{margin-top:14px;padding:9px 12px;border-left:3px solid #34d399;background:#0f1a16;border-radius:6px;font-size:13px}
 .goal b{color:#34d399}
 .gap{margin-top:6px;font-size:11px;color:#fbbf24;background:#1c1508;border:1px solid #4a3a12;border-radius:6px;padding:4px 7px}
</style></head><body>
<h1>동백 시나리오 맵</h1>
<div class="meta">docs/dongbaek/scenarios.json 에서 자동 생성 · scripts/dongbaek-scenario-map.mjs · 날짜 기준 ${esc(spec.today || "—")} · 시나리오 ${scenarios.length}개</div>
${scenarios.map((sc) => `<div class="sc">
  <div class="sc-head"><span class="sc-id">${esc(sc.id)}</span><span class="sc-title">${esc(sc.title)}</span></div>
  <div class="flow">${sc.steps.map((st, i) => (i === 0 ? card(st, i) : arrow(st.do) + card(st, i))).join("")}</div>
  <div class="goal"><b>🎯 목표</b> — ${esc(sc.goal || "—")}</div>
</div>`).join("")}
</body></html>`;

fs.mkdirSync(path.resolve("qa-output"), { recursive: true });
fs.writeFileSync("qa-output/scenario-map.html", html);

console.log(`시나리오 맵 생성 완료`);
console.log(`- docs/dongbaek/17-scenario-map.md  (Mermaid, ${scenarios.length}개 시나리오)`);
console.log(`- qa-output/scenario-map.html       (스타일 흐름도)`);
