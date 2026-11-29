import { DONGBAEK_SEASON } from "./season-config.js";
import { summarizeCheckIn, normalizeNickname } from "./checkin.js";
import { buildHomeModel, formatKoreanDate, formatStatus, kstDateKey } from "./season.js";

// ─── 참가 신청 ───
const API = "/api/dongbaek";

async function checkRegistration(nickname) {
  if (!nickname) return;
  const res = await fetch(`${API}?action=my-status&nickname=${encodeURIComponent(nickname)}`);
  const data = await res.json();
  const form = document.querySelector("#signup-form");
  const active = document.querySelector("#signup-active");
  const status = document.querySelector("#signup-status");
  if (data.ok && data.registered) {
    form.hidden = true;
    active.hidden = false;
    status.textContent = `${nickname} 님, 환영합니다!`;
  } else {
    form.hidden = false;
    active.hidden = true;
    status.textContent = "동백 시즌에 참가하려면 신청해 주세요.";
  }
}

document.querySelector("#signup-button")?.addEventListener("click", async () => {
  const nickname = normalizeNickname(document.querySelector("#signup-name")?.value);
  if (!nickname) { document.querySelector("#signup-status").textContent = "닉네임을 입력해 주세요."; return; }
  const button = document.querySelector("#signup-button");
  button.disabled = true;
  button.textContent = "처리 중…";
  try {
    const res = await fetch(`${API}?action=add-participant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, joinDate: kstDateKey() }),
    });
    const data = await res.json();
    if (data.ok) {
      document.querySelector("#signup-status").textContent = `${nickname} 님, 동백 참가가 등록됐습니다!`;
      document.querySelector("#signup-form").hidden = true;
      document.querySelector("#signup-active").hidden = false;
    } else {
      document.querySelector("#signup-status").textContent = data.error || "등록하지 못했습니다.";
    }
  } catch (_) {
    document.querySelector("#signup-status").textContent = "등록하지 못했습니다.";
  }
  button.disabled = false;
  button.textContent = "참가 신청";
});

// 페이지 로드 시 이미 등록된 닉네임 확인
const remembered = readDevice();
if (remembered?.nickname) {
  document.querySelector("#signup-name").value = remembered.nickname;
  checkRegistration(remembered.nickname);
}

const params = new URLSearchParams(location.search);
const todayKey = params.get("today") || kstDateKey();
const model = buildHomeModel(DONGBAEK_SEASON, todayKey);

document.querySelector("#status-line").textContent = formatStatus(model);

const day1Note = document.querySelector("#day1-note");
day1Note.textContent = model.day1IsPlaceholder
  ? `1일째는 미정. 자리표시 ${formatKoreanDate(model.day1)}에서 날짜를 계산합니다.`
  : `1일째 ${formatKoreanDate(model.day1)}`;

const card = document.querySelector("#current-week");
const current = model.currentWeek;
if (model.phase === "race") {
  card.querySelector("h2").textContent = "D-day";
  card.querySelector("p").textContent = `${formatKoreanDate(model.raceDate)} · 훈련 없음`;
} else if (model.phase === "after") {
  card.querySelector("h2").textContent = "대회 이후";
  card.querySelector("p").textContent = `대회는 ${formatKoreanDate(model.raceDate)}이었습니다. 기록 마감은 ${model.recordDeadline} ${model.recordDeadlineTime}입니다.`;
} else {
  const goal = current.counted ? `목표 ${current.goal}점` : "집계 제외";
  card.querySelector("h2").textContent = `${current.number}주차`;
  card.querySelector("p").textContent = `${formatKoreanDate(current.start)} – ${formatKoreanDate(current.end)} · ${goal}`;
}

const realToday = kstDateKey();
const preview = todayKey !== realToday;
const pinScreen = params.get("pinScreen") || "";
const DEVICE_KEY = "dongbaek-device";
let ticket = 0;
let savedSummary = null;
let savedFor = "";
let needsSetup = pinScreen === "setup";
let useRemembered = false;

function currentNickname() {
  return normalizeNickname(document.querySelector("#checkin-name").value);
}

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

function showPinFields() {
  const remembered = useRemembered && !needsSetup && pinScreen !== "setup" && pinScreen !== "enter" && pinScreen !== "wrong";
  document.querySelector("#checkin-pin-label").hidden = remembered;
  document.querySelector("#checkin-pin2-label").hidden = !needsSetup && pinScreen !== "setup";
  document.querySelector("#checkin-remember").parentElement.hidden = remembered;
  document.querySelector("#checkin-button").textContent = needsSetup || pinScreen === "setup"
    ? "PIN 설정하고 출석하기"
    : "출석하기";
}

function paintCheckIn(note) {
  const summary = savedSummary && savedFor === currentNickname()
    ? savedSummary
    : summarizeCheckIn(DONGBAEK_SEASON, todayKey, []);
  const status = document.querySelector("#checkin-status");
  const button = document.querySelector("#checkin-button");
  if (note) status.textContent = note;
  else if (pinScreen === "wrong") status.textContent = "PIN이 맞지 않습니다.";
  else if (pinScreen === "setup" || needsSetup) status.textContent = "처음 출석입니다. PIN을 두 번 입력해 주세요.";
  else if (preview) status.textContent = "미리보기는 저장하지 않습니다.";
  else if (useRemembered) status.textContent = "이 기기에 기억된 출석입니다.";
  else status.textContent = summary.reason || "PIN을 입력해 출석해 주세요.";
  button.disabled = preview || !summary.canCheckIn;
  showPinFields();
  const goal = summary.weekGoal == null ? "집계 없음" : `${summary.weekScore} / ${summary.weekGoal}점`;
  document.querySelector("#checkin-score").textContent = `이번 주 ${goal} · 시즌 출석 ${summary.seasonDays}일`;
}

async function loadSaved(nickname) {
  const mine = ++ticket;
  const response = await fetch(`/api/dongbaek?action=summary&nickname=${encodeURIComponent(nickname)}&date=${todayKey}`);
  if (mine !== ticket || !response.ok) return;
  const data = await response.json();
  if (mine !== ticket || !data.ok) return;
  savedFor = nickname;
  savedSummary = data;
  needsSetup = data.needsSetup === true;
  const device = readDevice();
  useRemembered = Boolean(device && device.nickname === nickname && device.token && !needsSetup);
  paintCheckIn();
}

const remembered = readDevice();
if (remembered && !pinScreen) {
  document.querySelector("#checkin-name").value = remembered.nickname;
  useRemembered = true;
}
if (pinScreen === "setup") needsSetup = true;
if (pinScreen === "enter" || pinScreen === "wrong") needsSetup = false;
if (pinScreen) {
  document.querySelector("#checkin-name").value = "러너";
  document.querySelector("#checkin-pin").value = pinScreen === "wrong" ? "0000" : "1357";
  if (pinScreen === "setup") document.querySelector("#checkin-pin2").value = "1357";
}
paintCheckIn();
if (remembered && !pinScreen) loadSaved(remembered.nickname).catch(() => paintCheckIn());
document.querySelector("#checkin-name").addEventListener("change", () => {
  const nickname = currentNickname();
  savedSummary = null;
  savedFor = "";
  needsSetup = false;
  useRemembered = false;
  if (nickname && !pinScreen) loadSaved(nickname).catch(() => paintCheckIn());
  else paintCheckIn();
});
document.querySelector("#checkin-button").addEventListener("click", async () => {
  const nickname = currentNickname();
  if (!nickname) {
    paintCheckIn("닉네임을 입력해 주세요.");
    return;
  }
  if (preview || pinScreen) return;
  const mine = ++ticket;
  const button = document.querySelector("#checkin-button");
  button.disabled = true;
  const pin = document.querySelector("#checkin-pin").value;
  const pinConfirm = document.querySelector("#checkin-pin2").value;
  const remember = document.querySelector("#checkin-remember").checked;
  const device = readDevice();
  paintCheckIn("저장하는 중…");
  button.disabled = true;
  try {
    if (needsSetup) {
      const setup = await fetch("/api/dongbaek?action=set-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname, pin, pinConfirm, remember }),
      });
      const setupData = await setup.json();
      if (mine !== ticket) return;
      if (!setup.ok || !setupData.ok) {
        paintCheckIn(setupData.error || "PIN을 저장하지 못했습니다.");
        return;
      }
      needsSetup = false;
      if (setupData.rememberToken) writeDevice({ nickname, token: setupData.rememberToken });
    }
    const token = readDevice();
    const payload = { nickname };
    if (!needsSetup && token && token.nickname === nickname && token.token && useRemembered) payload.rememberToken = token.token;
    else payload.pin = pin;
    if (remember) payload.remember = true;
    const response = await fetch("/api/dongbaek?action=check-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (mine !== ticket) return;
    if (!response.ok || !data.ok) {
      if (data.needsSetup) needsSetup = true;
      if (payload.rememberToken) {
        writeDevice(null);
        useRemembered = false;
      }
      paintCheckIn(data.error || "저장하지 못했습니다.");
      return;
    }
    if (data.rememberToken) writeDevice({ nickname, token: data.rememberToken });
    savedFor = nickname;
    savedSummary = data;
    useRemembered = Boolean(readDevice());
    paintCheckIn();
    document.querySelector("#checkin-pin").value = "";
    document.querySelector("#checkin-pin2").value = "";
  } catch (_) {
    if (mine !== ticket) return;
    paintCheckIn("저장하지 못했습니다.");
  }
});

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
