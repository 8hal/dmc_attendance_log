// ssot.json → Vale 스타일(styles/Dongbaek/*.yml) 생성.
// SSOT가 진실, Vale는 집행자. 값을 바꾸려면 ssot.json만 고친다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ssot = JSON.parse(readFileSync(join(root, "docs/dongbaek/ssot.json"), "utf8"));
const outDir = join(root, "styles/Dongbaek");
mkdirSync(outDir, { recursive: true });

// Vale 3.30: existence/raw 에 2개 이상 항목을 넣으면 조용히 무시됨 → 단일 교대 정규식으로 낸다.
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const alt = (a) => "(" + a.map(esc).join("|") + ")";

writeFileSync(join(outDir, "DevContext.yml"),
`extends: existence
message: "개발 맥락 문구 '%s' 금지 — 사용자 관점 문구로 바꾸세요."
level: error
ignorecase: true
raw: '${alt(ssot.copy.bannedDevTerms)}'
`);

writeFileSync(join(outDir, "Haeyo.yml"),
`extends: existence
message: "합니다체 '%s' — 안내 문구는 해요체를 씁니다 (약관·개인정보·경고만 합니다체)."
level: warning
raw: '${alt(ssot.copy.formalEndings)}'
`);

console.log("generated styles/Dongbaek/{DevContext,Haeyo}.yml from ssot.json");
console.log("bannedDevTerms:", ssot.copy.bannedDevTerms.length, "| formalEndings:", ssot.copy.formalEndings.length);
