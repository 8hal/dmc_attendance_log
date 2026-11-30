#!/usr/bin/env node
// Firestore 데이터 JSON 내보내기 (HERMES 이관용)
// 실행: node scripts/export-firestore.mjs

import { initializeApp, applicationDefault, certs } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const PROJECT_ID = "dmc-attendance";
const EXPORT_COLLECTIONS = [
  "members",
  "dongbaek_participants",
  "dongbaek_attendance",
  "dongbaek_exceptions",
  "dongbaek_records",
  "dongbaek_slots",
  "dongbaek_garmin_tokens",
  "chunbaek_attendance",
  "chunbaek_season_config",
  "chunbaek_exception_requests",
  "chunbaek_slots",
  "race_results",
  "race_events",
  "events",
  "attendance",
];

async function exportCollection(db, name) {
  console.error(`Exporting ${name}...`);
  const snapshot = await db.collection(name).get();
  const docs = [];
  snapshot.forEach((doc) => {
    docs.push({ id: doc.id, data: doc.data() });
  });
  return { collection: name, documentCount: docs.length, documents: docs };
}

async function main() {
  process.env.GCLOUD_PROJECT = PROJECT_ID;
  const app = initializeApp({ projectId: PROJECT_ID });
  const db = getFirestore(app);

  const results = [];
  for (const name of EXPORT_COLLECTIONS) {
    try {
      const result = await exportCollection(db, name);
      results.push(result);
    } catch (err) {
      console.error(`Failed to export ${name}: ${err.message}`);
    }
  }

  const exportData = {
    exportedAt: new Date().toISOString(),
    projectId: PROJECT_ID,
    totalCollections: results.length,
    collections: results,
  };

  const fs = await import("fs");
  const path = `./data/firestore-export-${new Date().toISOString().slice(0, 10)}.json`;
  await fs.writeFile(path, JSON.stringify(exportData, null, 2), "utf-8");
  console.log(`\n✅ Exported ${results.length} collections to ${path}`);
  console.log(`Total documents: ${results.reduce((s, r) => s + r.documentCount, 0)}`);
}

main().catch(console.error);