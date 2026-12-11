import { DONGBAEK_SEASON } from "./season-config.js";
import { buildHomeModel, formatKoreanDate, weekdayKo, kstDateKey } from "./season.js";

// 동백 홈 — 로그인(기기 토큰)이 있으면 출석, 없으면 로그인/가입 유도.
// 출석에는 PIN을 쓰지 않는다. PIN은 가입·로그인(join.html)에서만.
// 홈의 주인공은 '이번 주 3점'(달성 가능한 목표). 시즌 전체 진행은 달성 가능성이 낮아
// 홈에 두지 않는다 — 주차 링에 있다.
const API = "/api/dongbaek";
const DEVICE_KEY = "dongbaek-device";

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
// 홈에서는 "며칠째"를 쓰지 않는다 — 시즌 전체를 전면에 두면 부담이 된다.
document.querySelector("#status-line").textContent =
  model.phase === "training" && model.currentWeek ? `${model.currentWeek.number}주차` : model.statusLine;
document.querySelector("#dday").textContent = model.ddayLabel;

// ─── 주차 카드: 이번 주 요일+날짜 도트 ───
const weekCard = document.querySelector("#current-week");
const current = model.currentWeek;
const weekActive = model.phase !== "race" && model.phase !== "after";
const goalEl = document.querySelector("#week-goal");
const dotsEl = document.querySelector("#week-dots");

const WEEK_STATE_LABEL = { attend: "출석", exception: "예외", rest: "휴무", none: "출석 전", future: "예정" };
let weekDatesShown = [];
let weekStates = {};

// 요일 도트 = 그 주의 출석 상태이자 입력 버튼. 눌러서 그 날 출석을 남기거나 취소한다.
function renderWeekDots(dates, states) {
  if (dates) weekDatesShown = dates;
  if (states) weekStates = states;
  dotsEl.innerHTML = "";
  for (const d of weekDatesShown) {
    const st = weekStates[d] || "none";
    const el = document.createElement("button");
    el.type = "button";
    el.className = "dot " + st + (d === todayKey ? " today" : "");
    el.title = `${formatKoreanDate(d)} · ${WEEK_STATE_LABEL[st] || st}`;
    if (st === "future" || st === "rest") el.disabled = true;
    else el.addEventListener("click", () => toggleDay(d));
    const day = document.createElement("b");
    day.textContent = weekdayKo(d);
    const num = document.createElement("i");
    num.textContent = String(Number(d.slice(8)));
    el.append(day, num);
    dotsEl.append(el);
  }
}

