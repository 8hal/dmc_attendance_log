import { DONGBAEK_SEASON } from "./season-config.js";
import { buildHomeModel, formatKoreanDate, weekdayKo, kstDateKey } from "./season.js";

// 동백 홈 — 로그인(기기 토큰)이 있으면 출석, 없으면 로그인/가입 유도.
// 출석에는 PIN을 쓰지 않는다. PIN은 가입·로그인(join.html)에서만.
// 홈의 주인공은 '이번 주 3점'(달성 가능한 목표). 100일 전체 진행은 달성 가능성이 낮아
// 홈에 두지 않는다 — 달력 탭에 있다.
const API = "/api/dongbaek";
const DEVICE_KEY = "dongbaek-device";

// 읽기(GET)는 공용 캐시(cache.js)를 거친다 — 탭을 오갈 때 즉시 뜨도록. 쓰기 뒤엔 dropCache().
const cacheJson = (url) => (window.DBCache ? window.DBCache.json(url) : fetch(url).then((r) => r.json()));
const dropCache = () => { if (window.DBCache) window.DBCache.clear(); };

function readDevice() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEVICE_KEY) || "null");
    if (!parsed || !parsed.nickname || !parsed.token) return null;
    return { nickname: parsed.nickname, token: parsed.token };
  } catch (_) {
    return null;
  }
}
function writeDevice(value) {
  if (!value) localStorage.removeItem(DEVICE_KEY);
  else localStorage.setItem(DEVICE_KEY, JSON.stringify({ nickname: value.nickname, token: value.token }));
}

const params = new URLSearchParams(location.search);
const todayKey = params.get("today") || kstDateKey();
const model = buildHomeModel(DONGBAEK_SEASON, todayKey);

// ─── 히어로 헤드: 주차 상태 + D-day ───
// 홈에서는 "100일 중 n일째"를 쓰지 않는다 — 100일 전체를 전면에 두면 부담이 된다.
document.querySelector("#status-line").textContent =
  model.phase === "training" && model.currentWeek ? `${model.currentWeek.number}주차` : model.statusLine;
document.querySelector("#dday").textContent = model.ddayLabel;

// ─── 이번 주 (주차 상태) ───
// 요일별 출석 입력(남기기/취소)은 주간(my) 탭으로 옮겼다 — 홈은 오늘 출석 CTA에 집중한다.
const current = model.currentWeek;
const weekActive = model.phase !== "race" && model.phase !== "after";

// ─── 이번 주 3점 — 히어로의 주인공 ───
const heroWeek = document.querySelector("#hero-week");
const heroBloom = document.querySelector("#hero-bloom");
const heroFlower = document.querySelector("#hero-flower");
const heroScoreEl = document.querySelector("#hero-week-score");
const heroGoalEl = document.querySelector("#hero-week-goal");
const heroHintEl = document.querySelector("#hero-week-hint");
const SVG_NS = "http://www.w3.org/2000/svg";

function fmtPoints(n) {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

// 주간 목표 링 — 3개의 호가 목표 3점. 다 채우면 원이 닫힌다(= 완성).
// 3점을 넘으면 같은 호가 다른 색(앰버)으로 한 번 더 칠해지고(초과),
// 그 주 훈련일을 모두 채우면(7/7) 가운데에 동백꽃이 피어나며 금색 만개.
// 주차 링 기하·두께는 theme.css의 --ring-* 토큰이 단일 진실이다(화면 간 드리프트 방지).
// 홈 히어로·팀 탭·주차 링·앱 아이콘이 같은 값을 쓴다.
const cssNum = (name, fallback) => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
};
const RING_R = cssNum("--ring-in-r", 12.3);       // 출석(안쪽) 3호 — 바깥과 간격 거의 없게
const RING_OUT_R = cssNum("--ring-out-r", 16.5);  // 마일리지(바깥) 한 바퀴
const RING_ARCS = 3;
const ARC_SPAN = cssNum("--ring-arc-span", 114);  // 120도에서 6도 틈을 둬 '3개'로 읽히게
const ARC_GAP = cssNum("--ring-arc-gap", 3);      // 12시 기준 첫 호 시작 오프셋
const ARC_LEN = 2 * Math.PI * RING_R * (ARC_SPAN / 360);
const CIRC_OUT = 2 * Math.PI * RING_OUT_R;
// 동백꽃 꽃잎(7/7 만개) — 토큰.
const FLOWER_CY = cssNum("--ring-flower-cy", 19.4);
const FLOWER_RX = cssNum("--ring-flower-rx", 2.3);
const FLOWER_RY = cssNum("--ring-flower-ry", 4.0);
const FLOWER_CORE = cssNum("--ring-flower-core", 1.7);

