import {
  APPWRITE_CONFIG,
  AI_SERVER_URL,
  account,
  databases,
  ID,
  Query,
  isAppwriteConfigured
} from '../lib/appwrite';
import type {
  User,
  Role,
  Subject,
  Question,
  Examination,
  ExaminationBlueprint,
  ExaminationPaper,
  StudyMaterial,
  StudyMaterialType,
  AuditLog,
  NotificationItem,
  AiProviderConfig,
  AiProviderStatus
} from '../types';

const { databaseId, collections } = APPWRITE_CONFIG;

function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loginWithAppwrite(
  email: string,
  password: string
): Promise<{ ok: boolean; user?: User; error?: string }> {
  if (!isAppwriteConfigured()) {
    return { ok: false, error: 'Appwrite is not configured.' };
  }
  try {
    try {
      await account.deleteSession('current');
    } catch {
      // No active session
    }
    await account.createEmailPasswordSession(email, password);
    const authUser = await account.get();

    const profileRes = await databases.listDocuments(databaseId, collections.users, [
      Query.equal('email', email.toLowerCase()),
      Query.limit(1)
    ]);
    const p = profileRes.documents[0] as Record<string, any> | undefined;

    if (p) {
      return {
        ok: true,
        user: {
          id: p.userId || authUser.$id,
          name: p.name || authUser.name,
          email: p.email || authUser.email,
          role: p.role as Role,
          department: p.department || 'Examination Cell',
          designation: p.designation || 'Staff Member',
          avatarUrl: p.avatarUrl || ''
        }
      };
    }

    return {
      ok: true,
      user: {
        id: authUser.$id,
        name: authUser.name || email.split('@')[0],
        email: authUser.email,
        role: 'FACULTY',
        department: 'Academic Department',
        designation: 'Faculty Member'
      }
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Invalid email or password.' };
  }
}

export async function registerUserWithAppwrite(params: {
  name: string;
  email: string;
  password: string;
  role: Role;
  department: string;
  designation: string;
}): Promise<{ ok: boolean; user?: User; error?: string }> {
  if (!isAppwriteConfigured()) {
    return { ok: false, error: 'Appwrite is not configured.' };
  }
  try {
    const cleanEmail = params.email.trim().toLowerCase();
    try {
      await account.deleteSession('current');
    } catch {
      // ignore
    }
    const created = await account.create(ID.unique(), cleanEmail, params.password, params.name.trim());
    await account.createEmailPasswordSession(cleanEmail, params.password);

    const profileData = {
      userId: created.$id,
      name: params.name.trim(),
      email: cleanEmail,
      role: params.role,
      department: params.department.trim() || 'Academic Department',
      designation: params.designation.trim() || params.role,
      avatarUrl: '',
      defaultTab: 'dashboard',
      phone: '',
      status: 'Active'
    };

    await databases.createDocument(databaseId, collections.users, ID.unique(), profileData);

    return {
      ok: true,
      user: {
        id: created.$id,
        name: profileData.name,
        email: profileData.email,
        role: profileData.role,
        department: profileData.department,
        designation: profileData.designation
      }
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Registration failed.' };
  }
}

export async function getActiveAppwriteUser(): Promise<User | null> {
  if (!isAppwriteConfigured()) return null;
  try {
    const authUser = await account.get();
    const profileRes = await databases.listDocuments(databaseId, collections.users, [
      Query.equal('email', authUser.email.toLowerCase()),
      Query.limit(1)
    ]);
    const p = profileRes.documents[0] as Record<string, any> | undefined;
    if (p) {
      return {
        id: p.userId || authUser.$id,
        name: p.name || authUser.name,
        email: p.email || authUser.email,
        role: p.role as Role,
        department: p.department || 'Academic Department',
        designation: p.designation || p.role,
        avatarUrl: p.avatarUrl || ''
      };
    }
    return {
      id: authUser.$id,
      name: authUser.name || authUser.email.split('@')[0],
      email: authUser.email,
      role: 'FACULTY',
      department: 'Academic Department',
      designation: 'Faculty Member'
    };
  } catch {
    return null;
  }
}

export async function createSubjectInAppwrite(subject: Subject): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const docId = subject.code.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const existing = await databases.listDocuments(databaseId, collections.subjects, [
    Query.equal('code', subject.code),
    Query.limit(1)
  ]);
  const payload = {
    code: subject.code.toUpperCase().trim(),
    name: subject.name.trim(),
    department: subject.department.trim(),
    semester: subject.semester,
    regulation: subject.regulation.trim(),
    totalQuestions: subject.totalQuestions || 0,
    unitsJson: JSON.stringify(subject.units)
  };
  if (existing.documents[0]) {
    await databases.updateDocument(databaseId, collections.subjects, existing.documents[0].$id, payload);
  } else {
    await databases.createDocument(databaseId, collections.subjects, docId || ID.unique(), payload);
  }
}

export async function logoutAppwriteSession(): Promise<void> {
  if (!isAppwriteConfigured()) return;
  try {
    await account.deleteSession('current');
  } catch {
    // ignore if no active session
  }
}

export async function fetchAllInitialData(): Promise<{
  connected: boolean;
  users: User[];
  subjects: Subject[];
  questions: Question[];
  examinations: Examination[];
  blueprint: ExaminationBlueprint | null;
  papers: ExaminationPaper[];
  materials: StudyMaterial[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
}> {
  if (!isAppwriteConfigured()) {
    return {
      connected: false,
      users: [],
      subjects: [],
      questions: [],
      examinations: [],
      blueprint: null,
      papers: [],
      materials: [],
      auditLogs: [],
      notifications: []
    };
  }

  const [
    usersRes,
    subjectsRes,
    questionsRes,
    examsRes,
    blueprintsRes,
    papersRes,
    materialsRes,
    logsRes,
    notifsRes
  ] = await Promise.all([
    databases.listDocuments(databaseId, collections.users, [Query.limit(50)]),
    databases.listDocuments(databaseId, collections.subjects, [Query.limit(50)]),
    databases.listDocuments(databaseId, collections.questions, [Query.limit(200), Query.orderDesc('$createdAt')]),
    databases.listDocuments(databaseId, collections.examinations, [Query.limit(50)]),
    databases.listDocuments(databaseId, collections.blueprints, [Query.limit(20), Query.orderDesc('$updatedAt')]),
    databases.listDocuments(databaseId, collections.papers, [Query.limit(20), Query.orderDesc('$createdAt')]),
    databases.listDocuments(databaseId, collections.materials, [Query.limit(100), Query.orderDesc('$createdAt')]),
    databases.listDocuments(databaseId, collections.auditLogs, [Query.limit(50), Query.orderDesc('$createdAt')]),
    databases.listDocuments(databaseId, collections.notifications, [Query.limit(50), Query.orderDesc('$createdAt')])
  ]);

  const users: User[] = usersRes.documents.map((d: Record<string, any>) => ({
    id: d.userId || d.$id,
    name: d.name,
    email: d.email,
    role: d.role,
    department: d.department,
    designation: d.designation,
    avatarUrl: d.avatarUrl
  }));

  const subjects: Subject[] = subjectsRes.documents.map((d: Record<string, any>) => ({
    code: d.code,
    name: d.name,
    department: d.department,
    semester: d.semester,
    regulation: d.regulation,
    totalQuestions: d.totalQuestions,
    units: safeJsonParse(d.unitsJson, [])
  }));

  const questions: Question[] = questionsRes.documents.map((d: Record<string, any>) => ({
    id: d.questionCode || d.$id,
    subjectCode: d.subjectCode,
    subjectName: d.subjectName,
    unit: d.unit,
    unitTitle: d.unitTitle,
    text: d.text,
    marks: d.marks,
    type: d.type,
    difficulty: d.difficulty,
    importance: d.importance,
    bloom: d.bloom,
    co: d.co,
    topic: d.topic,
    noveltyScore: d.noveltyScore,
    duplicateRisk: d.duplicateRisk,
    source: d.source,
    status: d.status,
    createdAt: d.createdAt,
    author: d.author
  }));

  const examinations: Examination[] = examsRes.documents.map((d: Record<string, any>) => ({
    id: d.examCode || d.$id,
    title: d.title,
    subjectCode: d.subjectCode,
    subjectName: d.subjectName,
    department: d.department,
    semester: d.semester,
    regulation: d.regulation,
    examDate: d.examDate,
    durationMinutes: d.durationMinutes,
    maxMarks: d.maxMarks,
    status: d.status,
    createdDate: d.createdDate,
    assignedFaculty: d.assignedFaculty
  }));

  const bpDoc: Record<string, any> | undefined = blueprintsRes.documents[0];
  const blueprint: ExaminationBlueprint | null = bpDoc
    ? {
        examId: bpDoc.examId,
        parts: safeJsonParse(bpDoc.partsJson, []),
        difficultySplit: safeJsonParse(bpDoc.difficultySplitJson, { easy: 20, moderate: 50, hard: 30 }),
        bloomSplit: safeJsonParse(bpDoc.bloomSplitJson, {
          remember: 10,
          understand: 20,
          apply: 30,
          analyze: 25,
          evaluate: 15
        }),
        unitDistribution: safeJsonParse(bpDoc.unitDistributionJson, []),
        status: bpDoc.status || 'Draft'
      }
    : null;

  const papers: ExaminationPaper[] = papersRes.documents.map((d: Record<string, any>) => ({
    id: d.paperCode || d.$id,
    examId: d.examId,
    subjectCode: d.subjectCode,
    subjectName: d.subjectName,
    semester: d.semester,
    regulation: d.regulation,
    examDate: d.examDate,
    durationHours: d.durationHours,
    maxMarks: d.maxMarks,
    version: d.version,
    status: d.status,
    questions: safeJsonParse(d.questionsJson, []),
    createdDate: d.createdDate,
    reviewer1: safeJsonParse(d.reviewer1Json, { name: 'Reviewer 1', status: 'Pending' }),
    reviewer2: safeJsonParse(d.reviewer2Json, { name: 'Reviewer 2', status: 'Pending' }),
    lockedBy: d.lockedBy || undefined,
    lockedAt: d.lockedAt || undefined,
    securityHash: d.securityHash || undefined
  }));

  const materials: StudyMaterial[] = materialsRes.documents.map((d: Record<string, any>) => ({
    id: d.$id,
    subjectCode: d.subjectCode,
    unit: d.unit ?? 0,
    materialType: d.materialType,
    fileName: d.fileName,
    fileId: d.fileId,
    mimeType: d.mimeType,
    extractedText: d.extractedText,
    summary: d.summary,
    uploadedBy: d.uploadedBy,
    uploadedAt: d.uploadedAt
  }));

  const auditLogs: AuditLog[] = logsRes.documents.map((d: Record<string, any>) => ({
    id: d.logCode || d.$id,
    timestamp: d.timestamp,
    user: d.user,
    role: d.role,
    action: d.action,
    module: d.module,
    objectRef: d.objectRef,
    status: d.status,
    ipAddress: d.ipAddress
  }));

  const notifications: NotificationItem[] = notifsRes.documents.map((d: Record<string, any>) => ({
    id: d.notifCode || d.$id,
    title: d.title,
    message: d.message,
    timestamp: d.timestamp,
    type: d.type,
    read: Boolean(d.read),
    actionLink: d.actionLink || undefined
  }));

  return {
    connected: true,
    users,
    subjects,
    questions,
    examinations,
    blueprint,
    papers,
    materials,
    auditLogs,
    notifications
  };
}

export async function createQuestionInAppwrite(q: Question): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const docId = q.id.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  await databases.createDocument(databaseId, collections.questions, docId || ID.unique(), {
    questionCode: q.id,
    subjectCode: q.subjectCode,
    subjectName: q.subjectName,
    unit: q.unit,
    unitTitle: q.unitTitle,
    text: q.text,
    marks: q.marks,
    type: q.type,
    difficulty: q.difficulty,
    importance: q.importance,
    bloom: q.bloom,
    co: q.co,
    topic: q.topic,
    noveltyScore: q.noveltyScore,
    duplicateRisk: q.duplicateRisk,
    source: q.source,
    status: q.status,
    createdAt: q.createdAt,
    author: q.author
  });
}

export async function updateQuestionInAppwrite(q: Question): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const list = await databases.listDocuments(databaseId, collections.questions, [
    Query.equal('questionCode', q.id),
    Query.limit(1)
  ]);
  const docId = list.documents[0]?.$id;
  if (!docId) return;
  await databases.updateDocument(databaseId, collections.questions, docId, {
    text: q.text,
    marks: q.marks,
    difficulty: q.difficulty,
    bloom: q.bloom,
    co: q.co,
    status: q.status,
    noveltyScore: q.noveltyScore,
    duplicateRisk: q.duplicateRisk
  });
}

