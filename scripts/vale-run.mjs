// PATH에 의존하지 않고 vale 실행파일을 찾아 실행한다.
// 우선순위: VALE_BIN → PATH의 vale → winget 설치 경로(errata-ai.Vale*) 자동탐색.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

function findVale() {
  if (process.env.VALE_BIN && existsSync(process.env.VALE_BIN)) return process.env.VALE_BIN;
  const r = spawnSync("vale", ["--version"], { stdio: "ignore", shell: true });
  if (r.status === 0) return "vale";
  const roots = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Microsoft/WinGet/Packages")].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const d of readdirSync(root)) {
      if (!/^errata-ai\.Vale/i.test(d)) continue;
      const exe = join(root, d, "vale.exe");
      if (existsSync(exe)) return exe;
    }
  }
  return null;
}

const vale = findVale();
if (!vale) { console.error("vale 실행파일을 찾지 못했습니다. VALE_BIN 또는 PATH를 확인하세요."); process.exit(2); }
const r = spawnSync(vale, process.argv.slice(2), { stdio: "inherit" });
process.exit(r.status ?? 0);
