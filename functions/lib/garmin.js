// Garmin Connect Starter API 연동
// docs/dongbaek/06-watch-integration.md 참고

const GARMIN_AUTH = "https://connect.garmin.com/oauth/authorize";
const GARMIN_TOKEN = "https://connect.garmin.com/oauth/token";
const GARMIN_ACTIVITIES = "https://apis.garmin.com/wellness-api/rest/activities";
const CALLBACK_PATH = "/dongbaek/garmin/callback";

function garminParams(entries) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(entries || {})) {
    if (v !== undefined && v !== null) p.append(k, String(v));
  }
  return p;
}

export function garminAuthUrl(config) {
  const base = config.host || "https://dmc-attendance.web.app";
  const redirect = `${base}${CALLBACK_PATH}`;
  const params = garminParams({
    client_id: process.env.GARMIN_CLIENT_ID,
    redirect_uri: redirect,
    response_type: "code",
    scope: "activity:read",
  });
  return `${GARMIN_AUTH}?${params}`;
}

export async function exchangeCode(code, config) {
  const base = config.host || "https://dmc-attendance.web.app";
  const redirect = `${base}${CALLBACK_PATH}`;
  const body = garminParams({
    client_id: process.env.GARMIN_CLIENT_ID,
    client_secret: process.env.GARMIN_CLIENT_SECRET,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirect,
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

export function decodeJwtPayload(idToken) {
  try {
    const parts = idToken.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf-8"));
    return {
      sub: payload.sub,
      name: payload.name || "",
      email: payload.email || "",
    };
  } catch (_) {
    return null;
  }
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