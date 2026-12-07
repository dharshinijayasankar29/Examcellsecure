import { computeTextSimilarity } from './documentParser.mjs';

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
          temperature: 0.3,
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
        temperature: 0.3,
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
          temperature: 0.3,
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
        temperature: 0.3,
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
          temperature: 0.3,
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
    const isEitherOr = /either|or/i.test(part.choice || '') || part.partName === 'Part B';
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
  const { slots, difficultyTargets } = buildBlueprintSlotPlan(subject, selectedUnits, blueprint);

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
    .map((m) => `[PREVIOUS PAPER - DO NOT REPEAT: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 2500)}`)
    .join('\n\n');

  const bankMaterials = studyMaterials
    .filter((m) => m.materialType === 'question_bank')
    .map((m) => `[UPLOADED QUESTION BANK: ${m.fileName}]\n${String(m.extractedText || '').slice(0, 2500)}`)
    .join('\n\n');

  const subjectBankSnippet = questionBank
    .filter((q) => q.subjectCode === subject.code && selectedUnits.includes(q.unit))
    .slice(0, 35)
    .map((q) => `- [Unit ${q.unit} | ${q.marks}M | ${q.difficulty} | ${q.bloom}] ${q.text}`)
    .join('\n');

  const systemPrompt = `You are an expert University Controller of Examinations AI Paper Setter.
Your task:
1. Deeply analyze the provided Syllabus, Unit-wise Notes, Question Bank, and Previous Year Question Papers.
2. Generate one unique, high-quality academic question for EVERY slot in "slots".
3. Strictly obey each slot's "marks", "unit", "targetDifficulty" ("Easy", "Moderate", or "Hard"), and "targetBloom".
4. Novelty Setting is "${noveltySetting}": DO NOT copy or repeat questions from Previous Year Question Papers. Create fresh problem instances, scenarios, and conceptual variations grounded strictly in the syllabus and unit notes.
5. Output ONLY valid JSON in this exact format:
{
  "analysisSummary": "Brief summary of how syllabus, unit notes, and difficulty split were applied",
  "questions": [
    {
      "slotKey": "1",
      "text": "Full question text...",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "bloom": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create",
      "co": "CO1",
      "topic": "Specific topic from syllabus",
      "source": "Concept Synthesis" | "Faculty Question Bank"
    }
  ]
}`;

  const userPrompt = `SUBJECT: ${subject.code} - ${subject.name} (Reg ${subject.regulation})
UNITS INCLUDED: ${selectedUnits.map((u) => `Unit ${u} (${subject.units?.find((x) => x.number === u)?.name || ''})`).join('; ')}
DIFFICULTY SPLIT TARGETS: Easy=${difficultyTargets.Easy} questions, Moderate=${difficultyTargets.Moderate} questions, Hard=${difficultyTargets.Hard} questions.

=== SYLLABUS ===
${syllabusDocs || subject.units?.map((u) => `Unit ${u.number}: ${u.name}`).join('\n')}

=== UNIT-WISE NOTES ===
${unitNotesDocs || 'Use syllabus concepts and standard academic depth for each unit.'}

=== REFERENCE QUESTION BANK ===
${subjectBankSnippet || 'No existing repository items.'}
${bankMaterials}

=== PREVIOUS YEAR QUESTION PAPERS (AVOID REPEATING) ===
${prevPaperDocs || 'None attached yet.'}

=== REQUIRED PAPER SLOTS (${slots.length} items) ===
${JSON.stringify(
  slots.map((s) => ({
    slotKey: s.slotKey,
    section: s.section,
    marks: s.marks,
    unit: s.unit,
    unitTitle: s.unitTitle,
    targetDifficulty: s.targetDifficulty,
    targetBloom: s.targetBloom
  })),
  null,
  2
)}`;

  let aiQuestionsMap = new Map();
  let analysisSummary = '';
  let usedProvider = 'offline-blueprint-synthesizer';

  try {
    const { parsed, provider } = await invokeLogicalAI(systemPrompt, userPrompt, aiConfig);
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
    analysisSummary = `Generated via deterministic blueprint engine (${err.message}).`;
  }

  // Merge AI output with guaranteed slot structure & fallback from Question Bank / Syllabus synthesis
  const prevLines = prevPaperDocs.split(/\r?\n/).filter((l) => l.length > 20);
  const usedTexts = new Set();

  const finalQuestions = slots.map((slot, index) => {
    const aiItem = aiQuestionsMap.get(slot.slotKey);
    let qText = aiItem?.text?.trim();
    let qSource = aiItem?.source || 'Concept Synthesis';

    if (!qText) {
      // Fallback: pick matching unused question from bank or synthesize from unit title/notes
      const match = questionBank.find(
        (q) =>
          q.subjectCode === subject.code &&
          q.unit === slot.unit &&
          !usedTexts.has(q.text) &&
          (q.difficulty === slot.targetDifficulty || q.marks === slot.marks)
      );
      if (match) {
        qText = match.text;
        qSource = match.source;
      } else {
        const prefix =
          slot.targetDifficulty === 'Easy'
            ? 'Define and explain the core principles of'
            : slot.targetDifficulty === 'Hard'
              ? 'Analyze, design, and prove the formal properties of'
              : 'Illustrate and apply the methodology for';
        qText = `${prefix} ${slot.unitTitle} in ${subject.name} with a concrete example (${slot.marks} Marks).`;
        qSource = 'Concept Synthesis';
      }
    }
    usedTexts.add(qText);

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
    const noveltyScore = Math.max(70, Math.min(99, Math.round((1 - maxOverlap * 0.7) * 100)));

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
      topic: aiItem?.topic || slot.unitTitle,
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
    analysisSummary,
    difficultyTargets,
    actualBreakdown: breakdown,
    questions: finalQuestions
  };
}

