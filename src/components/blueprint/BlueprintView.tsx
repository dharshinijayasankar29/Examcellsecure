import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Layers,
  Sparkles,
  Save,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Search,
  Calendar,
  Clock,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  Trash2,
  RotateCcw,
  Sliders,
  FileSpreadsheet,
  BrainCircuit,
  Gauge,
  UploadCloud,
  FileText
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
<<<<<<< HEAD
=======
import { Breadcrumb } from '../common/Breadcrumb';
>>>>>>> a66d7b6012802f8331f885407bbf36fa00899106
import type { StudyMaterialType } from '../../types';
import { uploadStudyMaterialFile } from '../../services/examcellService';

interface ExamPart {
  id: string;
  partName: string;
  choice: string;
  questionCount: number;
  marksPerQuestion: number;
}

interface BlueprintViewProps {
  controlledStep?: number;
  onStepChange?: (step: number) => void;
  onFileConfirmedChange?: (confirmed: boolean) => void;
}

export const BlueprintView: React.FC<BlueprintViewProps> = ({
  controlledStep,
  onStepChange,
  onFileConfirmedChange
}) => {
  const {
    setActiveTab,
    addToast,
    subjects,
    questions,
    blueprint,
    saveBlueprint,
    setIsAddSubjectModalOpen,
    studyMaterials,
    addStudyMaterial,
    removeStudyMaterial,
    user,
    logAuditEvent
  } = useApp();

  // Step 0 = "+" Start screen; Steps 1..5 = Progressive Setup Wizard
  const [internalStep, setInternalStep] = useState<number>(0);
  const [fileConfirmed, setFileConfirmed] = useState<boolean>(false);

  const isControlled = controlledStep !== undefined;
  const wizardStep = isControlled ? controlledStep : internalStep;
  const setWizardStep = (step: number) => {
    if (onStepChange) onStepChange(step);
    if (!isControlled) setInternalStep(step);
  };
  const confirmFiles = () => {
    setFileConfirmed(true);
    if (onFileConfirmedChange) onFileConfirmedChange(true);
  };

  // ── Subject selection state ────────────────────────────
  const [selectedSubjectCode, setSelectedSubjectCode] = useState<string>('');
  const [subjectSearchQuery, setSubjectSearchQuery] = useState('');
  const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);

  const effectiveSubjectCode =
    selectedSubjectCode || blueprint.subjectCode || subjects[0]?.code || '';

  // Selected subject object (safe fallback when no subjects exist yet)
  const selectedSubject = useMemo(
    () =>
      subjects.find((s) => s.code === effectiveSubjectCode) ||
      subjects[0] || {
        code: 'NO-SUBJECT',
        name: 'No Subject Added Yet',
        department: 'Add a subject to begin',
        semester: 1,
        regulation: 'R2021',
        totalQuestions: 0,
        units: [
          { number: 1, name: 'Unit 1' },
          { number: 2, name: 'Unit 2' },
          { number: 3, name: 'Unit 3' },
          { number: 4, name: 'Unit 4' },
          { number: 5, name: 'Unit 5' }
        ]
      },
    [subjects, effectiveSubjectCode]
  );

  // ── Step 1: File Upload state ──────────────────────────
  const [uploadType, setUploadType] = useState<StudyMaterialType>('syllabus');
  const [uploadUnit, setUploadUnit] = useState<number | 'all'>('all');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const subjectMaterials = useMemo(
    () => studyMaterials.filter((m) => m.subjectCode === selectedSubject.code),
    [studyMaterials, selectedSubject.code]
  );

  // ── Exam Date state (Allows typing + theme calendar) ────
  const [examDate, setExamDate] = useState(
    blueprint.examDate || new Date().toISOString().split('T')[0]
  );
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  const parsedDate = useMemo(() => {
    const d = new Date(examDate);
    return isNaN(d.getTime()) ? new Date() : d;
  }, [examDate]);

  const [calendarViewYear, setCalendarViewYear] = useState(parsedDate.getFullYear() || 2026);
  const [calendarViewMonth, setCalendarViewMonth] = useState(parsedDate.getMonth() || 0);

  // ── Exam Duration state ────────────────────────────────
  const [examDuration, setExamDuration] = useState(blueprint.durationHours || '3 Hours');

  const filteredSubjects = useMemo(() => {
    if (!subjectSearchQuery.trim()) return subjects;
    const q = subjectSearchQuery.toLowerCase();
    return subjects.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [subjects, subjectSearchQuery]);

  // ── Step 2: Question Structure ─────────────────────────
  const [examParts, setExamParts] = useState<ExamPart[]>([
    {
      id: 'p-1',
      partName: 'Part A',
      choice: 'Compulsory Short Answers',
      questionCount: 10,
      marksPerQuestion: 2
    },
    {
      id: 'p-2',
      partName: 'Part B',
      choice: 'Either / Or Choice (5 Units)',
      questionCount: 5,
      marksPerQuestion: 13
    },
    {
      id: 'p-3',
      partName: 'Part C',
      choice: 'Compulsory Analytical / Case Study',
      questionCount: 1,
      marksPerQuestion: 15
    }
  ]);

  const totalCalculatedMarks = useMemo(() => {
    return examParts.reduce((sum, p) => sum + p.questionCount * p.marksPerQuestion, 0);
  }, [examParts]);

  const handleUpdatePart = (id: string, field: keyof ExamPart, value: string | number) => {
    setExamParts((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  const handleAddPart = () => {
    const nextLetter = String.fromCharCode(65 + examParts.length);
    setExamParts((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}`,
        partName: `Part ${nextLetter}`,
        choice: 'Optional / Additional Questions',
        questionCount: 2,
        marksPerQuestion: 5
      }
    ]);
  };

  const handleRemovePart = (id: string) => {
    if (examParts.length <= 1) {
      addToast('Examination must have at least one section.', 'warning');
      return;
    }
    setExamParts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleResetParts = () => {
    setExamParts([
      {
        id: 'p-1',
        partName: 'Part A',
        choice: 'Compulsory Short Answers',
        questionCount: 10,
        marksPerQuestion: 2
      },
      {
        id: 'p-2',
        partName: 'Part B',
        choice: 'Either / Or Choice (5 Units)',
        questionCount: 5,
        marksPerQuestion: 13
      },
      {
        id: 'p-3',
        partName: 'Part C',
        choice: 'Compulsory Analytical / Case Study',
        questionCount: 1,
        marksPerQuestion: 15
      }
    ]);
    addToast('Reset to standard university 100-mark template.', 'info');
  };

  // ── Step 3: Difficulty Mix ─────────────────────────────
  const [easyPct, setEasyPct] = useState(blueprint.difficultySplit?.easy ?? 20);
  const [modPct, setModPct] = useState(blueprint.difficultySplit?.moderate ?? 50);
  const [hardPct, setHardPct] = useState(blueprint.difficultySplit?.hard ?? 30);
  const difficultyTotal = easyPct + modPct + hardPct;

  const setDifficultyPreset = (easy: number, mod: number, hard: number) => {
    setEasyPct(easy);
    setModPct(mod);
    setHardPct(hard);
  };

  // ── Step 4: Bloom Taxonomy ─────────────────────────────
  const [remPct, setRemPct] = useState(blueprint.bloomSplit?.remember ?? 10);
  const [undPct, setUndPct] = useState(blueprint.bloomSplit?.understand ?? 20);
  const [appPct, setAppPct] = useState(blueprint.bloomSplit?.apply ?? 30);
  const [anaPct, setAnaPct] = useState(blueprint.bloomSplit?.analyze ?? 25);
  const [evaPct, setEvaPct] = useState(blueprint.bloomSplit?.evaluate ?? 15);
  const bloomTotal = remPct + undPct + appPct + anaPct + evaPct;

  // ── Step 5: Unit Coverage ──────────────────────────────
  const [unitWeightsBySubject, setUnitWeightsBySubject] = useState<{
    [subjectCode: string]: { [unitNum: number]: number };
  }>({});

  const unitWeights = useMemo(() => {
    const existing = unitWeightsBySubject[selectedSubject.code];
    if (existing) return existing;
    const count = selectedSubject.units.length || 5;
    const defaultWeight = Math.floor(100 / count);
    const initial: { [unitNum: number]: number } = {};
    selectedSubject.units.forEach((u, i) => {
      initial[u.number] = i === count - 1 ? 100 - defaultWeight * (count - 1) : defaultWeight;
    });
    return initial;
  }, [unitWeightsBySubject, selectedSubject]);

  const totalUnitCoverage = useMemo(() => {
    return Object.values(unitWeights).reduce((sum, val) => sum + (val || 0), 0);
  }, [unitWeights]);

  const handleUpdateUnitWeight = (unitNum: number, weight: number) => {
    const clamped = Math.max(0, Math.min(100, weight));
    setUnitWeightsBySubject((prev) => ({
      ...prev,
      [selectedSubject.code]: {
        ...unitWeights,
        [unitNum]: clamped
      }
    }));
  };

  const handleResetUnitWeightsEqual = () => {
    const count = selectedSubject.units.length || 5;
    const equalWeight = Math.floor(100 / count);
    const updated: { [unitNum: number]: number } = {};
    selectedSubject.units.forEach((u, i) => {
      updated[u.number] = i === count - 1 ? 100 - equalWeight * (count - 1) : equalWeight;
    });
    setUnitWeightsBySubject((prev) => ({
      ...prev,
      [selectedSubject.code]: updated
    }));
    addToast('Distributed weights equally across all syllabus units.', 'info');
  };

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setIsCalendarOpen(false);
      }
    };
    if (isCalendarOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isCalendarOpen]);

  const daysInMonth = new Date(calendarViewYear, calendarViewMonth + 1, 0).getDate();
  const firstDayIndex = new Date(calendarViewYear, calendarViewMonth, 1).getDay();
  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];

  const handleSelectCalendarDate = (day: number) => {
    const formattedMonth = String(calendarViewMonth + 1).padStart(2, '0');
    const formattedDay = String(day).padStart(2, '0');
    setExamDate(`${calendarViewYear}-${formattedMonth}-${formattedDay}`);
    setIsCalendarOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (subjects.length === 0 || selectedSubject.code === 'NO-SUBJECT') {
      addToast('Please add a subject first before uploading a file.', 'warning');
      setIsAddSubjectModalOpen(true);
      return;
    }

    setIsUploadingFile(true);
    try {
      const res = await uploadStudyMaterialFile({
        file,
        subjectCode: selectedSubject.code,
        unit: uploadType === 'syllabus' || uploadType === 'previous_paper' ? 'all' : uploadUnit,
        materialType: uploadType,
        uploadedBy: user.name
      });
      addStudyMaterial(res.material);
      logAuditEvent(
        'MATERIAL_UPLOADED',
        'Blueprint Setup',
        `${selectedSubject.code}: ${file.name}`,
        'SUCCESS'
      );
      addToast(
        `Uploaded "${file.name}" (${res.extractedCharCount.toLocaleString()} chars extracted).`,
        'success'
      );
    } catch (err: any) {
      addToast(err.message || 'File upload failed. Ensure the AI server is running.', 'danger');
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const buildCurrentBlueprintPayload = () => ({
    examId: `EXAM-2026-${selectedSubject.code}-01`,
    subjectCode: selectedSubject.code,
    examDate,
    durationHours: examDuration,
    parts: examParts.map((p) => ({
      partName: (p.partName.startsWith('Part A')
        ? 'Part A'
        : p.partName.startsWith('Part C')
          ? 'Part C'
          : 'Part B') as 'Part A' | 'Part B' | 'Part C',
      questionCount: p.questionCount,
      marksPerQuestion: p.marksPerQuestion,
      choice: p.choice,
      totalMarks: p.questionCount * p.marksPerQuestion
    })),
    difficultySplit: {
      easy: easyPct,
      moderate: modPct,
      hard: hardPct
    },
    bloomSplit: {
      remember: remPct,
      understand: undPct,
      apply: appPct,
      analyze: anaPct,
      evaluate: evaPct
    },
    unitDistribution: Object.entries(unitWeights).map(([unit, markPercentage]) => ({
      unit: Number(unit),
      markPercentage
    })),
    status: 'Finalized' as const
  });

  const handleSaveBlueprint = async () => {
    if (subjects.length === 0) {
      addToast('Please add a subject first before saving a blueprint.', 'warning');
      setIsAddSubjectModalOpen(true);
      return;
    }
    if (difficultyTotal !== 100 || bloomTotal !== 100 || totalUnitCoverage !== 100) {
      addToast(
        'Cannot save blueprint: Difficulty, Bloom, and Unit distributions must all equal 100%.',
        'danger'
      );
      return;
    }
    await saveBlueprint(buildCurrentBlueprintPayload());
  };

  const handleProceedToGeneration = async () => {
    if (subjects.length === 0) {
      addToast('Please add a subject first before generating a paper.', 'warning');
      setIsAddSubjectModalOpen(true);
      return;
    }
    if (difficultyTotal !== 100 || bloomTotal !== 100 || totalUnitCoverage !== 100) {
      addToast('Please ensure total percentages equal 100% before proceeding.', 'warning');
      return;
    }
    await saveBlueprint(buildCurrentBlueprintPayload());
    setActiveTab('ai-generator');
  };

  const handleNextStep = () => {
    if (wizardStep === 1) {
      if (subjects.length === 0) {
        addToast('Please add a subject first.', 'warning');
        setIsAddSubjectModalOpen(true);
        return;
      }
      if (subjectMaterials.length === 0) {
        addToast('Please upload and confirm a file first using the + button.', 'warning');
        return;
      }
      confirmFiles();
      setWizardStep(2);
      return;
    }

    if (wizardStep === 2) {
      if (totalCalculatedMarks <= 0) {
        addToast('Total marks must be greater than 0.', 'warning');
        return;
      }
      setWizardStep(3);
      return;
    }

    if (wizardStep === 3) {
      if (difficultyTotal !== 100) {
        addToast('Difficulty percentages (Easy + Moderate + Hard) must equal 100%.', 'warning');
        return;
      }
      setWizardStep(4);
      return;
    }

    if (wizardStep === 4) {
      if (bloomTotal !== 100) {
        addToast("Bloom's Taxonomy percentages must equal 100%.", 'warning');
        return;
      }
      setWizardStep(5);
      return;
    }
  };

  const quickDurationPresets = ['3 Hours', '2 Hours', '1.5 Hours', '1 Hour'];

  const wizardSteps = [
    { num: 1, label: 'Upload & Subject' },
    { num: 2, label: 'Question Structure' },
    { num: 3, label: 'Difficulty Mix' },
    { num: 4, label: 'Cognitive Split' },
    { num: 5, label: 'Unit Coverage' }
  ];

  const materialTypeLabel: Record<StudyMaterialType, string> = {
    syllabus: 'Syllabus',
    unit_notes: 'Unit Notes',
    question_bank: 'Question Bank',
    previous_paper: 'Previous Paper'
  };

  return (
    <div className="blueprint-container">
      {!isControlled && (
        <>
<<<<<<< HEAD
          {/* Page Header */}
          <div className="page-header">
            <div>
              <h2 className="page-title">
                <Layers size={20} className="text-blue-600" />
                Set Up Exam Paper
              </h2>
              <p className="page-subtitle">
                {wizardStep === 0
                  ? 'Start by adding your reference file, then configure the exam paper step by step.'
                  : `Step ${wizardStep} of 5 — ${selectedSubject.code} (${selectedSubject.name})`}
              </p>
            </div>

=======
          <Breadcrumb />

          {/* Page Header */}
          <div className="page-header">
            <div>
              <h2 className="page-title">
                <Layers size={20} className="text-blue-600" />
                Set Up Exam Paper
              </h2>
              <p className="page-subtitle">
                {wizardStep === 0
                  ? 'Start by adding your reference file, then configure the exam paper step by step.'
                  : `Step ${wizardStep} of 5 — ${selectedSubject.code} (${selectedSubject.name})`}
              </p>
            </div>

>>>>>>> a66d7b6012802f8331f885407bbf36fa00899106
            {wizardStep > 0 && (
              <div className="header-actions">
                {wizardStep === 5 && (
                  <>
                    <button type="button" className="btn-secondary" onClick={handleSaveBlueprint}>
                      <Save size={15} /> Save Blueprint
                    </button>
                    <button type="button" className="btn-primary" onClick={handleProceedToGeneration}>
                      <Sparkles size={15} /> Generate Paper <ArrowRight size={14} />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── STEP 0: Clean "+" Entry Point ── */}
      {!isControlled && wizardStep === 0 && (
        <div className="card-panel bp-start-card">
          <button
            type="button"
            className="bp-plus-launcher"
            onClick={() => setWizardStep(1)}
            aria-label="Start exam paper setup and upload file"
          >
            <span className="bp-plus-circle">
              <Plus size={32} />
            </span>
            <span className="bp-start-title">Start Exam Paper Setup</span>
            <span className="bp-start-sub">
              Click + to choose subject, upload your syllabus / notes / question file, and
              configure the paper step by step.
            </span>
          </button>
        </div>
      )}

      {/* ── STEPS 1..5: Step-by-Step Progress & Single Focused Step ── */}
      {wizardStep > 0 && (
        <>
          {!isControlled && (
            <div className="card-panel bp-stepper-card">
              <div className="bp-stepper">
                {wizardSteps.map((s, idx) => {
                  const isDone = wizardStep > s.num;
                  const isCurrent = wizardStep === s.num;
                  const canJump = s.num === 1 || (fileConfirmed && s.num <= wizardStep);

                  return (
                    <React.Fragment key={s.num}>
                      <button
                        type="button"
                        className={`bp-step-btn ${
                          isDone ? 'done' : isCurrent ? 'current' : 'pending'
                        }`}
                        disabled={!canJump}
                        onClick={() => canJump && setWizardStep(s.num)}
                      >
                        <span className="bp-step-num">
                          {isDone ? <Check size={13} /> : s.num}
                        </span>
                        <span className="bp-step-lbl">{s.label}</span>
                      </button>
                      {idx < wizardSteps.length - 1 && (
                        <div className={`bp-step-line ${isDone ? 'done' : ''}`} />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── STEP 1: Subject, Schedule & Upload File ── */}
          {wizardStep === 1 && (
            <div className="card-panel step-card">
              <div className="card-panel-header">
                <div className="panel-title">
                  <BookOpen size={17} className="text-blue-600" />
                  <h3>Step 1 — Choose Subject &amp; Upload File</h3>
                </div>
                <span className="badge badge-info">Step 1 of 5</span>
              </div>

              <div className="step1-body">
                <div className="step1-controls-grid">
                  {/* Searchable Subject Selector */}
                  <div className="control-group subject-searchable-group">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <label className="control-label">
                        <GraduationCap size={14} /> Select Subject
                      </label>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                        onClick={() => setIsAddSubjectModalOpen(true)}
                      >
                        <Plus size={12} /> Add Subject
                      </button>
                    </div>

                    <div className="searchable-dropdown-wrapper">
                      <div
                        className="subject-selector-trigger"
                        onClick={() => setIsSubjectDropdownOpen(!isSubjectDropdownOpen)}
                      >
                        <div className="selected-subject-meta">
                          <span className="subject-code-tag">{selectedSubject.code}</span>
                          <span className="subject-title-text">{selectedSubject.name}</span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`chevron-icon ${isSubjectDropdownOpen ? 'open' : ''}`}
                        />
                      </div>

                      {isSubjectDropdownOpen && (
                        <div className="subject-dropdown-menu">
                          <div className="dropdown-search-bar">
                            <Search size={14} className="text-muted" />
                            <input
                              type="text"
                              placeholder="Search by code, subject name, or dept..."
                              value={subjectSearchQuery}
                              onChange={(e) => setSubjectSearchQuery(e.target.value)}
                              autoFocus
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>

                          <div className="dropdown-list-items">
                            {filteredSubjects.length === 0 ? (
                              <div className="no-subjects-found">No matching subjects found</div>
                            ) : (
                              filteredSubjects.map((sub) => (
                                <div
                                  key={sub.code}
                                  className={`subject-option-item ${
                                    sub.code === effectiveSubjectCode ? 'active' : ''
                                  }`}
                                  onClick={() => {
                                    setSelectedSubjectCode(sub.code);
                                    setIsSubjectDropdownOpen(false);
                                  }}
                                >
                                  <div className="option-code-row">
                                    <span className="opt-code">{sub.code}</span>
                                    <span className="opt-sem">Semester {sub.semester}</span>
                                    <span className="opt-bank-count">
                                      {sub.totalQuestions} Questions
                                    </span>
                                  </div>
                                  <div className="opt-name">{sub.name}</div>
                                  <div className="opt-dept">{sub.department}</div>
                                  {sub.code === effectiveSubjectCode && (
                                    <Check size={14} className="check-active-icon" />
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Exam Date */}
                  <div className="control-group" ref={calendarRef}>
                    <label className="control-label">
                      <Calendar size={14} /> Exam Date
                    </label>
                    <div className="theme-date-picker-wrapper">
                      <input
                        type="text"
                        className="typeable-input date-text-input"
                        placeholder="YYYY-MM-DD"
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                      />
                      <button
                        type="button"
                        className="theme-calendar-trigger-btn"
                        onClick={() => {
                          const nextOpen = !isCalendarOpen;
                          if (nextOpen) {
                            const d = new Date(examDate);
                            if (!isNaN(d.getTime())) {
                              setCalendarViewYear(d.getFullYear());
                              setCalendarViewMonth(d.getMonth());
                            }
                          }
                          setIsCalendarOpen(nextOpen);
                        }}
                        title="Open calendar"
                      >
                        <Calendar size={16} />
                      </button>

                      {isCalendarOpen && (
                        <div className="theme-calendar-popup">
                          <div className="cal-header">
                            <button
                              type="button"
                              className="cal-nav-btn"
                              onClick={() => {
                                if (calendarViewMonth === 0) {
                                  setCalendarViewMonth(11);
                                  setCalendarViewYear((y) => y - 1);
                                } else {
                                  setCalendarViewMonth((m) => m - 1);
                                }
                              }}
                            >
                              <ChevronLeft size={16} />
                            </button>

                            <div className="cal-month-title">
                              {monthNames[calendarViewMonth]} {calendarViewYear}
                            </div>

                            <button
                              type="button"
                              className="cal-nav-btn"
                              onClick={() => {
                                if (calendarViewMonth === 11) {
                                  setCalendarViewMonth(0);
                                  setCalendarViewYear((y) => y + 1);
                                } else {
                                  setCalendarViewMonth((m) => m + 1);
                                }
                              }}
                            >
                              <ChevronRight size={16} />
                            </button>
                          </div>

                          <div className="cal-day-names">
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                              <span key={d} className="cal-day-name">
                                {d}
                              </span>
                            ))}
                          </div>

                          <div className="cal-grid">
                            {Array.from({ length: firstDayIndex }).map((_, i) => (
                              <span key={`empty-${i}`} className="cal-cell empty" />
                            ))}

                            {Array.from({ length: daysInMonth }).map((_, i) => {
                              const dayNum = i + 1;
                              const formattedMonth = String(calendarViewMonth + 1).padStart(
                                2,
                                '0'
                              );
                              const formattedDay = String(dayNum).padStart(2, '0');
                              const dateString = `${calendarViewYear}-${formattedMonth}-${formattedDay}`;
                              const isSelected = examDate.startsWith(dateString);

                              return (
                                <button
                                  key={dayNum}
                                  type="button"
                                  className={`cal-cell day-cell ${isSelected ? 'selected' : ''}`}
                                  onClick={() => handleSelectCalendarDate(dayNum)}
                                >
                                  {dayNum}
                                </button>
                              );
                            })}
                          </div>

                          <div className="cal-footer">
                            <button
                              type="button"
                              className="cal-quick-btn"
                              onClick={() => {
                                setExamDate(new Date().toISOString().split('T')[0]);
                                setIsCalendarOpen(false);
                              }}
                            >
                              Today
                            </button>
                            <button
                              type="button"
                              className="cal-quick-btn"
                              onClick={() => {
                                const nextMonth = new Date();
                                nextMonth.setDate(nextMonth.getDate() + 30);
                                setExamDate(nextMonth.toISOString().split('T')[0]);
                                setIsCalendarOpen(false);
                              }}
                            >
                              +30 Days
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Exam Duration */}
                  <div className="control-group">
                    <label className="control-label">
                      <Clock size={14} /> Duration
                    </label>
                    <input
                      type="text"
                      className="typeable-input"
                      placeholder="e.g. 3 Hours"
                      value={examDuration}
                      onChange={(e) => setExamDuration(e.target.value)}
                    />
                    <div className="quick-presets-row">
                      {quickDurationPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`preset-pill ${examDuration === preset ? 'active' : ''}`}
                          onClick={() => setExamDuration(preset)}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Upload File Section with "+" Button */}
                <div className="bp-upload-box">
                  <div className="bp-upload-header">
                    <div>
                      <h4>Upload Reference File (Syllabus, Notes, Question Bank, or Previous Paper)</h4>
                      <p>
                        Attach at least one file for {selectedSubject.code}, then confirm to proceed
                        to Question Structure.
                      </p>
                    </div>
                    <span className="badge badge-info">
                      {subjectMaterials.length} File(s) Attached
                    </span>
                  </div>

                  <div className="bp-upload-controls">
                    <select
                      className="typeable-input"
                      style={{ maxWidth: '220px' }}
                      value={uploadType}
                      onChange={(e) => setUploadType(e.target.value as StudyMaterialType)}
                    >
                      <option value="syllabus">Syllabus</option>
                      <option value="unit_notes">Unit-wise Notes</option>
                      <option value="question_bank">Question Bank</option>
                      <option value="previous_paper">Previous Paper</option>
                    </select>

                    {(uploadType === 'unit_notes' || uploadType === 'question_bank') && (
                      <select
                        className="typeable-input"
                        style={{ maxWidth: '140px' }}
                        value={uploadUnit}
                        onChange={(e) =>
                          setUploadUnit(e.target.value === 'all' ? 'all' : Number(e.target.value))
                        }
                      >
                        <option value="all">All Units</option>
                        {selectedSubject.units.map((u) => (
                          <option key={u.number} value={u.number}>
                            Unit {u.number}
                          </option>
                        ))}
                      </select>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md"
                      style={{ display: 'none' }}
                      onChange={handleFileUpload}
                    />

                    <button
                      type="button"
                      className="btn-primary"
                      disabled={isUploadingFile}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Plus size={15} />
                      {isUploadingFile ? 'Uploading...' : 'Add File'}
                    </button>
                  </div>

                  {subjectMaterials.length === 0 ? (
                    <button
                      type="button"
                      className="bp-empty-upload-trigger"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingFile}
                    >
                      <UploadCloud size={22} className="text-blue-600" />
                      <span>
                        Click <strong>+ Add File</strong> to upload PDF, DOCX, XLSX, CSV, or TXT
                      </span>
                    </button>
                  ) : (
                    <div className="bp-uploaded-list">
                      {subjectMaterials.map((m) => (
                        <div key={m.id} className="bp-uploaded-item">
                          <FileText size={15} className="text-blue-600" />
                          <div className="bp-uploaded-meta">
                            <strong>{m.fileName}</strong>
                            <span>
                              {materialTypeLabel[m.materialType]}
                              {m.unit ? ` • Unit ${m.unit}` : ' • All Units'} &bull;{' '}
                              {Math.round((m.extractedText?.length || 0) / 100) / 10}k chars
                            </span>
                          </div>
                          <span className="badge badge-approved">
                            <CheckCircle size={12} /> Ready
                          </span>
                          <button
                            type="button"
                            className="btn-remove-part"
                            onClick={() => removeStudyMaterial(m.id)}
                            title="Remove file"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Active Subject Info Summary Bar */}
                <div className="active-subject-card">
                  <div className="info-chip">
                    <span className="chip-lbl">DEPARTMENT</span>
                    <span className="chip-val">{selectedSubject.department}</span>
                  </div>
                  <div className="info-chip">
                    <span className="chip-lbl">REGULATION</span>
                    <span className="chip-val">{selectedSubject.regulation}</span>
                  </div>
                  <div className="info-chip">
                    <span className="chip-lbl">SEMESTER</span>
                    <span className="chip-val">Semester {selectedSubject.semester}</span>
                  </div>
                  <div className="info-chip">
                    <span className="chip-lbl">QUESTION BANK</span>
                    <span className="chip-val text-emerald-500 font-bold">
                      {questions.filter((q) => q.subjectCode === selectedSubject.code).length}{' '}
                      Available
                    </span>
                  </div>
                  <div className="info-chip">
                    <span className="chip-lbl">SYLLABUS UNITS</span>
                    <span className="chip-val">{selectedSubject.units.length} Units Defined</span>
                  </div>
                </div>
              </div>

              <div className="bp-step-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setWizardStep(0)}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <div className="bp-footer-right">
                  {subjectMaterials.length === 0 && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        confirmFiles();
                        setWizardStep(2);
                      }}
                    >
                      Skip File for Now
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleNextStep}
                    disabled={isUploadingFile}
                  >
                    Confirm File &amp; Continue <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── STEP 2: Question Structure (Editable) ── */}
          {wizardStep === 2 && (
            <div className="card-panel">
              <div className="card-panel-header">
                <div className="panel-title">
                  <FileSpreadsheet size={16} className="text-blue-600" />
                  <h3>Step 2 — Question Structure (Editable)</h3>
                </div>
                <div className="header-badge-actions">
                  <button
                    type="button"
                    className="btn-tiny-reset"
                    onClick={handleResetParts}
                    title="Reset to 100-mark template"
                  >
                    <RotateCcw size={12} /> Standard 100M
                  </button>
                  <span
                    className={`badge ${
                      totalCalculatedMarks === 100 ? 'badge-success' : 'badge-warning'
                    }`}
                  >
                    Total: {totalCalculatedMarks} Marks {totalCalculatedMarks === 100 ? '✓' : ''}
                  </span>
                </div>
              </div>

              <div className="structure-editor-body">
                <p className="section-subtext">
                  Customize question counts, section formats, and mark weightage for each section.
                </p>

                <div className="editable-parts-list">
                  {examParts.map((part) => {
                    const rowTotal = (part.questionCount || 0) * (part.marksPerQuestion || 0);

                    return (
                      <div key={part.id} className="part-editor-card">
                        <div className="part-header-row">
                          <input
                            type="text"
                            className="part-name-input"
                            value={part.partName}
                            onChange={(e) => handleUpdatePart(part.id, 'partName', e.target.value)}
                            placeholder="Section Name (e.g. Part A)"
                          />
                          <span className="part-total-badge font-mono font-bold">
                            = {rowTotal} Marks
                          </span>
                          <button
                            type="button"
                            className="btn-remove-part"
                            onClick={() => handleRemovePart(part.id)}
                            title="Remove section"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <div className="part-fields-grid">
                          <div className="part-field">
                            <label className="field-lbl">Format / Instructions</label>
                            <input
                              type="text"
                              className="field-input"
                              value={part.choice}
                              onChange={(e) => handleUpdatePart(part.id, 'choice', e.target.value)}
                              placeholder="e.g. Compulsory, Either / Or"
                            />
                          </div>

                          <div className="part-field-small">
                            <label className="field-lbl">Questions</label>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              className="field-input-num"
                              value={part.questionCount}
                              onChange={(e) =>
                                handleUpdatePart(
                                  part.id,
                                  'questionCount',
                                  parseInt(e.target.value) || 0
                                )
                              }
                            />
                          </div>

                          <div className="part-field-small">
                            <label className="field-lbl">Marks/Q</label>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              className="field-input-num"
                              value={part.marksPerQuestion}
                              onChange={(e) =>
                                handleUpdatePart(
                                  part.id,
                                  'marksPerQuestion',
                                  parseInt(e.target.value) || 0
                                )
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button type="button" className="btn-add-section" onClick={handleAddPart}>
                  <Plus size={14} /> Add Another Section / Part
                </button>
              </div>

              <div className="bp-step-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setWizardStep(1)}
                >
                  <ArrowLeft size={14} /> Previous: Upload &amp; Subject
                </button>
                <button type="button" className="btn-primary" onClick={handleNextStep}>
                  Next: Difficulty Mix <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 3: Difficulty Mix ── */}
          {wizardStep === 3 && (
            <div className="card-panel">
              <div className="card-panel-header">
                <div className="panel-title">
                  <Gauge size={16} className="text-blue-600" />
                  <h3>Step 3 — Difficulty Mix</h3>
                </div>
                <span
                  className={`badge ${difficultyTotal === 100 ? 'badge-success' : 'badge-danger'}`}
                >
                  Total: {difficultyTotal}%{' '}
                  {difficultyTotal === 100 ? '✓' : '— Must equal 100%'}
                </span>
              </div>

              <div className="difficulty-body">
                <div className="preset-row-container">
                  <span className="preset-label-text">Quick Presets:</span>
                  <div className="diff-preset-buttons">
                    <button
                      type="button"
                      className={`btn-diff-preset ${
                        easyPct === 20 && modPct === 50 && hardPct === 30 ? 'active' : ''
                      }`}
                      onClick={() => setDifficultyPreset(20, 50, 30)}
                    >
                      Standard (20/50/30)
                    </button>
                    <button
                      type="button"
                      className={`btn-diff-preset ${
                        easyPct === 30 && modPct === 50 && hardPct === 20 ? 'active' : ''
                      }`}
                      onClick={() => setDifficultyPreset(30, 50, 20)}
                    >
                      Balanced (30/50/20)
                    </button>
                    <button
                      type="button"
                      className={`btn-diff-preset ${
                        easyPct === 15 && modPct === 45 && hardPct === 40 ? 'active' : ''
                      }`}
                      onClick={() => setDifficultyPreset(15, 45, 40)}
                    >
                      Challenging (15/45/40)
                    </button>
                  </div>
                </div>

                <div className="difficulty-visual-bar">
                  <div
                    className="bar-segment bar-easy"
                    style={{ width: `${easyPct}%` }}
                    title={`Easy: ${easyPct}%`}
                  >
                    {easyPct > 12 && <span>Easy {easyPct}%</span>}
                  </div>
                  <div
                    className="bar-segment bar-mod"
                    style={{ width: `${modPct}%` }}
                    title={`Moderate: ${modPct}%`}
                  >
                    {modPct > 12 && <span>Moderate {modPct}%</span>}
                  </div>
                  <div
                    className="bar-segment bar-hard"
                    style={{ width: `${hardPct}%` }}
                    title={`Hard: ${hardPct}%`}
                  >
                    {hardPct > 12 && <span>Hard {hardPct}%</span>}
                  </div>
                </div>

                <div className="slider-box-list">
                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span className="diff-indicator-label easy-text">
                        <span className="dot dot-easy" /> Easy Questions
                      </span>
                      <span className="font-bold">{easyPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={easyPct}
                      onChange={(e) => setEasyPct(Number(e.target.value))}
                      className="slider-easy"
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span className="diff-indicator-label mod-text">
                        <span className="dot dot-mod" /> Moderate Questions
                      </span>
                      <span className="font-bold">{modPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={modPct}
                      onChange={(e) => setModPct(Number(e.target.value))}
                      className="slider-mod"
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span className="diff-indicator-label hard-text">
                        <span className="dot dot-hard" /> Hard / Analytical Questions
                      </span>
                      <span className="font-bold">{hardPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={hardPct}
                      onChange={(e) => setHardPct(Number(e.target.value))}
                      className="slider-hard"
                    />
                  </div>
                </div>
              </div>

              <div className="bp-step-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setWizardStep(2)}
                >
                  <ArrowLeft size={14} /> Previous: Question Structure
                </button>
                <button type="button" className="btn-primary" onClick={handleNextStep}>
                  Next: Cognitive Split <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 4: Cognitive Level Split (Bloom's Taxonomy) ── */}
          {wizardStep === 4 && (
            <div className="card-panel">
              <div className="card-panel-header">
                <div className="panel-title">
                  <BrainCircuit size={16} className="text-blue-600" />
                  <h3>Step 4 — Cognitive Level Split (Bloom's Taxonomy)</h3>
                </div>
                <span className={`badge ${bloomTotal === 100 ? 'badge-success' : 'badge-danger'}`}>
                  Total: {bloomTotal}% {bloomTotal === 100 ? '✓' : '— Must equal 100%'}
                </span>
              </div>

              <div className="bloom-body">
                <p className="section-subtext">
                  Target cognitive levels according to NBA / AICTE Outcome Based Education (OBE).
                </p>

                <div className="slider-box-list">
                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span>Remember (K1) — Recall facts &amp; definitions</span>
                      <span className="font-bold">{remPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={remPct}
                      onChange={(e) => setRemPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span>Understand (K2) — Explain concepts &amp; ideas</span>
                      <span className="font-bold">{undPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={undPct}
                      onChange={(e) => setUndPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span>Apply (K3) — Solve problems &amp; use formulas</span>
                      <span className="font-bold">{appPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={appPct}
                      onChange={(e) => setAppPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span>Analyze (K4) — Draw connections &amp; compare</span>
                      <span className="font-bold">{anaPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={anaPct}
                      onChange={(e) => setAnaPct(Number(e.target.value))}
                    />
                  </div>

                  <div className="slider-item">
                    <div className="slider-label-row">
                      <span>Evaluate &amp; Create (K5/K6) — Design &amp; justify</span>
                      <span className="font-bold">{evaPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={evaPct}
                      onChange={(e) => setEvaPct(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              <div className="bp-step-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setWizardStep(3)}
                >
                  <ArrowLeft size={14} /> Previous: Difficulty Mix
                </button>
                <button type="button" className="btn-primary" onClick={handleNextStep}>
                  Next: Unit Coverage <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 5: Unit Coverage Target (Editable) ── */}
          {wizardStep === 5 && (
            <div className="card-panel">
              <div className="card-panel-header">
                <div className="panel-title">
                  <Sliders size={16} className="text-blue-600" />
                  <h3>Step 5 — Unit Coverage Target (Editable)</h3>
                </div>
                <div className="header-badge-actions">
                  <button
                    type="button"
                    className="btn-tiny-reset"
                    onClick={handleResetUnitWeightsEqual}
                    title="Distribute evenly"
                  >
                    <RotateCcw size={12} /> Equal (20%)
                  </button>
                  <span
                    className={`badge ${
                      totalUnitCoverage === 100 ? 'badge-success' : 'badge-danger'
                    }`}
                  >
                    Total: {totalUnitCoverage}%{' '}
                    {totalUnitCoverage === 100 ? '✓' : '— Must equal 100%'}
                  </span>
                </div>
              </div>

              <div className="unit-coverage-editor-body">
                <p className="section-subtext">
                  Set custom mark percentage weights for each syllabus unit, then save or generate
                  your examination paper.
                </p>

                <div className="unit-coverage-list">
                  {selectedSubject.units.map((u) => {
                    const currentWeight = unitWeights[u.number] ?? 20;

                    return (
                      <div key={u.number} className="unit-coverage-row-card">
                        <div className="unit-meta-col">
                          <div className="unit-tag-pill">Unit {u.number}</div>
                          <span className="unit-name-text" title={u.name}>
                            {u.name}
                          </span>
                        </div>

                        <div className="unit-slider-col">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={currentWeight}
                            onChange={(e) =>
                              handleUpdateUnitWeight(u.number, Number(e.target.value))
                            }
                            className="unit-weight-range"
                          />
                        </div>

                        <div className="unit-val-col">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={currentWeight}
                            onChange={(e) =>
                              handleUpdateUnitWeight(u.number, Number(e.target.value))
                            }
                            className="unit-val-input"
                          />
                          <span className="unit-pct-symbol">% Marks</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bp-step-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setWizardStep(4)}
                >
                  <ArrowLeft size={14} /> Previous: Cognitive Split
                </button>
                <div className="bp-footer-right">
                  <button type="button" className="btn-secondary" onClick={handleSaveBlueprint}>
                    <Save size={14} /> Save Blueprint
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleProceedToGeneration}
                  >
                    <Sparkles size={14} /> Generate Paper <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <style>{`
        .blueprint-container {
          padding: 24px;
          max-width: 1100px;
          margin: 0 auto;
        }

        /* Step 0 "+" Starter */
        .bp-start-card {
          padding: 48px 24px;
          display: flex;
          justify-content: center;
        }

        .bp-plus-launcher {
          background: transparent;
          border: 2px dashed var(--border-subtle);
          border-radius: var(--radius-lg);
          padding: 40px 32px;
          max-width: 480px;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          gap: 12px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .bp-plus-launcher:hover {
          border-color: var(--brand-accent);
          background: var(--info-bg);
        }

        .bp-plus-circle {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          background: var(--brand-accent);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
        }

        .bp-start-title {
          font-size: 17px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .bp-start-sub {
          font-size: 13px;
          color: var(--text-muted);
          line-height: 1.5;
        }

        /* Stepper Bar */
        .bp-stepper-card {
          margin-bottom: 20px;
          padding: 14px 18px;
        }

        .bp-stepper {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
        }

        .bp-step-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 4px 6px;
          border-radius: var(--radius-md);
          flex-shrink: 0;
        }

        .bp-step-btn:disabled {
          cursor: default;
          opacity: 0.65;
        }

        .bp-step-num {
          width: 26px;
          height: 26px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 700;
          background: var(--bg-tertiary);
          color: var(--text-muted);
          border: 1px solid var(--border-color);
        }

        .bp-step-btn.current .bp-step-num {
          background: var(--brand-accent);
          color: #ffffff;
          border-color: var(--brand-accent);
        }

        .bp-step-btn.done .bp-step-num {
          background: var(--success);
          color: #ffffff;
          border-color: var(--success);
        }

        .bp-step-lbl {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-muted);
          white-space: nowrap;
        }

        .bp-step-btn.current .bp-step-lbl {
          color: var(--brand-accent);
        }

        .bp-step-btn.done .bp-step-lbl {
          color: var(--success);
        }

        .bp-step-line {
          flex: 1;
          min-width: 18px;
          height: 2px;
          background: var(--border-color);
        }

        .bp-step-line.done {
          background: var(--success);
        }

        /* Step Footer */
        .bp-step-footer {
          padding: 14px 22px;
          border-top: 1px solid var(--border-color);
          background: var(--bg-tertiary);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .bp-footer-right {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        /* Step 1 Upload Box */
        .bp-upload-box {
          border: 1px solid var(--border-color);
          background: var(--bg-primary);
          border-radius: var(--radius-md);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .bp-upload-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .bp-upload-header h4 {
          font-size: 13.5px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .bp-upload-header p {
          font-size: 12px;
          color: var(--text-muted);
          margin-top: 2px;
        }

        .bp-upload-controls {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .bp-empty-upload-trigger {
          border: 2px dashed var(--border-subtle);
          background: var(--bg-secondary);
          border-radius: var(--radius-md);
          padding: 22px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          font-size: 13px;
          color: var(--text-secondary);
        }

        .bp-empty-upload-trigger:hover {
          border-color: var(--brand-accent);
          background: var(--info-bg);
        }

        .bp-uploaded-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .bp-uploaded-item {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 9px 12px;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
        }

        .bp-uploaded-meta {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .bp-uploaded-meta strong {
          font-size: 12.5px;
          color: var(--text-primary);
        }

        .bp-uploaded-meta span {
          font-size: 11px;
          color: var(--text-muted);
        }

        .step-card {
          border: 1px solid var(--border-color);
          box-shadow: var(--shadow-sm);
          overflow: visible !important;
        }

        .step1-body {
          padding: 22px 24px;
          display: flex;
          flex-direction: column;
          gap: 18px;
          overflow: visible !important;
        }

        .step1-controls-grid {
          display: grid;
          grid-template-columns: 2fr 1.2fr 1.2fr;
          gap: 20px;
          align-items: start;
          position: relative;
          z-index: 25;
        }

        .control-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          position: relative;
        }

        .control-label {
          font-size: 12px;
          font-weight: 700;
          color: var(--text-secondary);
          display: flex;
          align-items: center;
          gap: 6px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .searchable-dropdown-wrapper {
          position: relative;
        }

        .subject-selector-trigger {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 9px 14px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          cursor: pointer;
          min-height: 42px;
        }

        .subject-selector-trigger:hover {
          border-color: var(--brand-accent);
        }

        .selected-subject-meta {
          display: flex;
          align-items: center;
          gap: 10px;
          overflow: hidden;
        }

        .subject-code-tag {
          background: var(--brand-accent);
          color: white;
          font-size: 11px;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: var(--radius-sm);
          flex-shrink: 0;
        }

        .subject-title-text {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .chevron-icon {
          color: var(--text-muted);
          transition: transform 0.2s ease;
          flex-shrink: 0;
        }

        .chevron-icon.open {
          transform: rotate(180deg);
        }

        .subject-dropdown-menu {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-lg);
          z-index: 50;
          overflow: hidden;
        }

        .dropdown-search-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          border-bottom: 1px solid var(--border-color);
          background: var(--bg-tertiary);
        }

        .dropdown-search-bar input {
          border: none;
          background: transparent;
          color: var(--text-primary);
          font-size: 13px;
          outline: none;
          width: 100%;
        }

        .dropdown-list-items {
          max-height: 240px;
          overflow-y: auto;
        }

        .no-subjects-found {
          padding: 20px;
          text-align: center;
          font-size: 12.5px;
          color: var(--text-muted);
        }

        .subject-option-item {
          padding: 10px 14px;
          border-bottom: 1px solid var(--border-color);
          cursor: pointer;
          position: relative;
        }

        .subject-option-item:last-child {
          border-bottom: none;
        }

        .subject-option-item:hover {
          background: var(--bg-tertiary);
        }

        .subject-option-item.active {
          background: var(--info-bg);
          border-left: 3px solid var(--brand-accent);
        }

        .option-code-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 2px;
        }

        .opt-code {
          font-weight: 800;
          font-size: 12px;
          color: var(--brand-accent);
        }

        .opt-sem,
        .opt-bank-count {
          font-size: 11px;
          color: var(--text-muted);
          background: var(--bg-tertiary);
          padding: 1px 6px;
          border-radius: 4px;
        }

        .opt-name {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .opt-dept {
          font-size: 11px;
          color: var(--text-muted);
        }

        .check-active-icon {
          position: absolute;
          right: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--brand-accent);
        }

        .typeable-input {
          padding: 9px 12px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          color: var(--text-primary);
          font-size: 13px;
          font-weight: 500;
          outline: none;
          width: 100%;
        }

        .typeable-input:focus {
          border-color: var(--brand-accent);
        }

        .theme-date-picker-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .theme-calendar-trigger-btn {
          position: absolute;
          right: 6px;
          width: 30px;
          height: 30px;
          border-radius: var(--radius-sm);
          background: transparent;
          border: none;
          color: var(--brand-accent);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .theme-calendar-popup {
          position: absolute;
          top: calc(100% + 8px);
          left: 0;
          width: 300px;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-xl);
          z-index: 100;
          padding: 16px;
        }

        .cal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .cal-month-title {
          font-size: 14px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .cal-nav-btn {
          width: 30px;
          height: 30px;
          border-radius: var(--radius-sm);
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          color: var(--text-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .cal-day-names {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 4px;
          text-align: center;
          margin-bottom: 8px;
        }

        .cal-day-name {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-muted);
        }

        .cal-grid {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 4px;
        }

        .cal-cell {
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12.5px;
          border-radius: var(--radius-sm);
        }

        .day-cell {
          background: var(--bg-tertiary);
          border: 1px solid transparent;
          color: var(--text-primary);
          cursor: pointer;
        }

        .day-cell.selected {
          background: var(--brand-accent) !important;
          color: #ffffff !important;
          font-weight: 700;
        }

        .cal-footer {
          display: flex;
          justify-content: space-between;
          margin-top: 12px;
          padding-top: 10px;
          border-top: 1px solid var(--border-color);
        }

        .cal-quick-btn {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--brand-accent);
          background: transparent;
          border: none;
          cursor: pointer;
        }

        .quick-presets-row {
          display: flex;
          gap: 6px;
          margin-top: 6px;
          flex-wrap: wrap;
        }

        .preset-pill {
          padding: 3px 9px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-full);
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted);
          cursor: pointer;
        }

        .preset-pill.active {
          background: var(--brand-accent);
          color: white;
          border-color: var(--brand-accent);
        }

        .active-subject-card {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 12px;
          padding: 14px 18px;
          background: var(--bg-tertiary);
          border-radius: var(--radius-lg);
          border: 1px solid var(--border-color);
        }

        .info-chip {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .chip-lbl {
          font-size: 10px;
          font-weight: 800;
          color: var(--text-muted);
        }

        .chip-val {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .header-badge-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .btn-tiny-reset {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          background: var(--bg-primary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted);
          cursor: pointer;
        }

        .section-subtext {
          font-size: 12.5px;
          color: var(--text-muted);
          margin-bottom: 14px;
        }

        .structure-editor-body,
        .difficulty-body,
        .bloom-body,
        .unit-coverage-editor-body {
          padding: 20px 24px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .editable-parts-list,
        .unit-coverage-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .part-editor-card {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 12px 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .part-header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .part-name-input {
          font-size: 13px;
          font-weight: 700;
          color: var(--text-primary);
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          padding: 4px 8px;
          width: 140px;
        }

        .part-total-badge {
          font-size: 12px;
          color: var(--brand-accent);
          background: var(--info-bg);
          border: 1px solid var(--info-border);
          padding: 2px 8px;
          border-radius: var(--radius-sm);
          margin-left: auto;
        }

        .btn-remove-part {
          background: transparent;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          padding: 4px;
          border-radius: var(--radius-sm);
          display: flex;
          align-items: center;
        }

        .btn-remove-part:hover {
          color: var(--danger);
          background: var(--danger-bg);
        }

        .part-fields-grid {
          display: grid;
          grid-template-columns: 2fr 1fr 1fr;
          gap: 10px;
        }

        .part-field,
        .part-field-small {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .field-lbl {
          font-size: 10px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
        }

        .field-input,
        .field-input-num {
          padding: 6px 8px;
          font-size: 12px;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          color: var(--text-primary);
          width: 100%;
        }

        .btn-add-section {
          padding: 9px 12px;
          background: var(--bg-tertiary);
          border: 1px dashed var(--border-color);
          border-radius: var(--radius-md);
          color: var(--brand-accent);
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .preset-row-container {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .preset-label-text {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
        }

        .diff-preset-buttons {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }

        .btn-diff-preset {
          padding: 4px 10px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-full);
          font-size: 11.5px;
          font-weight: 600;
          color: var(--text-secondary);
          cursor: pointer;
        }

        .btn-diff-preset.active {
          background: var(--brand-accent);
          color: white;
          border-color: var(--brand-accent);
        }

        .difficulty-visual-bar {
          display: flex;
          height: 22px;
          border-radius: var(--radius-full);
          overflow: hidden;
          border: 1px solid var(--border-color);
          background: var(--bg-tertiary);
        }

        .bar-segment {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 800;
          color: white;
          white-space: nowrap;
        }

        .bar-easy { background: #059669; }
        .bar-mod { background: #2563eb; }
        .bar-hard { background: #d97706; }

        .diff-indicator-label {
          display: flex;
          align-items: center;
          gap: 6px;
          font-weight: 600;
        }

        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          display: inline-block;
        }

        .dot-easy { background: #10b981; }
        .dot-mod { background: #3b82f6; }
        .dot-hard { background: #f59e0b; }

        .easy-text { color: #059669; }
        .mod-text { color: #2563eb; }
        .hard-text { color: #d97706; }

        .unit-coverage-row-card {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 10px 14px;
          display: grid;
          grid-template-columns: 2.2fr 2fr 1fr;
          gap: 14px;
          align-items: center;
        }

        .unit-meta-col {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .unit-tag-pill {
          background: var(--brand-accent);
          color: white;
          font-size: 11px;
          font-weight: 800;
          padding: 2px 8px;
          border-radius: var(--radius-sm);
          flex-shrink: 0;
        }

        .unit-name-text {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-primary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .unit-weight-range {
          width: 100%;
          accent-color: var(--brand-accent);
          cursor: pointer;
        }

        .unit-val-col {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 4px;
        }

        .unit-val-input {
          width: 52px;
          padding: 4px 6px;
          font-size: 12px;
          font-weight: 800;
          text-align: center;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-sm);
          color: var(--brand-accent);
        }

        .unit-pct-symbol {
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted);
        }

        .slider-box-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .slider-item {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .slider-label-row {
          display: flex;
          justify-content: space-between;
          font-size: 12.5px;
          color: var(--text-primary);
        }

        .slider-item input[type='range'] {
          width: 100%;
          accent-color: var(--brand-accent);
          cursor: pointer;
        }

        @media (max-width: 1024px) {
          .step1-controls-grid { grid-template-columns: 1fr; }
          .active-subject-card { grid-template-columns: repeat(2, 1fr); }
          .unit-coverage-row-card { grid-template-columns: 1fr; gap: 8px; }
        }

        @media (max-width: 640px) {
          .part-fields-grid,
          .active-subject-card {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};
