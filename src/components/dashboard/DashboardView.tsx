import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Database,
  Clock,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Search,
  Layers,
  Plus,
  BookOpen,
  Lock
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface AttentionItem {
  id: string;
  severity: 'warning' | 'alert' | 'success';
  title: string;
  subtitle: string;
  actionLabel: string;
  targetTab: string;
  paperId?: string;
}

export const DashboardView: React.FC = () => {
  const {
    user,
    setActiveTab,
    questions,
    subjects,
    studyMaterials,
    blueprint,
    allPapers,
    paper,
    setPaper,
    setIsAddSubjectModalOpen
  } = useApp();
  const [paperSearch, setPaperSearch] = useState('');

  const activePaper = paper.id ? paper : allPapers[0];

  const pendingReviewsCount = allPapers.filter((p) => p.status === 'Under Review').length;
  const lockedPapersCount = allPapers.filter(
    (p) => p.status === 'Locked' || p.status === 'Approved'
  ).length;

  const filteredPapers = useMemo(() => {
    const q = paperSearch.trim().toLowerCase();
    if (!q) return allPapers;
    return allPapers.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.subjectCode.toLowerCase().includes(q) ||
        p.subjectName.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q)
    );
  }, [allPapers, paperSearch]);

  // Live workflow stages derived strictly from Appwrite / context state
  const pipelineSteps = useMemo(() => {
    const hasBlueprint = blueprint.status === 'Finalized' || Boolean(blueprint.subjectCode);
    const hasMaterialsOrBank = questions.length > 0 || studyMaterials.length > 0;
    const hasPaper = allPapers.length > 0;
    const rev1Done = Boolean(activePaper) && activePaper.reviewer1?.status === 'Approved';
    const rev2Done = Boolean(activePaper) && activePaper.reviewer2?.status === 'Approved';
    const isLocked = Boolean(activePaper) && activePaper.status === 'Locked';

    const stages = [
      {
        label: 'Blueprint',
        done: hasBlueprint,
        sub: hasBlueprint ? 'Configured' : 'Not set'
      },
      {
        label: 'Sources & Bank',
        done: hasMaterialsOrBank,
        sub: `${studyMaterials.length} docs • ${questions.length} Qs`
      },
      {
        label: 'Paper Generated',
        done: hasPaper,
        sub: hasPaper ? `${allPapers.length} paper(s)` : 'Pending'
      },
      {
        label: 'Reviewer 1',
        done: rev1Done,
        sub: rev1Done ? 'Approved' : hasPaper ? 'Pending' : 'Waiting'
      },
      {
        label: 'Reviewer 2',
        done: rev2Done,
        sub: rev2Done ? 'Approved' : hasPaper ? 'Pending' : 'Waiting'
      },
      {
        label: 'Vault Lock',
        done: isLocked,
        sub: isLocked ? 'Sealed' : 'Unlocked'
      }
    ];

    const firstPending = stages.findIndex((s) => !s.done);
    return stages.map((s, idx) => ({
      ...s,
      state: s.done ? 'completed' : idx === firstPending ? 'current' : 'pending'
    }));
  }, [blueprint, questions.length, studyMaterials.length, allPapers.length, activePaper]);

  // Live action items derived strictly from real records
  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];

    if (subjects.length === 0) {
      items.push({
        id: 'no-subjects',
        severity: 'warning',
        title: 'No subjects registered yet',
        subtitle: 'Add a subject with syllabus units to start uploading materials and generating papers.',
        actionLabel: 'Add Subject',
        targetTab: 'add-subject'
      });
    } else if (questions.length === 0 && studyMaterials.length === 0) {
      items.push({
        id: 'empty-sources',
        severity: 'warning',
        title: 'No questions or reference files uploaded',
        subtitle: `${subjects.length} subject(s) configured. Attach a syllabus or question bank to begin.`,
        actionLabel: 'Upload Files',
        targetTab: 'upload-bank'
      });
    } else if (questions.length === 0) {
      items.push({
        id: 'empty-bank',
        severity: 'warning',
        title: 'Question bank pool has 0 standalone items',
        subtitle: `${studyMaterials.length} reference file(s) attached. You can also import questions into the bank.`,
        actionLabel: 'Import Questions',
        targetTab: 'upload-bank'
      });
    }

    for (const p of allPapers) {
      if (items.length >= 4) break;
      if (p.status === 'Under Review') {
        const pendingWho =
          p.reviewer1.status !== 'Approved' && p.reviewer2.status !== 'Approved'
            ? 'Reviewer 1 & 2 signoffs'
            : p.reviewer1.status !== 'Approved'
              ? 'Reviewer 1 signoff'
              : 'Reviewer 2 signoff';
        items.push({
          id: `review-${p.id}`,
          severity: 'warning',
          title: `${p.id} awaiting ${pendingWho}`,
          subtitle: `${p.subjectCode} — ${p.subjectName} (${p.version})`,
          actionLabel: 'Review Paper',
          targetTab: 'review-workspace',
          paperId: p.id
        });
      } else if (p.status === 'Approved') {
        items.push({
          id: `lock-${p.id}`,
          severity: 'success',
          title: `${p.id} approved and ready to lock`,
          subtitle: `${p.subjectCode} — Dual review completed`,
          actionLabel: 'Seal Paper',
          targetTab: 'review-workspace',
          paperId: p.id
        });
      }
    }

    if (items.length === 0) {
      items.push({
        id: 'all-clear',
        severity: 'success',
        title: 'All papers and repositories are up to date',
        subtitle: `${subjects.length} subject(s) • ${studyMaterials.length} file(s) • ${allPapers.length} paper(s)`,
        actionLabel: 'Open Exam Papers',
        targetTab: 'exam-papers'
      });
    }

    return items.slice(0, 4);
  }, [subjects.length, questions.length, studyMaterials.length, allPapers]);

  return (
    <div className="dashboard-container">
      {/* Clean Institutional Header */}
      <div className="dash-header">
        <div>
          <h1 className="dash-title">Welcome, {user.name}</h1>
        </div>

        <div className="dash-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsAddSubjectModalOpen(true)}
          >
            <Plus size={15} /> Add Subject
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setActiveTab('exam-papers')}
          >
            Open Paper Workspace <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Unified 4-Cell Summary Bar */}
      <div className="dash-metrics-bar">
        <button
          type="button"
          className="dash-metric-cell"
          onClick={() => setActiveTab('question-bank')}
        >
          <div className="metric-top">
            <span className="metric-lbl">Subjects &amp; Docs</span>
            <BookOpen size={15} className="text-blue-600" />
          </div>
          <div className="metric-num">{subjects.length}</div>
          <div className="metric-meta">{studyMaterials.length} reference file(s) attached</div>
        </button>

        <button
          type="button"
          className="dash-metric-cell"
          onClick={() => setActiveTab('question-bank')}
        >
          <div className="metric-top">
            <span className="metric-lbl">Question Bank</span>
            <Database size={15} className="text-blue-600" />
          </div>
          <div className="metric-num">{questions.length}</div>
          <div className="metric-meta">
            {questions.length === 0 ? 'Upload questions to populate' : 'Verified bank items'}
          </div>
        </button>

        <button
          type="button"
          className="dash-metric-cell"
          onClick={() => setActiveTab('review-workspace')}
        >
          <div className="metric-top">
            <span className="metric-lbl">Pending Review</span>
            <Clock size={15} className="text-amber-600" />
          </div>
          <div className="metric-num">{String(pendingReviewsCount).padStart(2, '0')}</div>
          <div className="metric-meta">Awaiting reviewer signoff</div>
        </button>

        <button
          type="button"
          className="dash-metric-cell"
          onClick={() => setActiveTab('locked-papers')}
        >
          <div className="metric-top">
            <span className="metric-lbl">Approved &amp; Locked</span>
            <Lock size={15} className="text-green-600" />
          </div>
          <div className="metric-num">{String(lockedPapersCount).padStart(2, '0')}</div>
          <div className="metric-meta">Ready for official print</div>
        </button>
      </div>

      {/* Live Workflow Pipeline */}
      <div className="card-panel dash-pipeline-panel">
        <div className="card-panel-header">
          <div className="panel-title">
            <Layers size={16} className="text-blue-600" />
            <h3>Active Paper Pipeline</h3>
          </div>
          <span className="text-muted text-xs">
            {activePaper
              ? `${activePaper.id} • ${activePaper.subjectCode} — ${activePaper.subjectName}`
              : 'No active paper generated yet'}
          </span>
        </div>

        <div className="dash-pipeline-body">
          <div className="workflow-stepper">
            {pipelineSteps.map((step, idx) => (
              <React.Fragment key={step.label}>
                <div className={`step-item step-${step.state}`}>
                  <div className="step-badge">
                    {step.state === 'completed' ? <CheckCircle size={14} /> : idx + 1}
                  </div>
                  <div className="step-info">
                    <span className="step-label">{step.label}</span>
                    <span className="step-sub">{step.sub}</span>
                  </div>
                </div>
                {idx < pipelineSteps.length - 1 && (
                  <div className={`step-line ${step.done ? 'step-line-active' : ''}`} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Dual Grid: Real Action Queue + Examination Papers Table */}
      <div className="dashboard-dual-grid">
        <div className="card-panel">
          <div className="card-panel-header">
            <div className="panel-title">
              <AlertTriangle size={16} className="text-amber-600" />
              <h3>Action Queue</h3>
            </div>
            <span className="badge badge-info">{attentionItems.length} Item(s)</span>
          </div>

          <div className="action-items-list">
            {attentionItems.map((item) => (
              <div key={item.id} className="action-item">
                <span className={`action-dot dot-${item.severity}`} aria-hidden="true" />
                <div className="action-details">
                  <span className="action-text">{item.title}</span>
                  <span className="action-sub">{item.subtitle}</span>
                </div>
                <button
                  type="button"
                  className="action-link-btn"
                  onClick={() => {
                    if (item.paperId) {
                      const target = allPapers.find((p) => p.id === item.paperId);
                      if (target) setPaper(target);
                    }
                    if (item.targetTab === 'add-subject') {
                      setIsAddSubjectModalOpen(true);
                    } else {
                      setActiveTab(item.targetTab);
                    }
                  }}
                >
                  {item.actionLabel} <ArrowRight size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="card-panel">
          <div className="card-panel-header">
            <div className="panel-title">
              <FileSpreadsheet size={16} className="text-blue-600" />
              <h3>Recent Examination Papers ({allPapers.length})</h3>
            </div>
            <div className="table-search-box">
              <Search size={14} className="text-muted" />
              <input
                type="text"
                placeholder="Search paper or subject..."
                value={paperSearch}
                onChange={(e) => setPaperSearch(e.target.value)}
                aria-label="Search examination papers"
              />
            </div>
          </div>

          <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Paper &amp; Subject</th>
                  <th>Marks</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPapers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-muted">
                      {allPapers.length === 0 ? (
                        <div className="empty-table-prompt">
                          <p>No examination papers generated yet.</p>
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => setActiveTab('exam-papers')}
                          >
                            <Plus size={14} /> Set Up Exam Paper
                          </button>
                        </div>
                      ) : (
                        'No papers match your search.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredPapers.slice(0, 6).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="font-mono text-xs font-bold">{p.id}</div>
                        <div className="text-muted text-xs">
                          {p.subjectCode} — {p.subjectName}
                        </div>
                      </td>
                      <td>
                        <strong>{p.maxMarks} M</strong>
                      </td>
                      <td>{p.examDate}</td>
                      <td>
                        <span
                          className={`badge ${
                            p.status === 'Locked'
                              ? 'badge-locked'
                              : p.status === 'Approved'
                                ? 'badge-approved'
                                : p.status === 'Under Review'
                                  ? 'badge-warning'
                                  : 'badge-draft'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-table-action"
                          onClick={() => {
                            setPaper(p);
                            setActiveTab(
                              p.status === 'Locked' ? 'locked-papers' : 'review-workspace'
                            );
                          }}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <style>{`
        .dashboard-container {
          padding: 24px;
          max-width: 1360px;
          margin: 0 auto;
        }

        .dash-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          padding-bottom: 18px;
          margin-bottom: 20px;
          border-bottom: 1px solid var(--border-color);
        }

        .dash-title {
          font-size: 22px;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.02em;
          line-height: 1.2;
        }

        .dash-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        /* Unified 4-cell Summary Bar */
        .dash-metrics-bar {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-lg);
          overflow: hidden;
          margin-bottom: 20px;
        }

        .dash-metric-cell {
          background: transparent;
          border: none;
          border-right: 1px solid var(--border-color);
          padding: 16px 18px;
          text-align: left;
          cursor: pointer;
          transition: background-color 0.12s ease;
        }

        .dash-metric-cell:last-child {
          border-right: none;
        }

        .dash-metric-cell:hover {
          background: var(--bg-tertiary);
        }

        .metric-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
        }

        .metric-lbl {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .metric-num {
          font-family: var(--font-mono);
          font-size: 26px;
          font-weight: 800;
          color: var(--text-primary);
          line-height: 1.1;
          margin-bottom: 4px;
        }

        .metric-meta {
          font-size: 11.5px;
          color: var(--text-muted);
        }

        .dash-pipeline-panel {
          margin-bottom: 20px;
        }

        .dash-pipeline-body {
          padding: 16px 20px;
        }

        .workflow-stepper {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          overflow-x: auto;
          padding: 2px 0;
        }

        .step-item {
          display: flex;
          align-items: center;
          gap: 9px;
          flex-shrink: 0;
        }

        .step-badge {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 12px;
        }

        .step-completed .step-badge {
          background: var(--success-bg);
          color: var(--success);
          border: 1px solid var(--success-border);
        }

        .step-current .step-badge {
          background: var(--info-bg);
          color: var(--brand-accent);
          border: 2px solid var(--brand-accent);
        }

        .step-pending .step-badge {
          background: var(--bg-tertiary);
          color: var(--text-muted);
          border: 1px solid var(--border-color);
        }

        .step-info {
          display: flex;
          flex-direction: column;
        }

        .step-label {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .step-sub {
          font-size: 10.5px;
          color: var(--text-muted);
        }

        .step-line {
          flex: 1;
          min-width: 16px;
          height: 2px;
          background: var(--border-color);
        }

        .step-line-active {
          background: var(--success);
        }

        .dashboard-dual-grid {
          display: grid;
          grid-template-columns: 1fr 1.25fr;
          gap: 20px;
          align-items: start;
        }

        .action-items-list {
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .action-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 11px 12px;
          border-radius: var(--radius-md);
          border: 1px solid var(--border-color);
          background: var(--bg-primary);
        }

        .action-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .dot-warning { background: var(--warning); }
        .dot-alert { background: var(--danger); }
        .dot-success { background: var(--success); }

        .action-details {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .action-text {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .action-sub {
          font-size: 11.5px;
          color: var(--text-muted);
        }

        .action-link-btn {
          background: none;
          border: none;
          color: var(--brand-accent);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
        }

        .action-link-btn:hover {
          text-decoration: underline;
        }

        .table-search-box {
          display: flex;
          align-items: center;
          gap: 6px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 5px 10px;
        }

        .table-search-box input {
          border: none;
          background: transparent;
          font-size: 12px;
          outline: none;
          color: var(--text-primary);
          width: 150px;
        }

        .empty-table-prompt {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          padding: 12px;
        }

        .btn-table-action {
          padding: 4px 10px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          color: var(--text-secondary);
        }

        .btn-table-action:hover {
          background: var(--brand-accent);
          color: #ffffff;
          border-color: var(--brand-accent);
        }

        @media (max-width: 1024px) {
          .dash-metrics-bar {
            grid-template-columns: repeat(2, 1fr);
          }
          .dash-metric-cell:nth-child(2) {
            border-right: none;
          }
          .dash-metric-cell:nth-child(1),
          .dash-metric-cell:nth-child(2) {
            border-bottom: 1px solid var(--border-color);
          }
          .dashboard-dual-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 640px) {
          .dashboard-container {
            padding: 16px;
          }
          .dash-metrics-bar {
            grid-template-columns: 1fr;
          }
          .dash-metric-cell {
            border-right: none;
            border-bottom: 1px solid var(--border-color);
          }
          .dash-metric-cell:last-child {
            border-bottom: none;
          }
        }
      `}</style>
    </div>
  );
};
