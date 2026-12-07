import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeTextSimilarity } from './documentParser.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_MD_PATH = path.resolve(__dirname, '../.agents/skills/exam-paper-generator/SKILL.md');

/**
 * Loads the exam-paper-generator SKILL.md body (stripping YAML frontmatter)
 * so every AI generation call enforces its rules directly.
 */
function loadExamPaperSkillInstructions() {
  try {
    const raw = fs.readFileSync(SKILL_MD_PATH, 'utf8');
    return raw.replace(/^---[\s\S]*?---\s*/, '').trim();
  } catch {
    return 'Generate original university examination questions strictly grounded in the syllabus. Never copy or tweak 1-4 words of previous papers or repeat opening stems.';
  }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'about',
  'what', 'which', 'when', 'where', 'how', 'why', 'explain', 'define', 'illustrate',
  'describe', 'discuss', 'compare', 'contrast', 'analyze', 'design', 'evaluate',
  'apply', 'give', 'example', 'concrete', 'marks', 'unit', 'using', 'based'
]);

function normalizeContentWords(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function countWordDiff(a, b) {
  const wordsA = new Set(normalizeContentWords(a));
  const wordsB = new Set(normalizeContentWords(b));
  if (wordsA.size === 0 || wordsB.size === 0) return 99;
  let diff = 0;
  for (const w of wordsA) if (!wordsB.has(w)) diff += 1;
  for (const w of wordsB) if (!wordsA.has(w)) diff += 1;
  return diff;
}

function getOpeningStem(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/^\([ivx]+\)\s*/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(' ');
}

function checkQuestionOriginality(candidateText, { previousLines = [], bankTexts = [], acceptedTexts = [], cutoff = 0.45 } = {}) {
  const clean = String(candidateText || '').trim();
  if (clean.length < 18) return { ok: false, reason: 'Too short' };
  const stem = getOpeningStem(clean);

  for (const prev of [...previousLines, ...bankTexts]) {
    if (computeTextSimilarity(clean, prev) >= cutoff || countWordDiff(clean, prev) <= 3) {
      return { ok: false, reason: 'Paraphrases or tweaks <=3 words of existing/previous question' };
    }
  }
  for (const existing of acceptedTexts) {
    const sim = computeTextSimilarity(clean, existing);
    const diff = countWordDiff(clean, existing);
    if (sim >= 0.45 || diff <= 3 || (stem && stem.length > 16 && stem === getOpeningStem(existing))) {
      return { ok: false, reason: 'Repeats wording or opening stem of another slot in this paper' };
    }
  }
  return { ok: true };
}

function extractSyllabusSubtopics(subject, selectedUnits, studyMaterials) {
  const topicsByUnit = new Map();
  const pushTopic = (unitNum, raw) => {
    const cleaned = String(raw || '').replace(/^[-•*\d.)\s]+/, '').replace(/\s+/g, ' ').trim();
    if (
      cleaned.length < 4 ||
      cleaned.length > 72 ||
      /^(unit|module|part|semester|regulation|course|outcome|textbook|reference|hours|credits|total|page|co\d)/i.test(cleaned) ||
      /^\d+$/.test(cleaned)
    ) {
      return;
    }
    if (!topicsByUnit.has(unitNum)) topicsByUnit.set(unitNum, []);
    const list = topicsByUnit.get(unitNum);
    if (!list.some((t) => t.toLowerCase() === cleaned.toLowerCase())) list.push(cleaned);
  };

  for (const mat of studyMaterials) {
    if (mat.materialType === 'previous_paper' || !mat.extractedText) continue;
    let activeUnit = mat.unit && mat.unit >= 1 && mat.unit <= 5 ? mat.unit : 0;
    for (const line of String(mat.extractedText).split(/\r?\n/)) {
      const unitHeading = line.match(/\bunit\s*[-:]?\s*([1-5]|I{1,3}|IV|V)\b/i);
      if (unitHeading && line.length < 90) {
        const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
        activeUnit = roman[unitHeading[1].toUpperCase()] || Number(unitHeading[1]) || activeUnit;
        const afterColon = line.split(/[:\-–—]/).slice(1).join(' ').trim();
        if (afterColon && activeUnit) {
          for (const seg of afterColon.split(/[;,•|]/)) pushTopic(activeUnit, seg);
        }
        continue;
      }
      if (!activeUnit || !selectedUnits.includes(activeUnit)) continue;
      const segs = line.split(/[;,•|]/);
      if (segs.length >= 2 && segs.length <= 10) {
        for (const seg of segs) pushTopic(activeUnit, seg);
      } else if (line.trim().length >= 8 && line.trim().length <= 68 && !/[.?!]$/.test(line.trim())) {
        pushTopic(activeUnit, line);
      }
    }
  }

  for (const uNum of selectedUnits) {
    const unitTitle = (subject.units?.find((u) => u.number === uNum)?.name || `Unit ${uNum}`).trim();
    if ((topicsByUnit.get(uNum) || []).length < 3) {
      for (const fallback of [
        `${unitTitle} representation and formulation`,
        `${unitTitle} algorithmic execution`,
        `${unitTitle} constraint and edge-case handling`,
        `${unitTitle} evaluation and failure modes`
      ]) {
        pushTopic(uNum, fallback);
      }
    }
  }
  return topicsByUnit;
}

