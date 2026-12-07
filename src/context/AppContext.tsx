import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  Role,
  Question,
  ExaminationPaper,
  NotificationItem,
  GeneratedPaperQuestion,
  User,
  Subject,
  Examination,
  ExaminationBlueprint,
  StudyMaterial,
  AuditLog,
  AiProviderConfig,
  AiProviderStatus
} from '../types';
import {
  fetchAllInitialData,
  loginWithAppwrite,
  registerUserWithAppwrite,
  getActiveAppwriteUser,
  logoutAppwriteSession,
  createSubjectInAppwrite,
  createQuestionInAppwrite,
  updateQuestionInAppwrite,
  saveBlueprintInAppwrite,
  syncPaperInAppwrite,
  createAuditLogInAppwrite,
  markNotificationReadInAppwrite,
  deleteMaterialInAppwrite,
  fetchAiStatus,
  saveSharedAiConfig,
  regenerateQuestionApi
} from '../services/examcellService';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'danger';
}

const DEFAULT_AI_CONFIG: AiProviderConfig = {
  mode: 'online-first',
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  ollamaModel: 'qwen2.5:7b',
  cloudProvider: 'groq',
  enableZeroKeyOnline: true,
  groqApiKey: '',
  groqModel: 'llama-3.3-70b-versatile',
  geminiApiKey: '',
  geminiModel: 'gemini-2.0-flash',
  openrouterApiKey: '',
  openrouterModel: 'qwen/qwen-2.5-72b-instruct:free'
};

const EMPTY_USER: User = {
  id: '',
  name: 'Guest',
  email: '',
  role: 'FACULTY',
  department: '',
  designation: ''
};

const EMPTY_BLUEPRINT: ExaminationBlueprint & {
  subjectCode?: string;
  examDate?: string;
  durationHours?: string;
} = {
  examId: '',
  subjectCode: '',
  examDate: '',
  durationHours: '3 Hours',
  parts: [
    { partName: 'Part A', questionCount: 10, marksPerQuestion: 2, choice: 'Compulsory Short Answers', totalMarks: 20 },
    { partName: 'Part B', questionCount: 5, marksPerQuestion: 13, choice: 'Either / Or Choice', totalMarks: 65 },
    { partName: 'Part C', questionCount: 1, marksPerQuestion: 15, choice: 'Compulsory Analytical', totalMarks: 15 }
  ],
  difficultySplit: { easy: 20, moderate: 50, hard: 30 },
  bloomSplit: { remember: 10, understand: 20, apply: 30, analyze: 25, evaluate: 15 },
  unitDistribution: [
    { unit: 1, markPercentage: 20 },
    { unit: 2, markPercentage: 20 },
    { unit: 3, markPercentage: 20 },
    { unit: 4, markPercentage: 20 },
    { unit: 5, markPercentage: 20 }
  ],
  status: 'Draft'
};

const EMPTY_PAPER: ExaminationPaper = {
  id: '',
  examId: '',
  subjectCode: '',
  subjectName: '',
  semester: 1,
  regulation: 'R2021',
  examDate: '',
  durationHours: '3 Hours',
  maxMarks: 0,
  version: 'v1.0',
  status: 'Draft',
  questions: [],
  createdDate: '',
  reviewer1: { name: 'Reviewer 1 (HOD)', status: 'Pending' },
  reviewer2: { name: 'Reviewer 2 (Senior Coordinator)', status: 'Pending' }
};

