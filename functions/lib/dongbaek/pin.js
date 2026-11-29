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
    rememberHash: "",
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

export function rememberMatches(record, token) {
  if (!record || !record.rememberHash || !token) return false;
  return hashesMatch(record.rememberHash, hashRememberToken(token));
}