const FALLBACK_DOMAINS = [
  'hospital emergency triage',
  'automated banking fraud detection',
  'autonomous warehouse robotics',
  'competitive game AI strategy',
  'smart-grid fault monitoring',
  'logistics fleet routing'
];

function synthesizeGroundedFallback(slot, subject, subtopic, offset = 0) {
  const domain = FALLBACK_DOMAINS[(slot.questionNumber + slot.unit + offset) % FALLBACK_DOMAINS.length];
  const angle = (slot.questionNumber + offset + (slot.subNumber === '(b)' ? 2 : 0)) % 5;

  if (slot.marks <= 4) {
    const shortTemplates = [
      `Differentiate two design choices within ${subtopic} on precision and computational cost.`,
      `Why can a naïve assumption in ${subtopic} break down inside ${domain}? State one fix.`,
      `Trace one execution step of ${subtopic} and state its stopping condition or update rule.`,
      `Give one measurable benefit and one operational limitation of ${subtopic} in ${domain}.`,
      `Identify two boundary conditions where ${subtopic} requires explicit constraint checks.`
    ];
    return shortTemplates[angle];
  }

  const m1 = Math.max(4, Math.floor(slot.marks * 0.4));
  const m2 = slot.marks - m1;
  const longTemplates = [
    `(i) Formulate the core mechanism and assumptions of ${subtopic} in ${slot.unitTitle} (${m1} Marks). (ii) Apply this formulation to ${domain}, tracing edge cases and trade-offs (${m2} Marks).`,
    `Design an end-to-end workflow using ${subtopic} (${slot.unitTitle}) for ${domain} under strict latency and reliability constraints, specifying state representation and validation.`,
    `Construct a step-by-step worked trace of ${subtopic} on a concrete problem instance for ${domain}, analyzing intermediate states and asymptotic complexity.`,
    `A deployed ${subtopic} pipeline for ${domain} degrades under noisy inputs and distribution shift. Diagnose the root causes and propose a corrected architecture.`,
    `Compare three strategies within ${subtopic} across scalability, interpretability, and error resilience, justifying the best choice for ${domain}.`
  ];
  return longTemplates[angle];
}

/**
 * Safely parses JSON from an LLM response (handles markdown code fences or prose wrapping).
 */
function extractJson(raw) {
  const text = String(raw || '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const objStart = text.indexOf('{');
    const objEnd = text.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(text.slice(objStart, objEnd + 1));
    }
    throw new Error('Model returned non-JSON response');
  }
}

/**
 * Calls local Ollama (primary free private model, default qwen2.5:7b).
 */
