// 동백 기기 토큰(PIN 문서) 진단 — 읽기 전용.
// "이 기기의 기억이 맞지 않습니다" 가 뜨는 원인을 가리기 위한 임시 점검 스크립트.
// 비밀값(토큰·해시)은 출력하지 않는다 — 존재 여부·길이·앞자리·시각만 본다.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const TARGET = process.env.INSPECT_NICK || "게살볶음밥";

initializeApp({ credential: applicationDefault() });
const db = getFirestore();

const pins = await db.collection("dongbaek_pins").get();
console.log(`dongbaek_pins 문서 수: ${pins.size}`);
for (const doc of pins.docs) {
  const id = doc.id;
  const nick = decodeURIComponent(id.slice(id.lastIndexOf("/") + 1).split("_").slice(1).join("_") || id);
  const d = doc.data() || {};
  const marked = id.includes(encodeURIComponent(TARGET)) || id.includes(TARGET);
  // 기기 토큰은 여러 개일 수 있다(rememberHashes 배열). 옛 단일 rememberHash도 함께 센다.
  const hashes = [...(Array.isArray(d.rememberHashes) ? d.rememberHashes : []), d.rememberHash].filter(Boolean);
  const head = hashes.length ? String(hashes[0]).slice(0, 10) : "(없음)";
  console.log(
    [
      marked ? ">>>" : "   ",
      `id=${id}`,
      `tokens=${hashes.length}`,
      `hash=${head}(${hashes.length ? String(hashes[0]).length : 0})`,
      `algo=${d.algo ?? d.algorithm ?? "?"}`,
      `fails=${d.fails ?? 0}`,
      `lockedUntil=${d.lockedUntil ?? 0}`,
      `updatedAt=${d.updatedAt ?? "-"}`,
      `createdAt=${d.createdAt ?? "-"}`,
      `docCreate=${doc.createTime?.toDate().toISOString() ?? "-"}`,
      `docUpdate=${doc.updateTime?.toDate().toISOString() ?? "-"}`,
    ].join(" ")
  );
}

const att = await db.collection("dongbaek_attendance").where("date", "==", process.env.INSPECT_DATE || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)).get();
console.log(`\n출석 문서(그 날짜): ${att.size}`);
for (const doc of att.docs) {
  const d = doc.data() || {};
  if (!String(d.nickname || "").includes(TARGET)) continue;
  console.log(JSON.stringify({ id: doc.id, createTime: doc.createTime?.toDate().toISOString(), updateTime: doc.updateTime?.toDate().toISOString(), ...d }));
}

const part = await db.collection("dongbaek_participants").get();
const mine = part.docs.filter((x) => x.id.includes(TARGET));
for (const doc of mine) {
  const d = doc.data() || {};
  console.log("\n참가자 문서", doc.id, JSON.stringify({ nickname: d.nickname, joinedAt: d.joinedAt, updatedAt: d.updatedAt }));
}
process.exit(0);