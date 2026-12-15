import { scryptSync, randomBytes, timingSafeEqual, createHash } from "node:crypto";

export const PIN_LOCK_MS = 10 * 60 * 1000;
export const PIN_MAX_FAILS = 5;

export function pinFormatError(pin) {
  return /^\d{4}$/.test(String(pin || "")) ? "" : "PIN은 숫자 4자리입니다.";
}

export function confirmPinError(pin, again) {
  const format = pinFormatError(pin);
  if (format) return format;
  if (pin !== again) return "PIN이 서로 다릅니다.";
  return "";
}

export function hashPin(pin, salt) {
  return scryptSync(String(pin), String(salt), 32).toString("hex");
}

export function hashesMatch(storedHex, candidateHex) {
  const left = Buffer.from(String(storedHex || ""), "hex");
  const right = Buffer.from(String(candidateHex || ""), "hex");
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function createPinSecret(pin) {
  const format = pinFormatError(pin);
  if (format) return { ok: false, error: format };
  const salt = randomBytes(16).toString("hex");
  return {
    ok: true,
    salt,
    pinHash: hashPin(pin, salt),
    fails: 0,
    lockedUntil: 0,
    // 기기 토큰은 여러 개를 둔다(아래) — 예전 단일 rememberHash 필드는 옛 문서 호환용으로만 읽는다.
    rememberHashes: [],
  };
}

export function verifyPin(record, pin, now) {
  if (record.lockedUntil && now < record.lockedUntil) {
    return { ok: false, error: "PIN을 여러 번 틀려 10분 동안 잠겼습니다.", record };
  }
  const format = pinFormatError(pin);
  if (format) return { ok: false, error: format, record };
  if (!hashesMatch(record.pinHash, hashPin(pin, record.salt))) {
    const fails = (record.fails || 0) + 1;
    const lockedUntil = fails >= PIN_MAX_FAILS ? now + PIN_LOCK_MS : 0;
    const next = { ...record, fails, lockedUntil };
    return {
      ok: false,
      error: lockedUntil ? "PIN을 여러 번 틀려 10분 동안 잠겼습니다." : "PIN이 맞지 않습니다.",
      record: next,
    };
  }
  return { ok: true, error: "", record: { ...record, fails: 0, lockedUntil: 0 } };
}

export function newRememberToken() {
  return randomBytes(32).toString("hex");
}

export function hashRememberToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

// 기기 토큰은 닉네임당 여러 개를 허용한다 — 폰·PC에서 각각 로그인해도 이전 기기가 로그아웃되지 않는다.
// (예전엔 rememberHash 하나만 둬, 다른 기기에서 PIN 로그인하면 이전 기기 토큰이 무효가 됐다.
//  그 결과 사진 업로드 같은 쓰기 동작만 401로 풀리는 문제가 있었다.)
export const REMEMBER_TOKEN_LIMIT = 5;

// 저장된 토큰 해시 목록 — 새 필드 rememberHashes(배열)와 옛 단일 필드 rememberHash 둘 다 인정한다.
export function rememberHashesOf(record) {
  const list = Array.isArray(record && record.rememberHashes) ? record.rememberHashes.slice() : [];
  if (record && record.rememberHash) list.push(record.rememberHash); // 옛 문서 호환
  return list.filter(Boolean);
}

// 새 기기 토큰 해시를 목록 앞에 추가하고 오래된 것은 버린다(최대 REMEMBER_TOKEN_LIMIT개). 옛 단일 필드는 비운다.
export function addRememberToken(record, token) {
  const hash = hashRememberToken(token);
  const list = [hash, ...rememberHashesOf(record).filter((h) => h !== hash)].slice(0, REMEMBER_TOKEN_LIMIT);
  return { ...record, rememberHashes: list, rememberHash: "" };
}

export function rememberMatches(record, token) {
  if (!record || !token) return false;
  return rememberHashesOf(record).some((h) => hashesMatch(h, hashRememberToken(token)));
}
