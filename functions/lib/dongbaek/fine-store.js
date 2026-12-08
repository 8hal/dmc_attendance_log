// 벌금 정산 — Firestore를 만지는 부분. 도메인(fine.js)은 순수하게 둔다.
// 주 마감(마지막 훈련일 다음날)이 지난 주의 미달을 회원별 벌금 문서로 만든다. 여러 번 돌려도 안전(merge).

import { calculateFines, buildFineRecord, fineDocId, markNotified, weeksClosedOn } from "./fine.js";

export function dongbaekCollections(db) {
  return {
    participants: db.collection("dongbaek_participants"),
    attendance: db.collection("dongbaek_attendance"),
    exceptions: db.collection("dongbaek_exceptions"),
    fines: db.collection("dongbaek_fines"),
  };
}

export async function loadSeasonDocs(db, seasonId) {
  const { participants, attendance, exceptions } = dongbaekCollections(db);
  const [partSnap, attSnap, excSnap] = await Promise.all([participants.get(), attendance.get(), exceptions.get()]);
  const keep = (d) => d.seasonId === seasonId;
  return {
    participants: partSnap.docs.map((d) => d.data()).filter(keep),
    attendance: attSnap.docs.map((d) => d.data()).filter(keep),
    exceptions: excSnap.docs.map((d) => d.data()).filter(keep),
  };
}

// 닫힌 주 전체를 정산한다(멱등). 이미 납부한 기록은 건드리지 않는다.
export async function settleFines({ db, config, todayKey, now } = {}) {
  const docs = await loadSeasonDocs(db, config.id);
  const calc = calculateFines(config, docs.attendance, docs.exceptions, docs.participants, { todayKey });
  const closedWeekNumbers = calc.weeks.filter((w) => w.closed).map((w) => w.number);
  const { fines } = dongbaekCollections(db);

  const results = [];
  for (const m of calc.members) {
    if (!m.shortfallWeeks) continue;
    const docId = fineDocId(config.id, m.nickname);
    const prev = await fines.doc(docId).get();
    const prevData = prev.exists ? prev.data() : null;

    let record;
    if (prevData && prevData.paid) {
      record = prevData; // 납부 완료 건은 유지
    } else {
      record = buildFineRecord(config, {
        nickname: m.nickname,
        shortfallWeeks: m.shortfallWeeks,
        amount: m.amount,
        weeks: m.shortfallWeekNumbers,
        account: calc.account,
      });
      record = markNotified(record, now);
      if (prevData && prevData.createdAt) record.createdAt = prevData.createdAt;
    }
    await fines.doc(docId).set(record, { merge: true });
    results.push({
      nickname: m.nickname,
      shortfallWeeks: m.shortfallWeeks,
      weeks: m.shortfallWeekNumbers,
      amount: m.amount,
      status: record.status,
      paid: record.paid === true,
    });
  }

  return {
    seasonId: config.id,
    settledAt: new Date().toISOString(),
    todayKey,
    closedWeeks: closedWeekNumbers,
    closedToday: weeksClosedOn(config, todayKey).map((w) => w.number),
    perWeek: calc.perWeek,
    notified: results.filter((r) => !r.paid).length,
    results,
  };
}

// 회원 한 명의 벌금 — 저장된 문서가 있으면 그것, 없으면 지금 계산한 값.
export async function readFine({ db, config, nickname, todayKey } = {}) {
  const docs = await loadSeasonDocs(db, config.id);
  const { fines } = dongbaekCollections(db);
  const docId = fineDocId(config.id, nickname);
  const doc = await fines.doc(docId).get();
  if (doc.exists) return { record: doc.data(), calc: null };

  const calc = calculateFines(config, docs.attendance, docs.exceptions, docs.participants, { todayKey });
  const me = calc.members.find((m) => m.nickname === nickname);
  if (!me || !me.shortfallWeeks) return { record: null, calc };
  const record = buildFineRecord(config, {
    nickname,
    shortfallWeeks: me.shortfallWeeks,
    amount: me.amount,
    weeks: me.shortfallWeekNumbers,
    account: calc.account,
  });
  return { record, calc };
}
