const { getFirestore } = require("firebase-admin/firestore");
const { resolveStorageBucket, savePhotoToStorage } = require("./dongbaek-photo-storage");
const { teamForNewProfile } = require("./member-team");

// 가민 연동 여부 — dongbaek_garmin_tokens 에 그 닉네임이 연결돼 있으면 true.
// SSOT: 미연동=수동 거리만 / 연동=가민만 (배타적).
async function garminLinked(db, nickname) {
  if (!nickname) return false;
  const snap = await db.collection("dongbaek_garmin_tokens").where("nicknameLinked", "==", nickname).limit(1).get();
  return !snap.empty;
}

// 러닝 앱 스크린샷에서 거리·시간을 읽는다(OCR) — Google Gemini REST. 키가 없으면 호출하지 않는다.
// 모델은 GEMINI_MODEL 로 바꾼다(일달천금과 같은 키 재사용).
async function geminiExtractDistance(apiKey, buffer, mime) {
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt =
    "이 러닝 앱 스크린샷에서 총 거리(km)와 총 시간(초)만 읽어 JSON으로 답해. " +
    '형식: {"distanceKm": number|null, "durationSec": number|null}. 못 읽으면 null.';
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: buffer.toString("base64") } }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const json = await res.json();
  const parts = (((json.candidates || [])[0] || {}).content || {}).parts || [];
  const text = parts.map((p) => p.text || "").join("").replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(text || "{}");
  const km = Number(parsed.distanceKm);
  const dur = Number(parsed.durationSec);
  return { km: Number.isFinite(km) ? Math.round(km * 10) / 10 : null, dur: Number.isFinite(dur) ? Math.round(dur) : null };
}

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
  const fineStoreMod = await import("./dongbaek/fine-store.js");
  const achievementsMod = await import("./dongbaek/achievements.js");
  const rosterMod = await import("./dongbaek/roster.js");
  const photoMod = await import("./dongbaek/photo.js");
  const mileageMod = await import("./dongbaek/mileage.js");
  const weeksMod = await import("./dongbaek/weeks.js");
  return {
    config: configMod.DONGBAEK_SEASON,
    ...seasonMod,
    kstDateKey: seasonMod.kstDateKey,
    ...checkinMod,
    ...pinMod,
    ...participantMod,
    ...exceptionMod,
    ...slotMod,
    ...recordMod,
    ...snapshotMod,
    ...fineMod,
    ...fineStoreMod,
    ...achievementsMod,
    ...rosterMod,
    ...photoMod,
    ...mileageMod,
    ...weeksMod,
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

// 운영진(운영 화면 접근) 허용 닉네임 — 하드코딩. 비밀번호는 두지 않는다.
// 판정은 '로그인한 기기 토큰'이 이 닉네임의 것인지로 한다(opsAuth) — 이름만 대면 들어갈 수 있게 하지 않는다.
const OPS_NICKNAMES = ["엠제이", "게살볶음밥", "나이스", "롸져", "디모", "바람요정"];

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
    rememberHashesOf,
    addRememberToken,
    calculateFines,
    buildFineRecord,
    fineDocId,
    publicFine,
    markPaid,
    markNotified,
    weeksClosedOn,
    fineNotice,
    publicFinePolicy,
    settleFines,
    readFine,
    approveException,
    rejectException,
    exceptionCountsForScore,
    participantDocId,
    computeWeeklyAchievements,
    publicAchievements,
    buildRoster,
    deriveSeason,
    buildDistanceRecord,
    publicDistance,
    distanceDocId,
    validateWeeklyKmGoal,
    validateManualDistance,
    withManualDay,
    manualWeek,
    publicManual,
    buildWeekBoard,
    withWeekEntry,
    weekHistory,
    summarizeWeek,
    garminToActivities,
    // 구조분해가 빠져 런타임에 'X is not a function' 500 이 나던 도메인 함수들(2026-12 복원).
    // refresh 목록이 통째로 재작성되며 사라졌다 — dongbaek-http-wiring 테스트가 재발을 막는다.
    buildParticipantRecord,
    publicParticipant,
    validateExceptionRequest,
    buildExceptionRecord,
    exceptionDocId,
    isMemberEditLocked,
    publicException,
    adminException,
    validatePhotoUpload,
    parseImageBase64,
    photoStoragePath,
    buildPhotoRecord,
    photoDocId,
    publicPhoto,
    publicSlot,
    buildSlotRecord,
    slotDocId,
    validateRecord,
    buildRecord,
    recordDocId,
    publicRecord,
    formatTime,
    computeSnapshot,
    snapshotDocId,
    snapshotToCsv,
    publicSnapshot,
    validateGoal,
  } = await loadDongbaek();
  const action = String(req.query.action || "");
  const body = readBody(req);
  const nickname = normalizeNickname(body.nickname || req.query.nickname);
  const requested = String(body.date || req.query.date || "");
  const serverToday = kstDateKey();
  const now = Date.now();

  const db = getFirestore();
  // 휴무(슬롯 isRestDay) 는 훈련일에서 빠진다 — 집계·차단에 쓰려고 한 번에 읽는다.
  const restDaysQuery = () => db.collection("dongbaek_slots").where("seasonId", "==", config.id).get();
  const restDaysFrom = (snap) => new Set(snap.docs.map((d) => d.data()).filter((s) => s.isRestDay === true).map((s) => String(s.date).slice(0, 10)));
  const loadRestDays = async () => restDaysFrom(await restDaysQuery());

  // ─── 명단: 다른 회원 출석 확인 (닉네임 불필요, 공개 필드만) ───
  if (action === "roster") {
    const date = requested || serverToday;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ ok: false, error: "date (YYYY-MM-DD) required" });
    }
    const [partSnap, attSnap, excSnap, photoSnap, restSnap, pinSnap] = await Promise.all([
      db.collection("dongbaek_participants").get(),
      db.collection("dongbaek_attendance").get(),
      db.collection("dongbaek_exceptions").get(),
      db.collection("dongbaek_photos").get(),
      restDaysQuery(),
      db.collection("dongbaek_pins").get(),
    ]);
    // 팀 화면에는 실제로 가입(PIN 설정)한 회원만 보인다 — 명단에만 올라와 있고 앱에 들어오지 않은 사람은 뺀다.
    const joined = new Set(pinSnap.docs.map((d) => decodeURIComponent(d.id.slice(config.id.length + 1))));
    const roster = buildRoster(config, {
      date,
      participants: partSnap.docs.map((d) => d.data()).filter((p) => joined.has(p.nickname)),
      attendance: attSnap.docs.map((d) => d.data()),
      exceptions: excSnap.docs.map((d) => d.data()),
      photos: photoSnap.docs.map((d) => d.data()),
      todayKey: serverToday,
      restDays: restDaysFrom(restSnap),
    });
    return res.json({ ok: true, ...roster });
  }

  // ─── 주간 마일리지: 시즌 주차·주 경계(공개, 닉네임 불필요) ───
  if (action === "week-info") {
    const derived = deriveSeason(config);
    const currentWeek = derived.weeks.find(
      (w) => serverToday >= w.start && serverToday <= w.end
    ) || null;
    const shape = (w) => ({ number: w.number, start: w.start, end: w.end, dates: w.dates });
    const phase = serverToday < config.day1 ? "prep"
      : serverToday > config.raceDate ? "after"
      : serverToday === config.raceDate ? "race" : "training";
    return res.json({
      ok: true,
      today: serverToday,
      phase,
      defaultWeeklyKmGoal: Number(config.defaultWeeklyKmGoal) || 0,
      currentWeek: currentWeek ? shape(currentWeek) : null,
      weeks: derived.weeks.map(shape),
    });
  }

  // ─── 이번 주 거리 목표 달성도 (공개 동의자만 · 닉네임 불필요) ───
  if (action === "distance-board") {
    const derived = deriveSeason(config);
    // 이번 주 = 오늘을 포함하는 주(0주차 포함). 거리는 '표시'라 베타 주에도 보여준다 —
    // 시즌 누적·벌금 같은 '집계'에서만 0주차를 뺀다(출석과 같은 원칙).
    const cw = derived.weeks.find((w) => serverToday >= w.start && serverToday <= w.end) || null;
    const weekDates = cw ? cw.dates : [];
    const [partSnap, distSnap, tokSnap, actSnap] = await Promise.all([
      db.collection("dongbaek_participants").get(),
      db.collection("dongbaek_distance").get(),
      db.collection("dongbaek_garmin_tokens").get(),
      db.collection("dongbaek_garmin_activities").get(),
    ]);
    const linked = new Set(tokSnap.docs.map((d) => d.data().nicknameLinked).filter(Boolean));
    const distByNick = new Map(
      distSnap.docs.map((d) => d.data()).filter((r) => r.seasonId === config.id).map((r) => [r.nickname, r])
    );
    // 가민 주간 km 는 저장된 활동에서 직접 센다 — 클라이언트 캐시(save-distance)에 의존하지 않는다.
    const actByNick = new Map();
    for (const doc of actSnap.docs) {
      const a = doc.data();
      if (!a || a.seasonId !== config.id || !a.nickname) continue;
      const arr = actByNick.get(a.nickname) || [];
      arr.push(a);
      actByNick.set(a.nickname, arr);
    }
    const list = [];
    for (const d of partSnap.docs) {
      const r = d.data();
      if (r.seasonId !== config.id) continue;
      const goalKm = Number(r.weeklyKmGoal) || 0;
      if (linked.has(r.nickname)) {
        // 가민 연동자 — 동의(opt-in)한 사람만 공개.
        if (r.distancePublic !== true) continue;
        const acts = garminToActivities(actByNick.get(r.nickname) || []);
        const sum = summarizeWeek(acts, weekDates);
        list.push(publicDistance({
          nickname: r.nickname,
          week: cw ? cw.start : "",
          weekNumber: cw ? cw.number : 0,
          km: sum.km,
          count: sum.count,
          goalKm,
          activities: acts.filter((a) => weekDates.indexOf(a.date) >= 0).slice(0, 30),
        }, { goalKm, currentWeek: cw ? cw.start : null }));
      } else {
        // 미연동자 — 수동 거리(기본 공개). 기록이 있을 때만 싣는다.
        const pm = publicManual(distByNick.get(r.nickname) || { nickname: r.nickname }, { weekDates, goalKm });
        if (pm.count > 0) list.push(pm);
      }
    }
    return res.json({
      ok: true,
      week: cw ? { number: cw.number, start: cw.start, end: cw.end } : null,
      distances: list,
    });
  }

  // 닉네임이 꼭 필요한 건 '개인' 액션이다. 운영진 액션은 adminPw 로 스스로 인증하고(adminAuth),
  // 목록성 액션(훈련표·사진·기록·스냅샷·예외 목록)은 클라이언트가 닉네임 없이 부른다 —
  // 이 가드가 앞을 막아 운영 화면(admin.html)과 사진 목록이 통째로 400 이었다.
  const adminPwInput = String(body.adminPw || req.query.adminPw || "");
  const nonPersonal = new Set([
    "list-participants", "list-exceptions", "list-photos", "list-slots", "list-records", "get-snapshot",
    "list-members", "admin-check", // 운영진 게이트(opsAuth)로 스스로 인증하거나 로그인 여부만 확인하는 액션.
  ]);
  // 개인 액션은 닉네임이 필요하다. 운영진 액션은 기기 토큰(rememberToken)으로 스스로 인증한다.
  if (!nickname && !adminPwInput && !body.rememberToken && !nonPersonal.has(action)) {
    return res.status(400).json({ ok: false, error: "닉네임을 입력해 주세요." });
  }

  const pins = db.collection("dongbaek_pins");
  const pinRef = pins.doc(pinDocId(config.id, nickname));

  // 운영진 판정 — 비번 없이, 로그인한 기기 토큰이 운영진 닉네임의 것이면 통과.
  const opsAuth = async (token) => {
    if (!token) return { ok: false, status: 401, error: "운영진 화면은 로그인이 필요합니다." };
    const snap = await pins.get();
    for (const doc of snap.docs) {
      const nick = decodeURIComponent(doc.id.slice(config.id.length + 1));
      if (!OPS_NICKNAMES.includes(nick)) continue;
      if (rememberMatches(doc.data(), token)) return { ok: true, role: "ops", nickname: nick };
    }
    return { ok: false, status: 403, error: "운영진만 접근할 수 있습니다." };
  };
  const pinSnap = await pinRef.get();
  const pin = pinSnap.exists ? pinSnap.data() : null;

  // ─── 주차 보드 (회원 본인) — '주차 링' 뷰 ───
  if (action === "my-weeks") {
    const [attSnap, excSnap, partSnap, distSnap, actSnap] = await Promise.all([
      db.collection("dongbaek_attendance").get(),
      db.collection("dongbaek_exceptions").get(),
      db.collection("dongbaek_participants").doc(participantDocId(config.id, nickname)).get(),
      db.collection("dongbaek_distance").doc(distanceDocId(config.id, nickname)).get(),
      db.collection("dongbaek_garmin_activities").where("nickname", "==", nickname).get(),
    ]);
    const restDays = await loadRestDays();
    const weeks = buildWeekBoard(config, {
      nickname,
      attendance: attSnap.docs.map((d) => d.data()),
      exceptions: excSnap.docs.map((d) => d.data()),
      todayKey: serverToday,
      restDays,
    });
    const derived = deriveSeason(config);
    const cw = derived.weeks.find((w) => w.number > 0 && serverToday >= w.start && serverToday <= w.end) || null;
    const datesByStart = new Map(derived.weeks.map((w) => [w.start, w.dates]));
    const goalKm = Number((partSnap.exists ? partSnap.data().weeklyKmGoal : 0) || config.defaultWeeklyKmGoal) || 0;
    const rec = distSnap.exists ? distSnap.data() : null;
    const connected = await garminLinked(db, nickname);
    const gacts = garminToActivities(actSnap.docs.map((d) => d.data()));
    const manualMap = (rec && rec.manual) || {};
    const weekly = weekHistory(rec, { fallbackGoalKm: goalKm });
    const withKm = weeks.map((w) => {
      const h = weekly[w.start] || null;
      const goalForWeek = h ? h.goalKm : (w.current ? goalKm : 0);
      if (!connected) {
        const m = manualWeek(manualMap, datesByStart.get(w.start) || []);
        return { ...w, km: m.km, goalKm: goalForWeek, hasDistance: m.count > 0, source: "manual" };
      }
      // 가민 주간 km 는 저장된 활동에서 파생한다 — 클라이언트 캐시(save-distance)에 의존하지 않는다.
      const sum = summarizeWeek(gacts, datesByStart.get(w.start) || []);
      return { ...w, km: sum.km, goalKm: goalForWeek, hasDistance: sum.count > 0, source: "garmin" };
    });
    const mileage = !connected
      ? publicManual(rec || { nickname }, { weekDates: cw ? cw.dates : [], goalKm })
      : (() => {
          const sum = summarizeWeek(gacts, cw ? cw.dates : []);
          return publicDistance({
            nickname,
            week: cw ? cw.start : "",
            weekNumber: cw ? cw.number : 0,
            km: sum.km,
            count: sum.count,
            goalKm,
          }, { goalKm, currentWeek: cw ? cw.start : null });
        })();
    return res.json({ ok: true, today: serverToday, currentWeek: cw ? cw.number : null, weeklyKmGoal: goalKm, connected, weeks: withKm, mileage });
  }

  // ─── 참가 관리 ───
  const participants = db.collection("dongbaek_participants");

  if (action === "list-participants") {
    const [snapshot, pinSnap] = await Promise.all([participants.get(), pins.get()]);
    const joined = new Set(pinSnap.docs.map((doc) => decodeURIComponent(doc.id.slice(config.id.length + 1))));
    const list = snapshot.docs
      .map((doc) => doc.data())
      .filter((row) => row.seasonId === config.id)
      .map((row) => ({ ...publicParticipant(row), joined: joined.has(row.nickname) }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname));
    return res.json({ ok: true, participants: list });
  }

  // ─── 운영진 여부 확인 — 로그인한 기기 토큰이 운영진 닉네임의 것인지 ───
  if (action === "admin-check") {
    const auth = await opsAuth(body.rememberToken);
    return res.json({ ok: true, ops: auth.ok === true, nickname: auth.nickname || null });
  }

  // ─── 클럽 명단(동마클 members) — 참가자는 여기서 고른다 ───
  if (action === "list-members") {
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const [memberSnap, partSnap] = await Promise.all([
      db.collection("members").get(),
      participants.where("seasonId", "==", config.id).get(),
    ]);
    const taken = new Set(partSnap.docs.map((d) => d.data().nickname));
    const members = memberSnap.docs
      .map((doc) => doc.data())
      .filter((d) => !d.hidden && String(d.nickname || "").trim())
      .map((d) => {
        const nickname = String(d.nickname).trim();
        return { nickname, realName: String(d.realName || "").trim(), team: d.team || null, participant: taken.has(nickname) };
      })
      .sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));
    return res.json({ ok: true, members });
  }

  if (action === "add-participant") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    try {
      // 팀은 입력받지 않는다 — 클럽 명단(members.team)에서 가져온다.
      const nickname = String(body.nickname || "").trim();
      let team = body.team || null;
      if (!team && nickname) {
        const memberSnap = await db.collection("members").where("nickname", "==", nickname).limit(1).get();
        if (!memberSnap.empty) team = teamForNewProfile(memberSnap.docs[0].data().team);
      }
      const record = buildParticipantRecord(config, {
        nickname,
        joinDate: body.joinDate || serverToday,
        team,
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
    const auth = await opsAuth(body.rememberToken);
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
    const distSnap = await db.collection("dongbaek_distance").doc(distanceDocId(config.id, nickname)).get();
    const manual = (distSnap.exists && distSnap.data().manual) || {};
    const connected = await garminLinked(db, nickname);
    return res.json({ ok: true, registered: true, participant: publicParticipant(data), manual, connected });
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
      restDays: await loadRestDays(),
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });
    const { nickname: vNick, kind: vKind, dates: vDates, reason: vReason } = validation;
    // 같은 날짜에 이미 (반려가 아닌) 예외가 있으면 새로 만들지 않는다 — 수정은 삭제 후 재신청.
    for (const date of vDates) {
      const snap = await exceptions.doc(exceptionDocId(config.id, vNick, date)).get();
      if (snap.exists && (snap.data().status || "approved") !== "rejected") {
        return res.status(409).json({ ok: false, error: "이미 예외 신청한 날짜가 있어요. 삭제한 뒤 다시 신청해 주세요." });
      }
    }
    // 날짜마다 문서 하나 — 각 문서는 '그 날짜만' 담는다(전체 날짜 목록을 복사하지 않는다).
    // 전체 목록을 복사하면 읽는 쪽(목록·스냅샷)이 날짜 수만큼 곱해 세어 중복된다.
    const batch = db.batch();
    for (const date of vDates) {
      const docId = exceptionDocId(config.id, vNick, date);
      const rec = buildExceptionRecord(config, { nickname: vNick, kind: vKind, dates: [date], reason: vReason });
      batch.set(exceptions.doc(docId), rec, { merge: true });
    }
    await batch.commit();
    return res.json({
      ok: true,
      exception: publicException(buildExceptionRecord(config, { nickname: vNick, kind: vKind, dates: vDates, reason: vReason })),
      dateCount: vDates.length,
    });
  }

  // 예외 신청 삭제(회원 본인) — 수정은 삭제 후 재신청한다. 그 주 마감 전까지만.
  if (action === "delete-exception") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const date = String(body.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ ok: false, error: "날짜(YYYY-MM-DD)가 필요합니다." });
    if (isMemberEditLocked(date, now)) {
      return res.status(403).json({ ok: false, error: "이 주는 마감되어 회원은 예외를 지울 수 없어요." });
    }
    const excRef = exceptions.doc(exceptionDocId(config.id, nickname, date));
    const excSnap = await excRef.get();
    if (!excSnap.exists) return res.status(404).json({ ok: false, error: "해당 예외 신청이 없어요." });
    await excRef.delete();
    return res.json({ ok: true, date });
  }

  if (action === "list-exceptions") {
    const nickname = normalizeNickname(body.nickname || req.query.nickname || "");
    const status = String(req.query.status || body.status || "").trim();
    let query = exceptions.where("seasonId", "==", config.id);
    if (nickname) query = query.where("nickname", "==", nickname);
    const snapshot = await query.get();
    const list = snapshot.docs
      .map((doc) => {
        const data = doc.data();
        data.id = doc.id;
        return body.adminPw ? adminException(data) : publicException(data);
      })
      .filter((row) => !status || row.status === status);
    return res.json({ ok: true, exceptions: list });
  }

  // 운영진 승인/반려 — 예외는 승인돼야 0.5점으로 인정된다.
  if (action === "review-exception") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const nick = normalizeNickname(body.nickname);
    const dates = Array.isArray(body.dates) ? body.dates : body.date ? [body.date] : [];
    const decision = body.decision === "reject" ? "reject" : "approve";
    if (!nick || dates.length === 0) return res.status(400).json({ ok: false, error: "nickname and dates required" });
    const batch = db.batch();
    const updated = [];
    for (const date of dates) {
      const docId = exceptionDocId(config.id, nick, date);
      const doc = await exceptions.doc(docId).get();
      if (!doc.exists) continue;
      const next =
        decision === "approve"
          ? approveException(doc.data(), { by: auth.role })
          : rejectException(doc.data(), { by: auth.role, note: body.note });
      batch.set(exceptions.doc(docId), next, { merge: true });
      updated.push({ date, status: next.status });
    }
    if (updated.length === 0) return res.status(404).json({ ok: false, error: "해당 예외 신청이 없습니다." });
    await batch.commit();
    return res.json({ ok: true, decision, nickname: nick, updated });
  }

  // ─── 출석 사진 ───
  const photos = db.collection("dongbaek_photos");

  if (action === "upload-photo") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "먼저 PIN을 설정해 주세요." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) {
        return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다. PIN을 다시 입력해 주세요." });
      }
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const validation = validatePhotoUpload(config, {
      nickname: body.nickname,
      date: body.date,
      caption: body.caption,
      index: body.index,
      todayKey: serverToday,
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });
    const parsed = parseImageBase64(body);
    if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
    const { nickname: vNick, date: vDate, index: vIdx, caption: vCap } = validation;
    const storagePath = photoStoragePath(config.id, vNick, vDate, vIdx);
    try {
      const bucket = resolveStorageBucket();
      const url = await savePhotoToStorage(bucket, storagePath, parsed.buffer);
      if (url.length > 2000) return res.status(500).json({ ok: false, error: "photoUrl too long" });
      const record = buildPhotoRecord(config, { nickname: vNick, date: vDate, index: vIdx, caption: vCap, path: storagePath, url });
      const docId = photoDocId(config.id, vNick, vDate, vIdx);
      await photos.doc(docId).set(record, { merge: true });
      return res.json({ ok: true, photo: publicPhoto({ ...record, id: docId }) });
    } catch (err) {
      console.error("[dongbaek] upload-photo failed", err);
      const detail = err && err.message ? String(err.message).slice(0, 120) : "unknown";
      return res.status(500).json({ ok: false, error: `사진 업로드 실패: ${detail}` });
    }
  }

  if (action === "list-photos") {
    const date = String(body.date || req.query.date || "").trim();
    const targetNick = normalizeNickname(body.nickname || req.query.nickname || "");
    const snap = await photos.where("seasonId", "==", config.id).get();
    let list = snap.docs.map((doc) => publicPhoto({ ...doc.data(), id: doc.id }));
    if (targetNick) list = list.filter((p) => p.nickname === targetNick);
    if (date) list = list.filter((p) => p.date === date);
    list.sort((a, b) => (a.date === b.date ? a.index - b.index : a.date < b.date ? 1 : -1));
    return res.json({ ok: true, photos: list });
  }

  if (action === "delete-photo") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) {
        return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
      }
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const docId = photoDocId(config.id, nickname, body.date, body.index);
    await photos.doc(docId).delete();
    return res.json({ ok: true });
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
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return res.status(400).json({ ok: false, error: "date (YYYY-MM-DD) required" });
    }
    if (body.isRestDay && body.date < serverToday) {
      return res.status(400).json({ ok: false, error: "지난 날짜는 휴무로 지정할 수 없습니다." });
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
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const entries = body.slots || [];
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ ok: false, error: "slots array required" });
    }
    const badRest = entries.find((e) => e && e.isRestDay && typeof e.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date < serverToday);
    if (badRest) return res.status(400).json({ ok: false, error: "지난 날짜는 휴무로 지정할 수 없습니다." });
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
      config,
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
    const auth = await opsAuth(body.rememberToken);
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
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const partSnap = await participants.get();
    const attSnap = await db.collection("dongbaek_attendance").get();
    const excSnap = await db.collection("dongbaek_exceptions").get();
    const recSnap = await db.collection("dongbaek_records").get();
    const allParts = partSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allAtts = attSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allExcs = excSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const allRecs = recSnap.docs.map((d) => d.data()).filter((d) => d.seasonId === config.id);
    const snap = computeSnapshot(config, allParts, allAtts, allExcs, allRecs, await loadRestDays());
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
    const auth = await opsAuth(body.rememberToken);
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
    const auth = await opsAuth(body.rememberToken);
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
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const docId = fineDocId(config.id, normalizeNickname(body.nickname));
    const existing = await fines.doc(docId).get();
    if (!existing.exists) return res.status(404).json({ ok: false, error: "벌금 기록이 없습니다." });
    const updated = markPaid(existing.data(), body.paidAt || undefined);
    await fines.doc(docId).set(updated);
    return res.json({ ok: true, fine: publicFine(updated) });
  }

  // 주 마감 자동 정산과 같은 계산을 운영진이 손으로 돌린다.
  if (action === "settle-fines") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = await opsAuth(body.rememberToken);
    if (!auth.ok) return res.status(auth.status).json({ ok: false, error: auth.error });
    const result = await settleFines({ db, config, todayKey: serverToday });
    return res.json({ ok: true, ...result });
  }

  // 회원 본인 벌금 — 저장된 문서가 있으면 그것, 없으면 지금 계산해서 보여 준다.
  if (action === "my-fine") {
    const nick = normalizeNickname(body.nickname || req.query.nickname || "");
    if (!nick) return res.status(400).json({ ok: false, error: "nickname required" });
    const { record } = await readFine({ db, config, nickname: nick, todayKey: serverToday });
    return res.json({
      ok: true,
      policy: publicFinePolicy(config),
      fine: record ? fineNotice(record) : null,
    });
  }

  // ─── PIN 관리 ───

  if (action === "reset-pin") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const auth = await opsAuth(body.rememberToken);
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
      secret.rememberHashes = [hashRememberToken(rememberToken)];
    }
    const { ok, error, ...stored } = secret;
    await pinRef.set(stored);
    return res.json({ ok: true, needsSetup: false, rememberToken });
  }

  // ─── 가입 (목록 선택 → PIN) / 로그인 / 목표 저장 ───
  if (action === "join") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const partRef = participants.doc(participantDocId(config.id, nickname));
    const partDoc = await partRef.get();
    if (!partDoc.exists) {
      return res.status(404).json({ ok: false, error: "명단에 없는 닉네임입니다. 운영진에게 문의해 주세요." });
    }
    if (pin) return res.status(409).json({ ok: false, error: "이미 가입돼 있습니다. PIN으로 로그인해 주세요." });
    const confirmError = confirmPinError(body.pin, body.pinConfirm);
    if (confirmError) return res.status(400).json({ ok: false, error: confirmError });
    const goal = validateGoal({ goalTime: body.goalTime, pb: body.pb, motto: body.motto, goalRace: body.goalRace, raceNote: body.goalRaceNote, options: config.goalRaceOptions, defaultRace: config.defaultGoalRace });
    if (!goal.ok) return res.status(400).json({ ok: false, error: goal.error });
    const secret = createPinSecret(body.pin);
    if (!secret.ok) return res.status(400).json({ ok: false, error: secret.error });
    const rememberToken = newRememberToken();
    secret.rememberHashes = [hashRememberToken(rememberToken)];
    const { ok: _ok, error: _err, ...pinStored } = secret;
    await pinRef.set(pinStored);
    const joinPatch = { goalTime: goal.goalTime, pb: goal.pb, motto: goal.motto, goalRace: goal.goalRace, goalRaceNote: goal.goalRaceNote, joinedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (body.weeklyKmGoal !== undefined) {
      const wkg = validateWeeklyKmGoal(body.weeklyKmGoal);
      if (!wkg.ok) return res.status(400).json({ ok: false, error: wkg.error });
      joinPatch.weeklyKmGoal = wkg.weeklyKmGoal;
    }
    await partRef.set(joinPatch, { merge: true });
    return res.json({ ok: true, rememberToken, nickname, goal: { goalTime: goal.goalTime, pb: goal.pb, motto: goal.motto, goalRace: goal.goalRace, weeklyKmGoal: joinPatch.weeklyKmGoal } });
  }

  if (action === "login") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(404).json({ ok: false, error: "아직 가입하지 않았습니다. 목록에서 본인을 선택해 주세요." });
    const verdict = verifyPin(pin, body.pin, now);
    if (!verdict.ok) {
      await pinRef.set(verdict.record);
      return res.status(401).json({ ok: false, error: verdict.error, locked: Boolean(verdict.record.lockedUntil && now < verdict.record.lockedUntil) });
    }
    let nextPin = verdict.record;
    let rememberToken = "";
    if (body.remember === true) {
      // 로그인은 이 기기에 토큰을 새로 발급한다 — 다른 기기의 토큰은 그대로 살아 있다(다중 기기 허용).
      rememberToken = newRememberToken();
      nextPin = addRememberToken(nextPin, rememberToken);
    }
    await pinRef.set(nextPin);
    return res.json({ ok: true, rememberToken, nickname });
  }

  if (action === "save-goal") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const goal = validateGoal({ goalTime: body.goalTime, pb: body.pb, motto: body.motto, goalRace: body.goalRace, raceNote: body.goalRaceNote, options: config.goalRaceOptions, defaultRace: config.defaultGoalRace });
    if (!goal.ok) return res.status(400).json({ ok: false, error: goal.error });
    const patch = { goalTime: goal.goalTime, pb: goal.pb, motto: goal.motto, updatedAt: new Date().toISOString() };
    if (body.goalRace !== undefined) { patch.goalRace = goal.goalRace; patch.goalRaceNote = goal.goalRaceNote; }
    if (typeof body.distancePublic === "boolean") patch.distancePublic = body.distancePublic;
    if (body.weeklyKmGoal !== undefined) {
      const wkg = validateWeeklyKmGoal(body.weeklyKmGoal);
      if (!wkg.ok) return res.status(400).json({ ok: false, error: wkg.error });
      patch.weeklyKmGoal = wkg.weeklyKmGoal;
    }
    await participants.doc(participantDocId(config.id, nickname)).set(patch, { merge: true });
    // 주차별 목표 저장 — 그 주 목표를 거리 문서의 weeks 맵에도 고정해 둔다(지난 주 목표가 남도록).
    if (patch.weeklyKmGoal !== undefined) {
      const gw = deriveSeason(config).weeks.find((w) => w.number > 0 && serverToday >= w.start && serverToday <= w.end) || null;
      if (gw) {
        const gref = db.collection("dongbaek_distance").doc(distanceDocId(config.id, nickname));
        const gprev = await gref.get();
        await gref.set({ weeks: withWeekEntry(gprev.exists ? gprev.data() : null, { week: gw.start, goalKm: patch.weeklyKmGoal }) }, { merge: true });
      }
    }
    return res.json({ ok: true, goal: { goalTime: goal.goalTime, pb: goal.pb, motto: goal.motto, weeklyKmGoal: patch.weeklyKmGoal } });
  }

  // ─── 가민 주간 마일리지 (이번 주 누적 거리 + 주간 목표) ───
  const distances = db.collection("dongbaek_distance");
  const derivedWeeks = deriveSeason(config).weeks;
  const currentWeek = derivedWeeks.find(
    (w) => w.number > 0 && serverToday >= w.start && serverToday <= w.end
  ) || null;
  const currentWeekStart = currentWeek ? currentWeek.start : "";

  if (action === "save-distance") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const week = String(body.week || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return res.status(400).json({ ok: false, error: "week (YYYY-MM-DD) required" });
    const wkg = validateWeeklyKmGoal(body.goalKm);
    if (!wkg.ok) return res.status(400).json({ ok: false, error: wkg.error });
    const weekObj = derivedWeeks.find((w) => w.start === week) || null;
    const record = buildDistanceRecord(config.id, nickname, {
      week,
      weekNumber: weekObj ? weekObj.number : Number(body.weekNumber) || 0,
      km: body.km,
      count: body.count,
      goalKm: wkg.weeklyKmGoal,
      activities: body.activities,
    });
    const distRef = distances.doc(distanceDocId(config.id, nickname));
    const distPrev = await distRef.get();
    record.weeks = withWeekEntry(distPrev.exists ? distPrev.data() : null, {
      week,
      km: record.km,
      count: record.count,
      goalKm: record.goalKm,
    });
    await distRef.set(record, { merge: true });
    return res.json({ ok: true, distance: publicDistance(record, { goalKm: wkg.weeklyKmGoal, currentWeek: currentWeekStart }) });
  }

  if (action === "save-manual-distance") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    // SSOT: 미연동일 때만 수동 입력. 연동 중이면 가민만 신뢰한다.
    if (await garminLinked(db, nickname)) {
      return res.status(409).json({ ok: false, error: "가민이 연동돼 있어요. 연동 중에는 가민 기록만 씁니다." });
    }
    const mDate = String(body.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mDate)) return res.status(400).json({ ok: false, error: "date (YYYY-MM-DD) required" });
    // 미래 날짜에는 적을 수 없다 — 단, 잘못 들어간 값을 지우는 0 저장은 허용한다.
    if (mDate > serverToday && Number(body.km) > 0) return res.status(400).json({ ok: false, error: "아직 오지 않은 날이에요." });
    const mv = validateManualDistance({ km: body.km, dur: body.dur });
    if (!mv.ok) return res.status(400).json({ ok: false, error: mv.error });
    const mRef = distances.doc(distanceDocId(config.id, nickname));
    const mPrev = await mRef.get();
    const manual = withManualDay(mPrev.exists ? mPrev.data() : null, mDate, mv);
    await mRef.set({ seasonId: config.id, nickname, manual, updatedAt: new Date().toISOString() }, { merge: true });
    const mWeek = derivedWeeks.find((w) => mDate >= w.start && mDate <= w.end) || null;
    return res.json({ ok: true, manual, week: manualWeek(manual, mWeek ? mWeek.dates : []) });
  }

  if (action === "extract-distance") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    if (await garminLinked(db, nickname)) {
      return res.status(409).json({ ok: false, error: "가민이 연동돼 있어요." });
    }
    const key = String(process.env.GEMINI_API_KEY || "").trim();
    if (!key) return res.json({ ok: false, reason: "no-key" }); // 키 미설정 — 화면은 직접 입력만.
    const parsed = parseImageBase64(body);
    if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
    const mime = /^data:image\/(png|webp)/i.exec(String(body.imageBase64 || "")) ? `image/${RegExp.$1.toLowerCase()}` : "image/jpeg";
    try {
      const out = await geminiExtractDistance(key, parsed.buffer, mime);
      return res.json({ ok: true, ...out });
    } catch (_) {
      return res.status(502).json({ ok: false, error: "사진을 읽지 못했어요. 직접 입력해 주세요." });
    }
  }

  if (action === "set-distance-public") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    if (!pin) return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    if (body.rememberToken) {
      if (!rememberMatches(pin, body.rememberToken)) return res.status(401).json({ ok: false, error: "이 기기의 기억이 맞지 않습니다." });
    } else if (body.pin) {
      const verdict = verifyPin(pin, body.pin, now);
      if (!verdict.ok) return res.status(401).json({ ok: false, error: verdict.error });
    } else {
      return res.status(401).json({ ok: false, error: "인증이 필요합니다." });
    }
    const isPublic = body.distancePublic === true;
    await participants.doc(participantDocId(config.id, nickname)).set(
      { distancePublic: isPublic, updatedAt: new Date().toISOString() },
      { merge: true }
    );
    return res.json({ ok: true, distancePublic: isPublic });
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
    const restDays = await loadRestDays();
    const partDoc = await participants.doc(participantDocId(config.id, nickname)).get();
    const part = partDoc.exists ? partDoc.data() : {};
    const attendedSet = new Set(attRecords.filter((r) => r.kind === "attend").map((r) => r.date));
    const ach = computeWeeklyAchievements(config, {
      joinDate: part.joinDate,
      leaveDate: part.leaveDate,
      attendedDates: attendedSet,
      todayKey: date,
      restDays,
    });
    return res.json({
      ...publicSummary(summarizeCheckIn(config, date, attRecords, restDays), pin, now),
      achievements: publicAchievements(ach),
    });
  }

  if (action === "check-in") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });
    const restDays = await loadRestDays();
    const targetDate = requested || serverToday;
    // 운영진(허용 닉네임의 기기 토큰)은 PIN·주 마감 없이 시즌 전체의 출석을 대신 남기거나 지운다.
    const opsCaller = await opsAuth(body.rememberToken);
    const isAdmin = Boolean(adminPwInput) || opsCaller.ok;
    // "오늘만"이 아니라 "그 주 안". 회원은 그 주 일요일 마감까지, 운영진은 잠기지 않는다.
    const dateError = checkInDateError(targetDate, serverToday, { restDays, nowMs: now, admin: isAdmin });
    if (dateError) return res.status(400).json({ ok: false, error: dateError });
    if (!pin && !isAdmin) {
      // 출석 경로에서는 PIN을 묻지 않는다. 기기 토큰이 서버와 안 맞으면 로그인으로 보낸다.
      return res.status(400).json({ ok: false, error: "로그인이 필요해요.", needsSetup: true });
    }
    let nextPin = pin;
    let issuedToken = "";
    // 운영진(adminPw)은 PIN·주 마감 없이 시즌 전체의 출석을 대신 남기거나 지운다.
    if (!isAdmin) {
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
        if (body.remember === true && rememberHashesOf(nextPin).length === 0) {
          issuedToken = newRememberToken();
          nextPin = addRememberToken(nextPin, issuedToken);
        }
        await pinRef.set(nextPin);
      }
    }
    const id = `${config.id}_${encodeURIComponent(nickname)}_${targetDate}`;
    if (body.remove === true || body.attended === false) {
      // 취소 — 그 날 출석을 지운다. "재출석"이 아니라 남긴 기록을 없애는 것.
      await db.collection("dongbaek_attendance").doc(id).delete();
      const next = attRecords.filter((row) => row.date !== targetDate);
      const payload = publicSummary(summarizeCheckIn(config, targetDate, next, restDays), pin, now);
      return res.json({ ok: true, removed: true, ...payload });
    }
    // 이 날에 예외가 신청돼 있으면 — 예외를 취소하고 출석할지 묻는다(운영진은 바로 취소하고 진행).
    const excRef = exceptions.doc(exceptionDocId(config.id, nickname, targetDate));
    const excSnap = await excRef.get();
    if (excSnap.exists && (excSnap.data().status || "approved") !== "rejected") {
      if (body.cancelException === true || isAdmin) {
        await excRef.delete();
      } else {
        return res.json({ ok: false, needsExceptionCancel: true, exceptionKind: excSnap.data().kind || null, error: "이 날은 예외 신청돼 있어요. 예외를 취소하고 출석할까요?" });
      }
    }
    let record;
    try {
      record = buildAttendanceRecord(config, nickname, targetDate, restDays);
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
    await db.collection("dongbaek_attendance").doc(id).set(record, { merge: true });
    const next = attRecords.filter((row) => row.date !== targetDate).concat([record]);
    const payload = publicSummary(summarizeCheckIn(config, targetDate, next, restDays), nextPin, now);
    const partDoc = await participants.doc(participantDocId(config.id, nickname)).get();
    const part = partDoc.exists ? partDoc.data() : {};
    payload.achievements = publicAchievements(
      computeWeeklyAchievements(config, {
        joinDate: part.joinDate,
        leaveDate: part.leaveDate,
        attendedDates: new Set(next.filter((r) => r.kind === "attend").map((r) => r.date)),
        todayKey: targetDate,
        restDays,
      })
    );
    if (issuedToken) payload.rememberToken = issuedToken;
    return res.json(payload);
  }

  return res.status(400).json({ ok: false, error: "unknown action" });
}

module.exports = { handleDongbaekRequest };
