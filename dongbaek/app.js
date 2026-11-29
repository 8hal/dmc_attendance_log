import { DONGBAEK_SEASON } from "./season-config.js";
import { buildHomeModel, formatKoreanDate, kstDateKey } from "./season.js";

const params = new URLSearchParams(location.search);
const todayKey = params.get("today") || kstDateKey();
const model = buildHomeModel(DONGBAEK_SEASON, todayKey);

document.querySelector("#race-name").textContent = model.raceName;
document.querySelector("#today-label").textContent = `오늘 ${formatKoreanDate(todayKey)}`;

const day1Note = document.querySelector("#day1-note");
day1Note.textContent = model.day1IsPlaceholder
  ? `1일째는 아직 정해지지 않았습니다. 자리표시는 ${formatKoreanDate(model.day1)}이고, 이 값에서 0주차와 훈련일 ${model.trainingDayCount}일이 계산됩니다.`
  : `1일째는 ${formatKoreanDate(model.day1)}입니다. 훈련일은 ${model.trainingDayCount}일입니다.`;

const dday = document.querySelector("#dday");
dday.querySelector("strong").textContent = formatKoreanDate(model.dday.date);
dday.querySelector("p").textContent = `기록 마감은 ${model.recordDeadline} ${model.recordDeadlineTime}입니다. 이 날은 훈련 슬롯이 없습니다.`;

const week0 = document.querySelector("#week0");
if (model.showWeek0) {
  week0.hidden = false;
  week0.querySelector("p").textContent = `${formatKoreanDate(model.week0.start)} – ${formatKoreanDate(model.week0.end)}. 출석 일수, 주간 미달, 시상에 넣지 않습니다. 1주차가 시작되면 이 칸은 사라집니다.`;
}

const list = document.querySelector("#weeks");
for (const week of model.weeks) {
  if (week.number === 0) continue;
  const item = document.createElement("li");
  const title = document.createElement("strong");
  title.textContent = `${week.number}주차`;
  const range = document.createElement("span");
  const goal = week.counted ? ` · 목표 ${week.goal}점` : " · 집계 제외";
  range.textContent = `${formatKoreanDate(week.start)} – ${formatKoreanDate(week.end)}${goal}`;
  item.append(title, range);
  list.append(item);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/dongbaek/sw.js").catch(() => {});
}