/**
 * Regenerates a single question in an exam paper using Ollama / Cloud Fallback.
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

  const systemPrompt = `You are a University Exam Cell AI Question Rewriter.
Generate ONE fresh replacement question keeping the same Unit, Marks, Difficulty, and CO, while resolving the reviewer's reason.
Return ONLY valid JSON:
{
  "text": "New replacement question text",
  "topic": "Specific topic",
  "bloom": "Remember" | "Understand" | "Apply" | "Analyze" | "Evaluate" | "Create"
}`;

  const userPrompt = `Subject: ${question.subjectCode} - ${question.subjectName}
Unit: Unit ${question.unit} (${question.unitTitle})
Marks: ${question.marks} | Difficulty: ${question.difficulty} | Bloom: ${question.bloom} | CO: ${question.co}
Previous Question (TO REPLACE): "${question.text}"
Reason for Replacement: ${reason}
Custom Reviewer Instruction: ${customInstruction || 'Make it fresh and distinct from previous papers.'}

Context:
${contextSnippet || 'Standard university syllabus.'}`;

  try {
    const { parsed, provider } = await invokeLogicalAI(systemPrompt, userPrompt, aiConfig);
    const newText = parsed.text?.trim() || question.text;
    let maxSim = 0;
    for (const eq of existingQuestions) {
      const s = computeTextSimilarity(newText, eq.text);
      if (s > maxSim) maxSim = s;
    }
    return {
      text: newText,
      topic: parsed.topic || question.topic,
      bloom: parsed.bloom || question.bloom,
      noveltyScore: Math.max(85, Math.min(99, Math.round((1 - maxSim) * 100))),
      provider
    };
  } catch {
    return {
      text: customInstruction?.trim()
        ? `${customInstruction.trim()} (${question.unitTitle} — ${question.marks} Marks)`
        : `Formulate and solve an original ${question.difficulty.toLowerCase()}-level problem on ${question.topic} (${question.unitTitle}) demonstrating ${question.bloom.toLowerCase()} skills.`,
      topic: question.topic,
      bloom: question.bloom,
      noveltyScore: 95,
      provider: 'local-regenerator'
    };
  }
}
