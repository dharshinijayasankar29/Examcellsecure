import { Client, Account, Databases, Storage, ID, Query } from 'appwrite';

export const APPWRITE_CONFIG = {
  endpoint: import.meta.env.VITE_APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1',
  projectId: import.meta.env.VITE_APPWRITE_PROJECT_ID || '6aaff268003934c70324',
  databaseId: import.meta.env.VITE_APPWRITE_DATABASE_ID || '6b16b46f00122095fae4',
  bucketId: import.meta.env.VITE_APPWRITE_BUCKET_ID || 'examcell_documents',
  collections: {
    users: import.meta.env.VITE_APPWRITE_COL_USERS || 'users_profile',
    subjects: import.meta.env.VITE_APPWRITE_COL_SUBJECTS || 'subjects',
    questions: import.meta.env.VITE_APPWRITE_COL_QUESTIONS || 'questions',
    examinations: import.meta.env.VITE_APPWRITE_COL_EXAMINATIONS || 'examinations',
    blueprints: import.meta.env.VITE_APPWRITE_COL_BLUEPRINTS || 'blueprints',
    papers: import.meta.env.VITE_APPWRITE_COL_PAPERS || 'exam_papers',
    materials: import.meta.env.VITE_APPWRITE_COL_MATERIALS || 'study_materials',
    auditLogs: import.meta.env.VITE_APPWRITE_COL_AUDIT_LOGS || 'audit_logs',
    notifications: import.meta.env.VITE_APPWRITE_COL_NOTIFICATIONS || 'notifications'
  }
};

export const AI_SERVER_URL = import.meta.env.VITE_AI_SERVER_URL || '/api';

export function isAppwriteConfigured(): boolean {
  return Boolean(
    APPWRITE_CONFIG.endpoint &&
      APPWRITE_CONFIG.projectId &&
      APPWRITE_CONFIG.databaseId
  );
}

const client = new Client();
if (APPWRITE_CONFIG.endpoint && APPWRITE_CONFIG.projectId) {
  client.setEndpoint(APPWRITE_CONFIG.endpoint).setProject(APPWRITE_CONFIG.projectId);
}

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);
export { client, ID, Query };
