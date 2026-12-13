const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function parseDateKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
  if (!match) throw new Error("date key must be YYYY-MM-DD");
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatDateKey(utcMs) {
  const date = new Date(utcMs);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

export function addDays(key, days) {
  return formatDateKey(parseDateKey(key) + days * 86400000);
}

export function eachDay(start, end) {
  if (start > end) return [];
  const days = [];
  for (let key = start; key <= end; key = addDays(key, 1)) days.push(key);
  return days;
}

export function weekdayKo(key) {
  return WEEKDAYS[new Date(parseDateKey(key)).getUTCDay()];
}

export function formatKoreanDate(key) {
  const [, month, day] = key.split("-");
  return `${Number(month)}/${Number(day)}(${weekdayKo(key)})`;
}

export function kstDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function asRestSet(restDays) {
  return restDays instanceof Set ? restDays : new Set(restDays || []);
}

// 그 날짜가 속한 주의 일요일 23:59:59.999 KST — 이 시각을 넘기면 회원은 그 주 출석을 못 고친다.
// (춘백 weekSundayDeadlineKst 와 같은 규칙. 운영진은 잠기지 않는다.)
export function weekSundayDeadlineKst(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const kst = new Date(Date.UTC(y, m - 1, d) + 9 * 3600000);
  const daysToSun = (7 - kst.getUTCDay()) % 7;
  const sun = new Date(kst);
  sun.setUTCDate(sun.getUTCDate() + daysToSun);
  sun.setUTCHours(23, 59, 59, 999);
  return new Date(sun.getTime() - 9 * 3600000);
}

export function isMemberEditLocked(dateKey, nowMs = Date.now()) {
  return Number(nowMs) > weekSundayDeadlineKst(dateKey).getTime();
}

// restDays: 휴무로 지정된 날짜(문자열 배열 또는 Set). 휴무일은 훈련일이 아니다.
export function deriveSeason(config, restDays) {
  if (!config || !config.day1 || !config.raceDate) {
    throw new Error("season config requires day1 and raceDate");
  }
  if (config.day1 >= config.raceDate) {
    throw new Error("day1 must be before raceDate");
  }
  const rest = asRestSet(restDays);
  const week0Start = addDays(config.day1, -7);
  const week0End = addDays(config.day1, -1);
  const lastTraining = addDays(config.raceDate, -1);
  const week0Dates = eachDay(week0Start, week0End);
  // 주 경계는 달력 7일 블록으로 고정한다(dates). 휴무는 집계용 trainingDates 에서만 뺀다.
  const seasonDates = eachDay(config.day1, lastTraining);
  const trainingDates = seasonDates.filter((d) => !rest.has(d));
  const weeks = [
    { number: 0, start: week0Start, end: week0End, dates: week0Dates, trainingDates: [] },
  ];
  for (let index = 0; index < seasonDates.length; index += 7) {
    const dates = seasonDates.slice(index, index + 7);
    weeks.push({
      number: weeks.length,
      start: dates[0],
      end: dates[dates.length - 1],
      dates,
      trainingDates: dates.filter((d) => !rest.has(d)),
    });
  }
  return {
    week0: weeks[0],
    weeks,
    trainingDates,
    raceDate: config.raceDate,
  };
}

function trainingSet(derived) {
  return new Set(derived.trainingDates);
}

export function countsTowardAttendance(derived, dateKey) {
  return trainingSet(derived).has(dateKey);
}

export function countsTowardWeeklyShortfall(derived, dateKey) {
  return trainingSet(derived).has(dateKey);
}

export function countsTowardAwards(derived, dateKey) {
  return trainingSet(derived).has(dateKey);
}

export function weekGoal(config, week) {
  if (!week || week.number === 0) return null;
  const days = week.trainingDates || week.dates;
  return Math.min(config.weeklyGoal, days.length);
}

export function showWeek0(todayKey, day1) {
  return todayKey < day1;
}

export function daysUntil(fromKey, toKey) {
  return Math.round((parseDateKey(toKey) - parseDateKey(fromKey)) / 86400000);
}

export function toPublicAttendanceRow(row) {
  return {
    nickname: row.nickname,
    attended: row.attended === true,
    score: row.score,
    exceptionKind: row.exceptionKind || null,
  };
}

function weekContaining(weeks, todayKey) {
  return weeks.find((week) => todayKey >= week.start && todayKey <= week.end) || null;
}

export function formatStatus(model) {
  if (model.statusLine === model.ddayLabel) return model.statusLine;
  return `${model.statusLine} · ${model.ddayLabel}`;
}

export function buildHomeModel(config, todayKey, restDays) {
  const derived = deriveSeason(config, restDays);
  const weeks = derived.weeks.map((week) => ({
    number: week.number,
    start: week.start,
    end: week.end,
    dates: week.dates,
    trainingDates: week.trainingDates,
    counted: week.number > 0,
    goal: weekGoal(config, week),
  }));
  const untilRace = daysUntil(todayKey, config.raceDate);
  const ddayLabel = untilRace > 0 ? `D-${untilRace}` : untilRace === 0 ? "D-day" : `D+${-untilRace}`;
  const inTraining = derived.trainingDates.indexOf(todayKey);
  let statusLine = "대회 이후";
  let phase = "after";
  let currentWeek = null;
  if (todayKey < config.day1) {
    statusLine = "0주차 · 베타 운영 기간";
    phase = "prep";
    currentWeek = weeks[0];
  } else if (todayKey === config.raceDate) {
    statusLine = "D-day";
    phase = "race";
  } else if (todayKey > config.raceDate) {
    statusLine = "대회 이후";
    phase = "after";
  } else if (inTraining >= 0) {
    currentWeek = weekContaining(weeks, todayKey);
    statusLine = `${currentWeek.number}주차 · ${derived.trainingDates.length}일 중 ${inTraining + 1}일째`;
    phase = "training";
  } else {
    // 시즌 기간이지만 훈련일이 아니다 = 휴무일.
    currentWeek = weekContaining(weeks, todayKey);
    statusLine = "휴무일";
    phase = "rest";
  }
  return {
    name: config.name,
    raceName: config.raceName,
    day1: config.day1,
    day1IsPlaceholder: config.day1Status === "placeholder",
    raceDate: config.raceDate,
    recordDeadline: config.recordDeadline,
    recordDeadlineTime: config.recordDeadlineTime,
    trainingDayCount: derived.trainingDates.length,
    showWeek0: showWeek0(todayKey, config.day1),
    week0: derived.week0,
    weeks,
    currentWeek,
    phase,
    statusLine,
    ddayLabel,
    dday: { date: config.raceDate, kind: "dday" },
    trainingDates: derived.trainingDates,
  };
}