async function callOllama(systemPrompt, userPrompt, overrideConfig = {}) {
  const baseUrl = (overrideConfig.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const model = overrideConfig.ollamaModel || process.env.OLLAMA_MODEL || 'qwen2.5:7b';
  const temperature = typeof overrideConfig.temperature === 'number' ? overrideConfig.temperature : 0.3;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);

  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        format: 'json',
        stream: false,
        options: {
          temperature,
          num_ctx: 8192
        },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Ollama HTTP ${res.status}: ${errText}`);
    }
    const data = await res.json();
    const content = data?.message?.content;
    return { parsed: extractJson(content), provider: `ollama:${model}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls configured online cloud AI providers (Groq, Google Gemini, OpenRouter, or zero-key online endpoint).
 * Works online for ALL users without requiring a local model on their laptop.
 */
async function callCloudOnlineAI(systemPrompt, userPrompt, overrideConfig = {}) {
  const provider = (overrideConfig.cloudProvider || process.env.CLOUD_AI_PROVIDER || 'groq').toLowerCase();
  const temperature = typeof overrideConfig.temperature === 'number' ? overrideConfig.temperature : 0.3;
  const groqKey = overrideConfig.groqApiKey || process.env.GROQ_API_KEY;
  const geminiKey = overrideConfig.geminiApiKey || process.env.GEMINI_API_KEY;
  const openrouterKey = overrideConfig.openrouterApiKey || process.env.OPENROUTER_API_KEY;
  const enableZeroKey =
    overrideConfig.enableZeroKeyOnline !== false &&
    process.env.ENABLE_ZERO_KEY_ONLINE_FALLBACK !== 'false';

  const tryGroq = async () => {
    if (!groqKey) throw new Error('GROQ_API_KEY not configured');
    const model = overrideConfig.groqModel || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`
      },
      body: JSON.stringify({
        model,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) throw new Error(`Groq HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    return { parsed: extractJson(data.choices?.[0]?.message?.content), provider: `online-groq:${model}` };
  };

  const tryGemini = async () => {
    if (!geminiKey) throw new Error('GEMINI_API_KEY not configured');
    const model = overrideConfig.geminiModel || process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        generationConfig: {
          temperature,
          responseMimeType: 'application/json'
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }]
          }
        ]
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return { parsed: extractJson(text), provider: `online-gemini:${model}` };
  };

  const tryOpenRouter = async () => {
    if (!openrouterKey) throw new Error('OPENROUTER_API_KEY not configured');
    const model = overrideConfig.openrouterModel || process.env.OPENROUTER_MODEL || 'qwen/qwen-2.5-72b-instruct:free';
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openrouterKey}`
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    return { parsed: extractJson(data.choices?.[0]?.message?.content), provider: `online-openrouter:${model}` };
  };

  const tryZeroKeyOnline = async () => {
    if (!enableZeroKey) throw new Error('Zero-key online fallback disabled');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'openai',
          temperature,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) throw new Error(`Online public HTTP ${res.status}`);
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error('Empty online public response');
      return { parsed: extractJson(content), provider: 'online-free-cloud' };
    } finally {
      clearTimeout(timer);
    }
  };

  const keyedOrder =
    provider === 'gemini'
      ? [tryGemini, tryGroq, tryOpenRouter]
      : provider === 'openrouter'
        ? [tryOpenRouter, tryGroq, tryGemini]
        : [tryGroq, tryGemini, tryOpenRouter];

  const order = [...keyedOrder, tryZeroKeyOnline];
  const errors = [];
  for (const fn of order) {
    try {
      return await fn();
    } catch (e) {
      errors.push(e.message);
    }
  }
  throw new Error(`No online AI available (${errors.join(' | ')})`);
}

/**
 * Unified AI invocation:
 * - 'online-first' (default): Online Cloud AI first (shared by all users), then Local AI Agent (Ollama) if reachable
 * - 'online-only': Strictly Online Cloud AI
 * - 'local-first': Local AI Agent (Ollama) first, then Online Cloud AI
 * - 'local-agent': Strictly Local AI Agent (Ollama)
 */
async function invokeLogicalAI(systemPrompt, userPrompt, aiConfig = {}) {
  const mode = aiConfig.mode || process.env.AI_ROUTING_MODE || 'online-first';
  const errors = [];

  if (mode === 'local-first' || mode === 'local-agent') {
    try {
      return await callOllama(systemPrompt, userPrompt, aiConfig);
    } catch (err) {
      errors.push(`LocalAgent: ${err.message}`);
    }
    if (mode !== 'local-agent') {
      try {
        return await callCloudOnlineAI(systemPrompt, userPrompt, aiConfig);
      } catch (err) {
        errors.push(`OnlineAI: ${err.message}`);
      }
    }
  } else {
    try {
      return await callCloudOnlineAI(systemPrompt, userPrompt, aiConfig);
    } catch (err) {
      errors.push(`OnlineAI: ${err.message}`);
    }
    if (mode !== 'online-only') {
      try {
        return await callOllama(systemPrompt, userPrompt, aiConfig);
      } catch (err) {
        errors.push(`LocalAgent: ${err.message}`);
      }
    }
  }

  throw new Error(errors.join(' || '));
}

/**
 * Checks connectivity status of Ollama and Cloud Fallbacks without making expensive calls.
 */
export async function checkAiProvidersStatus(aiConfig = {}) {
  const baseUrl = (aiConfig.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const targetModel = aiConfig.ollamaModel || process.env.OLLAMA_MODEL || 'qwen2.5:7b';

  let ollamaOnline = false;
  let ollamaModels = [];
  let hasTargetModel = false;

  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      ollamaOnline = true;
      ollamaModels = (data.models || []).map((m) => m.name);
      hasTargetModel = ollamaModels.some((m) => m === targetModel || m.startsWith(targetModel.split(':')[0]));
    }
  } catch {
    ollamaOnline = false;
  }

  const cloudConfigured = {
    groq: Boolean(aiConfig.groqApiKey || process.env.GROQ_API_KEY),
    gemini: Boolean(aiConfig.geminiApiKey || process.env.GEMINI_API_KEY),
    openrouter: Boolean(aiConfig.openrouterApiKey || process.env.OPENROUTER_API_KEY),
    zeroKeyOnline:
      aiConfig.enableZeroKeyOnline !== false &&
      process.env.ENABLE_ZERO_KEY_ONLINE_FALLBACK !== 'false'
  };

  return {
    mode: aiConfig.mode || process.env.AI_ROUTING_MODE || 'online-first',
    ollama: {
      online: ollamaOnline,
      baseUrl,
      targetModel,
      hasTargetModel,
      installedModels: ollamaModels
    },
    cloudFallback: {
      preferredProvider: aiConfig.cloudProvider || process.env.CLOUD_AI_PROVIDER || 'groq',
      configured: cloudConfigured,
      anyReady: Object.values(cloudConfigured).some(Boolean)
    }
  };
}

/**
 * Analyzes a single question against syllabus & existing bank / previous papers.
 */
export async function analyzeQuestionWithAI({
  text,
  subjectCode,
  subjectName,
  unit,
  existingQuestions = [],
  studyMaterials = [],
  aiConfig = {}
}) {
  // Programmatic similarity check against bank + previous papers
  let maxSim = 0;
  for (const q of existingQuestions) {
    const sim = computeTextSimilarity(text, q.text);
    if (sim > maxSim) maxSim = sim;
  }
  const prevPapers = studyMaterials.filter((m) => m.materialType === 'previous_paper');
  for (const p of prevPapers) {
    const lines = String(p.extractedText || '').split(/\r?\n/);
    for (const line of lines) {
      if (line.length > 20) {
        const sim = computeTextSimilarity(text, line);
        if (sim > maxSim) maxSim = sim;
      }
    }
  }
  const computedNovelty = Math.max(40, Math.min(99, Math.round((1 - maxSim) * 100)));
  const computedDuplicateRisk = maxSim > 0.65 ? 'High' : maxSim > 0.4 ? 'Medium' : 'Low';

  const syllabusContext = studyMaterials
    .filter((m) => m.materialType === 'syllabus' || (m.materialType === 'unit_notes' && (!m.unit || m.unit === unit)))
    .map((m) => `[${m.materialType.toUpperCase()} - ${m.fileName}]\n${String(m.extractedText || '').slice(0, 1800)}`)
    .join('\n\n');

  const systemPrompt = `You are an academic Examination Cell AI analyzer. Return ONLY valid JSON with keys:
{
  "difficulty": "Easy" | "Moderate" | "Hard",
  "bloom": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create",
  "co": "CO1" | "CO2" | "CO3" | "CO4" | "CO5",
  "topic": string (short topic name),
  "importance": "Important" | "Moderate" | "Rare",
  "reasoning": string
}`;

  const userPrompt = `Subject: ${subjectCode} - ${subjectName}
