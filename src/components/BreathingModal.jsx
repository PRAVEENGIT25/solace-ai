import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const PHASES = [
  { key: 'inhale', label: 'Breathe in…', hint: '4 seconds through your nose', duration: 4000 },
  { key: 'hold', label: 'Hold gently…', hint: '2 seconds, soften your shoulders', duration: 2000 },
  { key: 'exhale', label: 'Let go…', hint: '6 seconds, slow exhale', duration: 6000 },
];

export default function BreathingModal({ open, onClose }) {
  const [phaseIdx, setPhaseIdx] = useState(0);

  useEffect(() => {
    if (!open) {
      setPhaseIdx(0);
      return;
    }

    const current = PHASES[phaseIdx];
    const timer = setTimeout(() => {
      setPhaseIdx((prev) => (prev + 1) % PHASES.length);
    }, current.duration);

    return () => clearTimeout(timer);
  }, [open, phaseIdx]);

  if (!open) return null;

  const phase = PHASES[phaseIdx];

  return (
    <div className="backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Calm Breathing">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">A Quiet Minute to Breathe</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close breathing guide">
            <X size={16} />
          </button>
        </div>

        <div className="breath-stage">
          <div className={`breath-circle ${phase.key}`}>{phase.label}</div>
          <p style={{ margin: '0 0 6px', fontWeight: 500, color: 'var(--text)' }}>{phase.hint}</p>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Follow two or three slow cycles whenever pressure feels too loud.
          </p>
        </div>
      </div>
    </div>
  );
}
