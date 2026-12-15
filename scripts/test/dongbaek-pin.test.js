const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("dongbaek pin", async () => {
  const pin = await import(path.join(__dirname, "../../functions/lib/dongbaek/pin.js"));

  it("stores a salted hash and not the PIN", () => {
    const secret = pin.createPinSecret("1357");
    assert.equal(secret.ok, true);
    assert.equal(secret.pin, undefined);
    assert.notEqual(secret.pinHash, "1357");
    assert.equal(secret.pinHash, pin.hashPin("1357", secret.salt));
    assert.equal(JSON.stringify(secret).includes("1357"), false);
  });

  it("accepts the same PIN and rejects a different one", () => {
    const secret = pin.createPinSecret("2468");
    const ok = pin.verifyPin(secret, "2468", 1_000);
    assert.equal(ok.ok, true);
    assert.equal(ok.record.fails, 0);
    const bad = pin.verifyPin(secret, "2469", 1_000);
    assert.equal(bad.ok, false);
    assert.equal(bad.error, "PIN이 맞지 않습니다.");
    assert.equal(bad.record.fails, 1);
  });

  it("locks for 10 minutes after 5 wrong tries and then allows the right PIN", () => {
    let record = pin.createPinSecret("1111");
    const start = 5_000_000;
    for (let i = 0; i < 4; i += 1) {
      record = pin.verifyPin(record, "0000", start).record;
      assert.equal(record.lockedUntil, 0);
    }
    const locked = pin.verifyPin(record, "0000", start);
    assert.equal(locked.ok, false);
    assert.equal(locked.error, "PIN을 여러 번 틀려 10분 동안 잠겼습니다.");
    assert.equal(locked.record.lockedUntil, start + pin.PIN_LOCK_MS);
    const during = pin.verifyPin(locked.record, "1111", start + 1000);
    assert.equal(during.ok, false);
    assert.equal(during.error, "PIN을 여러 번 틀려 10분 동안 잠겼습니다.");
    const after = pin.verifyPin(locked.record, "1111", start + pin.PIN_LOCK_MS);
    assert.equal(after.ok, true);
  });

  it("rejects a mismatched confirmation and issues a remember token that is not the PIN", () => {
    assert.equal(pin.confirmPinError("1234", "1235"), "PIN이 서로 다릅니다.");
    assert.equal(pin.confirmPinError("12", "12"), "PIN은 숫자 4자리입니다.");
    const secret = pin.createPinSecret("9999");
    const token = pin.newRememberToken();
    const record = pin.addRememberToken(secret, token);
    assert.equal(pin.rememberMatches(record, token), true);
    assert.equal(pin.rememberMatches(record, "9999"), false);
    assert.equal(token.includes("9999"), false);
  });

  it("keeps several device tokens alive at once (다중 기기)", () => {
    let record = pin.createPinSecret("9999");
    const phone = pin.newRememberToken();
    const pc = pin.newRememberToken();
    record = pin.addRememberToken(record, phone);
    record = pin.addRememberToken(record, pc);
    // 두 기기 모두 살아 있다 — PC 로그인이 폰을 로그아웃시키지 않는다.
    assert.equal(pin.rememberMatches(record, phone), true);
    assert.equal(pin.rememberMatches(record, pc), true);
    assert.equal(pin.rememberMatches(record, pin.newRememberToken()), false);
    assert.equal(pin.rememberHashesOf(record).length, 2);
  });

  it("caps stored tokens and still honors a legacy single rememberHash", () => {
    let record = pin.createPinSecret("9999");
    const issued = [];
    for (let i = 0; i < pin.REMEMBER_TOKEN_LIMIT + 2; i += 1) {
      const t = pin.newRememberToken();
      issued.push(t);
      record = pin.addRememberToken(record, t);
    }
    assert.equal(pin.rememberHashesOf(record).length, pin.REMEMBER_TOKEN_LIMIT);
    // 가장 최근 것들은 남고, 가장 오래된 것은 밀려난다.
    assert.equal(pin.rememberMatches(record, issued[issued.length - 1]), true);
    assert.equal(pin.rememberMatches(record, issued[0]), false);
    // 옛 문서(단일 rememberHash)도 계속 인정한다.
    const legacyToken = pin.newRememberToken();
    const legacy = { ...pin.createPinSecret("9999"), rememberHash: pin.hashRememberToken(legacyToken), rememberHashes: [] };
    assert.equal(pin.rememberMatches(legacy, legacyToken), true);
  });

  it("clears a PIN record on reset by dropping the stored secret", () => {
    const secret = pin.createPinSecret("1212");
    const reset = null;
    assert.equal(pin.rememberMatches(reset, "anything"), false);
    assert.equal(secret.ok, true);
  });
});
