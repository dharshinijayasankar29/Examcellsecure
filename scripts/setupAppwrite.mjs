import 'dotenv/config';
import { Client, Databases, Storage, Users, ID, Permission, Role } from 'node-appwrite';

const endpoint = process.env.VITE_APPWRITE_ENDPOINT;
const projectId = process.env.VITE_APPWRITE_PROJECT_ID;
const databaseId = process.env.VITE_APPWRITE_DATABASE_ID;
const apiKey = process.env.APPWRITE_API_KEY;
const bucketId = process.env.VITE_APPWRITE_BUCKET_ID || 'examcell_documents';

if (!endpoint || !projectId || !databaseId || !apiKey) {
  console.error('Missing required Appwrite environment variables in .env');
  process.exit(1);
}

const client = new Client()
  .setEndpoint(endpoint)
  .setProject(projectId)
  .setKey(apiKey);

const databases = new Databases(client);
const storage = new Storage(client);
const usersApi = new Users(client);

// Fallback unauthenticated client (works when API key omits documents.read/write on Role.any() collections)
const publicClient = new Client()
  .setEndpoint(endpoint)
  .setProject(projectId);
const publicDatabases = new Databases(publicClient);

const anyPerms = [
  Permission.read(Role.any()),
  Permission.create(Role.any()),
  Permission.update(Role.any()),
  Permission.delete(Role.any())
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureCollection(collectionId, name, attrs) {
  let exists = false;
  try {
    await databases.getCollection(databaseId, collectionId);
    exists = true;
    console.log(`[collection] Exists: ${collectionId}`);
  } catch (err) {
    if (err.code !== 404) throw err;
  }

  if (!exists) {
    await databases.createCollection(databaseId, collectionId, name, anyPerms, false, true);
    console.log(`[collection] Created: ${collectionId}`);
  }

  const existingAttrs = await databases.listAttributes(databaseId, collectionId);
  const existingKeys = new Set(existingAttrs.attributes.map((a) => a.key));

  for (const attr of attrs) {
    if (existingKeys.has(attr.key)) continue;
    try {
      if (attr.type === 'string') {
        await databases.createStringAttribute(
          databaseId,
          collectionId,
          attr.key,
          attr.size || 255,
          Boolean(attr.required),
          attr.default ?? undefined,
          Boolean(attr.array)
        );
      } else if (attr.type === 'integer') {
        await databases.createIntegerAttribute(
          databaseId,
          collectionId,
          attr.key,
          Boolean(attr.required),
          attr.min ?? undefined,
          attr.max ?? undefined,
          attr.default ?? undefined,
          Boolean(attr.array)
        );
      } else if (attr.type === 'boolean') {
        await databases.createBooleanAttribute(
          databaseId,
          collectionId,
          attr.key,
          Boolean(attr.required),
          attr.default ?? undefined,
          Boolean(attr.array)
        );
      }
      console.log(`  + attr ${collectionId}.${attr.key}`);
    } catch (err) {
      if (err.code !== 409) {
        console.error(`  ! Failed attr ${collectionId}.${attr.key}:`, err.message);
      }
    }
  }

  // Wait until all attributes are available
  for (let attempt = 0; attempt < 30; attempt++) {
    const res = await databases.listAttributes(databaseId, collectionId);
    const pending = res.attributes.filter((a) => a.status !== 'available');
    if (pending.length === 0) break;
    await sleep(1000);
  }
}

async function ensureBucket() {
  try {
    await storage.getBucket(bucketId);
    console.log(`[bucket] Exists: ${bucketId}`);
  } catch (err) {
    if (err.code !== 404) throw err;
    await storage.createBucket(
      bucketId,
      'ExamCell Documents & Study Materials',
      anyPerms,
      false,
      true,
      30 * 1024 * 1024,
      ['pdf', 'docx', 'doc', 'txt', 'csv', 'xlsx', 'xls', 'md', 'json']
    );
    console.log(`[bucket] Created: ${bucketId}`);
  }
}

async function upsertDoc(collectionId, docId, data) {
  for (const db of [databases, publicDatabases]) {
    try {
      await db.getDocument(databaseId, collectionId, docId);
      return;
    } catch (err) {
      if (err.code === 404) {
        try {
          await db.createDocument(databaseId, collectionId, docId, data);
          return;
        } catch (createErr) {
          if (createErr.type === 'general_unauthorized_scope') continue;
          throw createErr;
        }
      }
      if (err.type === 'general_unauthorized_scope') continue;
      throw err;
    }
  }
}

async function ensureAuthUser(user) {
  try {
    const list = await usersApi.list([], user.email);
    if (list.users.some((u) => u.email.toLowerCase() === user.email.toLowerCase())) {
      return;
    }
  } catch {
    // ignore search fallback
  }
  try {
    await usersApi.create(user.authId, user.email, undefined, user.password, user.name);
    console.log(`[auth] Created user: ${user.email}`);
  } catch (err) {
    if (err.code !== 409) {
      console.warn(`[auth] Skipped ${user.email}: ${err.message}`);
    }
  }
}

async function run() {
  console.log('Provisioning Appwrite schema for ExamCell...');
  await ensureBucket();

  await ensureCollection('users_profile', 'Users Profile', [
    { key: 'userId', type: 'string', size: 64, required: true },
    { key: 'name', type: 'string', size: 150, required: true },
    { key: 'email', type: 'string', size: 180, required: true },
    { key: 'role', type: 'string', size: 32, required: true },
    { key: 'department', type: 'string', size: 180, required: true },
    { key: 'designation', type: 'string', size: 180, required: false },
    { key: 'avatarUrl', type: 'string', size: 500, required: false },
    { key: 'defaultTab', type: 'string', size: 64, required: false },
    { key: 'phone', type: 'string', size: 40, required: false },
    { key: 'status', type: 'string', size: 32, required: false }
  ]);

  await ensureCollection('subjects', 'Subjects & Syllabus', [
    { key: 'code', type: 'string', size: 32, required: true },
    { key: 'name', type: 'string', size: 200, required: true },
    { key: 'department', type: 'string', size: 150, required: true },
    { key: 'semester', type: 'integer', required: true },
    { key: 'regulation', type: 'string', size: 32, required: true },
    { key: 'totalQuestions', type: 'integer', required: true },
    { key: 'unitsJson', type: 'string', size: 65000, required: true }
  ]);

  await ensureCollection('questions', 'Question Bank', [
    { key: 'questionCode', type: 'string', size: 64, required: true },
    { key: 'subjectCode', type: 'string', size: 32, required: true },
    { key: 'subjectName', type: 'string', size: 200, required: true },
    { key: 'unit', type: 'integer', required: true },
    { key: 'unitTitle', type: 'string', size: 255, required: true },
    { key: 'text', type: 'string', size: 4000, required: true },
    { key: 'marks', type: 'integer', required: true },
    { key: 'type', type: 'string', size: 64, required: true },
    { key: 'difficulty', type: 'string', size: 32, required: true },
    { key: 'importance', type: 'string', size: 32, required: true },
    { key: 'bloom', type: 'string', size: 32, required: true },
    { key: 'co', type: 'string', size: 32, required: true },
    { key: 'topic', type: 'string', size: 255, required: true },
    { key: 'noveltyScore', type: 'integer', required: true },
    { key: 'duplicateRisk', type: 'string', size: 32, required: true },
    { key: 'source', type: 'string', size: 120, required: true },
    { key: 'status', type: 'string', size: 32, required: true },
    { key: 'createdAt', type: 'string', size: 64, required: true },
    { key: 'author', type: 'string', size: 120, required: true }
  ]);

  await ensureCollection('examinations', 'Examinations', [
    { key: 'examCode', type: 'string', size: 64, required: true },
    { key: 'title', type: 'string', size: 255, required: true },
    { key: 'subjectCode', type: 'string', size: 32, required: true },
    { key: 'subjectName', type: 'string', size: 200, required: true },
    { key: 'department', type: 'string', size: 150, required: true },
    { key: 'semester', type: 'integer', required: true },
    { key: 'regulation', type: 'string', size: 32, required: true },
    { key: 'examDate', type: 'string', size: 64, required: true },
    { key: 'durationMinutes', type: 'integer', required: true },
    { key: 'maxMarks', type: 'integer', required: true },
    { key: 'status', type: 'string', size: 64, required: true },
    { key: 'createdDate', type: 'string', size: 64, required: true },
    { key: 'assignedFaculty', type: 'string', size: 150, required: true }
  ]);

  await ensureCollection('blueprints', 'Examination Blueprints', [
    { key: 'examId', type: 'string', size: 64, required: true },
    { key: 'subjectCode', type: 'string', size: 32, required: true },
    { key: 'examDate', type: 'string', size: 64, required: false },
    { key: 'durationHours', type: 'string', size: 64, required: false },
    { key: 'partsJson', type: 'string', size: 65000, required: true },
    { key: 'difficultySplitJson', type: 'string', size: 2000, required: true },
    { key: 'bloomSplitJson', type: 'string', size: 2000, required: true },
    { key: 'unitDistributionJson', type: 'string', size: 4000, required: true },
    { key: 'status', type: 'string', size: 32, required: true },
    { key: 'updatedAt', type: 'string', size: 64, required: true }
  ]);

  await ensureCollection('exam_papers', 'Examination Papers', [
    { key: 'paperCode', type: 'string', size: 64, required: true },
    { key: 'examId', type: 'string', size: 64, required: true },
    { key: 'subjectCode', type: 'string', size: 32, required: true },
    { key: 'subjectName', type: 'string', size: 200, required: true },
    { key: 'semester', type: 'integer', required: true },
    { key: 'regulation', type: 'string', size: 32, required: true },
    { key: 'examDate', type: 'string', size: 64, required: true },
    { key: 'durationHours', type: 'string', size: 64, required: true },
    { key: 'maxMarks', type: 'integer', required: true },
    { key: 'version', type: 'string', size: 32, required: true },
    { key: 'status', type: 'string', size: 32, required: true },
    { key: 'questionsJson', type: 'string', size: 65000, required: true },
    { key: 'createdDate', type: 'string', size: 64, required: true },
    { key: 'reviewer1Json', type: 'string', size: 2000, required: true },
    { key: 'reviewer2Json', type: 'string', size: 2000, required: true },
    { key: 'lockedBy', type: 'string', size: 120, required: false },
    { key: 'lockedAt', type: 'string', size: 64, required: false },
    { key: 'securityHash', type: 'string', size: 128, required: false }
  ]);

  await ensureCollection('study_materials', 'Study Materials & Reference Docs', [
    { key: 'subjectCode', type: 'string', size: 32, required: true },
    { key: 'unit', type: 'integer', required: false },
    { key: 'materialType', type: 'string', size: 64, required: true },
    { key: 'fileName', type: 'string', size: 255, required: true },
    { key: 'fileId', type: 'string', size: 64, required: false },
    { key: 'mimeType', type: 'string', size: 120, required: false },
    { key: 'extractedText', type: 'string', size: 65000, required: true },
    { key: 'summary', type: 'string', size: 4000, required: false },
    { key: 'uploadedBy', type: 'string', size: 120, required: true },
    { key: 'uploadedAt', type: 'string', size: 64, required: true }
  ]);

  await ensureCollection('audit_logs', 'Security & Audit Logs', [
    { key: 'logCode', type: 'string', size: 64, required: true },
    { key: 'timestamp', type: 'string', size: 64, required: true },
    { key: 'user', type: 'string', size: 150, required: true },
    { key: 'role', type: 'string', size: 32, required: true },
    { key: 'action', type: 'string', size: 120, required: true },
    { key: 'module', type: 'string', size: 120, required: true },
    { key: 'objectRef', type: 'string', size: 120, required: true },
    { key: 'status', type: 'string', size: 32, required: true },
    { key: 'ipAddress', type: 'string', size: 64, required: true }
  ]);

  await ensureCollection('notifications', 'Notifications', [
    { key: 'notifCode', type: 'string', size: 64, required: true },
    { key: 'title', type: 'string', size: 200, required: true },
    { key: 'message', type: 'string', size: 1000, required: true },
    { key: 'timestamp', type: 'string', size: 64, required: true },
    { key: 'type', type: 'string', size: 32, required: true },
    { key: 'read', type: 'boolean', required: true },
    { key: 'actionLink', type: 'string', size: 120, required: false }
  ]);

  console.log('Appwrite clean schema provisioned successfully (zero dummy seed data).');
}

run().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});