export async function saveBlueprintInAppwrite(
  bp: ExaminationBlueprint & { subjectCode: string; examDate?: string; durationHours?: string }
): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const existing = await databases.listDocuments(databaseId, collections.blueprints, [
    Query.equal('subjectCode', bp.subjectCode),
    Query.limit(1)
  ]);
  const payload = {
    examId: bp.examId,
    subjectCode: bp.subjectCode,
    examDate: bp.examDate || '',
    durationHours: bp.durationHours || '3 Hours',
    partsJson: JSON.stringify(bp.parts),
    difficultySplitJson: JSON.stringify(bp.difficultySplit),
    bloomSplitJson: JSON.stringify(bp.bloomSplit),
    unitDistributionJson: JSON.stringify(bp.unitDistribution),
    status: bp.status,
    updatedAt: new Date().toISOString()
  };
  if (existing.documents[0]) {
    await databases.updateDocument(databaseId, collections.blueprints, existing.documents[0].$id, payload);
  } else {
    await databases.createDocument(databaseId, collections.blueprints, ID.unique(), payload);
  }
}

export async function syncPaperInAppwrite(paper: ExaminationPaper): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const existing = await databases.listDocuments(databaseId, collections.papers, [
    Query.equal('paperCode', paper.id),
    Query.limit(1)
  ]);
  const payload = {
    paperCode: paper.id,
    examId: paper.examId,
    subjectCode: paper.subjectCode,
    subjectName: paper.subjectName,
    semester: paper.semester,
    regulation: paper.regulation,
    examDate: paper.examDate,
    durationHours: paper.durationHours,
    maxMarks: paper.maxMarks,
    version: paper.version,
    status: paper.status,
    questionsJson: JSON.stringify(paper.questions),
    createdDate: paper.createdDate,
    reviewer1Json: JSON.stringify(paper.reviewer1),
    reviewer2Json: JSON.stringify(paper.reviewer2),
    lockedBy: paper.lockedBy || '',
    lockedAt: paper.lockedAt || '',
    securityHash: paper.securityHash || ''
  };
  if (existing.documents[0]) {
    await databases.updateDocument(databaseId, collections.papers, existing.documents[0].$id, payload);
  } else {
    await databases.createDocument(databaseId, collections.papers, ID.unique(), payload);
  }
}

