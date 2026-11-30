const { getFirestore } = require("firebase-admin/firestore");

async function loadDongbaek() {
  const configMod = await import("./dongbaek/season-config.js");
  const seasonMod = await import("./dongbaek/season.js");
  const checkinMod = await import("./dongbaek/checkin.js");
  const pinMod = await import("./dongbaek/pin.js");
  const participantMod = await import("./dongbaek/participant.js");
  const exceptionMod = await import("./dongbaek/exception.js");
  const slotMod = await import("./dongbaek/slot.js");
  const recordMod = await import("./dongbaek/record.js");
  const snapshotMod = await import("./dongbaek/snapshot.js");
  const fineMod = await import("./dongbaek/fine.js");
  return {
    config: configMod.DONGBAEK_SEASON,
    kstDateKey: seasonMod.kstDateKey,
    ...checkinMod,
    ...pinMod,
    ...participantMod,
    ...exceptionMod,
    ...slotMod,
    ...recordMod,
    ...snapshotMod,
    ...fineMod,
  };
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

function adminAuth(adminPw) {
  if (!adminPw) return { ok: false, status: 401, error: "운영진 비밀번호가 필요합니다." };
  const ownerPw = process.env.DMC_OWNER_PW;
  const expected = process.env.DMC_ADMIN_PW || "dmc2008";
  if (ownerPw && adminPw === ownerPw) return { ok: true, role: "owner" };
  if (adminPw === expected) return { ok: true, role: "operator" };
  return { ok: false, status: 401, error: "운영진 비밀번호가 맞지 않습니다." };
}

function pinDocId(seasonId, nickname) {
  return `${seasonId}_${encodeURIComponent(nickname)}`;
}

function publicSummary(summary, pin, now) {
  return {
    ok: true,
    ...summary,
    needsSetup: !pin,
    locked: Boolean(pin && pin.lockedUntil && now < pin.lockedUntil),
  };
}

async function handleDongbaekRequest(req, res) {
  const {
    config,
    kstDateKey,
    normalizeNickname,
    summarizeCheckIn,
    buildAttendanceRecord,
    checkInDateError,
    confirmPinError,
    createPinSecret,
    verifyPin,
    newRememberToken,
    hashRememberToken,
    rememberMatches,
  } = await loadDongbaek();
  const action = String(req.query.action || "");
  const body = readBody(req);
  const nickname = normalizeNickname(body.nickname || req.query.nickname);
  const requested = String(body.date || req.query.date || "");
  const serverToday = kstDateKey();
  const now = Date.now();
  if (!nickname) return res.status(400).json({ ok: false, error: "닉네임을 입력해 주세요." });

  const db = getFirestore();
  const pins = db.collection("dongbaek_pins");
  const pinRef = pins.doc(pinDocId(config.id, nickname));
  const pinSnap = await pinRef.get();
  const pin = pinSnap.exists ? pinSnap.data() : null;

  // ─── 참가 관리 ───
  const participants = db.collection("dongbaek_participants");

  if (action === "list-participants") {
    const snapshot = await participants.get();
    const list = snapshot.docs
      .map((doc) => doc.data())
      .filter((row) => row.seasonId === config.id)
      .map(publicParticipant)
      .sort((a, b) => a.nickname.localeCompare(b.nickname));
    return res.json({ ok: true, participants: list });
  }

  if (action === "add-participant") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    try {
      const record = buildParticipantRecord(config, {
        nickname: body.nickname,
        joinDate: body.joinDate || serverToday,
        team: body.team || null,
        leaveDate: body.leaveDate || null,
      });
      const docId = participantDocId(config.id, record.nickname);
      await participants.doc(docId).set(record, { merge: true });
      return res.json({ ok: true, participant: publicParticipant(record) });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }

  if (action === "remove-participant") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const docId = participantDocId(config.id, nickname);
    const existing = await participants.doc(docId).get();
    if (!existing.exists) return res.status(404).json({ ok: false, error: `${nickname} 님은 참가 목록에 없습니다.` });
    if (body.leaveDate) {
      // 이탈일만 설정 (기록 보존)
      await participants.doc(docId).update({ leaveDate: body.leaveDate, updatedAt: new Date().toISOString() });
      return res.json({ ok: true, note: `${nickname} 님의 이탈일을 ${body.leaveDate}(으)로 설정했습니다.` });
    }
    // 문서 삭제
    await participants.doc(docId).delete();
    return res.json({ ok: true, note: `${nickname} 님을 참가 목록에서 제외했습니다.` });
  }

  if (action === "my-status") {
    const docId = participantDocId(config.id, nickname);
    const snap = await participants.doc(docId).get();
    if (!snap.exists) {
      return res.json({ ok: true, registered: false });
    }
    const data = snap.data();
    return res.json({ ok: true, registered: true, participant: publicParticipant(data) });
  }

  // ─── 예외 관리 ───
  const exceptions = db.collection("dongbaek_exceptions");

  if (action === "submit-exception") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const validation = validateExceptionRequest(config, {
      nickname: body.nickname,
      kind: body.kind,
      dates: body.dates,
      reason: body.reason,
      todayKey: serverToday,
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });
    const { nickname: vNick, kind: vKind, dates: vDates, reason: vReason } = validation;
    const record = buildExceptionRecord(config, { nickname: vNick, kind: vKind, dates: vDates, reason: vReason });
    // 각 날짜별 문서 저장 (중복 방지용 merge)
    const batch = db.batch();
    for (const date of vDates) {
      const docId = exceptionDocId(config.id, vNick, date);
      batch.set(exceptions.doc(docId), record, { merge: true });
    }
    await batch.commit();
    return res.json({ ok: true, exception: publicException(record), dateCount: vDates.length });
  }

  if (action === "list-exceptions") {
    const nickname = normalizeNickname(body.nickname || req.query.nickname || "");
    let query = exceptions.where("seasonId", "==", config.id);
    if (nickname) query = query.where("nickname", "==", nickname);
    const snapshot = await query.get();
    const list = snapshot.docs.map((doc) => {
      const data = doc.data();
      data.id = doc.id;
      return body.adminPw ? adminException(data) : publicException(data);
    });
    return res.json({ ok: true, exceptions: list });
  }

  // ─── 훈련표 (슬롯) ───
  const slots = db.collection("dongbaek_slots");

  if (action === "list-slots") {
    const dates = (req.query.dates || "").split(",").filter(Boolean);
    let query = slots.where("seasonId", "==", config.id);
    if (dates.length > 0) query = query.where("date", "in", dates.slice(0, 30));
    const snapshot = await query.get();
    const list = {};
    for (const doc of snapshot.docs) {
      list[doc.data().date] = publicSlot(doc.data());
    }
    return res.json({ ok: true, slots: list });
  }

  if (action === "update-slot") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return res.status(400).json({ ok: false, error: "date (YYYY-MM-DD) required" });
    }
    const record = buildSlotRecord(config.id, {
      date: body.date,
      isRestDay: body.isRestDay || false,
      title: body.title || "",
      content: body.content || "",
    });
    const docId = slotDocId(config.id, body.date);
    await slots.doc(docId).set(record, { merge: true });
    return res.json({ ok: true, slot: publicSlot(record) });
  }

  if (action === "bulk-slots") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const entries = body.slots || [];
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ ok: false, error: "slots array required" });
    }
    const batch = db.batch();
    const results = [];
    for (const entry of entries) {
      if (!entry.date || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
      const record = buildSlotRecord(config.id, {
        date: entry.date,
        isRestDay: entry.isRestDay || false,
        title: entry.title || "",
        content: entry.content || "",
      });
      const docId = slotDocId(config.id, entry.date);
      batch.set(slots.doc(docId), record, { merge: true });
      results.push(publicSlot(record));
    }
    await batch.commit();
    return res.json({ ok: true, count: results.length, slots: results });
  }

  // ─── 대회 기록 (#6) ───
  const records = db.collection("dongbaek_records");

  if (action === "save-record") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const validation = validateRecord({
      nickname: body.nickname,
      status: body.status,
      netTime: body.netTime,
      goalTime: body.goalTime,
      adminPw: body.adminPw,
      todayKey: serverToday,
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });
    const { nickname: vNick, status: vStatus, netTime: vNet, goalTime: vGoal } = validation;
    const rec = buildRecord(config, { nickname: vNick, status: vStatus, netTime: vNet, goalTime: vGoal, adminPw: body.adminPw });
    const docId = recordDocId(config.id, vNick);
    await records.doc(docId).set(rec, { merge: true });
    return res.json({ ok: true, record: publicRecord({ ...rec, netTimeDisplay: formatTime(vNet) }) });
  }

  if (action === "list-records") {
    const nickname = normalizeNickname(body.nickname || req.query.nickname || "");
    let query = records.where("seasonId", "==", config.id);
    if (nickname) query = query.where("nickname", "==", nickname);
    const snapshot = await query.get();
    const list = snapshot.docs.map((doc) => publicRecord(doc.data()));
    return res.json({ ok: true, records: list });
  }

  if (action === "records-status") {
    // 전체 기록 현황 (운영진용)
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const snapshot = await records.get();
    const all = snapshot.docs.filter((doc) => doc.data().seasonId === config.id).map((doc) => doc.data());
    const statusCounts = {};
    for (const r of all) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    }
    return res.json({ ok: true, total: all.length, byStatus: statusCounts, records: all.map(publicRecord) });
  }

  // ─── 마감 스냅샷 (#7) ───
  if (action === "snapshot") {
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const partSnap = await participants.get();
    const attSnap = await db.collection("dongbaek_attendance").get();
    const excSnap = await db.collection("dongbaek_exceptions").get();
    const recSnap = await db.collection("dongbaek_records").get();
    const allParts = partSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allAtts = attSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allExcs = excSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allRecs = recSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const snap = computeSnapshot(config, allParts, allAtts, allExcs, allRecs);
    const docId = snapshotDocId(config.id);
    await db.collection("dongbaek_snapshots").doc(docId).set(snap, { merge: true });
    if (body.format === "csv") {
      const csv = snapshotToCsv(snap);
      return res.json({ ok: true, csv: csv.map((r) => r.join(",")).join("\n") });
    }
    return res.json({ ok: true, snapshot: publicSnapshot(snap) });
  }

  if (action === "get-snapshot") {
    const snapDoc = await db.collection("dongbaek_snapshots").doc(snapshotDocId(config.id)).get();
    if (!snapDoc.exists) return res.json({ ok: false, error: "스냅샷이 없습니다." });
    return res.json({ ok: true, snapshot: publicSnapshot(snapDoc.data()) });
  }

  // ─── 벌금 관리 ───
  const fines = db.collection("dongbaek_fines");

  if (action === "calculate-fines") {
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    // 참가자, 출석, 예외 데이터 수집
    const partSnap = await participants.get();
    const attSnap = await db.collection("dongbaek_attendance").get();
    const excSnap = await db.collection("dongbaek_exceptions").get();
    const allParts = partSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allAtts = attSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allExcs = excSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const result = calculateFines(config, allAtts, allExcs, allParts);
    return res.json({ ok: true, ...result });
  }

  if (action === "list-fines") {
    const nickname = normalizeNickname(body.nickname || req.query.nickname || "");
    let query = fines.where("seasonId", "==", config.id);
    if (nickname) query = query.where("nickname", "==", nickname);
    const snapshot = await query.get();
    const list = snapshot.docs.map((doc) => publicFine(doc.data()));
    return res.json({ ok: true, fines: list });
  }

  if (action === "set-fine") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    try {
      const record = buildFineRecord(config, {
        nickname: body.nickname,
        shortfallWeeks: body.shortfallWeeks || 0,
        amount: body.amount,
        note: body.note || "",
        adminPw: body.adminPw,
      });
      const docId = fineDocId(config.id, record.nickname);
      await fines.doc(docId).set(record, { merge: true });
      return res.json({ ok: true, fine: publicFine(record) });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }

  if (action === "pay-fine") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const docId = fineDocId(config.id, normalizeNickname(body.nickname));
    const existing = await fines.doc(docId).get();
    if (!existing.exists) return res.status(404).json({ ok: false, error: "벌금 기록이 없습니다." });
    const updated = markPaid(existing.data(), body.paidAt || undefined);
    await fines.doc(docId).set(updated);
    return res.json({ ok: true, fine: publicFine(updated) });
  }

  // ─── PIN 관리 ───

  if (action === "reset-pin") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = adminAuth(body.adminPw);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    await pinRef.delete();
    return res.json({ ok: true });
  }

  if (action === "set-pin") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (pin) return res.status(409).json({ ok: false, error: "이미 PIN이 있습니다." });
    const confirmError = confirmPinError(body.pin, body.pinConfirm);
    if (confirmError) return res.status(400).json({ ok: false, error: confirmError });
    const secret = createPinSecret(body.pin);
    if (!secret.ok) return res.status(400).json({ ok: false, error: secret.error });
    let rememberToken = "";
    if (body.remember === true) {
      rememberToken = newRememberToken();
      secret.rememberHash = hashRememberToken(rememberToken);
    }
    const { ok, error, ...stored } = secret;
    await pinRef.set(stored);
    return res.json({ ok: true, needsSetup: false, rememberToken });
  }

  const date = action === "check-in" ? serverToday : requested;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ ok: false, error: "nickname and date are required" });
  }
  const attendance = await db.collection("dongbaek_attendance")
    .where("nickname", "==", nickname)
    .get();
  const attRecords = attendance.docs.map((doc) => doc.data()).filter((row) => row.seasonId === config.id);

  if (action === "summary") {
    return res.json(publicSummary(summarizeCheckIn(config, date, attRecords), pin, now));
  }

  if (action === "check-in") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const dateError = checkInDateError(requested || serverToday, serverToday);
    if (dateError) return res.status(400).json({ ok: false, error: dateError });
    if (!pin) {
      return res.status(400).json({ ok: false, error: "처음 출석입니다. PIN을 두 번 입력해 주세요.", needsSetup: true });
    }
    let nextPin = pin;
    let issuedToken = "";
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) {
        return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다. PIN을 다시 입력해 주세요." });
      }
    } else {
      const verdict = verifyPin(pin, body.pin, now);
      nextPin = verdict.record;
      if (!verdict.ok) {
        await pinRef.set(nextPin);
        return res.status(401).json({ ok: false, error: verdict.error, locked: Boolean(nextPin.lockedUntil && now < nextPin.lockedUntil) });
      }
      if (body.remember === true && !nextPin.rememberHash) {
        issuedToken = newRememberToken();
        nextPin = { ...nextPin, rememberHash: hashRememberToken(issuedToken) };
      }
      await pinRef.set(nextPin);
    }
    let record;
    try {
      record = buildAttendanceRecord(config, nickname, serverToday);
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    const id = `${config.id}_${encodeURIComponent(nickname)}_${serverToday}`;
    await db.collection("dongbaek_attendance").doc(id).set(record, { merge: true });
    const next = attRecords.filter((row) => row.date !== serverToday).concat([record]);
    const payload = publicSummary(summarizeCheckIn(config, serverToday, next), nextPin, now);
    if (issuedToken) payload.rememberToken = issuedToken;
    return res.json(payload);
  }

  return res.status(400).json({ ok: false, error: "unknown action" });
}

module.exports = { handleDongbaekRequest };
