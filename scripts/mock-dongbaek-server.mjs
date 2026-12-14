#!/usr/bin/env node
/**
 * 동백 로컬 목 API — 실제 핸들러(functions/lib/dongbaek-http.js)를 그대로 실행하고
 * Firestore / Storage 만 인메모리로 스텁한다. (재발명 금지: 도메인 로직은 실코드 그대로.)
 *
 *   MOCK_TODAY=2026-12-15 node scripts/mock-dongbaek-server.mjs [port]   # 기본 8778
 *   node scripts/test/persona/persona-qa.mjs http://127.0.0.1:8778        # 쓰기 TC 포함
 *
 * 상태는 프로세스 메모리에만 산다(종료 시 사라진다). 관리자 비밀번호는 0000(런너와 동일).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = process.cwd();
const PORT = Number(process.argv[2] || process.env.PORT || 8778);
const MOCK_TODAY = (process.env.MOCK_TODAY || "").trim(); // YYYY-MM-DD (KST)

// ─── 관리자 비밀번호(런너와 동일하게 0000), 시즌 day1 ─────────────
process.env.DMC_ADMIN_PW = process.env.DMC_ADMIN_PW || "0000";
if (!process.env.DONGBAEK_DAY1) process.env.DONGBAEK_DAY1 = "2026-12-21";

// ─── 고정 시계(선택) — check-in '오늘' 판정에 쓰인다 ─────────────
if (/^\d{4}-\d{2}-\d{2}$/.test(MOCK_TODAY)) {
  const fixed = new Date(`${MOCK_TODAY}T12:00:00+09:00`).getTime();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length === 0) super(fixed); else super(...args); }
    static now() { return fixed; }
  }
  globalThis.Date = FakeDate;
}

// ─── 인메모리 Firestore ──────────────────────────────────────
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const store = new Map();

function match(row, [field, op, val]) {
  const v = row ? row[field] : undefined;
  if (op === "==" || op === "===") return v === val;
  if (op === "!=") return v !== val;
  if (op === "in") return Array.isArray(val) && val.includes(v);
  if (op === "array-contains") return Array.isArray(v) && v.includes(val);
  return true;
}
function runQuery(name, filters, limit) {
  let docs = [];
  for (const [p, v] of store) {
    if (!p.startsWith(name + "/")) continue;
    if (filters.every((f) => match(v, f))) docs.push({ id: p.slice(name.length + 1), _data: v });
  }
  if (limit) docs = docs.slice(0, limit);
  return {
    docs: docs.map((d) => ({ id: d.id, data: () => clone(d._data) })),
    empty: docs.length === 0,
    size: docs.length,
  };
}
class DocRef {
  constructor(name, id) { this.name = name; this.id = id; }
  get path() { return `${this.name}/${this.id}`; }
  async get() {
    const d = store.get(this.path);
    return { id: this.id, exists: d !== undefined, data: () => clone(d) };
  }
  async set(data, opts = {}) {
    const cur = store.get(this.path);
    store.set(this.path, opts.merge && cur ? { ...cur, ...clone(data) } : clone(data));
  }
  async update(data) { store.set(this.path, { ...(store.get(this.path) || {}), ...clone(data) }); }
  async delete() { store.delete(this.path); }
}
class Query {
  constructor(name, filters = []) { this.name = name; this.filters = filters; this._limit = null; }
  where(f, op, v) { return new Query(this.name, [...this.filters, [f, op, v]]); }
  limit(n) { this._limit = n; return this; }
  async get() { return runQuery(this.name, this.filters, this._limit); }
}
class CollectionRef extends Query {
  constructor(name) { super(name, []); }
  doc(id) {
    const realId = id === undefined ? "auto_" + Math.random().toString(36).slice(2, 10) : String(id);
    return new DocRef(this.name, realId);
  }
  async add(data) { const ref = this.doc(); await ref.set(data); return ref; }
}
class Batch {
  constructor() { this.ops = []; }
  set(ref, data, opts) { this.ops.push(() => ref.set(data, opts)); return this; }
  update(ref, data) { this.ops.push(() => ref.update(data)); return this; }
  delete(ref) { this.ops.push(() => ref.delete()); return this; }
  async commit() { for (const op of this.ops) await op(); }
}
const fakeDb = { collection: (name) => new CollectionRef(name), batch: () => new Batch() };

// ─── Storage 스텁(사진 업로드 경로만; 페르소나는 안 쓴다) ────────
const fakeStorage = {
  bucket: (name) => ({
    name: name || "mock-bucket",
    file: () => ({
      save: async () => {},
      getMetadata: async () => [{ size: 0, contentType: "image/jpeg" }],
      exists: async () => [false],
      delete: async () => {},
    }),
  }),
};

// ─── firebase-admin 모듈 가로채기(설치 없이 실 핸들러 로드) ─────
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "firebase-admin/firestore") return { getFirestore: () => fakeDb };
  if (request === "firebase-admin/storage") return { getStorage: () => fakeStorage };
  if (request === "firebase-admin/app") return { initializeApp: () => ({}), getApps: () => [] };
  return origLoad.apply(this, arguments);
};

const require = createRequire(import.meta.url);
const { handleDongbaekRequest } = require(path.join(ROOT, "functions", "lib", "dongbaek-http.js"));

// ─── 시드: 클럽 명단(members) + 참가자(participants) ─────────────
const { DONGBAEK_SEASON } = await import(pathToFileURL(path.join(ROOT, "functions/lib/dongbaek/season-config.js")).href);
const { buildParticipantRecord, participantDocId } = await import(
  pathToFileURL(path.join(ROOT, "functions/lib/dongbaek/participant.js")).href
);

const MEMBERS = [
  { nickname: "바다", realName: "문광명", team: "T2" },
  { nickname: "별하", realName: "김별", team: "T1" },
  { nickname: "가람", realName: "이강", team: "T5" },
  { nickname: "롸져", realName: "이로저", team: "S" },
  { nickname: "게살볶음밥", realName: "게살", team: "T1" }, // 운영진 허용목록 — 운영 화면 QA/시나리오용
  { nickname: "감춤", realName: "숨김", team: "T3", hidden: true },
  { nickname: "완주", realName: "한완주", team: "T4" }, // 참가자 아님 — 일괄 등록 스크립트 검증용
];
for (const m of MEMBERS) store.set(`members/${encodeURIComponent(m.nickname)}`, clone(m));

// 이미 명단에 올라 있는 참가자(가입 전 상태). 바다는 페르소나 가입 TC 의 대상.
// 롸져는 시나리오 S2(가입 흐름) 전용 — 페르소나는 쓰지 않아 서로 안 부딪힌다.
// 게살볶음밥은 운영진 닉네임(운영 화면 인증) — 시나리오/운영 QA 가 이걸로 로그인한다.
for (const nick of ["바다", "가람", "별하", "롸져", "게살볶음밥"]) {
  const m = MEMBERS.find((x) => x.nickname === nick);
  const rec = buildParticipantRecord(DONGBAEK_SEASON, { nickname: nick, joinDate: DONGBAEK_SEASON.day1, team: m.team });
  store.set(`dongbaek_participants/${participantDocId(DONGBAEK_SEASON.id, nick)}`, clone(rec));
}

// 가민 연동 회원(바다) — 거리 저장·공개 흐름(P4)은 '연동 회원' 기준이다.
// (실제로는 가민 OAuth 토큰이 있어야 save-distance 를 쓴다 — 목도 그 상태를 만든다.)
store.set("dongbaek_garmin_tokens/mock-bada", {
  garminId: "mock-bada",
  nickname: "바다",
  nicknameLinked: "바다",
  accessToken: "mock-token",
  connectedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

// 가민 활동(원본) — 거리는 캐시가 아니라 이 저장분에서 파생된다(2026-12).
// 1주차(day1=2026-12-21) 하루를 33.4km 로 심어 '주차 링·팀 탭 km가 활동에서 계산되는지' QA 한다.
const SEED_WEEK1_DAY = (() => {
  const d1 = DONGBAEK_SEASON.day1; // 2026-12-21
  const add = (n) => { const d = new Date(`${d1}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  return add(1); // 2026-12-22
})();
store.set(`dongbaek_garmin_activities/${DONGBAEK_SEASON.id}_mock-bada_seed1`, {
  seasonId: DONGBAEK_SEASON.id,
  nickname: "바다",
  garminId: "mock-bada",
  summaryId: "seed1",
  activityType: "RUNNING",
  startTimeInSeconds: 1797556119,
  startTimeLocal: `${SEED_WEEK1_DAY}T05:21:59.000Z`,
  distanceInMeters: 33400,
  durationInSeconds: 5857,
});

// ─── HTTP 서버 ────────────────────────────────────────────────
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

function readJson(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  if (url.pathname === "/api/dongbaek") {
    const query = Object.fromEntries(url.searchParams.entries());
    const body = req.method === "POST" ? await readJson(req) : {};
    const fakeRes = {
      _status: 200,
      status(code) { this._status = code; return this; },
      setHeader() { return this; },
      json(obj) { res.writeHead(this._status, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(obj)); },
    };
    try {
      await handleDongbaekRequest({ method: req.method, query, body, headers: req.headers }, fakeRes);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "mock 500: " + String(err && err.message), stack: String(err && err.stack).split("\n").slice(0, 4) }));
    }
    return;
  }

  if (url.pathname === "/api/garmin") {
    // 가민 상태 — 목은 바다만 연동된 것으로 둔다(토큰 시드와 맞춤).
    const nickname = url.searchParams.get("nickname") || "";
    const linked = nickname === "바다";
    const body = url.searchParams.get("action") === "garmin-status"
      ? { ok: true, connected: linked, garminId: linked ? "mock-bada" : null }
      : { ok: false, error: "mock: 지원하지 않는 garmin action" };
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
    return;
  }

  // 정적: /dongbaek/<file> (페르소나 페이지 TC)
  const m = req.method === "GET" ? url.pathname.match(/^\/dongbaek\/?(.*)$/) : null;
  if (m) {
    const rel = m[1] ? path.basename(m[1]) : "index.html";
    const file = path.join(ROOT, "dongbaek", rel);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
      return;
    }
    res.writeHead(404); res.end("not found"); return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false, error: "not found" }));
});

server.listen(PORT, () => {
  console.log(`동백 목 서버 :${PORT}  (오늘=${MOCK_TODAY || "시스템 시각"}, day1=${DONGBAEK_SEASON.day1}, adminPw=${process.env.DMC_ADMIN_PW})`);
});
