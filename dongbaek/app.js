import { DONGBAEK_SEASON } from "./season-config.js";
import { buildHomeModel, formatKoreanDate, kstDateKey } from "./season.js";

const params = new URLSearchParams(location.search);
const todayKey = params.get("today") || kstDateKey();
const theme = ["a", "b", "c", "d", "e"].includes(params.get("theme")) ? params.get("theme") : "a";
document.documentElement.dataset.theme = theme;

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

const themes = document.querySelector("#themes");
for (const id of ["a", "b", "c", "d", "e"]) {
  const link = document.createElement("a");
  const next = new URLSearchParams(params);
  next.set("theme", id);
  if (!next.get("today")) next.set("today", todayKey);
  link.href = `?${next.toString()}`;
  link.textContent = id.toUpperCase();
  if (id === theme) link.setAttribute("aria-current", "true");
  themes.append(link);
}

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
