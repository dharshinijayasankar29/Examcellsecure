import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import { Client, Databases, Storage, ID, Query } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { extractTextFromBuffer, parseCandidateQuestionsFromText } from './documentParser.mjs';
import {
  checkAiProvidersStatus,
  analyzeQuestionWithAI,
  generatePaperWithAI,
  regenerateSingleQuestionWithAI
} from './aiEngine.mjs';

const app = express();
const PORT = Number(process.env.AI_SERVER_PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

const endpoint = process.env.VITE_APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1';
const projectId = process.env.VITE_APPWRITE_PROJECT_ID || '6aaff268003934c70324';
const databaseId = process.env.VITE_APPWRITE_DATABASE_ID || '6b16b46f00122095fae4';
const bucketId = process.env.VITE_APPWRITE_BUCKET_ID || 'examcell_documents';
const apiKey = process.env.APPWRITE_API_KEY || '';

const serverClient = new Client().setEndpoint(endpoint).setProject(projectId);
if (apiKey) serverClient.setKey(apiKey);
const serverDb = new Databases(serverClient);
const serverStorage = new Storage(serverClient);

const publicClient = new Client().setEndpoint(endpoint).setProject(projectId);
const publicDb = new Databases(publicClient);
const publicStorage = new Storage(publicClient);

async function runDbOp(fn) {
  try {
    return await fn(serverDb);
  } catch (err) {
    if (err?.type === 'general_unauthorized_scope') {
      return await fn(publicDb);
    }
    throw err;
  }
}

async function runStorageOp(fn) {
  try {
    return await fn(serverStorage);
  } catch (err) {
    if (err?.type === 'general_unauthorized_scope') {
      return await fn(publicStorage);
    }
    throw err;
  }
}

async function fetchSubjectMaterials(subjectCode) {
  if (!databaseId || !projectId) return [];
  try {
    const res = await runDbOp((db) =>
      db.listDocuments(databaseId, 'study_materials', [
        Query.equal('subjectCode', subjectCode),
        Query.limit(50)
      ])
    );
    return res.documents || [];
  } catch {
    return [];
  }
}

async function fetchSubjectQuestions(subjectCode) {
  if (!databaseId || !projectId) return [];
  try {
    const res = await runDbOp((db) =>
      db.listDocuments(databaseId, 'questions', [
        Query.equal('subjectCode', subjectCode),
        Query.limit(100)
      ])
    );
    return res.documents || [];
  } catch {
    return [];
  }
}

// Shared server-side AI configuration (allows Admin to configure Online AI for ALL users)
let sharedRuntimeAiConfig = {
  mode: process.env.AI_ROUTING_MODE || 'online-first',
  cloudProvider: process.env.CLOUD_AI_PROVIDER || 'groq',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:7b',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openrouterModel: process.env.OPENROUTER_MODEL || 'qwen/qwen-2.5-72b-instruct:free',
  enableZeroKeyOnline: process.env.ENABLE_ZERO_KEY_ONLINE_FALLBACK !== 'false'
};

function mergeAiConfig(clientConfig = {}) {
  return {
    ...sharedRuntimeAiConfig,
    ...Object.fromEntries(
      Object.entries(clientConfig || {}).filter(([, v]) => v !== '' && v !== undefined && v !== null)
    )
  };
}

app.get('/api/health', async (_req, res) => {
  const aiStatus = await checkAiProvidersStatus(sharedRuntimeAiConfig);
  res.json({
    ok: true,
    appwriteConfigured: Boolean(endpoint && projectId && databaseId),
    ai: aiStatus
  });
});

app.get('/api/ai/config', (_req, res) => {
  res.json({
    mode: sharedRuntimeAiConfig.mode,
    cloudProvider: sharedRuntimeAiConfig.cloudProvider,
    ollamaBaseUrl: sharedRuntimeAiConfig.ollamaBaseUrl,
    ollamaModel: sharedRuntimeAiConfig.ollamaModel,
    groqModel: sharedRuntimeAiConfig.groqModel,
    geminiModel: sharedRuntimeAiConfig.geminiModel,
    openrouterModel: sharedRuntimeAiConfig.openrouterModel,
    enableZeroKeyOnline: sharedRuntimeAiConfig.enableZeroKeyOnline,
    hasGroqKey: Boolean(sharedRuntimeAiConfig.groqApiKey),
    hasGeminiKey: Boolean(sharedRuntimeAiConfig.geminiApiKey),
    hasOpenrouterKey: Boolean(sharedRuntimeAiConfig.openrouterApiKey)
  });
});

app.post('/api/ai/config', async (req, res) => {
  sharedRuntimeAiConfig = mergeAiConfig(req.body?.aiConfig || req.body || {});
  const status = await checkAiProvidersStatus(sharedRuntimeAiConfig);
  res.json({ ok: true, status });
});

app.post('/api/ai/status', async (req, res) => {
  try {
    const status = await checkAiProvidersStatus(mergeAiConfig(req.body?.aiConfig));
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/materials/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Multer decodes multipart filenames as latin1 by default; recover UTF-8 characters cleanly
    const decodedName = (() => {
      try {
        const utf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return utf8.includes('\uFFFD') ? file.originalname : utf8;
      } catch {
        return file.originalname;
      }
    })();

    const subjectCode = String(req.body.subjectCode || 'CS3501');
    const unitRaw = req.body.unit;
    const unit = unitRaw && unitRaw !== 'all' ? Number(unitRaw) : 0;
    const materialType = String(req.body.materialType || 'question_bank');
    const uploadedBy = String(req.body.uploadedBy || 'Faculty');

    const extractedText = await extractTextFromBuffer(
      file.buffer,
      decodedName,
      file.mimetype
    );

    let fileId = '';
    if (projectId && bucketId) {
      try {
        const inputFile = InputFile.fromBuffer(file.buffer, decodedName);
        const uploadedFile = await runStorageOp((st) =>
          st.createFile(bucketId, ID.unique(), inputFile)
        );
        fileId = uploadedFile.$id;
      } catch (storageErr) {
        console.warn('Storage upload warning:', storageErr.message);
      }
    }

    const trimmedText = (extractedText || `[Uploaded file: ${decodedName}]`).slice(0, 64000);
    const summary = trimmedText.slice(0, 350).replace(/\s+/g, ' ');

    let savedDoc = null;
    if (projectId && databaseId) {
      savedDoc = await runDbOp((db) =>
        db.createDocument(databaseId, 'study_materials', ID.unique(), {
          subjectCode,
          unit,
          materialType,
          fileName: decodedName,
          fileId,
          mimeType: file.mimetype || 'application/octet-stream',
          extractedText: trimmedText,
          summary,
          uploadedBy,
          uploadedAt: new Date().toISOString()
        })
      );
    }

    const candidateQuestions =
      materialType === 'question_bank' || materialType === 'previous_paper'
        ? parseCandidateQuestionsFromText(trimmedText, unit || 1)
        : [];

    res.json({
      ok: true,
      material: savedDoc || {
        $id: `mat-${Date.now()}`,
        subjectCode,
        unit,
        materialType,
        fileName: decodedName,
        fileId,
        extractedText: trimmedText,
        summary,
        uploadedBy,
        uploadedAt: new Date().toISOString()
      },
      extractedCharCount: trimmedText.length,
      candidateQuestions
    });
  } catch (err) {
    console.error('Material upload error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/analyze-question', async (req, res) => {
  try {
    const { text, subjectCode, subjectName, unit, existingQuestions, aiConfig } = req.body;
    if (!text?.trim()) {
      return res.status(400).json({ error: 'Question text is required' });
    }
    const materials = await fetchSubjectMaterials(subjectCode);
    const dbQuestions = await fetchSubjectQuestions(subjectCode);
    const result = await analyzeQuestionWithAI({
      text,
      subjectCode,
      subjectName,
      unit: Number(unit) || 1,
      existingQuestions: [...dbQuestions, ...(existingQuestions || [])],
      studyMaterials: materials,
      aiConfig: mergeAiConfig(aiConfig)
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/generate-paper', async (req, res) => {
  try {
    const {
      subject,
      selectedUnits,
      blueprint,
      noveltySetting,
      questionBank = [],
      studyMaterials: clientMaterials = [],
      generatedBy = 'Exam Cell AI',
      aiConfig = {}
    } = req.body;

    if (!subject?.code) {
      return res.status(400).json({ error: 'Subject is required' });
    }

    const dbMaterials = await fetchSubjectMaterials(subject.code);
    const dbQuestions = await fetchSubjectQuestions(subject.code);

    const mergedMaterials = [
      ...dbMaterials,
      ...clientMaterials.filter((cm) => !dbMaterials.some((dm) => dm.fileName === cm.fileName))
    ];
    const mergedBank = [
      ...dbQuestions.map((d) => ({ ...d, id: d.questionCode || d.$id })),
      ...questionBank
    ];

    const result = await generatePaperWithAI({
      subject,
      selectedUnits,
      blueprint,
      noveltySetting,
      studyMaterials: mergedMaterials,
      questionBank: mergedBank,
      aiConfig: mergeAiConfig(aiConfig)
    });

    const paperCode = `PPR-${new Date().getFullYear()}-${subject.code}-${String(Math.floor(Math.random() * 900 + 100))}`;
    const securityHash = crypto
      .createHash('sha256')
      .update(`${paperCode}:${JSON.stringify(result.questions)}`)
      .digest('hex')
      .slice(0, 32);

    const paperPayload = {
      id: paperCode,
      examId: blueprint?.examId || `EXAM-${new Date().getFullYear()}-${subject.code}-01`,
      subjectCode: subject.code,
      subjectName: subject.name,
      semester: subject.semester || 5,
      regulation: subject.regulation || 'R2021',
      examDate: blueprint?.examDate || '14-NOV-2026',
      durationHours: blueprint?.durationHours || '3 Hours',
      maxMarks: result.actualBreakdown.totalMarks || 100,
      version: 'v1.0',
      status: 'Under Review',
      questions: result.questions,
      createdDate: new Date().toISOString().split('T')[0],
      reviewer1: { name: 'Dr. V. Sundaram (HOD CSE)', status: 'Pending' },
      reviewer2: { name: 'Prof. S. Meenakshi (Senior Reviewer)', status: 'Pending' },
      securityHash
    };

    if (projectId && databaseId) {
      try {
        await runDbOp((db) =>
          db.createDocument(databaseId, 'exam_papers', ID.unique(), {
            paperCode: paperPayload.id,
            examId: paperPayload.examId,
            subjectCode: paperPayload.subjectCode,
            subjectName: paperPayload.subjectName,
            semester: paperPayload.semester,
            regulation: paperPayload.regulation,
            examDate: paperPayload.examDate,
            durationHours: paperPayload.durationHours,
            maxMarks: paperPayload.maxMarks,
            version: paperPayload.version,
            status: paperPayload.status,
            questionsJson: JSON.stringify(paperPayload.questions),
            createdDate: paperPayload.createdDate,
            reviewer1Json: JSON.stringify(paperPayload.reviewer1),
            reviewer2Json: JSON.stringify(paperPayload.reviewer2),
            lockedBy: '',
            lockedAt: '',
            securityHash: paperPayload.securityHash
          })
        );
        await runDbOp((db) =>
          db.createDocument(databaseId, 'audit_logs', ID.unique(), {
            logCode: `LOG-${Date.now().toString().slice(-5)}`,
            timestamp: new Date().toLocaleString('en-GB', { hour12: false }),
            user: generatedBy,
            role: 'ADMIN',
            action: 'AI_PAPER_GENERATED',
            module: 'AI Generator',
            objectRef: paperCode,
            status: 'SUCCESS',
            ipAddress: req.ip || '127.0.0.1'
          })
        );
      } catch (saveErr) {
        console.warn('Appwrite save warning during paper generation:', saveErr.message);
      }
    }

    res.json({
      ok: true,
      paper: paperPayload,
      provider: result.provider,
      analysisSummary: result.analysisSummary,
      difficultyTargets: result.difficultyTargets,
      actualBreakdown: result.actualBreakdown,
      materialsUsedCount: mergedMaterials.length
    });
  } catch (err) {
    console.error('Generate paper error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ai/regenerate-question', async (req, res) => {
  try {
    const { question, reason, customInstruction, existingQuestions = [], aiConfig = {} } = req.body;
    if (!question?.text) {
      return res.status(400).json({ error: 'Target question is required' });
    }
    const materials = await fetchSubjectMaterials(question.subjectCode);
    const result = await regenerateSingleQuestionWithAI({
      question,
      reason,
      customInstruction,
      studyMaterials: materials,
      existingQuestions,
      aiConfig: mergeAiConfig(aiConfig)
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`ExamCell AI & Appwrite Bridge listening on http://127.0.0.1:${PORT}`);
});
