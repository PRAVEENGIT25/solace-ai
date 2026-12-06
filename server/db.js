import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);

function loadSqlite() {
  try {
    return require('node:sqlite').DatabaseSync;
  } catch {
    return null;
  }
}

function createJsonFallbackDatabase(dbPath) {
  const jsonPath = dbPath === ':memory:' ? null : `${dbPath}.json`;
  let state = { sessions: [], messages: [] };

  if (jsonPath && fs.existsSync(jsonPath)) {
    try {
      state = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    } catch {
      state = { sessions: [], messages: [] };
    }
  }

  const persist = () => {
    if (!jsonPath) return;
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(state, null, 2), 'utf8');
  };

  return {
    createSession({ title = 'New Reflection', preferredLanguage = 'auto', initialMood = null } = {}) {
      const now = new Date().toISOString();
      const session = {
        id: crypto.randomUUID(),
        title,
        preferredLanguage,
        initialMood,
        createdAt: now,
        updatedAt: now,
      };
      state.sessions.push(session);
      persist();
      return { ...session };
    },

    listSessions() {
      return [...state.sessions]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((s) => {
          const msgs = state.messages.filter((m) => m.sessionId === s.id);
          const last = msgs[msgs.length - 1];
          return {
            ...s,
            messageCount: msgs.length,
            lastMessage: last ? last.content.slice(0, 90) : null,
          };
        });
    },

    getSession(id) {
      const session = state.sessions.find((s) => s.id === id);
      if (!session) return null;
      const messages = state.messages
        .filter((m) => m.sessionId === id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { ...session, messages };
    },

    updateSession(id, patch = {}) {
      const session = state.sessions.find((s) => s.id === id);
      if (!session) return null;
      if (patch.title !== undefined) session.title = patch.title;
      if (patch.preferredLanguage !== undefined) session.preferredLanguage = patch.preferredLanguage;
      if (patch.initialMood !== undefined) session.initialMood = patch.initialMood;
      session.updatedAt = new Date().toISOString();
      persist();
      return { ...session };
    },

    deleteSession(id) {
      const prevLen = state.sessions.length;
      state.sessions = state.sessions.filter((s) => s.id !== id);
      state.messages = state.messages.filter((m) => m.sessionId !== id);
      if (state.sessions.length !== prevLen) {
        persist();
        return true;
      }
      return false;
    },

    addMessage({
      sessionId,
      role,
      content,
      detectedEmotion = null,
      detectedLanguage = null,
      engineMode = null,
      widget = null,
    }) {
      const now = new Date().toISOString();
      const msg = {
        id: crypto.randomUUID(),
        sessionId,
        role,
        content,
        detectedEmotion,
        detectedLanguage,
        engineMode,
        widget,
        createdAt: now,
      };
      state.messages.push(msg);
      const session = state.sessions.find((s) => s.id === sessionId);
      if (session) session.updatedAt = now;
      persist();
      return msg;
    },

    close() {},
  };
}

/**
 * Create and initialize the SQLite database (with pure-JS fallback on older Node runtimes).
 * @param {string} dbPath - File path to SQLite DB or ':memory:' for tests.
 */
export function createDatabase(dbPath) {
  const DatabaseSync = loadSqlite();
  if (!DatabaseSync) {
    return createJsonFallbackDatabase(dbPath);
  }

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      preferred_language TEXT NOT NULL DEFAULT 'auto',
      initial_mood TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      detected_emotion TEXT,
      detected_language TEXT,
      engine_mode TEXT,
      widget TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_session_created
      ON messages (session_id, created_at);
  `);

  // Safe migration for existing databases created before the widget column existed
  const cols = db.prepare('PRAGMA table_info(messages)').all();
  if (!cols.some((c) => c.name === 'widget')) {
    db.exec('ALTER TABLE messages ADD COLUMN widget TEXT;');
  }

  const insertSessionStmt = db.prepare(`
    INSERT INTO sessions (id, title, preferred_language, initial_mood, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const listSessionsStmt = db.prepare(`
    SELECT
      s.id,
      s.title,
      s.preferred_language AS preferredLanguage,
      s.initial_mood AS initialMood,
      s.created_at AS createdAt,
      s.updated_at AS updatedAt,
      (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS messageCount,
      (
        SELECT m.content
        FROM messages m
        WHERE m.session_id = s.id
        ORDER BY m.created_at DESC, m.rowid DESC
        LIMIT 1
      ) AS lastMessage
    FROM sessions s
    ORDER BY s.updated_at DESC, s.rowid DESC
  `);

  const getSessionStmt = db.prepare(`
    SELECT
      id,
      title,
      preferred_language AS preferredLanguage,
      initial_mood AS initialMood,
      created_at AS createdAt,
      updated_at AS updatedAt
    FROM sessions
    WHERE id = ?
  `);

  const getSessionMessagesStmt = db.prepare(`
    SELECT
      id,
      session_id AS sessionId,
      role,
      content,
      detected_emotion AS detectedEmotion,
      detected_language AS detectedLanguage,
      engine_mode AS engineMode,
      widget,
      created_at AS createdAt
    FROM messages
    WHERE session_id = ?
    ORDER BY created_at ASC, rowid ASC
  `);

  const updateSessionStmt = db.prepare(`
    UPDATE sessions
    SET title = ?, preferred_language = ?, initial_mood = ?, updated_at = ?
    WHERE id = ?
  `);

  const touchSessionStmt = db.prepare(`
    UPDATE sessions SET updated_at = ? WHERE id = ?
  `);

  const deleteSessionStmt = db.prepare(`
    DELETE FROM sessions WHERE id = ?
  `);

  const insertMessageStmt = db.prepare(`
    INSERT INTO messages (
      id, session_id, role, content, detected_emotion, detected_language, engine_mode, widget, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  return {
    createSession({ title = 'New Reflection', preferredLanguage = 'auto', initialMood = null } = {}) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      insertSessionStmt.run(id, title, preferredLanguage, initialMood, now, now);
      return getSessionStmt.get(id);
    },

    listSessions() {
      return listSessionsStmt.all().map((row) => ({
        ...row,
        lastMessage: row.lastMessage ? row.lastMessage.slice(0, 90) : null,
      }));
    },

    getSession(id) {
      const session = getSessionStmt.get(id);
      if (!session) return null;
      const messages = getSessionMessagesStmt.all(id);
      return { ...session, messages };
    },

    updateSession(id, patch = {}) {
      const existing = getSessionStmt.get(id);
      if (!existing) return null;
      const now = new Date().toISOString();
      const title = patch.title ?? existing.title;
      const preferredLanguage = patch.preferredLanguage ?? existing.preferredLanguage;
      const initialMood = patch.initialMood !== undefined ? patch.initialMood : existing.initialMood;
      updateSessionStmt.run(title, preferredLanguage, initialMood, now, id);
      return getSessionStmt.get(id);
    },

    deleteSession(id) {
      const result = deleteSessionStmt.run(id);
      return result.changes > 0;
    },

    addMessage({
      sessionId,
      role,
      content,
      detectedEmotion = null,
      detectedLanguage = null,
      engineMode = null,
      widget = null,
    }) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      insertMessageStmt.run(
        id,
        sessionId,
        role,
        content,
        detectedEmotion,
        detectedLanguage,
        engineMode,
        widget,
        now
      );
      touchSessionStmt.run(now, sessionId);
      return {
        id,
        sessionId,
        role,
        content,
        detectedEmotion,
        detectedLanguage,
        engineMode,
        widget,
        createdAt: now,
      };
    },

    close() {
      db.close();
    },
  };
}
