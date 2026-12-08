// 동백 사진 스토리지 I/O — firebase-admin 사용(서버 전용). 춘백 패턴을 그대로 따른다.
// 읽기는 download token URL, 쓰기는 Admin SDK만(storage.rules에서 write:false).

const { getStorage } = require("firebase-admin/storage");
const crypto = require("node:crypto");

function buildStorageDownloadUrl(bucketName, storagePath, downloadToken) {
  const encoded = encodeURIComponent(storagePath);
  const emulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  if (emulatorHost) {
    return `http://${emulatorHost}/v0/b/${bucketName}/o/${encoded}?alt=media&token=${downloadToken}`;
  }
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encoded}?alt=media&token=${downloadToken}`;
}

function resolveStorageBucket() {
  const storage = getStorage();
  if (process.env.FIREBASE_STORAGE_BUCKET) return storage.bucket(process.env.FIREBASE_STORAGE_BUCKET);
  const projectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT;
  if (projectId) return storage.bucket(`${projectId}.firebasestorage.app`);
  return storage.bucket();
}

async function savePhotoToStorage(bucket, storagePath, buffer) {
  const downloadToken = crypto.randomUUID();
  const file = bucket.file(storagePath);
  await file.save(buffer, {
    metadata: {
      contentType: "image/jpeg",
      cacheControl: "public, max-age=31536000",
      metadata: { firebaseStorageDownloadTokens: downloadToken },
    },
    resumable: false,
  });
  return buildStorageDownloadUrl(bucket.name, storagePath, downloadToken);
}

module.exports = { buildStorageDownloadUrl, resolveStorageBucket, savePhotoToStorage };
