import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db.js';
import {
  SUPPORTED_LANGUAGES,
  deriveSessionTitle,
  generateConsultantReply,
  streamConsultantReply,
  testGeminiKey,
} from './aiEngine.js';

function resolveOrCreateSession(db, { sessionId, cleanMessage, preferredLanguage, initialMood }) {
  let session = sessionId ? db.getSession(sessionId) : null;
  if (!session) {
    const created = db.createSession({
      title: deriveSessionTitle(cleanMessage),
      preferredLanguage,
      initialMood,
    });
    return { ...created, messages: [] };
  }
  if (session.title === 'New Reflection' && session.messages.length === 0) {
    db.updateSession(session.id, {
      title: deriveSessionTitle(cleanMessage),
      preferredLanguage: preferredLanguage || session.preferredLanguage,
      initialMood: initialMood ?? session.initialMood,
    });
    return db.getSession(session.id);
  }
  if (preferredLanguage && preferredLanguage !== session.preferredLanguage) {
    db.updateSession(session.id, { preferredLanguage });
    return db.getSession(session.id);
  }
  return session;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * Create the Express application with injected DB for clean production and testing.
 */
export function createApp(db, options = {}) {
  const app = express();
  const distDir = options.distDir ?? path.join(projectRoot, 'dist');

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      hasServerKey: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      defaultModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      supportedLanguages: SUPPORTED_LANGUAGES,
    });
  });

  app.get('/api/sessions', (req, res) => {
    const sessions = db.listSessions();
    res.json({ sessions });
  });

  app.post('/api/sessions', (req, res) => {
    const { title, preferredLanguage = 'auto', initialMood = null } = req.body || {};
    const session = db.createSession({
      title: typeof title === 'string' && title.trim() ? title.trim() : 'New Reflection',
      preferredLanguage,
      initialMood,
    });
    res.status(201).json({ session: { ...session, messages: [] } });
  });

  app.get('/api/sessions/:id', (req, res) => {
    const session = db.getSession(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    return res.json({ session });
  });

  app.patch('/api/sessions/:id', (req, res) => {
    const { title, preferredLanguage, initialMood } = req.body || {};
    const updated = db.updateSession(req.params.id, {
      title: typeof title === 'string' && title.trim() ? title.trim() : undefined,
      preferredLanguage,
      initialMood,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    return res.json({ session: updated });
  });

  app.delete('/api/sessions/:id', (req, res) => {
    const deleted = db.deleteSession(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    return res.json({ deleted: true });
  });

  app.post('/api/config/test-key', async (req, res) => {
    try {
      const { apiKey, model } = req.body || {};
      const result = await testGeminiKey(apiKey, model || process.env.GEMINI_MODEL || 'gemini-2.5-flash');
      if (!result.valid) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (error) {
      return res.status(500).json({ valid: false, error: error.message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const {
        sessionId,
        message,
        preferredLanguage = 'auto',
        initialMood = null,
        apiKey = null,
        model = null,
      } = req.body || {};

      if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'Please write a message before sending.' });
      }

      const cleanMessage = message.trim();
      const session = resolveOrCreateSession(db, {
        sessionId,
        cleanMessage,
        preferredLanguage,
        initialMood,
      });

      const aiResult = await generateConsultantReply({
        userMessage: cleanMessage,
        preferredLanguage: preferredLanguage || session.preferredLanguage,
        initialMood: initialMood ?? session.initialMood,
        history: session.messages,
        apiKeyOverride: apiKey,
        modelOverride: model,
      });

      const userMsg = db.addMessage({
        sessionId: session.id,
        role: 'user',
        content: cleanMessage,
        detectedEmotion: aiResult.detectedEmotion,
        detectedLanguage: aiResult.detectedLanguage,
      });

      const assistantMsg = db.addMessage({
        sessionId: session.id,
        role: 'assistant',
        content: aiResult.reply,
        detectedEmotion: aiResult.detectedEmotion,
        detectedLanguage: aiResult.detectedLanguage,
        engineMode: aiResult.engineMode,
        widget: aiResult.widget || null,
      });

      const refreshed = db.getSession(session.id);

      return res.json({
        sessionId: session.id,
        sessionTitle: refreshed.title,
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        suggestions: aiResult.suggestions || [],
        meta: {
          detectedLanguage: aiResult.detectedLanguage,
          detectedEmotion: aiResult.detectedEmotion,
          engineMode: aiResult.engineMode,
          warning: aiResult.warning || null,
        },
      });
    } catch (error) {
      return res.status(500).json({
        error: 'Unable to process your reflection right now. Please try again.',
        details: error.message,
      });
    }
  });

  app.post('/api/chat/stream', async (req, res) => {
    const {
      sessionId,
      message,
      preferredLanguage = 'auto',
      initialMood = null,
      apiKey = null,
      model = null,
    } = req.body || {};

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Please write a message before sending.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const cleanMessage = message.trim();
      const session = resolveOrCreateSession(db, {
        sessionId,
        cleanMessage,
        preferredLanguage,
        initialMood,
      });

      sendEvent('session', { sessionId: session.id, sessionTitle: session.title });

      const aiResult = await streamConsultantReply({
        userMessage: cleanMessage,
        preferredLanguage: preferredLanguage || session.preferredLanguage,
        initialMood: initialMood ?? session.initialMood,
        history: session.messages,
        apiKeyOverride: apiKey,
        modelOverride: model,
        onDelta: (_delta, text) => {
          sendEvent('delta', { text });
        },
      });

      const userMsg = db.addMessage({
        sessionId: session.id,
        role: 'user',
        content: cleanMessage,
        detectedEmotion: aiResult.detectedEmotion,
        detectedLanguage: aiResult.detectedLanguage,
      });

      const assistantMsg = db.addMessage({
        sessionId: session.id,
        role: 'assistant',
        content: aiResult.reply,
        detectedEmotion: aiResult.detectedEmotion,
        detectedLanguage: aiResult.detectedLanguage,
        engineMode: aiResult.engineMode,
        widget: aiResult.widget || null,
      });

      const refreshed = db.getSession(session.id);

      sendEvent('done', {
        sessionId: session.id,
        sessionTitle: refreshed.title,
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        suggestions: aiResult.suggestions || [],
        meta: {
          detectedLanguage: aiResult.detectedLanguage,
          detectedEmotion: aiResult.detectedEmotion,
          engineMode: aiResult.engineMode,
          warning: aiResult.warning || null,
        },
      });
    } catch (error) {
      sendEvent('error', { error: error.message || 'Streaming failed.' });
    } finally {
      res.end();
    }
  });

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isEntryPoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntryPoint) {
  const port = Number(process.env.PORT || 3001);
  const dbPath = process.env.SOLACE_DB_PATH || path.join(projectRoot, 'data', 'solace.db');
  const db = createDatabase(dbPath);
  const app = createApp(db);

  app.listen(port, () => {
    console.log(`Solace server listening on http://localhost:${port}`);
  });
}