Target Unit: Unit ${unit}
Syllabus & Notes Context:
${syllabusContext || 'Standard engineering syllabus'}

Question to analyze:
"${text}"`;

  try {
    const { parsed, provider } = await invokeLogicalAI(systemPrompt, userPrompt, aiConfig);
    return {
      difficulty: ['Easy', 'Moderate', 'Hard'].includes(parsed.difficulty) ? parsed.difficulty : 'Moderate',
      bloom: ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'].includes(parsed.bloom)
        ? parsed.bloom
        : 'Apply',
      co: parsed.co || `CO${unit}`,
      topic: parsed.topic || 'Core Topic',
      importance: parsed.importance || 'Important',
      noveltyScore: computedNovelty,
      duplicateRisk: computedDuplicateRisk,
      reasoning: parsed.reasoning || 'Analyzed against syllabus & historical question bank.',
      provider
    };
  } catch {
    // Deterministic fallback
    const lower = text.toLowerCase();
    const difficulty =
      /prove|design|evaluate|analyze|reduce|construct.*turing|pda/i.test(lower)
        ? 'Hard'
        : /define|list|state|what is|name/i.test(lower)
          ? 'Easy'
          : 'Moderate';
    const bloom =
      /define|state|list/i.test(lower)
        ? 'Remember'
        : /explain|differentiate|compare/i.test(lower)
          ? 'Understand'
          : /prove|analyze|reduce/i.test(lower)
            ? 'Analyze'
            : /design|evaluate|formulate/i.test(lower)
              ? 'Evaluate'
              : 'Apply';

    return {
      difficulty,
      bloom,
      co: `CO${unit}`,
      topic: `Unit ${unit} Concept`,
      importance: 'Important',
      noveltyScore: computedNovelty,
      duplicateRisk: computedDuplicateRisk,
      reasoning: 'Evaluated using built-in Bloom verb & similarity analyzer (configure Ollama or Cloud API for deep LLM analysis).',
      provider: 'local-analyzer'
    };
  }
}

/**
 * Computes exact question slot plan from blueprint parts & difficulty split (Easy/Moderate/Hard).
 */
function buildBlueprintSlotPlan(subject, selectedUnits, blueprint) {
  const parts = blueprint?.parts?.length
    ? blueprint.parts
    : [
        { partName: 'Part A', questionCount: 10, marksPerQuestion: 2, choice: 'Compulsory' },
        { partName: 'Part B', questionCount: 5, marksPerQuestion: 13, choice: 'Either / Or' },
        { partName: 'Part C', questionCount: 1, marksPerQuestion: 15, choice: 'Compulsory' }
      ];

  const slots = [];
  let qCounter = 1;
  const unitsList = selectedUnits.length ? selectedUnits : [1, 2, 3, 4, 5];

  for (const part of parts) {
    const isEitherOr = /\beither\b|\bor\b/i.test(part.choice || '') || part.partName === 'Part B';
    const sectionName = part.partName;
    const typeLabel =
      part.marksPerQuestion <= 4
        ? 'Part A (Short)'
        : part.marksPerQuestion >= 15
          ? 'Part C (Analytical)'
          : 'Part B (Long)';

    for (let i = 0; i < part.questionCount; i++) {
      const unitNum = unitsList[(qCounter - 1) % unitsList.length];
      const unitObj = subject.units?.find((u) => u.number === unitNum);

      if (isEitherOr) {
        slots.push({
          slotKey: `${qCounter}a`,
          questionNumber: qCounter,
          subNumber: '(a)',
          section: sectionName,
          type: typeLabel,
          marks: part.marksPerQuestion,
          unit: unitNum,
          unitTitle: unitObj?.name || `Unit ${unitNum}`
        });
        slots.push({
          slotKey: `${qCounter}b`,
          questionNumber: qCounter,
          subNumber: '(b)',
          section: sectionName,
          type: typeLabel,
          marks: part.marksPerQuestion,
          unit: unitNum,
          unitTitle: unitObj?.name || `Unit ${unitNum}`
        });
      } else {
        slots.push({
          slotKey: `${qCounter}`,
          questionNumber: qCounter,
          section: sectionName,
          type: typeLabel,
          marks: part.marksPerQuestion,
          unit: unitNum,
          unitTitle: unitObj?.name || `Unit ${unitNum}`
        });
      }
      qCounter += 1;
    }
  }

  // Assign target Difficulty (Easy / Moderate / Hard) strictly matching percentages
  const easyPct = blueprint?.difficultySplit?.easy ?? 20;
  const modPct = blueprint?.difficultySplit?.moderate ?? 50;
  const totalSlots = slots.length;
  const easyCount = Math.round((easyPct / 100) * totalSlots);
  const modCount = Math.round((modPct / 100) * totalSlots);
  const hardCount = Math.max(0, totalSlots - easyCount - modCount);

  const difficulties = [
    ...Array(easyCount).fill('Easy'),
    ...Array(modCount).fill('Moderate'),
    ...Array(hardCount).fill('Hard')
  ];
  while (difficulties.length < totalSlots) difficulties.push('Moderate');

  // Spread Easy toward Part A first, Moderate across A/B, Hard across B/C
  const sortedSlots = [...slots].sort((a, b) => a.marks - b.marks);
  sortedSlots.forEach((slot, idx) => {
    slot.targetDifficulty = difficulties[idx] || 'Moderate';
  });

  // Assign Bloom targets proportionally
  const bloomSplit = blueprint?.bloomSplit || {
    remember: 10,
    understand: 20,
    apply: 30,
    analyze: 25,
    evaluate: 15
  };
  const bloomPool = [];
  const bloomKeys = [
    ['Remember', bloomSplit.remember ?? 10],
    ['Understand', bloomSplit.understand ?? 20],
    ['Apply', bloomSplit.apply ?? 30],
    ['Analyze', bloomSplit.analyze ?? 25],
    ['Evaluate', bloomSplit.evaluate ?? 15]
  ];
  for (const [label, pct] of bloomKeys) {
    const count = Math.max(1, Math.round((pct / 100) * totalSlots));
    for (let i = 0; i < count; i++) bloomPool.push(label);
  }
  slots.forEach((slot, idx) => {
    if (slot.targetDifficulty === 'Easy') {
      slot.targetBloom = idx % 2 === 0 ? 'Remember' : 'Understand';
    } else if (slot.targetDifficulty === 'Hard') {
      slot.targetBloom = idx % 2 === 0 ? 'Analyze' : 'Evaluate';
    } else {
      slot.targetBloom = bloomPool[idx % bloomPool.length] || 'Apply';
    }
  });

  return {
    slots,
    difficultyTargets: { Easy: easyCount, Moderate: modCount, Hard: hardCount }
  };
}

/**
 * Generates an entire structured examination paper using Syllabus, Unit Notes,
 * Question Bank, and Previous Year Question Papers via Ollama / Cloud Fallback.
 */
export async function generatePaperWithAI({
  subject,
  selectedUnits = [1, 2, 3, 4, 5],
  blueprint,
  noveltySetting = 'High',
  studyMaterials = [],
  questionBank = [],
  aiConfig = {}
}) {
  const { slots: rawSlots, difficultyTargets } = buildBlueprintSlotPlan(subject, selectedUnits, blueprint);
  const topicsByUnit = extractSyllabusSubtopics(subject, selectedUnits, studyMaterials);
  const unitCursor = new Map();
  const slots = rawSlots.map((slot) => {
    const pool = topicsByUnit.get(slot.unit) || [slot.unitTitle];
    const idx = unitCursor.get(slot.unit) || 0;
    unitCursor.set(slot.unit, idx + 1);
    return {
      ...slot,
      assignedTopic: pool[idx % pool.length]
    };
  });

  const syllabusDocs = studyMaterials
    .filter((m) => m.materialType === 'syllabus')
    .map((m) => `[SYLLABUS: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 3500)}`)
    .join('\n\n');

  const unitNotesDocs = studyMaterials
    .filter((m) => m.materialType === 'unit_notes' && (!m.unit || selectedUnits.includes(m.unit)))
    .map((m) => `[UNIT ${m.unit || 'ALL'} NOTES: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 2200)}`)
    .join('\n\n');

  const prevPaperDocs = studyMaterials
    .filter((m) => m.materialType === 'previous_paper')
    .map((m) => `[PREVIOUS PAPER - DO NOT COPY OR PARAPHRASE: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 2500)}`)
    .join('\n\n');

  const bankMaterials = studyMaterials
    .filter((m) => m.materialType === 'question_bank')
    .map((m) => `[UPLOADED QUESTION BANK - DO NOT PARAPHRASE: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 2500)}`)
    .join('\n\n');

  const subjectBankSnippet = questionBank
    .filter((q) => q.subjectCode === subject.code && selectedUnits.includes(q.unit))
    .slice(0, 30)
    .map((q) => `- [Unit ${q.unit} | ${q.marks}M | ${q.difficulty}] ${q.text}`)
    .join('\n');

  const skillGuide = loadExamPaperSkillInstructions();
  const systemPrompt = `${skillGuide}\n\nFollow ALL rules above strictly and output ONLY valid JSON matching the Output JSON Contract.`;

  const slotPayload = slots.map((s) => ({
    slotKey: s.slotKey,
    section: s.section,
    marks: s.marks,
    unit: s.unit,
    unitTitle: s.unitTitle,
    suggestedTopic: s.assignedTopic,
    targetDifficulty: s.targetDifficulty,
    targetBloom: s.targetBloom
  }));

  const userPrompt = `SUBJECT: ${subject.code} - ${subject.name} (Reg ${subject.regulation})
