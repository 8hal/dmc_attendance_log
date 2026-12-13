// 동백 출석 사진 — 도메인(순수). 저장소 I/O는 photo-storage.js에 분리한다.
// 사진은 훈련일이 아니어도 된다 — 시즌 기간(0주차 시작~대회일)이면 올릴 수 있다. 날짜당 최대 5장.

import { normalizeNickname } from "./checkin.js";
import { deriveSeason, kstDateKey } from "./season.js";

export const PHOTO_MAX_PER_DATE = 5;
export const PHOTO_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_CAPTION = 100;

export function photoDocId(seasonId, nickname, date, index) {
  const name = normalizeNickname(nickname);
  if (!name || !date) throw new Error("nickname and date required");
  return `${seasonId}_${encodeURIComponent(name)}_${date}_${index}`;
}

export function photoStoragePath(seasonId, nickname, date, index) {
  const name = normalizeNickname(nickname);
  return `dongbaek/attendance/${seasonId}/${date}/${encodeURIComponent(name)}_${index}.jpg`;
}

export function parseImageBase64(body) {
  const raw = String((body && (body.imageBase64 || body.data)) || "").trim();
  if (!raw) return { error: "imageBase64 required" };
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(raw);
  const b64 = match ? match[2] : raw;
  let buffer;
  try {
    buffer = Buffer.from(b64, "base64");
  } catch (_) {
    return { error: "invalid base64 image" };
  }
  if (!buffer.length || buffer.length > PHOTO_UPLOAD_MAX_BYTES) {
    return { error: `사진은 ${Math.floor(PHOTO_UPLOAD_MAX_BYTES / 1024 / 1024)}MB 이하여야 합니다.` };
  }
  return { buffer };
}

export function validatePhotoUpload(config, { nickname, date, caption, index, todayKey } = {}) {
  const name = normalizeNickname(nickname);
  if (!name) return { ok: false, error: "닉네임을 입력해 주세요." };
  const today = todayKey || kstDateKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, error: "날짜가 올바르지 않습니다." };
  if (date > today) return { ok: false, error: "아직 오지 않은 날에는 사진을 올릴 수 없습니다." };
  const derived = deriveSeason(config);
  // 사진은 훈련일이 아니어도 된다 — 시즌 기간(0주차 시작~대회일)이면 올릴 수 있다(0주차·휴무일 포함).
  if (date < derived.week0.start || date > config.raceDate) {
    return { ok: false, error: "시즌 기간에만 사진을 올릴 수 있어요." };
  }
  const idx = Number(index === undefined || index === null || index === "" ? 0 : index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= PHOTO_MAX_PER_DATE) {
    return { ok: false, error: `사진은 날짜당 최대 ${PHOTO_MAX_PER_DATE}장입니다.` };
  }
  const cap = String(caption || "").trim();
  if (cap.length > PHOTO_MAX_CAPTION) return { ok: false, error: `설명은 최대 ${PHOTO_MAX_CAPTION}자입니다.` };
  return { ok: true, nickname: name, date, index: idx, caption: cap };
}

export function buildPhotoRecord(config, { nickname, date, index, caption, path, url }) {
  return {
    seasonId: config.id,
    nickname: normalizeNickname(nickname),
    date,
    index,
    caption: caption || null,
    path,
    url,
    createdAt: new Date().toISOString(),
  };
}

export function publicPhoto(record) {
  return {
    id: record.id || null,
    nickname: record.nickname,
    date: record.date,
    index: record.index,
    caption: record.caption || null,
    url: record.url,
    createdAt: record.createdAt || null,
  };
}
