#!/usr/bin/env node
// 동백 시즌 '앱 활동 데이터' 초기화 — 0주차 개막 전에 테스트 잔재를 지운다.
//
// 지우는 것(앱이 만든 활동 데이터):
//   dongbaek_pins(앱 등록/PIN) · dongbaek_attendance(출석) · dongbaek_distance(거리)
//   · dongbaek_exceptions(예외) · dongbaek_photos(사진) · dongbaek_records(기록)
//   · dongbaek_snapshots(스냅샷) · dongbaek_fines(벌금)
//   · dongbaek_garmin_tokens / dongbaek_garmin_pkce / dongbaek_garmin_activities(가민 연동)
// 남기는 것: dongbaek_participants(시즌 참가자 명단) · dongbaek_slots · members(클럽 명단) · 시즌 설정
//
// 사용법:
//   node scripts/dongbaek-reset-data.mjs            # 미리보기(쓰기 없음)
//   node scripts/dongbaek-reset-data.mjs --apply    # 실제 삭제
// 자격증명: GOOGLE_APPLICATION_CREDENTIALS (서비스 계정 JSON 경로)

import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APPLY = process.argv.includes("--apply");
const PROJECT = "dmc-attendance";

// 앱이 만든 활동 데이터 — 지운다.
const WIPE = [
  "dongbaek_pins",
  "dongbaek_attendance",
  "dongbaek_distance",
  "dongbaek_exceptions",
  "dongbaek_photos",
  "dongbaek_records",
  "dongbaek_snapshots",
  "dongbaek_fines",
  "dongbaek_garmin_tokens",
  "dongbaek_garmin_pkce",
  "dongbaek_garmin_activities",
];
// 살아 있어야 하는 것 — 참고용으로 개수만 보여준다.
const KEEP = ["dongbaek_participants", "dongbaek_slots", "members"];

initializeApp({ credential: applicationDefault(), projectId: PROJECT });
const db = getFirestore();

const countOf = async (name) => {
  try {
    const snap = await db.collection(name).count().get();
    return snap.data().count;
  } catch (_) {
    const snap = await db.collection(name).get();
    return snap.size;
  }
};

const main = async () => {
  console.log(`동백 데이터 초기화 — ${APPLY ? "실제 삭제" : "미리보기(쓰기 없음)"}\n`);
  let total = 0;
  console.log("지울 것:");
  for (const name of WIPE) {
    const n = await countOf(name);
    total += n;
    console.log(`  · ${name.padEnd(28)} ${n}건`);
  }
  console.log("\n남길 것:");
  for (const name of KEEP) {
    console.log(`  · ${name.padEnd(28)} ${await countOf(name)}건`);
  }
  console.log(`\n합계 ${total}건`);

  if (!APPLY) {
    console.log("\n미리보기입니다 — 아무것도 지우지 않았습니다. 실제로 지우려면 --apply 를 붙여 다시 실행하세요.");
    return;
  }
  if (total === 0) {
    console.log("\n지울 게 없습니다.");
    return;
  }

  console.log("\n삭제 중...");
  let deleted = 0;
  for (const name of WIPE) {
    const snap = await db.collection(name).get();
    let batch = db.batch();
    let n = 0;
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
      n += 1;
      if (n % 400 === 0) {
        await batch.commit();
        batch = db.batch();
      }
    }
    if (n % 400 !== 0) await batch.commit();
    deleted += n;
    if (n) console.log(`  ✓ ${name} — ${n}건 삭제`);
  }
  console.log(`\n완료 — ${deleted}건 삭제`);
};

main().catch((err) => {
  console.error("오류:", err.message || err);
  process.exit(1);
});