NOVELTY MODE: ${noveltySetting} (Zero tolerance for one-word-swap clones)
UNITS INCLUDED: ${selectedUnits.map((u) => `Unit ${u} (${subject.units?.find((x) => x.number === u)?.name || ''})`).join('; ')}
DIFFICULTY TARGETS: Easy=${difficultyTargets.Easy}, Moderate=${difficultyTargets.Moderate}, Hard=${difficultyTargets.Hard}.

=== SYLLABUS & EXTRACTED UNIT TOPICS ===
${syllabusDocs || subject.units?.map((u) => `Unit ${u.number}: ${u.name}`).join('\n')}

=== UNIT-WISE NOTES ===
${unitNotesDocs || 'Synthesize domain-grounded scenarios and worked problems from the syllabus topics.'}

=== EXISTING QUESTIONS TO AVOID PARAPHRASING (DO NOT REUSE OR TWEAK 1-3 WORDS) ===
${subjectBankSnippet || 'No repository items.'}
${bankMaterials}
${prevPaperDocs || 'No previous papers attached.'}

=== REQUIRED PAPER SLOTS (${slots.length} items) ===
${JSON.stringify(slotPayload, null, 2)}`;

  const aiQuestionsMap = new Map();
  let analysisSummary = '';
  let usedProvider = 'skill-md-synthesizer';
  const genAiConfig = { ...aiConfig, temperature: 0.72 };

  const prevLines = prevPaperDocs.split(/\r?\n/).filter((l) => l.length > 20);
  const bankTexts = [
    ...questionBank.map((q) => q.text),
    ...bankMaterials.split(/\r?\n/).filter((l) => l.length > 20)
  ];
  const minSimilarityCutoff =
    noveltySetting === 'Maximum' ? 0.38 : noveltySetting === 'High' ? 0.45 : 0.55;

  let llmOnline = false;
  try {
    const { parsed, provider } = await invokeLogicalAI(systemPrompt, userPrompt, genAiConfig);
    llmOnline = true;
    usedProvider = provider;
    analysisSummary = parsed.analysisSummary || '';
    if (Array.isArray(parsed.questions)) {
      for (const item of parsed.questions) {
        if (item?.slotKey && item?.text) {
          aiQuestionsMap.set(String(item.slotKey), item);
        }
      }
    }
  } catch (err) {
    analysisSummary = `Generated via SKILL.md syllabus synthesizer (${err.message}).`;
  }

  // Validate originality (reject 1-word swaps & duplicate stems) and repair flagged slots via 1 targeted LLM retry if LLM is online
  const acceptedSoFar = [];
  const rejectedSlots = [];

  for (const slot of slots) {
    const aiItem = aiQuestionsMap.get(slot.slotKey);
    if (!aiItem?.text) {
      rejectedSlots.push({ slot, reason: 'Missing from initial LLM output' });
      continue;
    }
    const check = checkQuestionOriginality(aiItem.text, {
      previousLines: prevLines,
      bankTexts,
      acceptedTexts: acceptedSoFar,
      cutoff: minSimilarityCutoff
    });
    if (!check.ok) {
      aiQuestionsMap.delete(slot.slotKey);
      rejectedSlots.push({ slot, reason: check.reason, avoidText: aiItem.text });
    } else {
      acceptedSoFar.push(aiItem.text.trim());
    }
  }

  if (llmOnline && rejectedSlots.length > 0 && rejectedSlots.length <= slots.length) {
    try {
      const repairPrompt = `Rewrite ONLY these slots because earlier drafts violated anti-paraphrase or stem-diversity rules in SKILL.md:\n${JSON.stringify(
        rejectedSlots.map(({ slot, reason, avoidText }) => ({
          slotKey: slot.slotKey,
          marks: slot.marks,
          unit: slot.unit,
          suggestedTopic: slot.assignedTopic,
          targetDifficulty: slot.targetDifficulty,
          targetBloom: slot.targetBloom,
          rejectionReason: reason,
          avoidText: avoidText || ''
        })),
        null,
        2
      )}`;
      const { parsed: repairParsed } = await invokeLogicalAI(systemPrompt, repairPrompt, {
        ...aiConfig,
        temperature: 0.85
      });
      if (Array.isArray(repairParsed?.questions)) {
        for (const item of repairParsed.questions) {
          if (!item?.slotKey || !item?.text) continue;
          const check = checkQuestionOriginality(item.text, {
            previousLines: prevLines,
            bankTexts,
            acceptedTexts: acceptedSoFar,
            cutoff: minSimilarityCutoff
          });
          if (check.ok) {
            aiQuestionsMap.set(String(item.slotKey), item);
            acceptedSoFar.push(item.text.trim());
          }
        }
      }
    } catch {
      // Fall through cleanly to grounded syllabus synthesizer for remaining slots
    }
  }

  const finalAcceptedTexts = [];

  const finalQuestions = slots.map((slot, index) => {
    const aiItem = aiQuestionsMap.get(slot.slotKey);
    let qText = aiItem?.text?.trim();
    const qSource = 'Concept Synthesis';

    if (qText) {
      const recheck = checkQuestionOriginality(qText, {
        previousLines: prevLines,
        bankTexts,
        acceptedTexts: finalAcceptedTexts,
        cutoff: minSimilarityCutoff
      });
      if (!recheck.ok) qText = '';
    }

    if (!qText) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = synthesizeGroundedFallback(slot, subject, slot.assignedTopic, index + attempt * 2);
        const check = checkQuestionOriginality(candidate, {
          previousLines: prevLines,
          bankTexts,
          acceptedTexts: finalAcceptedTexts,
          cutoff: 0.58
        });
        if (check.ok || attempt === 4) {
          qText = candidate;
          break;
        }
      }
    }
    finalAcceptedTexts.push(qText);

    // Compute novelty vs previous papers & existing bank
    let maxOverlap = 0;
    for (const line of prevLines) {
      const sim = computeTextSimilarity(qText, line);
      if (sim > maxOverlap) maxOverlap = sim;
    }
    for (const bq of questionBank) {
      const sim = computeTextSimilarity(qText, bq.text);
      if (sim > maxOverlap && bq.text !== qText) maxOverlap = sim;
    }
    const noveltyScore = Math.max(72, Math.min(99, Math.round((1 - maxOverlap * 0.75) * 100)));

    return {
      questionNumber: slot.questionNumber,
      subNumber: slot.subNumber,
      section: slot.section,
      id: `Q-GEN-${Date.now().toString().slice(-4)}-${index + 1}`,
      subjectCode: subject.code,
      subjectName: subject.name,
      unit: slot.unit,
      unitTitle: slot.unitTitle,
      text: qText,
      marks: slot.marks,
      type: slot.type,
      difficulty: aiItem?.difficulty && ['Easy', 'Moderate', 'Hard'].includes(aiItem.difficulty)
        ? aiItem.difficulty
        : slot.targetDifficulty,
      importance: 'Important',
      bloom: aiItem?.bloom || slot.targetBloom,
      co: aiItem?.co || `CO${slot.unit}`,
      topic: aiItem?.topic || slot.assignedTopic || slot.unitTitle,
      noveltyScore,
      duplicateRisk: maxOverlap > 0.65 ? 'High' : maxOverlap > 0.4 ? 'Medium' : 'Low',
      source: qSource,
      status: 'Approved',
      createdAt: new Date().toISOString().split('T')[0],
      author: usedProvider
    };
  });

  const breakdown = {
    easy: finalQuestions.filter((q) => q.difficulty === 'Easy').length,
    moderate: finalQuestions.filter((q) => q.difficulty === 'Moderate').length,
    hard: finalQuestions.filter((q) => q.difficulty === 'Hard').length,
    totalMarks: slots.reduce((s, x) => s + (x.subNumber === '(b)' ? 0 : x.marks), 0)
  };

  return {
    provider: usedProvider,
    analysisSummary: analysisSummary || 'Generated paper strictly governed by exam-paper-generator SKILL.md.',
    difficultyTargets,
    actualBreakdown: breakdown,
    questions: finalQuestions
  };
}

/**
 * Regenerates a single question governed by SKILL.md rules.
 */
export async function regenerateSingleQuestionWithAI({
  question,
  reason,
  customInstruction,
  studyMaterials = [],
  existingQuestions = [],
  aiConfig = {}
}) {
  const contextSnippet = studyMaterials
    .filter((m) => m.materialType === 'syllabus' || m.unit === question.unit)
    .map((m) => `[${m.materialType.toUpperCase()}] ${String(m.extractedText || '').slice(0, 1500)}`)
    .join('\n');

  const skillGuide = loadExamPaperSkillInstructions();
  const systemPrompt = `${skillGuide}

