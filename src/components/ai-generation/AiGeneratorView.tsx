import React, { useState, useMemo, useRef } from 'react';
import {
  Sparkles,
  CheckCircle,
  ShieldCheck,
  RefreshCw,
  Upload,
  FileText,
  Trash2,
  Cpu,
  Sliders,
  BookOpen,
  AlertCircle,
  Plus
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Breadcrumb } from '../common/Breadcrumb';
import type { StudyMaterialType } from '../../types';
import { generatePaperApi, uploadStudyMaterialFile } from '../../services/examcellService';

export const AiGeneratorView: React.FC = () => {
  const {
    setActiveTab,
    addToast,
    subjects,
    blueprint,
    questions,
    studyMaterials,
    addStudyMaterial,
    removeStudyMaterial,
    setPaper,
    setAllPapers,
    user,
    aiConfig,
    aiStatus,
    refreshAiStatus,
    logAuditEvent,
    setIsAddSubjectModalOpen
  } = useApp();

  const [selectedSubject, setSelectedSubject] = useState(blueprint.subjectCode || subjects[0]?.code || '');
  const [selectedUnits, setSelectedUnits] = useState<number[]>([1, 2, 3, 4, 5]);
  const [noveltySetting, setNoveltySetting] = useState('High');

  // Difficulty split synchronized with Blueprint (editable here too)
  const [easyPct, setEasyPct] = useState(blueprint.difficultySplit?.easy ?? 20);
  const [modPct, setModPct] = useState(blueprint.difficultySplit?.moderate ?? 50);
  const [hardPct, setHardPct] = useState(blueprint.difficultySplit?.hard ?? 30);

  // Material upload controls
  const [uploadType, setUploadType] = useState<StudyMaterialType>('unit_notes');
  const [uploadUnit, setUploadUnit] = useState<number | 'all'>(1);
  const [isUploadingMat, setIsUploadingMat] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [currentProgressStep, setCurrentProgressStep] = useState(0);
  const [lastResultInfo, setLastResultInfo] = useState<{
    provider: string;
    summary: string;
    easy: number;
    moderate: number;
    hard: number;
  } | null>(null);

  const currentSubject = useMemo(
    () => subjects.find((s) => s.code === selectedSubject) || subjects[0] || null,
    [subjects, selectedSubject]
  );

  React.useEffect(() => {
    if (!selectedSubject && subjects.length > 0) {
      setSelectedSubject(subjects[0].code);
    }
  }, [subjects, selectedSubject]);

  const subjectMaterials = useMemo(
    () => studyMaterials.filter((m) => m.subjectCode === selectedSubject),
    [studyMaterials, selectedSubject]
  );

  const subjectBankCount = useMemo(
    () => questions.filter((q) => q.subjectCode === selectedSubject).length,
    [questions, selectedSubject]
  );

  const difficultySum = easyPct + modPct + hardPct;

  const progressSteps = [
    `Loading syllabus, unit notes & previous papers for ${selectedSubject}...`,
    `Scanning ${subjectBankCount} question-bank items & ${subjectMaterials.length} attached reference docs...`,
    `Computing Easy (${easyPct}%), Moderate (${modPct}%), Hard (${hardPct}%) & Bloom constraints...`,
    `Running logical synthesis via ${aiStatus?.ollama?.online ? `Ollama (${aiConfig.ollamaModel})` : 'AI Engine / Cloud Fallback'}...`,
    'Checking semantic similarity against previous year papers to block repeats...',
    'Validating total marks & saving generated paper to Appwrite...'
  ];

  const handleMaterialUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!selectedSubject) {
      addToast('Please add and select a subject first.', 'warning');
      setIsAddSubjectModalOpen(true);
      return;
    }

    setIsUploadingMat(true);
    try {
      const res = await uploadStudyMaterialFile({
        file,
        subjectCode: selectedSubject,
        unit: uploadType === 'syllabus' || uploadType === 'previous_paper' ? 'all' : uploadUnit,
        materialType: uploadType,
        uploadedBy: user.name
      });
      addStudyMaterial(res.material);
      logAuditEvent('MATERIAL_UPLOADED', 'AI Knowledge Base', `${selectedSubject}: ${file.name}`, 'SUCCESS');
      addToast(
        `Uploaded "${file.name}" (${res.extractedCharCount.toLocaleString()} chars extracted to Appwrite).`,
        'success'
      );
    } catch (err: any) {
      addToast(err.message || 'Failed to upload reference material.', 'danger');
    } finally {
      setIsUploadingMat(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStartGeneration = async () => {
    if (!currentSubject) {
      addToast('Please add a subject first before generating a paper.', 'warning');
      setIsAddSubjectModalOpen(true);
      return;
    }
    if (difficultySum !== 100) {
      addToast('Difficulty percentages (Easy + Moderate + Hard) must equal 100%.', 'warning');
      return;
    }

    setIsGenerating(true);
    setCurrentProgressStep(0);

    const timer = setInterval(() => {
      setCurrentProgressStep((prev) => (prev < progressSteps.length - 1 ? prev + 1 : prev));
    }, 1100);

    try {
      const response = await generatePaperApi({
        subject: currentSubject,
        selectedUnits,
        blueprint: {
          ...blueprint,
          difficultySplit: { easy: easyPct, moderate: modPct, hard: hardPct }
        },
        noveltySetting,
        questionBank: questions,
        studyMaterials: subjectMaterials,
        generatedBy: user.name,
        aiConfig
      });

      clearInterval(timer);
      setCurrentProgressStep(progressSteps.length);

      setPaper(response.paper);
      setAllPapers((prev) => [response.paper, ...prev]);
      setLastResultInfo({
        provider: response.provider,
        summary: response.analysisSummary,
        easy: response.actualBreakdown.easy,
        moderate: response.actualBreakdown.moderate,
        hard: response.actualBreakdown.hard
      });

      addToast(
        `Generated ${response.paper.id} via ${response.provider} (${response.actualBreakdown.easy} Easy / ${response.actualBreakdown.moderate} Mod / ${response.actualBreakdown.hard} Hard)!`,
        'success'
      );
      setIsGenerating(false);
      setActiveTab('review-workspace');
    } catch (err: any) {
      clearInterval(timer);
      setIsGenerating(false);
      addToast(err.message || 'Paper generation failed. Check AI server status.', 'danger');
    }
  };

  const toggleUnit = (u: number) => {
    if (selectedUnits.includes(u)) {
      if (selectedUnits.length === 1) return;
      setSelectedUnits(selectedUnits.filter((x) => x !== u));
    } else {
      setSelectedUnits([...selectedUnits, u].sort());
    }
  };

  const materialTypeLabel: Record<StudyMaterialType, string> = {
    syllabus: 'Syllabus',
    unit_notes: 'Unit Notes',
    question_bank: 'Question Bank',
    previous_paper: 'Previous Paper'
  };

  return (
    <div className="generator-container">
      <Breadcrumb />

      <div className="page-header">
        <div>
          <h2 className="page-title">
            <Sparkles size={22} className="text-blue-600 inline-block mr-2" />
            AI Question Paper Generator
          </h2>
          <p className="page-subtitle">
            Logically analyzes attached Syllabus, Unit-wise Notes, Question Banks, and Previous Year Papers using{' '}
            <strong>Online Shared AI</strong> with optional <strong>Local AI Agent ({aiConfig.ollamaModel})</strong>.
          </p>
        </div>

        <div className="header-actions">
          <button
            className="btn-secondary"
            onClick={() => refreshAiStatus()}
            title="Refresh AI Model Connection"
          >
            <Cpu size={15} />
            {aiConfig.mode === 'local-agent' || aiConfig.mode === 'local-first'
              ? aiStatus?.ollama?.online
                ? `Local Agent Online (${aiConfig.ollamaModel})`
                : 'Online AI Fallback Ready'
              : aiStatus?.cloudFallback?.anyReady
                ? 'Online AI Active (All Users)'
                : 'Local/Online AI Ready'}
          </button>
          <button className="btn-secondary" onClick={() => setActiveTab('administration')}>
            Configure AI Keys
          </button>
        </div>
      </div>

      {!isGenerating ? (
        <div className="generator-grid">
          {/* Left Form Panel */}
          <div className="card-panel">
            <div className="card-panel-header">
              <h3>Generation &amp; Difficulty Configuration</h3>
              <span className="badge badge-info">Appwrite + AI Synced</span>
            </div>

            <div className="panel-form-body">
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Target Subject</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '3px 9px', fontSize: '11.5px' }}
                    onClick={() => setIsAddSubjectModalOpen(true)}
                  >
                    <Plus size={12} /> Add Subject
                  </button>
                </div>
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="form-control"
                >
                  {subjects.length === 0 ? (
                    <option value="">No subjects added yet — click "+ Add Subject"</option>
                  ) : (
                    subjects.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name} ({s.department})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="form-group">
                <label>Select Syllabus Units for Coverage</label>
                <div className="units-checkbox-grid">
                  {(currentSubject?.units || [1, 2, 3, 4, 5].map((n) => ({ number: n, name: `Unit ${n}` }))).map(
                    (u) => (
                      <label
                        key={u.number}
                        className={`unit-chip ${selectedUnits.includes(u.number) ? 'selected' : ''}`}
                        title={u.name}
                      >
                        <input
                          type="checkbox"
                          checked={selectedUnits.includes(u.number)}
                          onChange={() => toggleUnit(u.number)}
                        />
                        <span>Unit {u.number}</span>
                      </label>
                    )
                  )}
                </div>
              </div>

              {/* Difficulty Split Controls (Easy / Moderate / Hard) */}
              <div className="difficulty-split-box">
                <div className="diff-header">
                  <span className="flex items-center gap-1.5 font-semibold text-xs text-primary">
                    <Sliders size={14} className="text-blue-600" />
                    Difficulty Split (Total: {difficultySum}%)
                  </span>
                  {difficultySum !== 100 && (
                    <span className="text-xs text-red-500 font-semibold flex items-center gap-1">
                      <AlertCircle size={12} /> Must equal 100%
                    </span>
                  )}
                </div>
                <div className="diff-sliders-grid">
                  <label className="diff-field">
                    <span>Easy ({easyPct}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={easyPct}
                      onChange={(e) => setEasyPct(Number(e.target.value))}
                    />
                  </label>
                  <label className="diff-field">
                    <span>Moderate ({modPct}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={modPct}
                      onChange={(e) => setModPct(Number(e.target.value))}
                    />
                  </label>
                  <label className="diff-field">
                    <span>Hard ({hardPct}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={hardPct}
                      onChange={(e) => setHardPct(Number(e.target.value))}
                    />
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label>Novelty &amp; Originality Threshold</label>
                <select
                  value={noveltySetting}
                  onChange={(e) => setNoveltySetting(e.target.value)}
                  className="form-control"
                >
                  <option value="Maximum">Maximum Originality (95%+ Novelty vs Previous Papers)</option>
                  <option value="High">High Novelty (90%+ Novelty)</option>
                  <option value="Standard">Standard Mix (Question Bank + AI Synthesis)</option>
                </select>
              </div>

              <div className="info-box">
                <ShieldCheck size={18} className="text-blue-600 shrink-0" />
                <p className="text-xs text-secondary">
                  AI analyzes all attached <strong>Syllabus</strong>, <strong>Unit Notes</strong>,{' '}
                  <strong>Question Banks ({subjectBankCount} items)</strong>, and{' '}
                  <strong>Previous Year Papers</strong> to prevent repeats and enforce your exact difficulty split.
                </p>
              </div>

              <button
                className="btn-generate-submit"
                onClick={handleStartGeneration}
                disabled={difficultySum !== 100}
              >
                <Sparkles size={18} /> Generate Examination Paper
              </button>
            </div>
          </div>

          {/* Right Panel: Attached Subject Knowledge Base + Blueprint Summary */}
          <div className="right-stack">
            <div className="card-panel">
              <div className="card-panel-header">
                <h3 className="flex items-center gap-2">
                  <BookOpen size={16} className="text-blue-600" />
                  Subject Knowledge Base ({subjectMaterials.length} Docs)
                </h3>
                <span className="badge badge-success">Appwrite Storage</span>
              </div>

              <div className="materials-body">
                <div className="material-upload-bar">
                  <select
                    value={uploadType}
                    onChange={(e) => setUploadType(e.target.value as StudyMaterialType)}
                    className="form-control"
                  >
                    <option value="syllabus">Syllabus</option>
                    <option value="unit_notes">Unit-wise Notes</option>
                    <option value="previous_paper">Previous Year Question Paper</option>
                    <option value="question_bank">Question Bank File</option>
                  </select>

                  {uploadType === 'unit_notes' || uploadType === 'question_bank' ? (
                    <select
                      value={uploadUnit}
                      onChange={(e) =>
                        setUploadUnit(e.target.value === 'all' ? 'all' : Number(e.target.value))
                      }
                      className="form-control"
                    >
                      <option value="all">All Units</option>
                      {[1, 2, 3, 4, 5].map((u) => (
                        <option key={u} value={u}>
                          Unit {u}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.txt,.csv,.xlsx,.xls,.md"
                    style={{ display: 'none' }}
                    onChange={handleMaterialUpload}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isUploadingMat}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={14} /> {isUploadingMat ? 'Extracting...' : 'Attach File'}
                  </button>
                </div>

                <div className="materials-list">
                  {subjectMaterials.length === 0 ? (
                    <div className="empty-materials">
                      No documents attached yet for {selectedSubject}. Attach Syllabus, Unit Notes, or Previous Papers above.
                    </div>
                  ) : (
                    subjectMaterials.map((m) => (
                      <div key={m.id} className="material-row">
                        <FileText size={15} className="text-blue-600 shrink-0" />
                        <div className="material-meta">
                          <span className="material-name">{m.fileName}</span>
                          <span className="material-sub">
                            {materialTypeLabel[m.materialType]}
                            {m.unit ? ` • Unit ${m.unit}` : ' • All Units'} &bull;{' '}
                            {Math.round((m.extractedText?.length || 0) / 100) / 10}k chars
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => removeStudyMaterial(m.id)}
                          title="Remove document"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="card-panel">
              <div className="card-panel-header">
                <h3>Active Blueprint Constraints</h3>
                <span className="badge badge-success">{blueprint.status}</span>
              </div>

              <div className="constraints-body">
                {(blueprint.parts || []).map((p) => (
                  <div key={p.partName} className="constraint-item">
                    <span className="constraint-label">{p.partName} Structure:</span>
                    <span className="constraint-value">
                      {p.questionCount} × {p.marksPerQuestion}M = {p.totalMarks} Marks
                    </span>
                  </div>
                ))}
                <div className="constraint-item">
                  <span className="constraint-label">Difficulty Balance:</span>
                  <span className="constraint-value">
                    {easyPct}% Easy / {modPct}% Moderate / {hardPct}% Hard
                  </span>
                </div>
                {lastResultInfo && (
                  <div className="constraint-item">
                    <span className="constraint-label">Last Generation ({lastResultInfo.provider}):</span>
                    <span className="constraint-value">
                      {lastResultInfo.easy}E / {lastResultInfo.moderate}M / {lastResultInfo.hard}H
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card-panel progress-card">
          <div className="progress-header text-center">
            <div className="spinner-icon">
              <RefreshCw size={36} className="animate-spin text-blue-600 mx-auto" />
            </div>
            <h3 className="text-lg font-bold text-primary mt-2">Generating Examination Paper</h3>
            <p className="text-xs text-muted">
              Analyzing Syllabus, Unit Notes, Previous Papers &amp; Question Bank via AI...
            </p>
          </div>

          <div className="progress-steps-list">
            {progressSteps.map((stepText, idx) => {
              const isDone = idx < currentProgressStep;
              const isCurrent = idx === currentProgressStep;
              return (
                <div
                  key={idx}
                  className={`progress-step-row ${
                    isDone ? 'step-done' : isCurrent ? 'step-current' : 'step-waiting'
                  }`}
                >
                  <div className="step-icon-cell">
                    {isDone && <CheckCircle size={18} className="text-green-600" />}
                    {isCurrent && <RefreshCw size={18} className="animate-spin text-blue-600" />}
                    {!isDone && !isCurrent && <span className="dot-waiting">○</span>}
                  </div>
                  <span className="step-text">{stepText}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <style>{`
        .generator-container {
          padding: 24px;
          max-width: 1280px;
          margin: 0 auto;
        }

        .generator-grid {
          display: grid;
          grid-template-columns: 1.05fr 1fr;
          gap: 20px;
          align-items: start;
        }

        .right-stack {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .panel-form-body {
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .form-group label {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .form-control {
          width: 100%;
          padding: 9px 12px;
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-size: 13px;
          background: var(--bg-tertiary);
          outline: none;
          color: var(--text-primary);
        }

        .units-checkbox-grid {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .unit-chip {
          padding: 8px 14px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-size: 12px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .unit-chip.selected {
          background: var(--info-bg);
          border-color: var(--brand-accent);
          color: var(--brand-accent);
          font-weight: 700;
        }

        .difficulty-split-box {
          padding: 12px 14px;
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          background: var(--bg-primary);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .diff-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .diff-sliders-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        .diff-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 11.5px;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .diff-field input[type="range"] {
          width: 100%;
          accent-color: var(--brand-accent);
        }

        .materials-body {
          padding: 16px 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .material-upload-bar {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }

        .material-upload-bar .form-control {
          flex: 1;
          min-width: 120px;
        }

        .materials-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 220px;
          overflow-y: auto;
        }

        .empty-materials {
          padding: 16px;
          text-align: center;
          font-size: 12px;
          color: var(--text-muted);
          border: 1px dashed var(--border-color);
          border-radius: var(--radius-md);
        }

        .material-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 10px;
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          background: var(--bg-primary);
        }

        .material-meta {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .material-name {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .material-sub {
          font-size: 11px;
          color: var(--text-muted);
        }

        .info-box {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px;
          background: var(--bg-primary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
        }

        .btn-generate-submit {
          width: 100%;
          padding: 12px;
          background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
          color: white;
          border: none;
          border-radius: var(--radius-md);
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: var(--shadow-md);
          transition: opacity 0.15s ease;
        }

        .btn-generate-submit:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .constraints-body {
          padding: 16px 20px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .constraint-item {
          display: flex;
          justify-content: space-between;
          padding: 10px 12px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-size: 12.5px;
        }

        .constraint-label {
          color: var(--text-muted);
        }

        .constraint-value {
          font-weight: 700;
          color: var(--text-primary);
        }

        .progress-card {
          padding: 30px;
          max-width: 650px;
          margin: 40px auto;
        }

        .progress-steps-list {
          margin-top: 24px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .progress-step-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 14px;
          border-radius: var(--radius-md);
          border: 1px solid var(--border-color);
          background: var(--bg-primary);
        }

        .step-done {
          background: var(--success-bg);
          border-color: var(--success-border);
        }

        .step-current {
          background: var(--info-bg);
          border-color: var(--brand-accent);
          font-weight: 600;
        }

        .step-waiting {
          opacity: 0.5;
        }

        .step-text {
          font-size: 13px;
          color: var(--text-primary);
        }

        .animate-spin {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @media (max-width: 1024px) {
          .generator-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
};
