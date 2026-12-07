import React from 'react';
import { PieChart } from 'lucide-react';
import { Breadcrumb } from '../common/Breadcrumb';
import { useApp } from '../../context/AppContext';

export const QuestionIntelligenceView: React.FC = () => {
  const { questions, subjects } = useApp();
  const total = questions.length;
  const pct = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

  const easyCount = questions.filter((q) => q.difficulty === 'Easy').length;
  const modCount = questions.filter((q) => q.difficulty === 'Moderate').length;
  const hardCount = questions.filter((q) => q.difficulty === 'Hard').length;

  const impCount = questions.filter((q) => q.importance === 'Important').length;
  const modImpCount = questions.filter((q) => q.importance === 'Moderate').length;
  const rareCount = questions.filter((q) => q.importance === 'Rare').length;

  const k1 = pct(questions.filter((q) => q.bloom === 'Remember').length);
  const k2 = pct(questions.filter((q) => q.bloom === 'Understand').length);
  const k3 = pct(questions.filter((q) => q.bloom === 'Apply').length);
  const k4 = pct(questions.filter((q) => q.bloom === 'Analyze').length);
  const k5 = pct(questions.filter((q) => q.bloom === 'Evaluate' || q.bloom === 'Create').length);

  return (
    <div className="analytics-container">
      <Breadcrumb />

      <div className="page-header">
        <div>
          <h2 className="page-title">
            <PieChart size={22} className="text-blue-600 inline-block mr-2" />
            Question Intelligence & Cognitive Analytics
          </h2>
          <p className="page-subtitle">
            Live distribution of cognitive complexity, difficulty levels, and course outcome coverage across {subjects.length} subjects.
          </p>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="analytics-kpi-grid">
        <div className="card-panel p-4">
          <span className="text-xs text-muted font-bold uppercase">Total Question Pool</span>
          <div className="text-2xl font-extrabold text-primary mt-1">{total}</div>
          <span className="text-xs text-green-600 font-semibold mt-1 block">Across {subjects.length} Subjects</span>
        </div>

        <div className="card-panel p-4">
          <span className="text-xs text-muted font-bold uppercase">Important Questions</span>
          <div className="text-2xl font-extrabold text-primary mt-1">{impCount} ({pct(impCount)}%)</div>
          <span className="text-xs text-muted block mt-1">Core exam topics</span>
        </div>

        <div className="card-panel p-4">
          <span className="text-xs text-muted font-bold uppercase">Moderate Frequency</span>
          <div className="text-2xl font-extrabold text-primary mt-1">{modImpCount} ({pct(modImpCount)}%)</div>
          <span className="text-xs text-muted block mt-1">Application problems</span>
        </div>

        <div className="card-panel p-4">
          <span className="text-xs text-muted font-bold uppercase">Rare / High Difficulty</span>
          <div className="text-2xl font-extrabold text-primary mt-1">{rareCount} ({pct(rareCount)}%)</div>
          <span className="text-xs text-muted block mt-1">Analytical & proofs</span>
        </div>
      </div>

      {/* Visual Analytics Grid */}
      <div className="analytics-charts-grid mt-6">
        {/* Difficulty Distribution */}
        <div className="card-panel">
          <div className="card-panel-header">
            <h3>Difficulty Distribution Breakdown</h3>
          </div>
          <div className="chart-body">
            <div className="chart-bar-item">
              <div className="bar-label-row">
                <span>Easy ({pct(easyCount)}%)</span>
                <span>{easyCount} Questions</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill bg-emerald-500" style={{ width: `${pct(easyCount)}%` }}></div>
              </div>
            </div>

            <div className="chart-bar-item">
              <div className="bar-label-row">
                <span>Moderate ({pct(modCount)}%)</span>
                <span>{modCount} Questions</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill bg-amber-500" style={{ width: `${pct(modCount)}%` }}></div>
              </div>
            </div>

            <div className="chart-bar-item">
              <div className="bar-label-row">
                <span>Hard ({pct(hardCount)}%)</span>
                <span>{hardCount} Questions</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill bg-red-500" style={{ width: `${pct(hardCount)}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        {/* Bloom Taxonomy Spectrum */}
        <div className="card-panel">
          <div className="card-panel-header">
            <h3>Bloom's Taxonomy Spectrum</h3>
          </div>
          <div className="chart-body">
            <div className="chart-bar-item">
              <div className="bar-label-row"><span>Remember (K1)</span><span>{k1}%</span></div>
              <div className="bar-track"><div className="bar-fill bg-blue-400" style={{ width: `${k1}%` }}></div></div>
            </div>
            <div className="chart-bar-item">
              <div className="bar-label-row"><span>Understand (K2)</span><span>{k2}%</span></div>
              <div className="bar-track"><div className="bar-fill bg-indigo-400" style={{ width: `${k2}%` }}></div></div>
            </div>
            <div className="chart-bar-item">
              <div className="bar-label-row"><span>Apply (K3)</span><span>{k3}%</span></div>
              <div className="bar-track"><div className="bar-fill bg-indigo-600" style={{ width: `${k3}%` }}></div></div>
            </div>
            <div className="chart-bar-item">
              <div className="bar-label-row"><span>Analyze (K4)</span><span>{k4}%</span></div>
              <div className="bar-track"><div className="bar-fill bg-purple-600" style={{ width: `${k4}%` }}></div></div>
            </div>
            <div className="chart-bar-item">
              <div className="bar-label-row"><span>Evaluate & Create (K5/K6)</span><span>{k5}%</span></div>
              <div className="bar-track"><div className="bar-fill bg-pink-600" style={{ width: `${k5}%` }}></div></div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .analytics-container {
          padding: 24px;
          max-width: 1400px;
          margin: 0 auto;
        }

        .analytics-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
        }

        .analytics-charts-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }

        .chart-body {
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .chart-bar-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .bar-label-row {
          display: flex;
          justify-content: space-between;
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text-primary);
        }

        .bar-track {
          height: 10px;
          background: var(--bg-tertiary);
          border-radius: 5px;
          overflow: hidden;
        }

        .bar-fill {
          height: 100%;
          border-radius: 5px;
        }

        .bg-emerald-500 { background: #10b981; }
        .bg-amber-500 { background: #f59e0b; }
        .bg-red-500 { background: #ef4444; }
        .bg-blue-400 { background: #60a5fa; }
        .bg-indigo-400 { background: #818cf8; }
        .bg-indigo-600 { background: #4f46e5; }
        .bg-purple-600 { background: #9333ea; }
        .bg-pink-600 { background: #db2777; }

        @media (max-width: 1024px) {
          .analytics-kpi-grid { grid-template-columns: repeat(2, 1fr); }
          .analytics-charts-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
};
