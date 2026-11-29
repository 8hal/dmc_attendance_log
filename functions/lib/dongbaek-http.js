const { getFirestore } = require("firebase-admin/firestore");

async function loadDongbaek() {
  const configMod = await import("../../dongbaek/season-config.js");
  const checkinMod = await import("../../dongbaek/checkin.js");
  return { config: configMod.DONGBAEK_SEASON, ...checkinMod };
}

function readBody(req) {
  let body = req.body || {};
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      body = {};
    }
  }
  return body;
}

async function handleDongbaekRequest(req, res) {
  const { config, normalizeNickname, summarizeCheckIn, buildAttendanceRecord } = await loadDongbaek();
  const action = String(req.query.action || "");
  const body = readBody(req);
  const nickname = normalizeNickname(body.nickname || req.query.nickname);
  const date = String(body.date || req.query.date || "");
  if (!nickname || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ ok: false, error: "nickname and date are required" });
  }
  const db = getFirestore();
  const snap = await db.collection("dongbaek_attendance")
    .where("nickname", "==", nickname)
    .get();
  const records = snap.docs.map((doc) => doc.data()).filter((row) => row.seasonId === config.id);
  if (action === "summary") {
    return res.json({ ok: true, ...summarizeCheckIn(config, date, records) });
  }
  if (action === "check-in") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    let record;
    try {
      record = buildAttendanceRecord(config, nickname, date);
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    const id = `${config.id}_${encodeURIComponent(nickname)}_${date}`;
    await db.collection("dongbaek_attendance").doc(id).set(record, { merge: true });
    const next = records.filter((row) => row.date !== date).concat([record]);
    return res.json({ ok: true, ...summarizeCheckIn(config, date, next) });
  }
  return res.status(400).json({ ok: false, error: "unknown action" });
}

module.exports = { handleDongbaekRequest };