function ringPoint(deg, r) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [24 + r * Math.cos(a), 24 + r * Math.sin(a)];
}
function ringArc(startDeg, endDeg) {
  const [x0, y0] = ringPoint(startDeg, RING_R);
  const [x1, y1] = ringPoint(endDeg, RING_R);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${RING_R} ${RING_R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function buildRing() {
  heroFlower.textContent = "";
  // 바깥 링 = 이번 주 마일리지(km). 12시에서 시계방향으로 채운다.
  for (const cls of ["mile-base", "mile-c1", "mile-c2"]) {
    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("class", cls);
    c.setAttribute("cx", "24");
    c.setAttribute("cy", "24");
    c.setAttribute("r", String(RING_OUT_R));
    c.setAttribute("transform", "rotate(-90 24 24)");
    heroFlower.append(c);
  }
  // 트랙(안쪽)은 이음새 없는 한 바퀴로 그린다 — 3호 경계에서 반투명 캡이 겹치면
  // 투명도가 합성돼 밝은 점이 생긴다(실측). 채워지는 호(ring-c1/c2)만 3개로 나눈다.
  const base = document.createElementNS(SVG_NS, "circle");
  base.setAttribute("class", "ring-base");
  base.setAttribute("cx", "24");
  base.setAttribute("cy", "24");
  base.setAttribute("r", String(RING_R));
  heroFlower.append(base);
  const step = 360 / RING_ARCS;
  for (let i = 0; i < RING_ARCS; i += 1) {
    const d = ringArc(i * step + ARC_GAP, i * step + ARC_GAP + ARC_SPAN);
    for (const cls of ["ring-c1", "ring-c2"]) {
      const arc = document.createElementNS(SVG_NS, "path");
      arc.setAttribute("class", cls);
      arc.setAttribute("d", d);
      heroFlower.append(arc);
    }
  }
  // 7/7(풀출석)에서 가운데 피어나는 동백꽃
  const sprout = document.createElementNS(SVG_NS, "g");
  sprout.setAttribute("class", "sprout");
  for (let i = 0; i < 5; i += 1) {
    const petal = document.createElementNS(SVG_NS, "ellipse");
    petal.setAttribute("cx", "24");
    petal.setAttribute("cy", String(FLOWER_CY));
    petal.setAttribute("rx", String(FLOWER_RX));
    petal.setAttribute("ry", String(FLOWER_RY));
    petal.setAttribute("transform", `rotate(${(i * 72).toFixed(1)} 24 24)`);
    sprout.append(petal);
  }
  const core = document.createElementNS(SVG_NS, "circle");
  core.setAttribute("cx", "24");
  core.setAttribute("cy", "24");
  core.setAttribute("r", String(FLOWER_CORE));
  sprout.append(core);
  heroFlower.append(sprout);
}

// 이번 주 점수를 링으로 보여준다. 호 하나 = 1점(예외 0.5점은 반 호).
// 3점에서 원이 닫히고, 초과분은 앰버로 덧칠, 7/7이면 꽃이 피어나며 금색.
function renderWeekGoal(goal, score) {
  if (goal == null) {
    heroWeek.hidden = true;
    return;
  }
  heroWeek.hidden = false;
  if (!heroFlower.childElementCount) buildRing();
  // 길이가 0인 호는 둥근 선끝이 점으로 보이므로 감춘다.
  const setArc = (el, f) => {
    const v = Math.max(0, Math.min(1, f));
    el.style.strokeDasharray = `${(ARC_LEN * v).toFixed(2)} ${(ARC_LEN + 4).toFixed(2)}`;
    el.style.opacity = v > 0.001 ? "1" : "0";
  };
  heroFlower.querySelectorAll(".ring-c1").forEach((el, i) => setArc(el, score - i));
  heroFlower.querySelectorAll(".ring-c2").forEach((el, i) => setArc(el, score - RING_ARCS - i));
  const days = (current && current.dates && current.dates.length) || 7;
  const met = score >= goal;
  const full = score >= days;
  heroBloom.classList.toggle("bloomed", met);
  heroBloom.classList.toggle("full", full);
  heroScoreEl.textContent = fmtPoints(score);
  heroGoalEl.textContent = String(goal);
  heroHintEl.textContent = full
    ? "이번 주 풀출석"
    : met
      ? "이번 주 목표 달성"
      : `${fmtPoints(goal - score)}점만 더`;
  paintHeroMileage();
}

// 이번 주 마일리지를 히어로 바깥 링 + 중앙 km로 그린다.
// 홈 인라인 스크립트가 window.__setHeroMileage({km, goal})로 값을 넘긴다(모듈 로드 순서 무관).
let heroMileage = { km: 0, goal: 0 };
function paintHeroMileage() {
  if (heroWeek.hidden) return;
  if (!heroFlower.childElementCount) buildRing();
  const kmEl = document.querySelector("#hero-km");
  const kmGoalEl = document.querySelector("#hero-km-goal");
  const mileLine = document.querySelector("#hero-mile");
  // 가민 미연동이면 마일리지 링을 그리지 않는다(출석 링만 1겹) — 빈 트랙을 남기지 않는다(SSOT).
  if (heroMileage.hide) {
    for (const cls of [".mile-base", ".mile-c1", ".mile-c2"]) {
      const el = heroFlower.querySelector(cls);
      if (el) el.style.opacity = "0";
    }
    if (mileLine) mileLine.hidden = true;
    return;
  }
  const { km, goal } = heroMileage;
  const p = goal > 0 ? Math.min(km / goal, 1) : 0;
  const over = goal > 0 && km > goal ? Math.min((km - goal) / goal, 1) : 0;
  const setDash = (el, frac, offsetFrac) => {
    if (!el) return;
    el.style.strokeDasharray = `${(CIRC_OUT * frac).toFixed(1)} ${CIRC_OUT.toFixed(1)}`;
    el.style.strokeDashoffset = `${(-CIRC_OUT * (offsetFrac || 0)).toFixed(1)}`;
    el.style.opacity = frac > 0.001 ? "1" : "0";
  };
  setDash(heroFlower.querySelector(".mile-c1"), p, 0);
  setDash(heroFlower.querySelector(".mile-c2"), over, p);
  // 값은 링 바깥에 쓴다(링 가운데에는 글자를 넣지 않는다).
  if (!kmEl || !mileLine) return;
  if (km > 0 || goal > 0) {
    kmEl.textContent = km.toFixed(1);
    if (kmGoalEl) kmGoalEl.textContent = goal > 0 ? String(goal) : "—";
    mileLine.hidden = false;
  } else {
    mileLine.hidden = true;
  }
}
function applyHeroMileage(payload) {
  heroMileage = { km: Number(payload && payload.km) || 0, goal: Number(payload && payload.goal) || 0, hide: !!(payload && payload.hide) };
  paintHeroMileage();
}
window.__setHeroMileage = applyHeroMileage;
if (window.__pendingHeroMileage) { applyHeroMileage(window.__pendingHeroMileage); window.__pendingHeroMileage = null; }

// ─── 로그인 / 오늘 출석(히어로 CTA) ───
const preview = todayKey !== kstDateKey();
const loginCard = document.querySelector("#login-card");
const heroState = document.querySelector("#today-state");
const cta = document.querySelector("#checkin-button");
const stateEl = document.querySelector("#checkin-status");
const dotEl = document.querySelector("#state-dot");
const noteEl = document.querySelector("#hero-note");
const forgetBtn = document.querySelector("#device-forget");
const nickEl = document.querySelector("#device-nick");
let device = readDevice();

function showLogin() {
  loginCard.hidden = false;
  cta.hidden = true;
  heroState.hidden = true;
  heroWeek.hidden = true;
  noteEl.textContent = "";
  if (nickEl) nickEl.hidden = true;
  // 로그아웃 상태에는 회원 화면 요소를 감춘다 — 로그인 카드만 남긴다.
  for (const sel of ["#hero", "#photo-card", "#today-card", ".foot"]) {
    const el = document.querySelector(sel);
    if (el) el.hidden = true;
  }
  // 탭바도 감춘다(로그아웃에선 탭이 전부 로그인으로 튕긴다). hidden 속성이 display:flex에 덮이므로 style로 끈다.
  const tb = document.querySelector(".tabbar");
  if (tb) tb.style.display = "none";
}

function setState(kind, text) {
  dotEl.className = "state-dot " + kind;
  stateEl.textContent = text;
}

function paint(summary, note) {
  if (note) setState("off", note);
  else if (preview) setState("off", "미리보기 · 저장하지 않음");
  else if (summary && summary.already) setState("on", "오늘 출석 완료");
  else if (summary && summary.canCheckIn) setState("ready", "오늘 훈련 · 아직 출석 전");
  else setState("off", (summary && summary.reason) || "오늘은 출석할 수 없습니다");
  // 행동이 없으면(출석 완료·휴무·대회일·미리보기) 버튼을 감춘다.
  // 출석 완료 뒤에도 큰 버튼이 남아 있으면 재출석을 유도하는 것처럼 보인다(출석은 1일 1회).
  const actionable = !preview && Boolean(summary && summary.canCheckIn);
  cta.hidden = !actionable;
  cta.disabled = !actionable;
  cta.textContent = "출석하기";
  if (summary) {
    noteEl.textContent = `시즌 출석 ${summary.seasonDays}일`;
    if (weekActive) renderWeekGoal(summary.weekGoal == null ? null : summary.weekGoal, summary.weekScore || 0, summary.achievements);
  } else {
    noteEl.textContent = "";
  }
}

async function loadSaved() {
  if (!device) {
    showLogin();
    return;
  }
  loginCard.hidden = true;
  cta.hidden = false;
  heroState.hidden = false;
  forgetBtn.hidden = false;
  if (nickEl) { nickEl.textContent = device.nickname; nickEl.hidden = false; }
  try {
    const data = await cacheJson(`${API}?action=summary&nickname=${encodeURIComponent(device.nickname)}&date=${todayKey}`);
    paint(data && data.ok ? data : null, data && data.ok ? "" : "불러오지 못했습니다.");
  } catch (_) {
    paint(null, "불러오지 못했습니다.");
  }
}

cta.addEventListener("click", async () => {
  if (!device || preview) return;
  cta.disabled = true;
  paint(null, "저장하는 중…");
  try {
    const post = (extra) => fetch(`${API}?action=check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: device.nickname, rememberToken: device.token, remember: true, ...extra }),
    }).then((r) => r.json().then((data) => ({ res: r, data })));
    let { res, data } = await post({});
    if (data && data.needsExceptionCancel) {
      if (!(await window.DBConfirm("이 날은 예외 신청돼 있어요. 예외를 취소하고 출석할까요?", { okText: "예외 취소하고 출석" }))) { cta.disabled = false; loadSaved(); return; }
      ({ res, data } = await post({ cancelException: true }));
    }
    if (!res.ok || !data.ok) {
      // 기기 토큰이 서버와 안 맞음 — 출석 경로에서 PIN을 묻지 않고 새 기기 로그인으로 보낸다.
      if (data.needsSetup) {
        writeDevice(null);
        device = null;
        forgetBtn.hidden = true;
        location.href = "join.html?next=" + encodeURIComponent(location.pathname + location.search);
        return;
      }
      if (res.status === 401) {
        writeDevice(null);
        device = null;
        forgetBtn.hidden = true;
        showLogin();
        return;
      }
      paint(null, data.error || "저장하지 못했습니다.");
      cta.disabled = false;
      return;
    }
    if (data.rememberToken) writeDevice({ nickname: device.nickname, token: data.rememberToken });
    paint(data);
    dropCache(); // 내 출석이 바뀌었으니 캐시(요약·명단·거리)를 버린다
    if (window.__refreshHomePhotos) window.__refreshHomePhotos();
    loadTodayMembers();
  } catch (_) {
    paint(null, "저장하지 못했습니다.");
  }
  cta.disabled = false;
});

forgetBtn?.addEventListener("click", () => {
  writeDevice(null);
  device = null;
  forgetBtn.hidden = true;
  if (nickEl) nickEl.hidden = true;
  showLogin();
});

loadSaved();

// ─── 벌금 안내 (주 마감 정산 결과) ───
async function loadFine() {
  const card = document.querySelector("#fine-card");
  if (!device) {
    card.hidden = true;
    return;
  }
  try {
    const data = await cacheJson(`${API}?action=my-fine&nickname=${encodeURIComponent(device.nickname)}`);
    const fine = data && data.ok ? data.fine : null;
    if (!fine || fine.paid) {
      card.hidden = true;
      return;
    }
    document.querySelector("#fine-amount").textContent = fine.amountDisplay;
    document.querySelector("#fine-weeks").textContent = `이번 시즌 ${fine.shortfallWeeks}주`;
    document.querySelector("#fine-account").textContent = fine.accountDisplay;
    card.hidden = false;
  } catch (_) {
    card.hidden = true;
  }
}
loadFine();

// ─── 오늘 출석한 회원과 오늘 거리 ───
// 전체 주차 목록은 홈에서 뺐다(같은 정보는 주간 탭·주차 링에 있다). 그 자리에는
// 오늘 출석한 회원과 그 사람이 오늘 뛴 거리를 보여 준다. 순위·정렬은 하지 않는다(명단 순서 그대로).
// 거리는 공개에 동의한 회원만 나온다 — 비공개 회원은 이름만 남는다.
const todayCountEl = document.querySelector("#today-count");
const todayListEl = document.querySelector("#today-members");

function todayKmOf(dist, date) {
  const acts = (dist && Array.isArray(dist.activities)) ? dist.activities : [];
  let meters = 0;
  for (const a of acts) {
    if (!a || String(a.date).slice(0, 10) !== date) continue;
    meters += Number(a.dist || 0);
  }
  return meters / 1000;
}

async function loadTodayMembers() {
  if (!todayListEl) return;
  try {
    const [rosterRes, distRes] = await Promise.all([
      cacheJson(`${API}?action=roster&date=${todayKey}`).catch(() => ({})),
      cacheJson(`${API}?action=distance-board`).catch(() => ({})),
    ]);
    const members = (rosterRes && rosterRes.ok && Array.isArray(rosterRes.members)) ? rosterRes.members : [];
    const distByNick = new Map(((distRes && distRes.ok && distRes.distances) || []).map((d) => [d.nickname, d]));
    const attended = members.filter((m) => m && m.attendedToday);
    todayCountEl.textContent = attended.length ? `${attended.length}명` : "—";
    todayListEl.innerHTML = "";
    if (!attended.length) {
      todayListEl.innerHTML = '<p class="photo-empty">아직 출석한 회원이 없어요.</p>';
      return;
    }
    for (const m of attended) {
      const row = document.createElement("div");
      row.className = "member-row";
      const name = document.createElement("span");
      name.className = "member-name" + (device && m.nickname === device.nickname ? " me" : "");
      name.textContent = m.nickname;
      row.appendChild(name);
      const km = todayKmOf(distByNick.get(m.nickname), todayKey);
      if (km > 0) {
        const meta = document.createElement("span");
        meta.className = "member-meta";
        meta.textContent = `${km.toFixed(1)}km`;
        row.appendChild(meta);
      }
      todayListEl.appendChild(row);
    }
  } catch (_) {
    todayCountEl.textContent = "—";
    todayListEl.innerHTML = '<p class="photo-empty">불러오지 못했어요.</p>';
  }
}
loadTodayMembers();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/dongbaek/sw.js").catch(() => {});
}
