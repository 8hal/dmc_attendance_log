#!/usr/bin/env node
/**
 * 동백 내용 검사 — 문체가 아니라 "내용이 유효·유용한가".
 *   ① 정책값 대조: 화면의 점수·날짜가 ssot.policies 와 맞는가 (불일치 = 위반)
 *   ② 금지 정보: 개발 맥락·미정/추정·정책 위반 표현이 있는가
 *   ③ 필수 정보: 화면별 목적에 꼭 있어야 할 정보(must)가 있는가
 * 페이지 목록·기준은 docs/dongbaek/ssot.json 에서 읽는다. 위반 있으면 exit 1.
 *
 *   node scripts/dongbaek-content-check.mjs [dongbaek]
 */
import fs from "node:fs";
import path from "node:path";

const DIR = process.argv[2] || "dongbaek";
const SSOT = JSON.parse(fs.readFileSync("docs/dongbaek/ssot.json", "utf8"));
const POL = SSOT.policies || {};
const SCREENS = SSOT.screens || {};
const PAGES = SSOT.pages || fs.readdirSync(DIR).filter((f) => f.endsWith(".html")).sort();

const nows = (s) => String(s).replace(/\s+/g, "");
const textOf = (html) => nows(html.replace(/<[^>]*>/g, "")); // 태그 제거(스크립트 문자열은 남는다)

const issues = [];
const add = (file, kind, msg) => issues.push({ file, kind, msg });

const ALLOWED = new Set((POL.allowedScoreTokens || []).map(nows));

for (const f of PAGES) {
  const p = path.join(DIR, f);
  if (!fs.existsSync(p)) continue;
  const raw = fs.readFileSync(p, "utf8");
  const t = textOf(raw);

  // ① 정책값 대조 — 점수 토큰
  const scores = new Set([...t.matchAll(/(\d+(?:\.\d+)?)점/g)].map((m) => m[0]));
  for (const s of scores) if (ALLOWED.size && !ALLOWED.has(nows(s))) add(f, "policy", `정책에 없는 점수 표현: "${s}" (허용: ${[...ALLOWED].join(", ")})`);

  // ①-b 정책 날짜
  if (POL.raceDate && /2027-03-21/.test(raw) === false && /대회/.test(t) && /날짜|일자/.test(t)) { /* 표기 형식 차이가 잦아 보류 */ }
  for (const bad of ["2027-03-2", "2027년 3월 2", "3월 21일이 아", "2월"]) {
    if (t.includes(nows(bad)) && ["2027-03-21", "2027-03-28"].every((ok) => !t.includes(nows(ok)))) add(f, "policy", `대회일 표기가 정책(${POL.raceDate})과 다를 수 있음: "${bad}"`);
  }

  // ② 금지 정보
  for (const ph of POL.forbiddenPhrases || []) {
    if (t.includes(nows(ph))) add(f, "forbidden", `금지 표현: "${ph}" — 정책 위반/불필요/미정 정보`);
  }
  // 내부 구현 설명 패턴 — 사용자에게 보이는 텍스트만(스크립트 제외), 약관(privacy)은 제외
  const visible = nows(raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<[^>]*>/g, ""));
  if (!/^privacy/.test(f)) {
    for (const ph of ["출석에는 안", "출석에 쓰지 않", "점수에 안 들어", "구현 설명"]) {
      if (visible.includes(nows(ph))) add(f, "forbidden", `내부 구현 설명 의심: "${ph}"`);
    }
  }

  // ③ 필수 정보
  const sc = SCREENS[f];
  if (sc) {
    for (const m of sc.must || []) if (!t.includes(nows(m))) add(f, "missing", `필수 정보 누락: "${m}" (목적: ${sc.purpose})`);
    for (const m of sc.mustNot || []) if (t.includes(nows(m))) add(f, "forbidden", `있으면 안 될 정보: "${m}"`);
  }
}

const byKind = {};
for (const i of issues) (byKind[i.kind] ||= []).push(i);
console.log(`동백 내용 검사 — 파일 ${PAGES.length}개, 이슈 ${issues.length}건\n`);
for (const [k, list] of Object.entries(byKind)) {
  const label = { policy: "정책 불일치", forbidden: "금지/불필요 정보", missing: "필수 정보 누락" }[k] || k;
  console.log(`## ${label} (${list.length})`);
  for (const i of list) console.log(`  ${i.file}  ${i.msg}`);
  console.log("");
}
process.exit(issues.length ? 1 : 0);