export async function createAuditLogInAppwrite(log: AuditLog): Promise<void> {
  if (!isAppwriteConfigured()) return;
  await databases.createDocument(databaseId, collections.auditLogs, ID.unique(), {
    logCode: log.id,
    timestamp: log.timestamp,
    user: log.user,
    role: log.role,
    action: log.action,
    module: log.module,
    objectRef: log.objectRef,
    status: log.status,
    ipAddress: log.ipAddress
  });
}

export async function markNotificationReadInAppwrite(notifCode: string): Promise<void> {
  if (!isAppwriteConfigured()) return;
  const list = await databases.listDocuments(databaseId, collections.notifications, [
    Query.equal('notifCode', notifCode),
    Query.limit(1)
  ]);
  if (list.documents[0]) {
    await databases.updateDocument(databaseId, collections.notifications, list.documents[0].$id, {
      read: true
    });
  }
}

export async function deleteMaterialInAppwrite(materialId: string): Promise<void> {
  if (!isAppwriteConfigured()) return;
  await databases.deleteDocument(databaseId, collections.materials, materialId);
}

// ── AI & File Processing Server Endpoints ─────────────────────────────────────

export async function fetchAiStatus(aiConfig: AiProviderConfig): Promise<AiProviderStatus | null> {
  try {
    const res = await fetch(`${AI_SERVER_URL}/ai/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aiConfig })
    });
    if (!res.ok) return null;
    return (await res.json()) as AiProviderStatus;
  } catch {
    return null;
  }
}

export async function saveSharedAiConfig(aiConfig: AiProviderConfig): Promise<AiProviderStatus | null> {
  try {
    const res = await fetch(`${AI_SERVER_URL}/ai/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aiConfig })
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (data.status || null) as AiProviderStatus | null;
  } catch {
    return null;
  }
}