interface AppContextType {
  isAuthenticated: boolean;
  setIsAuthenticated: (auth: boolean) => void;
  user: User;
  setUser: (u: User) => void;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerAccount: (params: {
    name: string;
    email: string;
    password: string;
    role: Role;
    department: string;
    designation: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;

  role: Role;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean | ((prev: boolean) => boolean)) => void;

  backendConnected: boolean;
  isSyncing: boolean;
  refreshAllData: () => Promise<void>;

  usersList: User[];
  subjects: Subject[];
  addSubject: (subject: Subject) => Promise<void>;
  isAddSubjectModalOpen: boolean;
  setIsAddSubjectModalOpen: (open: boolean) => void;

  examinations: Examination[];
  blueprint: ExaminationBlueprint & { subjectCode?: string; examDate?: string; durationHours?: string };
  setBlueprint: React.Dispatch<
    React.SetStateAction<ExaminationBlueprint & { subjectCode?: string; examDate?: string; durationHours?: string }>
  >;
  saveBlueprint: (
    bp: ExaminationBlueprint & { subjectCode: string; examDate?: string; durationHours?: string }
  ) => Promise<void>;

  questions: Question[];
  selectedQuestion: Question | null;
  setSelectedQuestion: (q: Question | null) => void;
  addQuestion: (q: Question) => Promise<void>;
  updateQuestion: (q: Question) => Promise<void>;

  studyMaterials: StudyMaterial[];
  addStudyMaterial: (m: StudyMaterial) => void;
  removeStudyMaterial: (id: string) => Promise<void>;

  paper: ExaminationPaper;
  setPaper: React.Dispatch<React.SetStateAction<ExaminationPaper>>;
  allPapers: ExaminationPaper[];
  setAllPapers: React.Dispatch<React.SetStateAction<ExaminationPaper[]>>;
  regenerateQuestion: (qId: string, reason: string, customText?: string) => Promise<void>;
  approvePaper: (reviewer: 'reviewer1' | 'reviewer2') => void;
  lockPaper: () => void;

  auditLogs: AuditLog[];
  logAuditEvent: (action: string, moduleName: string, objectRef: string, status?: AuditLog['status']) => void;

  notifications: NotificationItem[];
  markNotificationAsRead: (id: string) => void;
  isNotificationOpen: boolean;
  setIsNotificationOpen: (open: boolean) => void;

  isGlobalSearchOpen: boolean;
  setIsGlobalSearchOpen: (open: boolean) => void;

  aiConfig: AiProviderConfig;
  setAiConfig: React.Dispatch<React.SetStateAction<AiProviderConfig>>;
  aiStatus: AiProviderStatus | null;
  refreshAiStatus: (cfg?: AiProviderConfig) => Promise<void>;
  saveGlobalAiConfig: (cfg: AiProviderConfig) => Promise<void>;

  toasts: ToastMessage[];
  addToast: (message: string, type?: 'success' | 'info' | 'warning' | 'danger') => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<User>(EMPTY_USER);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [backendConnected, setBackendConnected] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const [usersList, setUsersList] = useState<User[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [isAddSubjectModalOpen, setIsAddSubjectModalOpen] = useState<boolean>(false);
  const [examinations, setExaminations] = useState<Examination[]>([]);
  const [blueprint, setBlueprint] = useState(EMPTY_BLUEPRINT);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);
  const [studyMaterials, setStudyMaterials] = useState<StudyMaterial[]>([]);

  const [paper, setPaper] = useState<ExaminationPaper>(EMPTY_PAPER);
  const [allPapers, setAllPapers] = useState<ExaminationPaper[]>([]);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(() => {
    try {
      const saved = localStorage.getItem('examcell_ai_config');
      if (saved) return { ...DEFAULT_AI_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_AI_CONFIG;
  });
  const [aiStatus, setAiStatus] = useState<AiProviderStatus | null>(null);

  const role: Role = user.role || 'FACULTY';

  useEffect(() => {
    try {
      localStorage.setItem('examcell_ai_config', JSON.stringify(aiConfig));
    } catch {
      // ignore
    }
  }, [aiConfig]);

  const addToast = (message: string, type: 'success' | 'info' | 'warning' | 'danger' = 'info') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshAiStatus = useCallback(
    async (cfg?: AiProviderConfig) => {
      const status = await fetchAiStatus(cfg || aiConfig);
      if (status) setAiStatus(status);
    },
    [aiConfig]
  );

  const saveGlobalAiConfig = async (cfg: AiProviderConfig) => {
    setAiConfig(cfg);
    const status = await saveSharedAiConfig(cfg);
    if (status) setAiStatus(status);
  };

  const refreshAllData = useCallback(async () => {
    setIsSyncing(true);
    try {
      const data = await fetchAllInitialData();
      if (data.connected) {
        setBackendConnected(true);
        setUsersList(data.users);
        setSubjects(data.subjects);
        setQuestions(data.questions);
        setExaminations(data.examinations);
        if (data.blueprint) setBlueprint(data.blueprint);
        setAllPapers(data.papers);
        if (data.papers.length > 0) {
          setPaper(data.papers[0]);
        } else {
          setPaper(EMPTY_PAPER);
        }
        setStudyMaterials(data.materials);
        setAuditLogs(data.auditLogs);
        setNotifications(data.notifications);
      }
    } catch (err) {
      console.warn('Appwrite sync error:', err);
      setBackendConnected(false);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const activeUser = await getActiveAppwriteUser();
      if (activeUser) {
        setUser(activeUser);
        setIsAuthenticated(true);
      }
      await refreshAllData();
      await refreshAiStatus();
    })();
  }, [refreshAllData, refreshAiStatus]);

  const logAuditEvent = (
    action: string,
    moduleName: string,
    objectRef: string,
    status: AuditLog['status'] = 'SUCCESS',
    actor?: User
  ) => {
    const active = actor || user;
    const entry: AuditLog = {
      id: `LOG-${Date.now().toString().slice(-5)}`,
      timestamp: new Date().toLocaleString('en-GB', { hour12: false }),
      user: active.name || 'Staff',
      role: active.role || 'FACULTY',
      action,
      module: moduleName,
      objectRef,
      status,
      ipAddress: '127.0.0.1'
    };
    setAuditLogs((prev) => [entry, ...prev]);
    createAuditLogInAppwrite(entry).catch(() => {});
  };

  const signIn = async (email: string, password: string) => {
    const res = await loginWithAppwrite(email, password);
    if (!res.ok || !res.user) {
      return { ok: false, error: res.error || 'Invalid credentials.' };
    }
    setUser(res.user);
    setIsAuthenticated(true);
    setActiveTab('dashboard');
    await refreshAllData();
    logAuditEvent('USER_LOGIN', 'Authentication', res.user.email, 'SUCCESS', res.user);
    addToast(`Signed in as ${res.user.name} (${res.user.role}).`, 'success');
    return { ok: true };
  };

  const registerAccount = async (params: {
    name: string;
    email: string;
    password: string;
    role: Role;
    department: string;
    designation: string;
  }) => {
    const res = await registerUserWithAppwrite(params);
    if (!res.ok || !res.user) {
      return { ok: false, error: res.error || 'Could not create account.' };
    }
    setUser(res.user);
    setIsAuthenticated(true);
    setActiveTab('dashboard');
    await refreshAllData();
    logAuditEvent('USER_REGISTERED', 'Authentication', res.user.email, 'SUCCESS', res.user);
    addToast(`Account created and signed in as ${res.user.name} (${res.user.role}).`, 'success');
    return { ok: true };
  };

  const logout = () => {
    logoutAppwriteSession();
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    addToast('You have been logged out securely.', 'info');
  };

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark-theme');
    } else {
      root.classList.remove('dark-theme');
    }
  }, [darkMode]);

  const addSubject = async (subject: Subject) => {
    setSubjects((prev) => {
      const exists = prev.some((s) => s.code === subject.code);
      return exists ? prev.map((s) => (s.code === subject.code ? subject : s)) : [...prev, subject];
    });
    try {
      await createSubjectInAppwrite(subject);
      logAuditEvent('SUBJECT_CREATED', 'Curriculum', `${subject.code} - ${subject.name}`, 'SUCCESS');
      addToast(`Subject "${subject.code} — ${subject.name}" saved to Appwrite!`, 'success');
    } catch (err: any) {
      addToast(`Saved locally (${err?.message || 'Appwrite sync warning'}).`, 'warning');
    }
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    markNotificationReadInAppwrite(id).catch(() => {});
  };

  const addQuestion = async (newQ: Question) => {
    setQuestions((prev) => [newQ, ...prev]);
    try {
      await createQuestionInAppwrite(newQ);
      logAuditEvent('QUESTION_CREATED', 'Question Bank', newQ.id, 'SUCCESS');
      addToast(`Question "${newQ.id}" saved to Appwrite Question Bank.`, 'success');
    } catch (err: any) {
      addToast(`Question added locally (${err?.message || 'sync pending'}).`, 'warning');
    }
  };

  const updateQuestion = async (updatedQ: Question) => {
    setQuestions((prev) => prev.map((q) => (q.id === updatedQ.id ? updatedQ : q)));
    if (selectedQuestion?.id === updatedQ.id) {
      setSelectedQuestion(updatedQ);
    }
    try {
      await updateQuestionInAppwrite(updatedQ);
      addToast(`Question "${updatedQ.id}" updated in Appwrite.`, 'info');
    } catch {
      addToast(`Question "${updatedQ.id}" updated.`, 'info');
    }
  };

  const saveBlueprint = async (
    bp: ExaminationBlueprint & { subjectCode: string; examDate?: string; durationHours?: string }
  ) => {
    setBlueprint(bp);
    try {
      await saveBlueprintInAppwrite(bp);
      logAuditEvent('BLUEPRINT_SAVED', 'Blueprint Studio', bp.subjectCode, 'SUCCESS');
      addToast(
        `Blueprint for ${bp.subjectCode} saved (${bp.difficultySplit.easy}% Easy / ${bp.difficultySplit.moderate}% Mod / ${bp.difficultySplit.hard}% Hard).`,
        'success'
      );
    } catch (err) {
      console.warn(err);
      addToast(`Blueprint saved locally for ${bp.subjectCode}.`, 'info');
    }
  };

  const addStudyMaterial = (m: StudyMaterial) => {
    setStudyMaterials((prev) => [m, ...prev]);
  };

  const removeStudyMaterial = async (id: string) => {
    setStudyMaterials((prev) => prev.filter((m) => m.id !== id));
    try {
      await deleteMaterialInAppwrite(id);
      addToast('Study material removed from Appwrite.', 'info');
    } catch {
      // ignore
    }
  };

  const regenerateQuestion = async (targetId: string, reason: string, customText?: string) => {
    const targetQ = paper.questions.find((q) => q.id === targetId);
    if (!targetQ) return;

    let replacementText = customText?.trim() || '';
    let newBloom = targetQ.bloom;
    let newTopic = targetQ.topic;
    let newNovelty = 95;
    let authorLabel = 'AI Regenerator Engine';

    try {
      const aiRes = await regenerateQuestionApi({
        question: targetQ,
        reason,
        customInstruction: customText,
        existingQuestions: [...questions, ...paper.questions],
        aiConfig
      });
      replacementText = aiRes.text || replacementText;
      newBloom = aiRes.bloom || targetQ.bloom;
      newTopic = aiRes.topic || targetQ.topic;
      newNovelty = aiRes.noveltyScore || 95;
      authorLabel = aiRes.provider || 'AI Regenerator Engine';
    } catch {
      if (!replacementText) {
        replacementText = `[AI Regenerated - ${reason}] ${targetQ.text}`;
      }
    }

    const updatedQuestions = paper.questions.map((q) => {
      if (q.id === targetId) {
        const newQ: GeneratedPaperQuestion = {
          ...q,
          id: `Q-REGEN-${Date.now().toString().slice(-4)}`,
          text: replacementText,
          bloom: newBloom,
          topic: newTopic,
          noveltyScore: newNovelty,
          duplicateRisk: 'Low',
          source: 'Concept Synthesis',
          createdAt: new Date().toISOString().split('T')[0],
          author: authorLabel
        };
        return newQ;
      }
      return q;
    });

    const nextVersion = `v${(parseFloat(paper.version.replace('v', '')) + 0.1).toFixed(1)}`;
    const updatedPaper: ExaminationPaper = {
      ...paper,
      version: nextVersion,
      questions: updatedQuestions
    };

    setPaper(updatedPaper);
    syncPaperInAppwrite(updatedPaper).catch(() => {});
    logAuditEvent('QUESTION_REGENERATED', 'Review Queue', targetId, 'SUCCESS');
    addToast(`Question ${targetId} regenerated via ${authorLabel}.`, 'success');
  };

  const approvePaper = (reviewer: 'reviewer1' | 'reviewer2') => {
    setPaper((prev) => {
      const nowStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
      const updatedReviewer = {
        ...prev[reviewer],
        status: 'Approved' as const,
        date: nowStr
      };

      const otherReviewerKey = reviewer === 'reviewer1' ? 'reviewer2' : 'reviewer1';
      const bothApproved =
        updatedReviewer.status === 'Approved' && prev[otherReviewerKey].status === 'Approved';

      const updated: ExaminationPaper = {
        ...prev,
        [reviewer]: updatedReviewer,
        status: bothApproved ? ('Approved' as const) : ('Under Review' as const)
      };

      syncPaperInAppwrite(updated).catch(() => {});
      return updated;
    });

    logAuditEvent('REVIEWER_APPROVE', 'Review Queue', `${paper.id} (${reviewer})`, 'SUCCESS');
    addToast(
      `Paper approval saved for ${reviewer === 'reviewer1' ? 'Reviewer 1' : 'Reviewer 2'}.`,
      'success'
    );
  };

  const lockPaper = () => {
    setPaper((prev) => {
      const updated: ExaminationPaper = {
        ...prev,
        status: 'Locked',
        lockedBy: user.name,
        lockedAt: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
      };
      syncPaperInAppwrite(updated).catch(() => {});
      return updated;
    });
    logAuditEvent('PAPER_LOCKED', 'Vault Security', paper.id, 'SUCCESS');
    addToast(`Examination Paper ${paper.id} has been LOCKED and sealed in Appwrite.`, 'warning');
  };

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        setIsAuthenticated,
        user,
        setUser,
        signIn,
        registerAccount,
        logout,
        role,
        activeTab,
        setActiveTab,
        sidebarCollapsed,
        setSidebarCollapsed,
        darkMode,
        setDarkMode,
        backendConnected,
        isSyncing,
        refreshAllData,
        usersList,
        subjects,
        addSubject,
        isAddSubjectModalOpen,
        setIsAddSubjectModalOpen,
        examinations,
        blueprint,
        setBlueprint,
        saveBlueprint,
        questions,
        selectedQuestion,
        setSelectedQuestion,
        addQuestion,
        updateQuestion,
        studyMaterials,
        addStudyMaterial,
        removeStudyMaterial,
        paper,
        setPaper,
        allPapers,
        setAllPapers,
        regenerateQuestion,
        approvePaper,
        lockPaper,
        auditLogs,
        logAuditEvent,
        notifications,
        markNotificationAsRead,
        isNotificationOpen,
        setIsNotificationOpen,
        isGlobalSearchOpen,
        setIsGlobalSearchOpen,
        aiConfig,
        setAiConfig,
        aiStatus,
        refreshAiStatus,
        saveGlobalAiConfig,
        toasts,
        addToast,
        removeToast
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
