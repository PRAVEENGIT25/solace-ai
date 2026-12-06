import React from 'react';
import { Trash2, X, Plus } from 'lucide-react';

export default function HistoryDrawer({
  open,
  sessions,
  activeSessionId,
  onClose,
  onSelectSession,
  onDeleteSession,
  onNewSession,
}) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Past reflections">
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ marginBottom: 8 }}>
          <h2 className="modal-title">Past Reflections</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close history">
            <X size={16} />
          </button>
        </div>

        <button
          type="button"
          className="pill-btn soft-accent"
          style={{ width: '100%', justifyContent: 'center', marginBottom: 6 }}
          onClick={() => {
            onNewSession();
            onClose();
          }}
        >
          <Plus size={15} />
          Start fresh session
        </button>

        <div className="history-list">
          {sessions.length === 0 ? (
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: 32 }}>
              Your saved conversations will appear here gently whenever you return.
            </p>
          ) : (
            sessions.map((item) => (
              <div
                key={item.id}
                className={`history-item ${item.id === activeSessionId ? 'active' : ''}`}
                onClick={() => {
                  onSelectSession(item.id);
                  onClose();
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="history-item-title">{item.title}</div>
                  {item.lastMessage && (
                    <div className="history-item-preview">{item.lastMessage}</div>
                  )}
                </div>
                <button
                  type="button"
                  className="del-session-btn"
                  title="Delete session"
                  aria-label={`Delete ${item.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(item.id);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
