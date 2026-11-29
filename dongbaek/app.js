import { DONGBAEK_SEASON } from "./season-config.js";
import { summarizeCheckIn, normalizeNickname } from "./checkin.js";
import { buildHomeModel, formatKoreanDate, kstDateKey } from "./season.js";

const params = new URLSearchParams(location.search);
const todayKey = params.get("today") || kstDateKey();
const model = buildHomeModel(DONGBAEK_SEASON, todayKey);

document.querySelector("#status-line").textContent = `${model.statusLine} · ${model.ddayLabel}`;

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

const records = [];
let savedSummary = null;
function paintCheckIn() {
  const summary = savedSummary || summarizeCheckIn(DONGBAEK_SEASON, todayKey, records);
  document.querySelector("#checkin-status").textContent = summary.reason || "오늘 훈련을 남길 수 있습니다.";
  document.querySelector("#checkin-button").disabled = !summary.canCheckIn;
  const goal = summary.weekGoal == null ? "집계 없음" : `${summary.weekScore} / ${summary.weekGoal}점`;
  document.querySelector("#checkin-score").textContent = `이번 주 ${goal} · 시즌 출석 ${summary.seasonDays}일`;
}
async function loadSaved(nickname) {
  const response = await fetch(`/api/dongbaek?action=summary&nickname=${encodeURIComponent(nickname)}&date=${todayKey}`);
  if (!response.ok) return;
  const data = await response.json();
  if (!data.ok) return;
  savedSummary = data;
  paintCheckIn();
}
paintCheckIn();
document.querySelector("#checkin-name").addEventListener("change", () => {
  const nickname = normalizeNickname(document.querySelector("#checkin-name").value);
  savedSummary = null;
  if (nickname) loadSaved(nickname).catch(() => {});
  else paintCheckIn();
});
document.querySelector("#checkin-button").addEventListener("click", async () => {
  const nickname = normalizeNickname(document.querySelector("#checkin-name").value);
  if (!nickname) {
    document.querySelector("#checkin-status").textContent = "닉네임을 입력해 주세요.";
    return;
  }
  records.push({ date: todayKey, kind: "attend", nickname });
  savedSummary = null;
  paintCheckIn();
  try {
    const response = await fetch("/api/dongbaek?action=check-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, date: todayKey }),
    });
    const data = await response.json();
    if (data.ok) {
      savedSummary = data;
      paintCheckIn();
    }
  } catch (_) {
    // 화면 점수는 남겨 두고, 서버가 없을 때는 다음 입력에서 다시 맞춘다.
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
