import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

/**
 * Extracts plain text from uploaded PDF, DOCX, XLSX, CSV, TXT, or Markdown buffers.
 */
export async function extractTextFromBuffer(buffer, fileName = '', mimeType = '') {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return (result?.text || '').trim();
    } finally {
      await parser.destroy();
    }
  }

  if (lower.endsWith('.docx') || mimeType.includes('wordprocessingml')) {
    const result = await mammoth.extractRawText({ buffer });
    return (result?.value || '').trim();
  }

  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('csv')
  ) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetsText = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      const lines = rows
        .filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''))
        .map((row) => row.map((cell) => String(cell ?? '').trim()).join(' | '));
      return `--- Sheet: ${name} ---\n${lines.join('\n')}`;
    });
    return sheetsText.join('\n\n').trim();
  }

  // Fallback for .txt, .md, .json
  return buffer.toString('utf8').trim();
}

/**
 * Computes normalized word-set Jaccard similarity (0..1) between two texts
 * for fast duplicate / previous-paper overlap detection.
 */
export function computeTextSimilarity(a, b) {
  const tokenize = (str) =>
    new Set(
      String(str || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );

  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Heuristic parser to extract candidate questions from raw uploaded Question Bank / Previous Paper text.
 */
export function parseCandidateQuestionsFromText(rawText, defaultUnit = 1) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 12);

  const candidates = [];
  let activeUnit = typeof defaultUnit === 'number' ? defaultUnit : 1;

  for (const line of lines) {
    const unitMatch = line.match(/unit\s*[-:]?\s*([1-5]|I{1,3}|IV|V)\b/i);
    if (unitMatch && line.length < 80) {
      const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
      const val = unitMatch[1].toUpperCase();
      activeUnit = roman[val] || Number(val) || activeUnit;
      continue;
    }

    // Strip leading numbering like "1.", "Q1)", "11(a)."
    const cleaned = line.replace(/^(Q?\d+[.)]?\s*(\([ab]\))?\.?\s*)/i, '').trim();
    if (cleaned.length < 18) continue;

    // Detect marks if annotated like (2 Marks), [13M], | 13
    const marksMatch = cleaned.match(/(?:\(|\[|\|)\s*(2|5|8|10|13|15|16)\s*(?:m|marks?)?\s*(?:\)|\])?$/i);
    const marks = marksMatch ? Number(marksMatch[1]) : cleaned.length < 110 ? 2 : 13;
    const text = marksMatch ? cleaned.replace(marksMatch[0], '').trim() : cleaned;

    const difficulty =
      marks <= 2
        ? 'Easy'
        : /prove|design|analyze|evaluate|derive|reduce|construct/i.test(text)
          ? 'Hard'
          : 'Moderate';

    const bloom = /define|state|list|what is/i.test(text)
      ? 'Remember'
      : /explain|differentiate|compare|summarize/i.test(text)
        ? 'Understand'
        : /solve|convert|construct|apply|calculate/i.test(text)
          ? 'Apply'
          : /analyze|prove|investigate/i.test(text)
            ? 'Analyze'
            : /evaluate|design|formulate/i.test(text)
              ? 'Evaluate'
              : 'Apply';

    candidates.push({
      text,
      unit: activeUnit,
      marks,
      type: marks <= 4 ? 'Part A (Short)' : marks >= 15 ? 'Part C (Analytical)' : 'Part B (Long)',
      difficulty,
      bloom,
      co: `CO${activeUnit}`
    });

    if (candidates.length >= 40) break;
  }

  return candidates;
}
