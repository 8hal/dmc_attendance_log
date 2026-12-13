// Garmin OAuth and activity HTTP handler
const { getFirestore } = require("firebase-admin/firestore");
const { garminAuthUrl, garminConfigured, newPkce, newState, exchangeCode, fetchUserId, fetchActivities, deregisterUser, getOrRefreshToken, garminTokenDoc } = require("./garmin");
const { rememberMatches } = require("./dongbaek/pin");
const { normalizeNickname } = require("./dongbaek/checkin");
const { DONGBAEK_SEASON } = require("./dongbaek/season-config");

const CONFIG = { host: "https://dmc-attendance.web.app" };

function htmlPage(title, body) {
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:640px;margin:40px auto;padding:16px;text-align:center}h1{font-size:1.2rem}p{color:#555}a{color:#2563eb}</style></head><body>${body}</body></html>`;
}

async function handleGarminRequest(req, res) {
  const action = req.query.action || "";
  const db = getFirestore();

  // ─── Garmin OAuth 시작 ───
  if (action === "garmin-auth") {
    const nickname = req.query.nickname || req.body?.nickname || "";
    if (!nickname) {
      return res.status(400).json({ ok: false, error: "nickname required" });
    }
    // 키(GARMIN_CLIENT_ID/SECRET)가 없으면 깨진 Garmin 페이지로 보내지 않고 여기서 멈춘다.
    if (!garminConfigured()) {
      return res.json({ ok: false, error: "가민 연동이 아직 준비되지 않았어요. 운영진에게 알려 주세요." });
    }
    // OAuth2 PKCE — verifier 는 서버(Firestore)에 state 로 묶어 두고 콜백에서 쓴다.
    const { verifier, challenge } = newPkce();
    const state = newState();
    await db.collection("dongbaek_garmin_pkce").doc(state).set({
      nickname,
      verifier,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    const url = garminAuthUrl(CONFIG, { state, codeChallenge: challenge });
    return res.json({ ok: true, authUrl: url });
  }

  // ─── Garmin OAuth 콜백 (리다이렉트) ───
  if (action === "garmin-callback" || req.path === "/dongbaek/garmin/callback") {
    const code = req.query.code || "";
    const state = req.query.state || "";
    if (!code) return res.status(400).send(htmlPage("오류", "<h1>인증 코드가 없습니다</h1><p>Garmin 로그인을 다시 시도해 주세요.</p><a href='/dongbaek/my.html'>내 기록으로</a>"));

    let nickname = "";
    let verifier = "";
    try {
      const pkceRef = db.collection("dongbaek_garmin_pkce").doc(state);
      const pkceDoc = await pkceRef.get();
      if (pkceDoc.exists) {
        const d = pkceDoc.data();
        if (!d.expiresAt || Date.now() < d.expiresAt) {
          nickname = d.nickname || "";
          verifier = d.verifier || "";
        }
        await pkceRef.delete();
      }
    } catch (_) {
      // state 조회 실패 (만료·위조)
    }

    try {
      const tokenData = await exchangeCode(code, CONFIG, verifier);
      const garminId = await fetchUserId(tokenData.access_token);
      if (!garminId) {
        return res.status(400).send(htmlPage("오류", "<h1>Garmin 사용자 정보를 읽지 못했습니다</h1>"));
      }

      const docId = garminTokenDoc(garminId);
      const now = new Date();
      await db.collection("dongbaek_garmin_tokens").doc(docId).set({
        garminId,
        nickname,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || "",
        tokenType: tokenData.token_type || "Bearer",
        tokenExpiresAt: new Date(now.getTime() + (tokenData.expires_in || 3600) * 1000).toISOString(),
        connectedAt: now.toISOString(),
        updatedAt: now.toISOString(),
        nicknameLinked: nickname || null,
      }, { merge: true });

      return res.send(htmlPage("연동 완료",
        `<h1>✅ Garmin 연동 완료</h1>
        <p>${nickname || garminId} 님, Garmin 계정이 동백과 연결됐습니다.</p>
        <p>이제부터 새로운 활동이 자동으로 반영됩니다.</p>
        <a href="/dongbaek/my.html">내 기록으로 돌아가기</a>`
      ));
    } catch (err) {
      return res.status(500).send(htmlPage("오류",
        `<h1>연동 실패</h1><p>${err.message}</p><a href="/dongbaek/my.html">다시 시도</a>`
      ));
    }
  }

  // ─── Garmin 연결 상태 ───
  if (action === "garmin-status") {
    const nickname = req.query.nickname || "";
    if (!nickname) return res.status(400).json({ ok: false, error: "nickname required" });

    const tokens = await db.collection("dongbaek_garmin_tokens")
      .where("nicknameLinked", "==", nickname)
      .get();
    const connected = tokens.docs.map((doc) => ({
      garminId: doc.data().garminId,
      connectedAt: doc.data().connectedAt,
      active: Boolean(doc.data().accessToken),
    }));
    return res.json({ ok: true, connected: connected.length > 0, accounts: connected });
  }

  // ─── 연동 해제 (본인 기기 토큰이 있어야) ───
  if (action === "garmin-disconnect") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const nickname = normalizeNickname(req.body?.nickname || req.query.nickname || "");
    const token = req.body?.rememberToken || "";
    if (!nickname) return res.status(400).json({ ok: false, error: "nickname required" });
    const pinId = `${DONGBAEK_SEASON.id}_${encodeURIComponent(nickname)}`;
    const pinDoc = await db.collection("dongbaek_pins").doc(pinId).get();
    if (!pinDoc.exists || !rememberMatches(pinDoc.data(), token)) {
      return res.status(403).json({ ok: false, error: "본인 기기에서만 해제할 수 있어요." });
    }
    const tokens = await db.collection("dongbaek_garmin_tokens").where("nicknameLinked", "==", nickname).get();
    let removed = 0;
    for (const doc of tokens.docs) {
      const d = doc.data();
      if (d.accessToken) {
        try { await deregisterUser(d.accessToken); } catch (_) { /* 가민 쪽 실패는 무시하고 토큰은 지운다 */ }
      }
      await doc.ref.delete();
      removed += 1;
    }
    return res.json({ ok: true, removed });
  }

  // ─── Garmin Push (활동 요약 수신) ───
  // 가민 Endpoint Tool(https://apis.garmin.com/tools/endpoints)에 등록하는 URL.
  // 가민이 활동 요약을 JSON 으로 직접 POST 한다(헤더 garmin-client-id):
  //   { activities: [ { userId, userAccessToken, summaryId, activityType,
  //     startTimeInSeconds, startTimeOffsetInSeconds, durationInSeconds, distanceInMeters, ... } ] }
  if (action === "garmin-push" || req.path === "/dongbaek/garmin/push") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const expected = process.env.GARMIN_CLIENT_ID || "";
    const got = String(req.headers["garmin-client-id"] || "");
    if (expected && got && got !== expected) {
      // 우리 키가 아닌 요청 — 저장하지 않고 200 으로 닫는다(가민 재시도 폭주 방지).
      return res.json({ ok: true, ignored: "client-id mismatch" });
    }
    const activities = [
      ...((req.body && req.body.activities) || []),
      // 사용자가 Garmin Connect 에서 활동을 수정하면 이 키로 온다 — 같은 모델이라 같이 저장한다(거리 정정 반영).
      ...((req.body && req.body.manuallyUpdatedActivities) || []),
    ];
    let stored = 0;
    for (const a of activities) {
      if (!a || typeof a !== "object" || !a.summaryId) continue;
      const uat = a.userAccessToken || "";
      let garminId = a.userId || "";
      let nickname = "";
      if (uat) {
        const q = await db.collection("dongbaek_garmin_tokens").where("accessToken", "==", uat).limit(1).get();
        if (!q.empty) { nickname = q.docs[0].data().nicknameLinked || ""; garminId = q.docs[0].data().garminId || garminId; }
      }
      if (!nickname && garminId) {
        const doc = await db.collection("dongbaek_garmin_tokens").doc(garminTokenDoc(garminId)).get();
        if (doc.exists) nickname = doc.data().nicknameLinked || "";
      }
      if (!nickname || !garminId) continue;
      const start = Number(a.startTimeInSeconds) || 0;
      const off = Number(a.startTimeOffsetInSeconds) || 0;
      await db.collection("dongbaek_garmin_activities").doc(`${DONGBAEK_SEASON.id}_${garminId}_${a.summaryId}`).set({
        seasonId: DONGBAEK_SEASON.id,
        nickname,
        garminId,
        summaryId: String(a.summaryId),
        activityType: a.activityType || "",
        startTimeInSeconds: start,
        startTimeOffsetInSeconds: off,
        startTimeLocal: start ? new Date((start + off) * 1000).toISOString() : "",
        distanceInMeters: Number(a.distanceInMeters) || 0,
        durationInSeconds: Number(a.durationInSeconds) || 0,
        syncedAt: new Date().toISOString(),
      }, { merge: true });
      stored += 1;
    }
    // 해제 알림 — 사용자가 동의를 끊은 계정의 토큰을 지운다.
    const deregistrations = (req.body && req.body.deregistrations) || [];
    let removed = 0;
    for (const d of deregistrations) {
      const gid = d && (d.userId || d.garminId);
      if (!gid) continue;
      try {
        await db.collection("dongbaek_garmin_tokens").doc(garminTokenDoc(gid)).delete();
        removed += 1;
      } catch (_) { /* 이미 없으면 무시 */ }
    }
    return res.json({ ok: true, stored, removed });
  }

  // ─── 활동 데이터 조회 (가민 Push 로 쌓인 요약을 돌려준다 — 가민 pull 은 쓰지 않는다) ───
  if (action === "garmin-activities") {
    const nickname = req.query.nickname || "";
    if (!nickname) return res.status(400).json({ ok: false, error: "nickname required" });

    const snap = await db.collection("dongbaek_garmin_activities").where("nickname", "==", nickname).get();
    const byGid = new Map();
    for (const doc of snap.docs) {
      const a = doc.data();
      const list = byGid.get(a.garminId) || [];
      list.push({
        summaryId: a.summaryId,
        activityType: a.activityType,
        startTimeInSeconds: a.startTimeInSeconds,
        startTimeLocal: a.startTimeLocal,
        distanceInMeters: a.distanceInMeters,
        durationInSeconds: a.durationInSeconds,
      });
      byGid.set(a.garminId, list);
    }
    const accounts = [...byGid.entries()].map(([garminId, activities]) => ({ garminId, activities }));
    return res.json({ ok: true, accounts, activities: accounts });
  }

  return res.status(400).json({ ok: false, error: "unknown action" });
}

module.exports = { handleGarminRequest };