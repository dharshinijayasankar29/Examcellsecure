import React, { useState } from 'react';
import { BookPlus, X, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Subject } from '../../types';

export const AddSubjectModal: React.FC = () => {
  const { isAddSubjectModalOpen, setIsAddSubjectModalOpen, addSubject, addToast } = useApp();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [semester, setSemester] = useState(5);
  const [regulation, setRegulation] = useState('R2021');
  const [units, setUnits] = useState<{ number: number; name: string }[]>([
    { number: 1, name: '' },
    { number: 2, name: '' },
    { number: 3, name: '' },
    { number: 4, name: '' },
    { number: 5, name: '' }
  ]);
  const [isSaving, setIsSaving] = useState(false);

  if (!isAddSubjectModalOpen) return null;

  const handleUnitNameChange = (num: number, val: string) => {
    setUnits((prev) => prev.map((u) => (u.number === num ? { ...u, name: val } : u)));
  };

  const handleAddUnit = () => {
    const nextNum = units.length + 1;
    setUnits((prev) => [...prev, { number: nextNum, name: '' }]);
  };

  const handleRemoveUnit = (num: number) => {
    if (units.length <= 1) return;
    setUnits((prev) =>
      prev
        .filter((u) => u.number !== num)
        .map((u, idx) => ({ number: idx + 1, name: u.name }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      addToast('Please enter both Subject Code and Subject Name.', 'warning');
      return;
    }

    setIsSaving(true);
    const subject: Subject = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      department: department.trim() || 'General',
      semester: Number(semester) || 1,
      regulation: regulation.trim() || 'R2021',
      totalQuestions: 0,
      units: units.map((u) => ({
        number: u.number,
        name: u.name.trim() || `Unit ${u.number}`
      }))
    };

    await addSubject(subject);
    setIsSaving(false);
    setIsAddSubjectModalOpen(false);
    setCode('');
    setName('');
    setUnits([
      { number: 1, name: '' },
      { number: 2, name: '' },
      { number: 3, name: '' },
      { number: 4, name: '' },
      { number: 5, name: '' }
    ]);
  };

  return (
    <div className="modal-overlay" onClick={() => setIsAddSubjectModalOpen(false)}>
      <div className="add-subject-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookPlus size={18} className="text-blue-600" />
            <h3>Add New Subject</h3>
          </div>
          <button className="btn-icon" onClick={() => setIsAddSubjectModalOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="add-subject-form">
          <div className="form-row-2">
            <label className="field-block">
              <span>Subject Code *</span>
              <input
                type="text"
                placeholder="e.g. CS3501, EC8452, MA3151"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </label>

            <label className="field-block">
              <span>Regulation</span>
              <input
                type="text"
                placeholder="e.g. R2021"
                value={regulation}
                onChange={(e) => setRegulation(e.target.value)}
              />
            </label>
          </div>

          <label className="field-block">
            <span>Subject Name *</span>
            <input
              type="text"
              placeholder="e.g. Theory of Computation"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>

          <div className="form-row-2">
            <label className="field-block">
              <span>Department</span>
              <input
                type="text"
                placeholder="e.g. Computer Science & Engineering"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </label>

            <label className="field-block">
              <span>Semester</span>
              <input
                type="number"
                min={1}
                max={8}
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="units-editor-section">
            <div className="units-editor-header">
              <span>Syllabus Units ({units.length})</span>
              <button type="button" className="btn-secondary" onClick={handleAddUnit} style={{ padding: '4px 10px', fontSize: '12px' }}>
                <Plus size={13} /> Add Unit
              </button>
            </div>
            <div className="units-editor-list">
              {units.map((u) => (
                <div key={u.number} className="unit-input-row">
                  <span className="unit-badge">Unit {u.number}</span>
                  <input
                    type="text"
                    placeholder={`Unit ${u.number} title / topic (optional)`}
                    value={u.name}
                    onChange={(e) => handleUnitNameChange(u.number, e.target.value)}
                  />
                  {units.length > 1 && (
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handleRemoveUnit(u.number)}
                      title="Remove unit"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="modal-actions-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setIsAddSubjectModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSaving}>
              {isSaving ? 'Saving to Appwrite...' : 'Save Subject'}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.55);
          backdrop-filter: blur(4px);
          z-index: 200;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
        }

        .add-subject-modal {
          width: 560px;
          max-width: 95vw;
          max-height: 90vh;
          overflow-y: auto;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-xl);
        }

        .add-subject-modal .modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 20px;
          border-bottom: 1px solid var(--border-color);
        }

        .add-subject-modal .modal-header h3 {
          font-size: 16px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .add-subject-form {
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .form-row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .field-block {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .field-block span {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .field-block input {
          padding: 9px 12px;
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          background: var(--bg-tertiary);
          color: var(--text-primary);
          font-size: 13px;
          outline: none;
        }

        .field-block input:focus {
          border-color: var(--brand-accent);
        }

        .units-editor-section {
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          padding: 12px;
          background: var(--bg-primary);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .units-editor-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 700;
          color: var(--text-secondary);
        }

        .units-editor-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 190px;
          overflow-y: auto;
        }

        .unit-input-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .unit-badge {
          font-size: 11px;
          font-weight: 700;
          padding: 5px 8px;
          border-radius: var(--radius-sm);
          background: var(--info-bg);
          color: var(--brand-accent);
          white-space: nowrap;
        }

        .unit-input-row input {
          flex: 1;
          padding: 7px 10px;
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          background: var(--bg-secondary);
          color: var(--text-primary);
          font-size: 12.5px;
          outline: none;
        }

        .modal-actions-footer {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          padding-top: 8px;
          border-top: 1px solid var(--border-color);
        }
      `}</style>
    </div>
  );
};