// 그 주 안에서 날짜를 눌러 출석을 남기거나(remove=false) 취소한다(remove=true).
// "재출석"이 아니라 이미 남긴 기록을 지우는 것이다. 회원은 그 주 일요일 마감까지만.
async function toggleDay(date) {
  if (!device || preview) return;
  const remove = (weekStates[date] || "none") === "attend";
  paint(null, remove ? "취소하는 중…" : "저장하는 중…");
  try {
    const res = await fetch(`${API}?action=check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: device.nickname, rememberToken: device.token, date, remove }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      if (res.status === 401) { writeDevice(null); device = null; forgetBtn.hidden = true; showLogin(); return; }
      paint(null, data.error || "저장하지 못했습니다.");
      return;
    }
    if (data.rememberToken) writeDevice({ nickname: device.nickname, token: data.rememberToken });
    paint(data);
    loadWeekStates();
  } catch (_) {
    paint(null, "저장하지 못했습니다.");
  }
}

async function loadWeekStates() {
  if (!device || !current) return;
  try {
    const res = await fetch(`${API}?action=roster&date=${todayKey}`);
    const data = await res.json();
    const me = data && data.ok ? (data.members || []).find((m) => m.nickname === device.nickname) : null;
    if (me && me.weekDays) renderWeekDots(null, Object.fromEntries(me.weekDays.map((w) => [w.date, w.state])));
  } catch (_) {
    /* 상태를 못 받아도 기본 도트는 남는다 */
  }
}

if (model.phase === "race") {
  weekCard.querySelector("h2").textContent = "D-day";
  goalEl.hidden = true;
  renderWeekDots([]);
} else if (model.phase === "after") {
  weekCard.querySelector("h2").textContent = "대회 이후";
  goalEl.hidden = true;
  renderWeekDots([]);
} else {
  weekCard.querySelector("h2").textContent = `${current.number}주차`;
  goalEl.textContent = current.counted ? `목표 ${current.goal}점` : "집계 제외";
  renderWeekDots(current.dates);
}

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
const RING_R = 9.0;                // 출석(안쪽) 3호 — 작게 잡아 가운데 구멍을 줄인다
const RING_OUT_R = 16.5;           // 마일리지(바깥) 한 바퀴
const RING_ARCS = 3;
const ARC_SPAN = 114; // 120도에서 6도 틈을 둬 '3개'로 읽히게
const ARC_LEN = 2 * Math.PI * RING_R * (ARC_SPAN / 360);
const CIRC_OUT = 2 * Math.PI * RING_OUT_R;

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
  const step = 360 / RING_ARCS;
  for (let i = 0; i < RING_ARCS; i += 1) {
    const d = ringArc(i * step + 3, i * step + 3 + ARC_SPAN);
    for (const cls of ["ring-base", "ring-c1", "ring-c2"]) {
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
    petal.setAttribute("cy", "21.0");
    petal.setAttribute("rx", "1.5");
    petal.setAttribute("ry", "2.6");
    petal.setAttribute("transform", `rotate(${(i * 72).toFixed(1)} 24 24)`);
    sprout.append(petal);
  }
  const core = document.createElementNS(SVG_NS, "circle");
  core.setAttribute("cx", "24");
  core.setAttribute("cy", "24");
  core.setAttribute("r", "1.4");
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
  const kmEl = document.querySelector("#hero-km");
  const kmGoalEl = document.querySelector("#hero-km-goal");
  const mileLine = document.querySelector("#hero-mile");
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
  heroMileage = { km: Number(payload && payload.km) || 0, goal: Number(payload && payload.goal) || 0 };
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
const heroTools = document.querySelector("#hero-tools");
let device = readDevice();

function showLogin() {
  loginCard.hidden = false;
  cta.hidden = true;
  heroState.hidden = true;
  heroWeek.hidden = true;
  noteEl.textContent = "";
  heroTools.hidden = true;
  // 로그아웃 상태에는 회원 화면 요소를 감춘다 — 로그인 카드만 남긴다.
  for (const sel of ["#hero", "#current-week", "#photo-card", ".fold", ".foot"]) {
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
  cta.disabled = preview || !(summary && summary.canCheckIn);
  cta.textContent = summary && summary.already ? "출석 완료" : "출석하기";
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
  heroTools.hidden = false;
  try {
    const res = await fetch(`${API}?action=summary&nickname=${encodeURIComponent(device.nickname)}&date=${todayKey}`);
    const data = await res.json();
    paint(data && data.ok ? data : null, data && data.ok ? "" : "불러오지 못했습니다.");
    if (data && data.ok) loadWeekStates();
  } catch (_) {
    paint(null, "불러오지 못했습니다.");
  }
}

cta.addEventListener("click", async () => {
  if (!device || preview) return;
  cta.disabled = true;
  paint(null, "저장하는 중…");
  try {
    const res = await fetch(`${API}?action=check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: device.nickname, rememberToken: device.token, remember: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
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
    loadWeekStates();
    if (window.__refreshHomePhotos) window.__refreshHomePhotos();
  } catch (_) {
    paint(null, "저장하지 못했습니다.");
  }
  cta.disabled = false;
});

forgetBtn?.addEventListener("click", () => {
  writeDevice(null);
  device = null;
  forgetBtn.hidden = true;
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
    const res = await fetch(`${API}?action=my-fine&nickname=${encodeURIComponent(device.nickname)}`);
    const data = await res.json();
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

// ─── 전체 주차 ───
const list = document.querySelector("#weeks");
for (const week of model.weeks) {
  if (week.number === 0 && !model.showWeek0) continue;
  const item = document.createElement("li");
  if (current && week.number === current.number) item.className = "current";
  const title = document.createElement("strong");
  title.textContent = `${week.number}주차`;
  const range = document.createElement("span");
  range.textContent = week.counted ? `목표 ${week.goal}점` : "집계 제외";
  item.append(title, range);
  list.append(item);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/dongbaek/sw.js").catch(() => {});
}
