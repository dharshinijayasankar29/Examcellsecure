import 'dotenv/config';
import { Client, Databases, Storage, Users, Query } from 'node-appwrite';

const endpoint = process.env.VITE_APPWRITE_ENDPOINT;
const projectId = process.env.VITE_APPWRITE_PROJECT_ID;
const databaseId = process.env.VITE_APPWRITE_DATABASE_ID;
const bucketId = process.env.VITE_APPWRITE_BUCKET_ID || 'examcell_documents';
const apiKey = process.env.APPWRITE_API_KEY;

const adminClient = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const adminDb = new Databases(adminClient);
const adminStorage = new Storage(adminClient);
const adminUsers = new Users(adminClient);

const publicClient = new Client().setEndpoint(endpoint).setProject(projectId);
const publicDb = new Databases(publicClient);
const publicStorage = new Storage(publicClient);

async function runDb(fn) {
  try {
    return await fn(adminDb);
  } catch (err) {
    if (err?.type === 'general_unauthorized_scope') return await fn(publicDb);
    throw err;
  }
}

async function runStorage(fn) {
  try {
    return await fn(adminStorage);
  } catch (err) {
    if (err?.type === 'general_unauthorized_scope') return await fn(publicStorage);
    throw err;
  }
}

const collections = [
  'users_profile',
  'subjects',
  'questions',
  'examinations',
  'blueprints',
  'exam_papers',
  'study_materials',
  'audit_logs',
  'notifications'
];

async function clearAll() {
  console.log('Clearing all dummy documents from Appwrite...');

  for (const col of collections) {
    let totalDeleted = 0;
    while (true) {
      const res = await runDb((db) => db.listDocuments(databaseId, col, [Query.limit(100)]));
      if (!res.documents.length) break;
      for (const doc of res.documents) {
        await runDb((db) => db.deleteDocument(databaseId, col, doc.$id));
        totalDeleted += 1;
      }
    }
    console.log(`  - Cleared ${totalDeleted} docs from ${col}`);
  }

  try {
    const files = await runStorage((st) => st.listFiles(bucketId, [Query.limit(100)]));
    for (const f of files.files) {
      await runStorage((st) => st.deleteFile(bucketId, f.$id));
    }
    console.log(`  - Cleared ${files.files.length} files from storage bucket ${bucketId}`);
  } catch (err) {
    console.warn('Storage clear skipped:', err.message);
  }

  const demoAuthIds = ['usr_adm_001', 'usr_hod_002', 'usr_fac_003', 'usr_rev_004'];
  for (const uid of demoAuthIds) {
    try {
      await adminUsers.delete(uid);
      console.log(`  - Removed demo Auth user ${uid}`);
    } catch {
      // ignore if not found
    }
  }

  console.log('Clean slate ready! Zero dummy data remains in Appwrite.');
}

clearAll().catch((err) => {
  console.error('Clear failed:', err);
  process.exit(1);
});