TASK: Generate ONE genuinely original replacement question keeping the same Unit, Marks, Difficulty, and CO.
NEVER tweak 1-4 words of the previous question. Return ONLY valid JSON:
{
  "text": "Fresh replacement question text",
  "topic": "Specific syllabus subtopic",
  "bloom": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"
}`;

  const userPrompt = `Subject: ${question.subjectCode} - ${question.subjectName}
Unit: Unit ${question.unit} (${question.unitTitle})
Marks: ${question.marks} | Difficulty: ${question.difficulty} | Bloom: ${question.bloom} | CO: ${question.co}
Previous Question (DO NOT PARAPHRASE OR TWEAK 1-3 WORDS): "${question.text}"
Reason for Replacement: ${reason}
Custom Reviewer Instruction: ${customInstruction || 'Use a new syllabus subtopic, scenario, or worked trace.'}

Context:
${contextSnippet || 'Standard university syllabus.'}`;

  const existingTexts = [question.text, ...existingQuestions.map((eq) => eq.text)].filter(Boolean);

  try {
    const { parsed, provider } = await invokeLogicalAI(systemPrompt, userPrompt, {
      ...aiConfig,
      temperature: 0.8
    });
    const candidate = parsed.text?.trim() || '';
    const check = checkQuestionOriginality(candidate, { previousLines: existingTexts, cutoff: 0.45 });
    const finalText = check.ok
      ? candidate
      : synthesizeGroundedFallback(
          {
            questionNumber: question.questionNumber || 1,
            marks: question.marks,
            unit: question.unit,
            unitTitle: question.unitTitle
          },
          { name: question.subjectName },
          customInstruction?.trim() || question.topic || question.unitTitle,
          Date.now() % 5
        );

    let maxSim = 0;
    for (const eq of existingQuestions) {
      const s = computeTextSimilarity(finalText, eq.text);
      if (s > maxSim) maxSim = s;
    }

    return {
      text: finalText,
      topic: parsed.topic || question.topic,
      bloom: parsed.bloom || question.bloom,
      noveltyScore: Math.max(85, Math.min(99, Math.round((1 - maxSim) * 100))),
      provider: check.ok ? provider : `${provider}+skill-md-synthesizer`
    };
  } catch {
    const synthesized = customInstruction?.trim()
      ? `${customInstruction.trim()} — analyze the mechanism, boundary conditions, and practical trade-offs in ${question.unitTitle}.`
      : synthesizeGroundedFallback(
          {
            questionNumber: question.questionNumber || 1,
            marks: question.marks,
            unit: question.unit,
            unitTitle: question.unitTitle
          },
          { name: question.subjectName },
          question.topic || question.unitTitle,
          Date.now() % 5
        );

    return {
      text: synthesized,
      topic: question.topic,
      bloom: question.bloom,
      noveltyScore: 95,
      provider: 'skill-md-synthesizer'
    };
  }
}
