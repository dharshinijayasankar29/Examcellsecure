import React, { useState, useEffect } from 'react';
import { Layers, Sparkles, CheckSquare, Lock, BrainCircuit } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BlueprintView } from '../blueprint/BlueprintView';
import { AiGeneratorView } from '../ai-generation/AiGeneratorView';
import { ReviewWorkspaceView } from '../review-approval/ReviewWorkspaceView';
import { LockedPaperView } from '../review-approval/LockedPaperView';

type ExamPaperSubTab = 'blueprint' | 'ai-generator' | 'review' | 'locked-export';

export const ExamPapersView: React.FC = () => {
  const { activeTab } = useApp();
  const [subTab, setSubTab] = useState<ExamPaperSubTab>('blueprint');

  useEffect(() => {
    if (activeTab === 'ai-generator') {
      setSubTab('ai-generator');
    } else if (
      activeTab === 'blueprint' ||
      activeTab === 'examinations' ||
      activeTab === 'question-intelligence'
    ) {
      setSubTab('blueprint');
    } else if (activeTab === 'review-workspace') {
      setSubTab('review');
    } else if (activeTab === 'locked-papers' || activeTab === 'official-export') {
      setSubTab('locked-export');
    }
  }, [activeTab]);

  return (
    <div className="exam-papers-module-container">
      {/* Page Header */}
      <div className="module-header-area">
        <div className="module-header-title">
          <div>
            <h2>
              <Layers className="text-blue-600 inline-block mr-2" size={22} />
              Exam Papers
            </h2>
            <p>Configure blueprints, generate AI question papers from study materials, review drafts, and export.</p>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="module-subnav-bar">
          <button
            className={`subnav-btn ${subTab === 'blueprint' ? 'active' : ''}`}
            onClick={() => setSubTab('blueprint')}
          >
            <Sparkles size={15} /> Blueprint Setup
          </button>
          <button
            className={`subnav-btn ${subTab === 'ai-generator' ? 'active' : ''}`}
            onClick={() => setSubTab('ai-generator')}
          >
            <BrainCircuit size={15} /> AI Paper Generator
          </button>
          <button
            className={`subnav-btn ${subTab === 'review' ? 'active' : ''}`}
            onClick={() => setSubTab('review')}
          >
            <CheckSquare size={15} /> Review Papers
          </button>
          <button
            className={`subnav-btn ${subTab === 'locked-export' ? 'active' : ''}`}
            onClick={() => setSubTab('locked-export')}
          >
            <Lock size={15} /> Finalize & Export
          </button>
        </div>
      </div>

      {/* Sub-tab content */}
      <div className="subtab-content">
        {subTab === 'blueprint' && (
          <div className="blueprint-ai-wrapper">
            <BlueprintView />
          </div>
        )}

        {subTab === 'ai-generator' && (
          <div className="ai-generator-wrapper">
            <AiGeneratorView />
          </div>
        )}

        {subTab === 'review' && (
          <div className="review-wrapper">
            <ReviewWorkspaceView />
          </div>
        )}

        {subTab === 'locked-export' && (
          <div className="locked-export-wrapper">
            <LockedPaperView />
          </div>
        )}
      </div>

      <style>{`
        .exam-papers-module-container {
          padding: 20px 24px 24px;
          width: 100%;
        }

        .module-header-area {
          margin-bottom: 20px;
        }

        .exam-papers-module-container .blueprint-container,
        .exam-papers-module-container .generator-container,
        .exam-papers-module-container .review-workspace-container,
        .exam-papers-module-container .locked-container {
          padding: 0;
          max-width: 100%;
          margin: 0;
        }
      `}</style>
    </div>
  );
};
