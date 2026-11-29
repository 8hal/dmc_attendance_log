// 동백 훈련표 (슬롯) 관리
// 슬롯은 시즌 설정에서 계산된 날짜에 운영자의 덮어쓰기를 더한다.
// 기본값: 계산된 주차, 훈련일. 운영자가 isRestDay, title, content를 바꿀 수 있다.

import { normalizeNickname } from "./checkin.js";

export function slotDocId(seasonId, date) {
  if (!seasonId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("seasonId and date (YYYY-MM-DD) required");
  }
  return `${seasonId}_${date}`;
}

export function buildSlotRecord(seasonId, { date, isRestDay, title, content }) {
  const record = {
    seasonId,
    date,
    isRestDay: Boolean(isRestDay),
    title: String(title || "").trim(),
    content: String(content || "").trim(),
    updatedAt: new Date().toISOString(),
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("date must be YYYY-MM-DD");
  return record;
}

export function mergeSlots(weeks, slotMap) {
  // slotMap: { "2026-12-15": { isRestDay: true, title: "..." } }
  for (const week of weeks) {
    week.dates = week.dates.map((date) => {
      const slot = slotMap[date];
      return {
        date,
        isRestDay: slot ? slot.isRestDay === true : false,
        title: slot ? slot.title || "" : "",
        content: slot ? slot.content || "" : "",
      };
    });
  }
  return weeks;
}

export function publicSlot(slot) {
  return {
    date: slot.date,
    isRestDay: slot.isRestDay === true,
    title: slot.title || "",
    content: slot.content || "",
  };
}