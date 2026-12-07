---
name: exam-paper-generator
description: >-
  University Examination Paper Generation Skill. Use when drafting, synthesizing,
  or regenerating structured university exam questions (Part A, Part B, Part C)
  from syllabus documents, unit notes, question banks, and previous papers while
  preventing one-word swaps, duplicate stems, and template repetition.
---

# Exam Paper Generation Skill (`SKILL.md`)

Follow this specification whenever generating a full examination paper or replacing an individual question for a subject.

---

## 1. Core Originality Rules (Anti-Clone & Anti-One-Word-Swap)

1. **No One-Word Swaps**: Never reuse an existing Question Bank or Previous Year Paper sentence by substituting 1–4 words (e.g., changing *"uninformed search"* to *"heuristic search"* in the same sentence template). Rewrite from scratch with a new problem framing, mechanism, or concrete scenario.
2. **No Boilerplate Template Spam**: Never repeat canned stems such as *"Define and explain the core principles of..."* or *"Illustrate and apply the methodology for..."* across questions. Every question in a paper must read like a distinct problem authored by a senior subject-matter examiner.
3. **No Bare Unit-Title Placeholders**: Never substitute the broad Unit Name (`UNIT 2: AI IN HEALTHCARE`) directly as the subject of a generic sentence. Extract specific technical subtopics, algorithms, models, theorems, or workflows from the uploaded Syllabus and Unit Notes.
4. **Either/Or Pair Independence**: For every `(a) OR (b)` pair, `(a)` and `(b)` MUST test **different subtopics** and **different question structures** within that unit. Never produce equivalent or mirrored `(a)` and `(b)` prompts.
5. **Opening Stem Diversity**: Vary sentence openings across consecutive questions (e.g., *Contrast...*, *Trace...*, *Why does...*, *Design...*, *Given [scenario/data]...*, *Diagnose...*, *Derive...*).

---

## 2. Marks-Scaled Question Design Rules

Match depth, length, and cognitive demand strictly to the slot's mark allocation:

### Part A — Short Questions (`2–4 Marks`)
- **Length**: 1–2 crisp sentences (no multi-paragraph case studies).
- **Target Blooms**: `Remember`, `Understand`, `Apply` (micro-scale).
- **Effective Formats**:
  - **Precision Distinction**: Contrast two related concepts, guarantees, or failure conditions (e.g., *greedy best-first vs. A\* optimality*).
  - **Boundary / Failure Probe**: Ask why a naïve rule or assumption breaks under a specific condition.
  - **Micro-Trace / Formula Check**: Give a 2–3 node/value input or equation and ask for one step, output, or complexity order.
  - **Targeted Application**: State one concrete role or trade-off of a specific technique in a named system.

### Part B — Analytical & Applied Questions (`8–13 Marks`)
- **Length**: Detailed single problem or structured two-part decomposition **`(i) ... (5–6 Marks)  (ii) ... (7–8 Marks)`** totaling exact slot marks.
- **Target Blooms**: `Apply`, `Analyze`, `Evaluate`.
- **Effective Formats**:
  - **Worked Algorithmic / Mathematical Problem**: Provide concrete parameters, graphs, payoff matrices, probabilities, or state spaces and require step-by-step execution + complexity/optimality analysis.
  - **Constrained Architecture / Pipeline Design**: Specify concrete engineering constraints (latency, explainability, partial observability, memory, bias, safety) and ask for system architecture, representation, and verification plan.
  - **Failure Diagnosis & Remediation**: Present a realistic flawed deployment or broken model assumption; require root-cause analysis and concrete redesign.
  - **Comparative Trade-off Study**: Compare multiple technical strategies across concrete metrics and justify selection for a defined workload.

### Part C — Capstone Synthesis (`15–16 Marks`)
- **Length**: Multi-dimensional problem or end-to-end case study with explicit deliverables.
- **Target Blooms**: `Analyze`, `Evaluate`, `Create`.
- **Effective Formats**:
  - End-to-end real-world system formulation covering problem representation, algorithm/model selection, worked decision flow, risk/ethical/safety guardrails, and quantitative evaluation criteria.

---

## 3. Syllabus & Material Grounding Workflow

1. **Map Units to Subtopics**: Parse the uploaded `SYLLABUS` and `UNIT NOTES` per unit (`Unit 1`..`Unit 5`). List concrete concepts/algorithms per unit before drafting any question.
2. **Assign Unique `(Subtopic, Cognitive Angle)` Per Slot**: Never assign the same subtopic to two questions in the same unit unless one tests mathematical mechanics and the other tests architectural trade-offs or failure diagnosis.
3. **Filter Against Previous Papers & Question Bank**: Compare every drafted question against `PREVIOUS YEAR QUESTION PAPERS` and `REFERENCE QUESTION BANK`. Reject and rewrite any draft sharing >45% meaningful content-word overlap or differing by <=3 content words.
4. **Verify Blueprint Totals**: Ensure exact slot count, mark totals (`Part A` + `Part B` + `Part C`), unit coverage, and target `Easy / Moderate / Hard` split.

---

## 4. Required Output JSON Contract

When invoked programmatically by the QuestX AI Engine, return **ONLY valid JSON** matching:

```json
{
  "analysisSummary": "Concise summary of syllabus subtopics, bloom alignment, and anti-clone checks applied",
  "questions": [
    {
      "slotKey": "1",
      "text": "Complete, domain-grounded question text without trailing boilerplate like '(2 Marks)' unless multi-part marks breakdown is inside (i)/(ii)",
      "difficulty": "Easy | Moderate | Hard",
      "bloom": "Remember | Understand | Apply | Analyze | Evaluate | Create",
      "co": "CO1",
      "topic": "Specific syllabus subtopic tested",
      "source": "Concept Synthesis"
    }
  ]
}
```