export async function uploadStudyMaterialFile(params: {
  file: File;
  subjectCode: string;
  unit: number | 'all';
  materialType: StudyMaterialType;
  uploadedBy: string;
}): Promise<{
  material: StudyMaterial;
  extractedCharCount: number;
  candidateQuestions: Array<{
    text: string;
    unit: number;
    marks: number;
    type: Question['type'];
    difficulty: Question['difficulty'];
    bloom: Question['bloom'];
    co: string;
  }>;
}> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('subjectCode', params.subjectCode);
  formData.append('unit', String(params.unit));
  formData.append('materialType', params.materialType);
  formData.append('uploadedBy', params.uploadedBy);

  const res = await fetch(`${AI_SERVER_URL}/materials/upload`, {
    method: 'POST',
    body: formData
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Upload failed' }));
    throw new Error(err.error || 'Upload failed');
  }
  const data = await res.json();
  return {
    material: {
      id: data.material.$id || data.material.id,
      subjectCode: data.material.subjectCode,
      unit: data.material.unit ?? 0,
      materialType: data.material.materialType,
      fileName: data.material.fileName,
      fileId: data.material.fileId,
      mimeType: data.material.mimeType,
      extractedText: data.material.extractedText,
      summary: data.material.summary,
      uploadedBy: data.material.uploadedBy,
      uploadedAt: data.material.uploadedAt
    },
    extractedCharCount: data.extractedCharCount,
    candidateQuestions: data.candidateQuestions || []
  };
}

export async function analyzeQuestionApi(params: {
  text: string;
  subjectCode: string;
  subjectName: string;
  unit: number;
  existingQuestions: Question[];
  aiConfig: AiProviderConfig;
}) {
  const res = await fetch(`${AI_SERVER_URL}/ai/analyze-question`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) throw new Error('AI analysis request failed');
  return res.json();
}

export async function generatePaperApi(params: {
  subject: Subject;
  selectedUnits: number[];
  blueprint: ExaminationBlueprint & { examDate?: string; durationHours?: string };
  noveltySetting: string;
  questionBank: Question[];
  studyMaterials: StudyMaterial[];
  generatedBy: string;
  aiConfig: AiProviderConfig;
}) {
  const res = await fetch(`${AI_SERVER_URL}/ai/generate-paper`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Paper generation failed' }));
    throw new Error(err.error || 'Paper generation failed');
  }
  return res.json();
}

export async function regenerateQuestionApi(params: {
  question: Question;
  reason: string;
  customInstruction?: string;
  existingQuestions: Question[];
  aiConfig: AiProviderConfig;
}) {
  const res = await fetch(`${AI_SERVER_URL}/ai/regenerate-question`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) throw new Error('Regenerate failed');
  return res.json();
}
