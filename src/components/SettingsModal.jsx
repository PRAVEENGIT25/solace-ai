import React, { useState, useEffect } from 'react';
import { CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react';

export default function SettingsModal({
  open,
  onClose,
  apiKey,
  onSaveApiKey,
  hasServerKey,
}) {
  const [draftKey, setDraftKey] = useState(apiKey || '');
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState(null); // { ok: boolean, text: string }

  useEffect(() => {
    if (open) {
      setDraftKey(apiKey || '');
      setStatus(null);
    }
  }, [open, apiKey]);

  if (!open) return null;

  const handleTestAndSave = async (e) => {
    e.preventDefault();
    const cleaned = draftKey.trim();
    if (!cleaned) {
      onSaveApiKey('');
      onClose();
      return;
    }

    setTesting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/config/test-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: cleaned }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setStatus({ ok: false, text: data.error || 'Could not verify this API key.' });
      } else {
        onSaveApiKey(cleaned);
        setStatus({ ok: true, text: 'Connected to Gemini AI! Full multilingual chat is active.' });
      }
    } catch {
      setStatus({ ok: false, text: 'Network error while testing the key.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Companion Settings">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Connect Live Gemini AI</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          {hasServerKey
            ? 'Gemini AI is already active on your server for natural conversations in any language.'
            : 'For deeply natural, real-time conversations in every language, connect a free Google Gemini API key in 30 seconds:'}
        </p>

        {!hasServerKey && (
          <ol className="settings-steps">
            <li>
              Open{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-link"
              >
                Google AI Studio <ExternalLink size={12} />
              </a>{' '}
              and click <strong>Create API key</strong> (free tier available).
            </li>
            <li>Paste the key below and click <strong>Test &amp; Save</strong>.</li>
          </ol>
        )}

        <form onSubmit={handleTestAndSave}>
          <label className="field-label" htmlFor="gemini-key-input">
            Gemini API Key (saved only in your browser)
          </label>
          <input
            id="gemini-key-input"
            type="password"
            className="text-input"
            placeholder="AIza..."
            value={draftKey}
            onChange={(e) => {
              setDraftKey(e.target.value);
              setStatus(null);
            }}
          />

          {status && (
            <div className={`key-status ${status.ok ? 'ok' : 'err'}`}>
              {status.ok && <CheckCircle2 size={15} />}
              <span>{status.text}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
            {apiKey && (
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  onSaveApiKey('');
                  setDraftKey('');
                  setStatus(null);
                }}
              >
                Clear Key
              </button>
            )}
            <button type="submit" className="pill-btn soft-accent" disabled={testing}>
              {testing ? <Loader2 size={14} className="spin" /> : null}
              {testing ? 'Testing…' : 'Test & Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
