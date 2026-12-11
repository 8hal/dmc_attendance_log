#!/usr/bin/env node
/**
 * 동백 SSOT ↔ 결정 로그 동기화.
 *
 * 채팅에서 정한 정책은 `docs/dongbaek/decisions.jsonl`에 한 줄씩 남긴다.
 * 이 스크립트는 그 로그의 값이 `docs/dongbaek/ssot.json`에 실제로 반영됐는지
 * 검사한다 — "채팅에서 정한 것이 SSOT에 반영되게" 하는 장치다.
 *
 * 사용:
 *   node scripts/dongbaek-ssot-sync.mjs check
 *       로그의 값과 ssot.json을 대조. 불일치·형식오류가 있으면 exit 1.
 *   node scripts/dongbaek-ssot-sync.mjs log --area distance \
 *       --decision "수동 거리는 기본 공개" --set policies.distance.manualVisibilityDefault=public \
 *       [--doc 06-watch-integration.md]
 *       결정을 로그에 추가(append). 값은 JSON으로 파싱한다(true/false/숫자/문자열).
 *   node scripts/dongbaek-ssot-sync.mjs list
 *       로그를 사람이 읽게 출력.
 *
 * 로그 한 줄 스키마:
 *   {"ts":"YYYY-MM-DD","area":"distance","decision":"...",
 *    "sets":{"policies.distance.manualPhoto":"optional"},"docs":["06-watch-integration.md"]}
 *   - sets 는 선택. 화면·UI 결정처럼 ssot에 숫자로 안 담기는 것은 decision 문장만 남긴다.
 *   - 키 경로는 점(.)으로 잇는다. 점이 든 키(예: screens["my.html"])는 지원하지 않는다 —
 *     그런 결정은 문장으로만 남긴다.
 *
 * 값의 진실은 로그가 아니라 ssot.json 이다. 로그는 "무엇을 정했나"의 기록이고,
 * check 가 둘의 어긋남을 잡는다. 값을 바꾸려면 ssot.json 을 직접 고치고 check 로 확인한다.
 * 같은 경로를 여러 번 정하면 **마지막 줄이 이긴다**(last-wins) — 결정을 번복할 땐 새 줄을 추가한다.
 */
import fs from "node:fs";
import path from "node:path";

const SSOT = path.join(process.cwd(), "docs/dongbaek/ssot.json");
const LOG = path.join(process.cwd(), "docs/dongbaek/decisions.jsonl");

function loadSsot() {
  try {
    return JSON.parse(fs.readFileSync(SSOT, "utf8"));
  } catch (e) {
    console.error(`ssot.json 을 읽을 수 없습니다: ${e.message}`);
    process.exit(1);
  }
}
function loadLog() {
  if (!fs.existsSync(LOG)) return [];
  return fs
    .readFileSync(LOG, "utf8")
    .split("\n")
    .map((l, i) => ({ line: i + 1, raw: l }))
    .filter((x) => x.raw.trim())
    .map((x) => {
      try {
        return { line: x.line, ...JSON.parse(x.raw) };
      } catch (e) {
        throw new Error(`decisions.jsonl ${x.line}행: JSON 오류 — ${e.message}`);
      }
    });
}
// 점으로 이은 경로를 객체에서 찾는다(점이 든 키는 미지원 — 위 주석 참고).
function resolve(obj, dotted) {
  const parts = dotted.split(".");
  let cur = obj;
  for (const key of parts) {
    if (cur == null || typeof cur !== "object" || !(key in cur)) return undefined;
    cur = cur[key];
  }
  return cur;
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const cmd = process.argv[2] || "check";

if (cmd === "check") {
  let log;
  try {
    log = loadLog();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  const ssot = loadSsot();
  const issues = [];
  const latest = new Map(); // 경로 -> { value, line } — 마지막 결정이 이긴다
  for (const e of log) {
    if (!e.ts || !e.decision) issues.push(`로그 ${e.line}행: ts·decision 필수`);
    for (const d of e.docs || []) {
      if (!fs.existsSync(path.join(process.cwd(), "docs/dongbaek", d)))
        issues.push(`로그 ${e.line}행: 문서 없음 — ${d}`);
    }
    for (const [p, v] of Object.entries(e.sets || {})) latest.set(p, { value: v, line: e.line });
  }
  for (const [p, { value, line }] of latest) {
    const actual = resolve(ssot, p);
    if (actual === undefined) issues.push(`로그 ${line}행: ssot에 경로 없음 — ${p}`);
    else if (!eq(actual, value))
      issues.push(`로그 ${line}행: ${p} 불일치 — 로그=${JSON.stringify(value)} ssot=${JSON.stringify(actual)}`);
  }
  const valueCount = latest.size;
  if (issues.length) {
    console.error("SSOT 불일치:\n  " + issues.join("\n  "));
    process.exit(1);
  }
  console.log(`SSOT 동기화 OK — 결정 ${log.length}건 · 값 ${valueCount}개가 ssot.json과 일치`);
} else if (cmd === "log") {
  const args = process.argv.slice(3);
  const get = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const sets = {};
  const docs = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--set") {
      const raw = args[i + 1] || "";
      const eqi = raw.indexOf("=");
      if (eqi < 0) {
        console.error(`--set 형식 오류(경로=값): ${raw}`);
        process.exit(2);
      }
      const p = raw.slice(0, eqi);
      const v = raw.slice(eqi + 1);
      let parsed;
      try {
        parsed = JSON.parse(v);
      } catch {
        parsed = v;
      }
      sets[p] = parsed;
    }
    if (args[i] === "--doc") docs.push(args[i + 1]);
  }
  const decision = get("--decision");
  if (!decision) {
    console.error("--decision 이 필요합니다.");
    process.exit(2);
  }
  const entry = {
    ts: new Date().toISOString().slice(0, 10),
    area: get("--area") || "etc",
    decision,
    ...(Object.keys(sets).length ? { sets } : {}),
    ...(docs.length ? { docs } : {}),
  };
  fs.appendFileSync(LOG, JSON.stringify(entry) + "\n");
  console.log("결정 기록:", JSON.stringify(entry));
} else if (cmd === "list") {
  const log = loadLog();
  for (const e of log) {
    const sets = Object.entries(e.sets || {}).map(([p, v]) => `${p}=${JSON.stringify(v)}`).join(" ");
    console.log(`${e.ts} [${e.area}] ${e.decision}${sets ? "  { " + sets + " }" : ""}`);
  }
  console.log(`— ${log.length}건`);
} else {
  console.error("사용: check | log | list");
  process.exit(2);
}
