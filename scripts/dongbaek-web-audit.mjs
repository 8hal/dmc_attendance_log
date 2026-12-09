#!/usr/bin/env node
/**
 * 동백 웹 정적 검수 — 페이지를 하나씩 눈으로 보지 않아도 되게 전 화면을 훑는다.
 *   node scripts/dongbaek-web-audit.mjs [dongbaek]
 * 잡는 것: 미정의 핸들러 · type=password · 접근성 기본 (구조적). 문구·톤은 Vale(lint:copy)가 ssot.json에서 생성해 담당.
 * 종료코드: 위반 0 → 0, 있으면 1 (CI 연결용).
 */
import fs from "node:fs";
import path from "node:path";

const DIR = process.argv[2] || "dongbaek";
// 페이지 목록·문구 기준은 SSOT(ssot.json)를 따른다.
let SSOT = null;
try { SSOT = JSON.parse(fs.readFileSync(path.join("docs/dongbaek/ssot.json"), "utf8")); } catch {}
const SSOT_PAGES = SSOT && SSOT.pages;
const FORMAL = (SSOT && SSOT.copy && SSOT.copy.formalEndings) || [];
const LEGAL = new Set((SSOT && SSOT.copy && SSOT.copy.legalPages) || []);
const files = (SSOT_PAGES && SSOT_PAGES.length ? SSOT_PAGES : fs.readdirSync(DIR).filter((f) => f.endsWith(".html"))).sort();
const KEYWORDS = new Set(["if", "for", "while", "return", "switch", "typeof", "new",
  "function", "catch", "do", "else", "void", "delete", "in", "instanceof"]);

// 태그/주석/스크립트를 같은 길이의 공백으로 바꿔 위치(줄번호)를 보존한 "보이는 텍스트"
function maskNonText(html) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, blank)
    .replace(/<[^>]*>/g, blank);
}
const lineOf = (s, i) => s.slice(0, i).split("\n").length;

function collectDefs(html) {
  const names = new Set();
  const src = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
  for (const m of src.matchAll(/function\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/(?:window\.)?([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\()/g)) names.add(m[1]);
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function)/g)) names.add(m[1]);
  return names;
}

const issues = [];
const add = (file, line, kind, msg) => issues.push({ file, line, kind, msg });

for (const f of files) {
  const html = fs.readFileSync(path.join(DIR, f), "utf8");
  const text = maskNonText(html);
  const defs = collectDefs(html);

  for (const m of html.matchAll(/on[a-z]+\s*=\s*"([^"]*)"/g)) {
    for (const c of m[1].matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)) {
      const name = c[1];
      if (!KEYWORDS.has(name) && !defs.has(name)) add(f, lineOf(html, m.index), "handler", `미정의 핸들러: ${name}() — 무동작`);
    }
  }
  for (const m of html.matchAll(/type\s*=\s*"password"/g)) add(f, lineOf(html, m.index), "password", "type=password — 브라우저 비밀번호 관리자에 잡힘");
  for (const m of html.matchAll(/<input\b[^>]*>/gi)) {
    const tag = m[0];
    if (/type\s*=\s*"(?:hidden|submit|button|checkbox|radio|range|file)"/.test(tag)) continue;
    if (/aria-label|placeholder|\bid=/.test(tag)) continue;
    const before = html.slice(0, m.index);
    if (before.lastIndexOf("<label") > before.lastIndexOf("</label>")) continue; // label 로 감싸짐
    add(f, lineOf(html, m.index), "a11y", "input 에 라벨/placeholder 없음");
  }
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) if (!/\balt\s*=/.test(m[0])) add(f, lineOf(html, m.index), "a11y", "img 에 alt 없음");

  // 인라인 <script> 안의 사용자 문구 — Vale는 script를 건너뛰므로 여기서 잡는다.
  if (FORMAL.length && !LEGAL.has(f)) {
    for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
      const body = m[1];
      const off = m[0].indexOf(body);
      for (const w of FORMAL) {
        let i = body.indexOf(w);
        while (i !== -1) { add(f, lineOf(html, m.index + off + i), "copy", `JS 문자열 합니다체: "${w}" — 해요체로`); i = body.indexOf(w, i + 1); }
      }
    }
  }
}

const byKind = {};
for (const i of issues) (byKind[i.kind] ||= []).push(i);
console.log(`동백 웹 검수 — 파일 ${files.length}개, 이슈 ${issues.length}건\n`);
for (const [kind, list] of Object.entries(byKind)) {
  console.log(`## ${kind} (${list.length})`);
  for (const i of list) console.log(`  ${i.file}:${i.line}  ${i.msg}`);
  console.log("");
}
process.exit(issues.length ? 1 : 0);
