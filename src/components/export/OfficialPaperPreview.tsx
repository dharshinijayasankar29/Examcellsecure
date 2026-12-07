import React from 'react';
import { Printer, ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { GeneratedPaperQuestion } from '../../types';
import mvitLogo from '../../assets/mvit-logo.png';

function formatOrdinalSemester(sem: number): string {
  const ordinals: Record<number, string> = {
    1: 'First',
    2: 'Second',
    3: 'Third',
    4: 'Fourth',
    5: 'Fifth',
    6: 'Sixth',
    7: 'Seventh',
    8: 'Eighth'
  };
  return `${ordinals[sem] || `${sem}th`} Semester`;
}

export const OfficialPaperPreview: React.FC = () => {
  const { paper, subjects, setActiveTab } = useApp();

  const handlePrint = () => {
    window.print();
  };

  const subjectMeta = subjects.find((s) => s.code === paper.subjectCode);
  const departmentName = subjectMeta?.department || 'Computer Science and Engineering';
  const sections = (['Part A', 'Part B', 'Part C'] as const).filter((sec) =>
    paper.questions.some((q) => q.section === sec)
  );

  const renderSection = (sec: 'Part A' | 'Part B' | 'Part C', idx: number) => {
    const items = paper.questions.filter((q) => q.section === sec);

    const grouped: Array<{ qNum: number; list: GeneratedPaperQuestion[] }> = [];
    for (const q of items) {
      const existing = grouped.find((g) => g.qNum === q.questionNumber);
      if (existing) existing.list.push(q);
      else grouped.push({ qNum: q.questionNumber, list: [q] });
    }

    const marksSample = items[0]?.marks || 0;
    const count = grouped.length;
    const effectiveTotal = grouped.reduce((sum, g) => sum + (g.list[0]?.marks || 0), 0);

    return (
      <React.Fragment key={sec}>
        <div className={`part-header-block ${idx > 0 ? 'mt-6' : ''}`}>
          {sec.toUpperCase()} — ({count} × {marksSample} = {effectiveTotal} Marks)
        </div>
        <div className="part-questions-list">
          {grouped.map(({ qNum, list }) => {
            if (list.length === 2 || list.some((x) => x.subNumber === '(a)' || x.subNumber === '(b)')) {
              const qA = list.find((x) => x.subNumber === '(a)') || list[0];
              const qB = list.find((x) => x.subNumber === '(b)') || list[1];
              if (qA && qB) {
                return (
                  <div key={qNum} className="official-choice-block">
                    <div className="official-q-row">
                      <span className="q-num">{qNum}. (a)</span>
                      <span className="q-text">{qA.text}</span>
                      <span className="q-co-bloom">
                        ({qA.co}, {qA.bloom})
                      </span>
                      <span className="q-marks">({qA.marks})</span>
                    </div>
                    <div className="choice-or-label">OR</div>
                    <div className="official-q-row">
                      <span className="q-num">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(b)</span>
                      <span className="q-text">{qB.text}</span>
                      <span className="q-co-bloom">
                        ({qB.co}, {qB.bloom})
                      </span>
                      <span className="q-marks">({qB.marks})</span>
                    </div>
                  </div>
                );
              }
            }

            return list.map((q) => (
              <div key={q.id} className="official-q-row">
                <span className="q-num">{q.questionNumber}.</span>
                <span className="q-text">{q.text}</span>
                <span className="q-co-bloom">
                  ({q.co}, {q.bloom})
                </span>
                <span className="q-marks">({q.marks})</span>
              </div>
            ));
          })}
        </div>
      </React.Fragment>
    );
  };

  return (
    <div className="official-export-page">
      <div className="no-print">
        <div className="page-header">
          <div>
            <h2 className="page-title">
              <Printer size={22} className="text-blue-600 inline-block mr-2" />
              Official Institution Question Paper Print Format
            </h2>
            <p className="page-subtitle">
              Format previewed according to Controller of Examinations publication standards.
            </p>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setActiveTab('review-workspace')}
            >
              <ArrowLeft size={16} /> Back to Review Workspace
            </button>
            <button type="button" className="btn-primary" onClick={handlePrint}>
              <Printer size={16} /> Print / Export Official PDF
            </button>
          </div>
        </div>
      </div>

      {/* Printable Paper Document Sheet */}
      <div className="printable-paper-sheet">
        <table className="print-page-table">
          <thead>
            <tr>
              <td className="print-page-margin" />
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="print-page-body">
                {/* Institution Masthead with Logo */}
                <div className="inst-masthead-row">
                  <img
                    src={mvitLogo}
                    alt="Manakula Vinayagar Institute of Technology Logo"
                    className="inst-logo"
                  />
                  <div className="inst-masthead-text">
                    <h1 className="inst-title">MANAKULA VINAYAGAR</h1>
                    <div className="inst-title-rule" />
                    <div className="inst-subtitle-main">INSTITUTE OF TECHNOLOGY</div>
                    <div className="inst-autonomous">An Autonomous Institution</div>
                    <div className="inst-accred">
                      Affiliated to Pondicherry University, Approved by AICTE, New Delhi,
                    </div>
                    <div className="inst-accred">Accredited by NAAC with &apos;A&apos; Grade</div>
                    <div className="inst-accred">Kalitheerthalkuppam, Puducherry- 605 107.</div>
                  </div>
                </div>

                {/* Examination Details Header */}
                <div className="inst-header-block">
                  <h2 className="exam-title">
                    B.E. / B.TECH. DEGREE END SEMESTER EXAMINATIONS ({paper.examDate})
                  </h2>
                  <div className="sem-info">
                    {formatOrdinalSemester(paper.semester)} — {departmentName}
                  </div>
                  <h3 className="course-code-title">
                    {paper.subjectCode} — {paper.subjectName.toUpperCase()}
                  </h3>
                  <div className="reg-duration-row">
                    <span>(Regulation {paper.regulation})</span>
                  </div>
                  <div className="time-marks-row">
                    <span>Time : {paper.durationHours}</span>
                    <span>Maximum : {paper.maxMarks} Marks</span>
                  </div>
                </div>

                <hr className="header-divider" />

                <div className="instruction-box">
                  <strong>Answer ALL Questions</strong>
                </div>

                {sections.map(renderSection)}

                {/* Signature & Security Seal Footer */}
                <div className="official-signature-block mt-12">
                  <div className="sig-box">
                    <span className="sig-line" />
                    <span className="sig-title">Question Paper Setter</span>
                  </div>
                  <div className="sig-box">
                    <span className="sig-line" />
                    <span className="sig-title">HOD / Chief Examiner</span>
                  </div>
                  <div className="sig-box">
                    <span className="sig-line" />
                    <span className="sig-title">Controller of Examinations</span>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td className="print-page-margin" />
            </tr>
          </tfoot>
        </table>
      </div>

      <style>{`
        .official-export-page {
          padding: 24px;
          max-width: 1000px;
          margin: 0 auto;
        }

        .printable-paper-sheet {
          background: #ffffff;
          color: #000000;
          padding: 40px;
          border-radius: 4px;
          box-shadow: var(--shadow-lg);
          font-family: 'Times New Roman', Times, serif;
          position: relative;
          border: 1px solid #cbd5e1;
        }

        .inst-masthead-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 20px;
          margin-bottom: 14px;
        }

        .inst-logo {
          width: 84px;
          height: 84px;
          object-fit: contain;
          flex-shrink: 0;
        }

        .inst-masthead-text {
          text-align: center;
          font-family: Arial, Helvetica, sans-serif;
          line-height: 1.3;
          color: #0f172a;
        }

        .inst-title {
          font-size: 23px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          margin: 0;
          line-height: 1.1;
        }

        .inst-title-rule {
          height: 2px;
          background: #0f172a;
          margin: 3px auto 4px;
          width: 100%;
        }

        .inst-subtitle-main {
          font-size: 13.5px;
          font-weight: 700;
          letter-spacing: 0.24em;
          text-transform: uppercase;
          margin-bottom: 3px;
        }

        .inst-autonomous {
          font-size: 12.5px;
          font-weight: 700;
          margin-bottom: 2px;
        }

        .inst-accred {
          font-size: 11.5px;
          font-weight: 500;
          color: #1e293b;
        }

        .inst-header-block {
          text-align: center;
          line-height: 1.4;
        }

        .exam-title {
          font-size: 15px;
          font-weight: bold;
          margin-top: 4px;
        }

        .sem-info {
          font-size: 14px;
          font-style: italic;
        }

        .course-code-title {
          font-size: 16px;
          font-weight: bold;
          margin-top: 8px;
        }

        .reg-duration-row {
          font-size: 13px;
          margin-top: 2px;
        }

        .time-marks-row {
          display: flex;
          justify-content: space-between;
          font-size: 14px;
          font-weight: bold;
          margin-top: 14px;
        }

        .header-divider {
          border: none;
          border-top: 2px solid #000000;
          margin: 10px 0;
        }

        .instruction-box {
          text-align: center;
          font-size: 14px;
          margin-bottom: 16px;
        }

        .part-header-block {
          text-align: center;
          font-size: 15px;
          font-weight: bold;
          margin-bottom: 14px;
          text-decoration: underline;
        }

        .part-questions-list {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .official-q-row {
          display: flex;
          font-size: 14px;
          line-height: 1.5;
          break-inside: avoid;
        }

        .q-num {
          width: 54px;
          font-weight: bold;
          flex-shrink: 0;
        }

        .q-text {
          flex: 1;
          padding-right: 12px;
        }

        .q-co-bloom {
          font-size: 12px;
          font-style: italic;
          padding-right: 12px;
          white-space: nowrap;
        }

        .q-marks {
          font-weight: bold;
          width: 34px;
          text-align: right;
          flex-shrink: 0;
        }

        .official-choice-block {
          margin-bottom: 8px;
          break-inside: avoid;
        }

        .choice-or-label {
          text-align: center;
          font-weight: bold;
          font-size: 13px;
          margin: 6px 0;
        }

        .official-signature-block {
          display: flex;
          justify-content: space-between;
          padding-top: 50px;
          break-inside: avoid;
        }

        .sig-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          width: 180px;
        }

        .sig-line {
          width: 100%;
          border-bottom: 1px solid #000000;
          margin-bottom: 6px;
        }

        .sig-title {
          font-size: 12px;
          font-weight: bold;
        }

        .print-page-table {
          width: 100%;
          border-collapse: collapse;
        }

        .print-page-table thead,
        .print-page-table tfoot {
          display: none;
        }

        .print-page-body {
          padding: 0;
          vertical-align: top;
        }

        @media print {
          .official-export-page {
            max-width: none !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .printable-paper-sheet {
            box-shadow: none !important;
            border: none !important;
            padding: 0 16mm !important;
            width: 100% !important;
          }

          .print-page-table thead {
            display: table-header-group;
          }

          .print-page-table tfoot {
            display: table-footer-group;
          }

          .print-page-margin {
            height: 14mm;
            padding: 0;
          }
        }
      `}</style>
    </div>
  );
};
