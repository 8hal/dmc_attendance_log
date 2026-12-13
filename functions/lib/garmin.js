// Garmin Connect Developer Program — OAuth2.0 (PKCE). Starter = Activity API.
// docs/dongbaek/06-watch-integration.md 참고.
// 규격(공식 OAuth2 PKCE PDF): authorize GET https://connect.garmin.com/oauth2Confirm
// (response_type·client_id·code_challenge·code_challenge_method=S256 필수),
// token POST https://connectapi.garmin.com/di-oauth2-service/oauth/token,
// user id GET https://apis.garmin.com/wellness-api/rest/user/id.
// 키는 Functions secret GARMIN_CLIENT_ID·GARMIN_CLIENT_SECRET 로만 읽는다 — 저장소에 적지 않는다.
import crypto from "node:crypto";

const GARMIN_AUTH = "https://connect.garmin.com/oauth2Confirm";
const GARMIN_TOKEN = "https://connectapi.garmin.com/di-oauth2-service/oauth/token";
const GARMIN_USER_ID = "https://apis.garmin.com/wellness-api/rest/user/id";
const GARMIN_ACTIVITIES = "https://apis.garmin.com/wellness-api/rest/activities";
const GARMIN_DEREGISTER = "https://apis.garmin.com/wellness-api/rest/user/registration";
const CALLBACK_PATH = "/dongbaek/garmin/callback";

function garminParams(entries) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(entries || {})) {
    if (v !== undefined && v !== null) p.append(k, String(v));
  }
  return p;
}

export function garminConfigured() {
  return Boolean(process.env.GARMIN_CLIENT_ID && process.env.GARMIN_CLIENT_SECRET);
}

function callbackUri(config) {
  return `${(config && config.host) || "https://dmc-attendance.web.app"}${CALLBACK_PATH}`;
}

// PKCE — verifier 43~128자, challenge = BASE64URL(SHA256(verifier)).
export function newPkce() {
  const verifier = crypto.randomBytes(48).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function newState() {
  return crypto.randomBytes(24).toString("base64url");
}

export function garminAuthUrl(config, { state, codeChallenge } = {}) {
  const p = new URLSearchParams();
  p.set("response_type", "code");
  p.set("client_id", process.env.GARMIN_CLIENT_ID || "");
  p.set("code_challenge", codeChallenge || "");
  p.set("code_challenge_method", "S256");
  p.set("redirect_uri", callbackUri(config));
  if (state) p.set("state", state);
  return `${GARMIN_AUTH}?${p.toString()}`;
}

export async function exchangeCode(code, config, codeVerifier) {
  const body = garminParams({
    grant_type: "authorization_code",
    client_id: process.env.GARMIN_CLIENT_ID,
    client_secret: process.env.GARMIN_CLIENT_SECRET,
    code,
    code_verifier: codeVerifier,
    redirect_uri: callbackUri(config),
  });
  const res = await fetch(GARMIN_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Garmin token exchange failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return await res.json();
}

// 토큰 교환 직후 API 사용자 ID를 읽는다(연결 매칭의 기준 키). PKCE 흐름에는 id_token이 없다.
export async function fetchUserId(accessToken) {
  const res = await fetch(GARMIN_USER_ID, {
    headers: { Authorization: "Bearer " + accessToken },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Garmin user id failed: ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.userId || data.userID || "";
}

export async function refreshAccessToken(refreshToken) {
  const body = garminParams({
    client_id: process.env.GARMIN_CLIENT_ID,
    client_secret: process.env.GARMIN_CLIENT_SECRET,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch(GARMIN_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Garmin token refresh failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return await res.json();
}

// 연동 해제 — 가민 쪽 동의(등록)를 끊는다. 성공 여부만 돌려준다(실패해도 토큰은 지운다).
export async function deregisterUser(accessToken) {
  const res = await fetch(GARMIN_DEREGISTER, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + accessToken },
  });
  return res.ok;
}

export async function fetchActivities(accessToken, startDate, endDate) {
  const params = new URLSearchParams({
    startDate: startDate || new Date().toISOString().slice(0, 10),
    endDate: endDate || new Date().toISOString().slice(0, 10),
  });
  const res = await fetch(`${GARMIN_ACTIVITIES}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Garmin activities fetch failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return await res.json();
}

export async function getOrRefreshToken(db, garminId) {
  const doc = await db.collection("dongbaek_garmin_tokens").doc(garminId).get();
  if (!doc.exists) return null;
  const data = doc.data();
  const expiresAt = data.tokenExpiresAt ? new Date(data.tokenExpiresAt) : new Date(0);
  if (new Date() >= expiresAt && data.refreshToken) {
    try {
      const fresh = await refreshAccessToken(data.refreshToken);
      const now = new Date();
      const updates = {
        accessToken: fresh.access_token,
        refreshToken: fresh.refresh_token || data.refreshToken,
        tokenExpiresAt: new Date(now.getTime() + (fresh.expires_in || 3600) * 1000).toISOString(),
        updatedAt: now.toISOString(),
      };
      await db.collection("dongbaek_garmin_tokens").doc(garminId).update(updates);
      return { ...data, ...updates };
    } catch (_) {
      return null;
    }
  }
  return data;
}

export function garminTokenDoc(garminId) {
  return `garmin_${garminId}`;
}