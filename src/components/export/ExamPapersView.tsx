import React, { useState } from 'react';
import {
  Layers,
  Plus,
  Check,
  CheckSquare,
  Lock,
  BrainCircuit,
  FileText,
  Printer,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Database
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BlueprintView } from '../blueprint/BlueprintView';
import { AiGeneratorView } from '../ai-generation/AiGeneratorView';
import { ReviewWorkspaceView } from '../review-approval/ReviewWorkspaceView';
import { LockedPaperView } from '../review-approval/LockedPaperView';
import { OfficialPaperPreview } from './OfficialPaperPreview';
import type { ExaminationPaper } from '../../types';

export const ExamPapersView: React.FC = () => {
  const { activeTab, setActiveTab, allPapers, paper, setPaper, subjects, questions, studyMaterials } =
    useApp();
  const [blueprintStep, setBlueprintStep] = useState<number>(0);
  const [fileConfirmed, setFileConfirmed] = useState<boolean>(false);

  const currentStep =
    activeTab === 'ai-generator'
      ? 6
      : activeTab === 'review-workspace'
        ? 7
        : activeTab === 'locked-papers' || activeTab === 'official-export'
          ? 8
          : blueprintStep;

  const hasAnyPaper = allPapers.length > 0 || Boolean(paper.id);

  const unifiedSteps = [
    { num: 1, label: 'Upload & Subject' },
    { num: 2, label: 'Structure' },
    { num: 3, label: 'Difficulty' },
    { num: 4, label: 'Cognitive' },
    { num: 5, label: 'Units' },
    { num: 6, label: 'AI Generator' },
    { num: 7, label: 'Review' },
    { num: 8, label: 'Finalize & Export' }
  ];

  const canSelectStep = (stepNum: number) => {
    if (stepNum === 1) return true;
    if (stepNum <= 5) return fileConfirmed || stepNum <= blueprintStep;
    if (stepNum === 6) return fileConfirmed || blueprintStep >= 5 || currentStep >= 6;
    if (stepNum === 7 || stepNum === 8) return hasAnyPaper || currentStep >= stepNum;
    return false;
  };

  const handleStepClick = (stepNum: number) => {
    if (!canSelectStep(stepNum)) return;
    if (stepNum <= 5) {
      setBlueprintStep(stepNum);
      setActiveTab('blueprint');
    } else if (stepNum === 6) {
      setActiveTab('ai-generator');
    } else if (stepNum === 7) {
      setActiveTab('review-workspace');
    } else if (stepNum === 8) {
      setActiveTab('locked-papers');
    }
  };

  const handleBlueprintStepChange = (stepNum: number) => {
    setBlueprintStep(stepNum);
    if (stepNum === 0) {
      setActiveTab('exam-papers');
    } else {
      setActiveTab('blueprint');
    }
  };

  const handleOpenPaper = (target: ExaminationPaper, destination: 'review' | 'export' | 'lock') => {
    setPaper(target);
    if (destination === 'export') setActiveTab('official-export');
    else if (destination === 'lock') setActiveTab('locked-papers');
    else setActiveTab('review-workspace');
  };

  const getStatusClass = (status: ExaminationPaper['status']) => {
    if (status === 'Locked') return 'badge-locked';
    if (status === 'Approved') return 'badge-approved';
    if (status === 'Under Review' || status === 'Reviewed') return 'badge-warning';
    return 'badge-draft';
  };

  return (
    <div className="exam-papers-module-container">
      {/* Page Header */}
<<<<<<< HEAD
      <div className="ep-header-row no-print">
=======
      <div className="ep-header-row">
>>>>>>> a66d7b6012802f8331f885407bbf36fa00899106
        <div>
          <h2 className="ep-page-title">
            <Layers size={20} className="text-blue-600" />
            <span>Exam Papers</span>
          </h2>
          <p className="ep-page-sub">
            Prepare blueprints, generate papers from syllabus documents, review drafts, and seal
            official copies.
          </p>
        </div>

        <div className="ep-header-actions">
          {currentStep === 0 ? (
            <>
              {subjects.length > 0 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setActiveTab('ai-generator')}
                >
                  <BrainCircuit size={15} /> AI Generator
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleBlueprintStepChange(1)}
              >
                <Plus size={16} /> New Exam Paper
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleBlueprintStepChange(0)}
            >
              <ArrowLeft size={14} /> All Exam Papers
            </button>
          )}
        </div>
      </div>

      {/* Step 0: Purposeful Institutional Overview + "+" Launchpad */}
      {currentStep === 0 && (
        <div className="ep-overview-grid">
          {/* Left: Papers Repository Table */}
          <div className="card-panel ep-papers-panel">
            <div className="card-panel-header">
              <div className="panel-title">
                <FileText size={16} className="text-blue-600" />
                <h3>Examination Papers ({allPapers.length})</h3>
              </div>
              <button
                type="button"
                className="ep-inline-add-btn"
                onClick={() => handleBlueprintStepChange(1)}
                title="Start new exam paper setup"
              >
                <Plus size={14} /> Create Paper
              </button>
            </div>

            {allPapers.length === 0 ? (
              <div className="ep-empty-state">
                <div className="ep-empty-icon">
                  <FileText size={20} />
                </div>
                <h4>No examination papers created yet</h4>
                <p>
                  Start a new setup to select a subject, upload syllabus or reference files, and
                  configure your paper structure step by step.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleBlueprintStepChange(1)}
                >
                  <Plus size={15} /> Start Exam Paper Setup
                </button>
              </div>
            ) : (
              <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Paper ID &amp; Subject</th>
                      <th>Date</th>
                      <th>Marks</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allPapers.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="ep-paper-id">{p.id}</div>
                          <div className="ep-paper-sub">
                            {p.subjectCode} — {p.subjectName} ({p.version})
                          </div>
                        </td>
                        <td className="ep-date-cell">{p.examDate}</td>
                        <td>
                          <strong>{p.maxMarks} M</strong>
                        </td>
                        <td>
                          <span className={`badge ${getStatusClass(p.status)}`}>{p.status}</span>
                        </td>
                        <td>
                          <div className="ep-row-actions">
                            <button
                              type="button"
                              className="ep-row-btn"
                              onClick={() => handleOpenPaper(p, 'review')}
                              title="Review questions and approvals"
                            >
                              <CheckSquare size={13} /> Review
                            </button>
                            <button
                              type="button"
                              className="ep-row-btn"
                              onClick={() => handleOpenPaper(p, 'lock')}
                              title="Vault and seal status"
                            >
                              <Lock size={13} /> Vault
                            </button>
                            <button
                              type="button"
                              className="ep-row-btn"
                              onClick={() => handleOpenPaper(p, 'export')}
                              title="Official print preview"
                            >
                              <Printer size={13} /> Print
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right: Guided Setup Card & Workspace Context */}
          <div className="ep-side-stack">
            <div className="card-panel ep-setup-card">
              <div className="ep-setup-top">
                <button
                  type="button"
                  className="ep-plus-action"
                  onClick={() => handleBlueprintStepChange(1)}
                  aria-label="Start new exam paper setup"
                >
                  <span className="ep-plus-square">
                    <Plus size={18} />
                  </span>
                  <span className="ep-plus-copy">
                    <strong>Start Guided Paper Setup</strong>
                    <span>Upload file &amp; configure 8-step workflow</span>
                  </span>
                  <ArrowRight size={16} className="ep-plus-arrow" />
                </button>
              </div>

              <div className="ep-workflow-outline">
                <div className="ep-outline-label">Workflow Sequence</div>
                <ol className="ep-outline-list">
                  <li>
                    <span className="ep-step-tag">1</span>
                    <div>
                      <strong>Upload &amp; Subject</strong>
                      <span>Attach syllabus, notes, or bank file</span>
                    </div>
                  </li>
                  <li>
                    <span className="ep-step-tag">2–5</span>
                    <div>
                      <strong>Blueprint Configuration</strong>
                      <span>Structure, difficulty, Bloom split &amp; units</span>
                    </div>
                  </li>
                  <li>
                    <span className="ep-step-tag">6–8</span>
                    <div>
                      <strong>Generate, Review &amp; Seal</strong>
                      <span>AI synthesis, dual signoff &amp; PDF export</span>
                    </div>
                  </li>
                </ol>
              </div>
            </div>

            <div className="card-panel ep-stats-card">
              <div className="ep-stat-row">
                <span className="ep-stat-name">
                  <BookOpen size={14} className="text-blue-600" /> Registered Subjects
                </span>
                <strong>{subjects.length}</strong>
              </div>
              <div className="ep-stat-row">
                <span className="ep-stat-name">
                  <FileText size={14} className="text-blue-600" /> Reference Documents
                </span>
                <strong>{studyMaterials.length}</strong>
              </div>
              <div className="ep-stat-row">
                <span className="ep-stat-name">
                  <Database size={14} className="text-blue-600" /> Question Bank Items
                </span>
                <strong>{questions.length}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unified Step Progress Bar (Steps 1..8) */}
      {currentStep > 0 && (
<<<<<<< HEAD
        <div className="unified-stepper-wrap no-print">
=======
        <div className="unified-stepper-wrap">
>>>>>>> a66d7b6012802f8331f885407bbf36fa00899106
          <div className="unified-stepper" role="navigation" aria-label="Exam paper steps">
            {unifiedSteps.map((s, idx) => {
              const isDone = currentStep > s.num;
              const isCurrent = currentStep === s.num;
              const enabled = canSelectStep(s.num);

              return (
                <React.Fragment key={s.num}>
                  <button
                    type="button"
                    className={`unified-step-btn ${
                      isDone ? 'done' : isCurrent ? 'current' : 'pending'
                    }`}
                    disabled={!enabled}
                    onClick={() => handleStepClick(s.num)}
                  >
                    <span className="unified-step-num">
                      {isDone ? <Check size={12} /> : s.num}
                    </span>
                    <span className="unified-step-lbl">{s.label}</span>
                  </button>
                  {idx < unifiedSteps.length - 1 && (
                    <div className={`unified-step-line ${isDone ? 'done' : ''}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Step Content */}
      {currentStep >= 1 && currentStep <= 5 && (
        <div className="blueprint-ai-wrapper">
          <BlueprintView
            controlledStep={currentStep}
            onStepChange={handleBlueprintStepChange}
            onFileConfirmedChange={setFileConfirmed}
          />
        </div>
      )}

      {currentStep === 6 && (
        <div className="ai-generator-wrapper">
          <AiGeneratorView />
        </div>
      )}

      {currentStep === 7 && (
        <div className="review-wrapper">
          <ReviewWorkspaceView />
        </div>
      )}

      {currentStep === 8 && (
        <div className="locked-export-wrapper">
          {activeTab === 'official-export' ? <OfficialPaperPreview /> : <LockedPaperView />}
        </div>
      )}

      <style>{`
        .exam-papers-module-container {
          padding: 24px;
          width: 100%;
          max-width: 1360px;
          margin: 0 auto;
        }

        .ep-header-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          margin-bottom: 20px;
        }

        .ep-page-title {
          font-size: 20px;
          font-weight: 700;
          color: var(--text-primary);
          display: flex;
          align-items: center;
          gap: 8px;
          letter-spacing: -0.01em;
        }

        .ep-page-sub {
          font-size: 13px;
          color: var(--text-muted);
          margin-top: 3px;
        }

        .ep-header-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        /* Overview 2-Column Layout */
        .ep-overview-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.7fr) minmax(280px, 1fr);
          gap: 20px;
          align-items: start;
        }

        .ep-inline-add-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-size: 12px;
          font-weight: 600;
          color: var(--text-primary);
          cursor: pointer;
        }

        .ep-inline-add-btn:hover {
          border-color: var(--brand-accent);
          color: var(--brand-accent);
        }

        .ep-empty-state {
          padding: 44px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 10px;
        }

        .ep-empty-icon {
          width: 42px;
          height: 42px;
          border-radius: var(--radius-md);
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          color: var(--text-muted);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .ep-empty-state h4 {
          font-size: 15px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .ep-empty-state p {
          font-size: 13px;
          color: var(--text-muted);
          max-width: 400px;
          line-height: 1.5;
          margin-bottom: 6px;
        }

        .ep-paper-id {
          font-family: var(--font-mono);
          font-size: 12.5px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .ep-paper-sub {
          font-size: 12px;
          color: var(--text-muted);
          margin-top: 2px;
        }

        .ep-date-cell {
          font-size: 12.5px;
          color: var(--text-secondary);
          white-space: nowrap;
        }

        .ep-row-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .ep-row-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 9px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          font-size: 11.5px;
          font-weight: 600;
          color: var(--text-secondary);
          cursor: pointer;
        }

        .ep-row-btn:hover {
          background: var(--brand-accent);
          border-color: var(--brand-accent);
          color: #ffffff;
        }

        /* Side Launchpad */
        .ep-side-stack {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .ep-setup-top {
          padding: 16px;
          border-bottom: 1px solid var(--border-color);
        }

        .ep-plus-action {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          background: var(--bg-primary);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-md);
          cursor: pointer;
          text-align: left;
          transition: border-color 0.15s ease, background-color 0.15s ease;
        }

        .ep-plus-action:hover {
          border-color: var(--brand-accent);
          background: var(--info-bg);
        }

        .ep-plus-square {
          width: 36px;
          height: 36px;
          border-radius: var(--radius-md);
          background: var(--brand-accent);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .ep-plus-copy {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .ep-plus-copy strong {
          font-size: 13.5px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .ep-plus-copy span {
          font-size: 11.5px;
          color: var(--text-muted);
        }

        .ep-plus-arrow {
          color: var(--text-muted);
          flex-shrink: 0;
        }

        .ep-plus-action:hover .ep-plus-arrow {
          color: var(--brand-accent);
        }

        .ep-workflow-outline {
          padding: 16px;
        }

        .ep-outline-label {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--text-muted);
          margin-bottom: 12px;
        }

        .ep-outline-list {
          list-style: none;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .ep-outline-list li {
          display: flex;
          align-items: flex-start;
          gap: 10px;
        }

        .ep-step-tag {
          font-family: var(--font-mono);
          font-size: 11px;
          font-weight: 700;
          padding: 2px 7px;
          border-radius: var(--radius-sm);
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          color: var(--text-secondary);
          flex-shrink: 0;
          margin-top: 1px;
        }

        .ep-outline-list li div {
          display: flex;
          flex-direction: column;
          gap: 1px;
        }

        .ep-outline-list li strong {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .ep-outline-list li span {
          font-size: 11.5px;
          color: var(--text-muted);
        }

        .ep-stats-card {
          padding: 6px 16px;
        }

        .ep-stat-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid var(--border-color);
          font-size: 12.5px;
          color: var(--text-secondary);
        }

        .ep-stat-row:last-child {
          border-bottom: none;
        }

        .ep-stat-name {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        /* Unified 8-Step Bar */
        .unified-stepper-wrap {
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-lg);
          margin-bottom: 20px;
          padding: 10px 14px;
        }

        .unified-stepper {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
        }

        .unified-step-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 4px 6px;
          border-radius: var(--radius-md);
          flex-shrink: 0;
        }

        .unified-step-btn:disabled {
          cursor: default;
          opacity: 0.5;
        }

        .unified-step-num {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 700;
          background: var(--bg-tertiary);
          color: var(--text-muted);
          border: 1px solid var(--border-color);
        }

        .unified-step-btn.current .unified-step-num {
          background: var(--brand-primary);
          color: #ffffff;
          border-color: var(--brand-primary);
        }

        .unified-step-btn.done .unified-step-num {
          background: var(--success);
          color: #ffffff;
          border-color: var(--success);
        }

        .unified-step-lbl {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-muted);
          white-space: nowrap;
        }

        .unified-step-btn.current .unified-step-lbl {
          color: var(--text-primary);
        }

        .unified-step-btn.done .unified-step-lbl {
          color: var(--success);
        }

        .unified-step-line {
          flex: 1;
          min-width: 12px;
          height: 1px;
          background: var(--border-color);
        }

        .unified-step-line.done {
          background: var(--success);
        }

        .exam-papers-module-container .blueprint-container,
        .exam-papers-module-container .generator-container,
        .exam-papers-module-container .review-workspace-container,
        .exam-papers-module-container .locked-container,
        .exam-papers-module-container .official-export-page {
          padding: 0;
          max-width: 100%;
          margin: 0;
        }

        @media (max-width: 960px) {
          .ep-overview-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 640px) {
          .exam-papers-module-container {
            padding: 16px;
          }
        }
      `}</style>
    </div>
  );
};
