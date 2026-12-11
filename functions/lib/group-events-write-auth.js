"use strict";

/**
 * group-events POST source / scrape 쓰기 권한.
 * 오너(DMC_OWNER_PW)와 총무(DMC_ADMIN_PW) 모두 허용. 환경변수가 없으면 거부(폴백 없음).
 * @param {unknown} pw
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {boolean}
 */
function canWriteGroupEvents(pw, env) {
  const e = env || process.env;
  const secret = pw == null ? "" : String(pw);
  if (!secret) return false;
  const ownerPw = e.DMC_OWNER_PW;
  const adminPw = e.DMC_ADMIN_PW;
  if (ownerPw && secret === ownerPw) return true;
  if (adminPw && secret === adminPw) return true;
  return false;
}

module.exports = { canWriteGroupEvents };
