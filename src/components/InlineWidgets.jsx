import React, { useEffect, useState } from 'react';
import { Check, Wind, Sparkles } from 'lucide-react';

function CheckinWidget({ onSend, disabled }) {
  const [level, setLevel] = useState(6);
  const [submitted, setSubmitted] = useState(false);

  const labelFor = (val) => {
    if (val <= 3) return 'Light & steady';
    if (val <= 6) return 'Moderate weight';
    if (val <= 8) return 'Quite heavy';
    return 'Overwhelming';
  };

  return (
    <div className="inline-widget">
      <div className="widget-title">Quick check-in · How heavy does it feel right now?</div>
      <div className="slider-row">
        <input
          type="range"
          min="1"
          max="10"
          value={level}
          disabled={submitted || disabled}
          onChange={(e) => setLevel(Number(e.target.value))}
          className="calm-slider"
          aria-label="Stress or heaviness level from 1 to 10"
        />
        <span className="slider-badge">
          {level}/10 · {labelFor(level)}
        </span>
      </div>
      <div className="widget-actions">
        {submitted ? (
          <span className="widget-done">
            <Check size={14} /> Shared {level}/10
          </span>
        ) : (
          <button
            type="button"
            className="pill-btn soft-accent"
            disabled={disabled}
            onClick={() => {
              setSubmitted(true);
              onSend(`My heaviness level feels like ${level}/10.`);
            }}
          >
            Share {level}/10
          </button>
        )}
      </div>
    </div>
  );
}

const BREATH_PHASES = [
  { key: 'inhale', label: 'Breathe in… (4s)', duration: 4000 },
  { key: 'hold', label: 'Hold… (2s)', duration: 2000 },
  { key: 'exhale', label: 'Exhale slow… (6s)', duration: 6000 },
];

function BreatheWidget({ onSend, disabled }) {
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      setPhaseIdx((prev) => (prev + 1) % BREATH_PHASES.length);
    }, BREATH_PHASES[phaseIdx].duration);
    return () => clearTimeout(timer);
  }, [running, phaseIdx]);

  const phase = BREATH_PHASES[phaseIdx];

  return (
    <div className="inline-widget">
      <div className="widget-title">30-second grounding pause</div>
      <div className="inline-breath-row">
        <div className={`inline-breath-dot ${running ? phase.key : ''}`}>
          <Wind size={16} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 500, color: 'var(--text)' }}>
            {running ? phase.label : 'Follow one slow 4-2-6 breath cycle right here'}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Soften your shoulders as you breathe out.
          </div>
        </div>
      </div>
      <div className="widget-actions">
        <button
          type="button"
          className="pill-btn"
          onClick={() => {
            setRunning((r) => !r);
            setPhaseIdx(0);
          }}
        >
          {running ? 'Pause' : 'Start breathing'}
        </button>
        {completed ? (
          <span className="widget-done">
            <Check size={14} /> Completed
          </span>
        ) : (
          <button
            type="button"
            className="pill-btn soft-accent"
            disabled={disabled}
            onClick={() => {
              setRunning(false);
              setCompleted(true);
              onSend('I completed the calm breathing pause.');
            }}
          >
            Done, I breathed
          </button>
        )}
      </div>
    </div>
  );
}

function ReleaseWidget({ onSend, disabled }) {
  const [worry, setWorry] = useState('');
  const [released, setReleased] = useState(false);

  return (
    <div className={`inline-widget ${released ? 'released' : ''}`}>
      <div className="widget-title">Set down one heavy thought</div>
      {released ? (
        <div className="released-note">
          <Sparkles size={15} />
          <span>Let go. You do not have to carry that thought into the next minute.</span>
        </div>
      ) : (
        <>
          <input
            type="text"
            className="text-input"
            placeholder="Write one worry you want to release right now…"
            value={worry}
            disabled={disabled}
            onChange={(e) => setWorry(e.target.value)}
            style={{ marginBottom: 10 }}
          />
          <div className="widget-actions">
            <button
              type="button"
              className="pill-btn soft-accent"
              disabled={!worry.trim() || disabled}
              onClick={() => {
                setReleased(true);
                setTimeout(() => {
                  onSend('I just let go of a heavy worry.');
                }, 700);
              }}
            >
              Let it go
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function InlineWidget({ type, onSend, disabled }) {
  if (type === 'checkin') return <CheckinWidget onSend={onSend} disabled={disabled} />;
  if (type === 'breathe') return <BreatheWidget onSend={onSend} disabled={disabled} />;
  if (type === 'release') return <ReleaseWidget onSend={onSend} disabled={disabled} />;
  return null;
}
