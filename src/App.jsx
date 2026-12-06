import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Clock,
  Globe,
  Mic,
  MicOff,
  Plus,
  Settings,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import BreathingModal from './components/BreathingModal.jsx';
import HistoryDrawer from './components/HistoryDrawer.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import InlineWidget from './components/InlineWidgets.jsx';
import UnicornIcon from './components/UnicornIcon.jsx';

const FALLBACK_LANGUAGES = [
  { code: 'auto', label: 'Auto-detect', nativeLabel: 'Auto' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
];

const SPEECH_LOCALE_MAP = {
  auto: 'en-US',
  en: 'en-US',
  hi: 'hi-IN',
  hinglish: 'hi-IN',
  te: 'te-IN',
  tenglish: 'te-IN',
  ta: 'ta-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  ar: 'ar-SA',
  ja: 'ja-JP',
};

const MOOD_PRESETS = [
  {
    id: 'pressure',
    label: 'Under pressure',
    tone: 'tone-sand',
    prompt: "I'm feeling a lot of pressure right now and my mind feels overloaded.",
  },
  {
    id: 'anxiety',
    label: 'Anxious or overthinking',
    tone: 'tone-lavender',
    prompt: "My thoughts keep racing and I can't seem to calm my mind.",
  },
  {
    id: 'sadness',
    label: 'Feeling low',
    tone: 'tone-rose',
    prompt: "I've been feeling really low and heavy today and just needed to talk.",
  },
  {
    id: 'exhaustion',
    label: 'Drained & tired',
    tone: 'tone-sage',
    prompt: "I feel emotionally drained and exhausted from everything lately.",
  },
  {
    id: 'motivation',
    label: 'Need motivation',
    tone: 'tone-sage',
    prompt: "I feel stuck and could really use some gentle encouragement and clarity.",
  },
];

const LANGUAGE_LABELS = {
  en: 'English',
  hi: 'हिन्दी',
  hinglish: 'Hinglish',
  te: 'తెలుగు',
  tenglish: 'Tenglish',
  ta: 'தமிழ்',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  ar: 'العربية',
  ja: '日本語',
  zh: '中文',
  ko: '한국어',
};

export default function App() {
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [preferredLanguage, setPreferredLanguage] = useState('auto');
  const [selectedMood, setSelectedMood] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [streamingText, setStreamingText] = useState('');
  const [quickReplies, setQuickReplies] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [hasServerKey, setHasServerKey] = useState(false);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('solace_gemini_key') || '');

  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);

  const [breathOpen, setBreathOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  const hasLiveGemini = hasServerKey || Boolean(apiKey);
  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.supportedLanguages)) {
          setLanguages(data.supportedLanguages);
        }
        setHasServerKey(Boolean(data.hasServerKey));
      })
      .catch(() => {});

    refreshSessions();

    return () => {
      recognitionRef.current?.stop?.();
      window.speechSynthesis?.cancel?.();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, sending]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
  }, [input]);

  function speakText(text, langCode = 'en') {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LOCALE_MAP[langCode] || 'en-US';
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  }

  function toggleVoiceInput() {
    if (!speechSupported) {
      setErrorMsg('Voice input is supported in Chrome or Edge browsers.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    setErrorMsg('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRec();
    recognition.lang = SPEECH_LOCALE_MAP[preferredLanguage] || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseInput = input.trim();
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setInput(baseInput ? `${baseInput} ${transcript}` : transcript);
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
      textareaRef.current?.focus();
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  async function refreshSessions() {
    try {
      const res = await fetch('/api/sessions');
      if (!res.ok) return;
      const data = await res.json();
      setSessions(data.sessions || []);
    } catch {
      // Ignore transient load error
    }
  }

  async function loadSession(id) {
    try {
      setErrorMsg('');
      const res = await fetch(`/api/sessions/${id}`);
      if (!res.ok) return;
      const { session } = await res.json();
      setActiveSessionId(session.id);
      setMessages(session.messages || []);
      setQuickReplies([]);
      setPreferredLanguage(session.preferredLanguage || 'auto');
      setSelectedMood(session.initialMood || null);
    } catch {
      setErrorMsg('Could not open that saved reflection.');
    }
  }

  async function handleDeleteSession(id) {
    try {
      await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
      if (id === activeSessionId) {
        startNewSession();
      }
      refreshSessions();
    } catch {
      setErrorMsg('Could not delete that session.');
    }
  }

  function startNewSession() {
    window.speechSynthesis?.cancel?.();
    setActiveSessionId(null);
    setMessages([]);
    setStreamingText('');
    setQuickReplies([]);
    setSelectedMood(null);
    setErrorMsg('');
    setInput('');
  }

  function handleSaveApiKey(nextKey) {
    setApiKey(nextKey);
    if (nextKey) {
      localStorage.setItem('solace_gemini_key', nextKey);
    } else {
      localStorage.removeItem('solace_gemini_key');
    }
  }

  async function sendMessage(overrideText = null, overrideMood = null) {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }

    setErrorMsg('');
    setQuickReplies([]);
    setStreamingText('');
    setSending(true);
    if (!overrideText) setInput('');

    const optimisticUser = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSessionId,
          message: text,
          preferredLanguage,
          initialMood: overrideMood ?? selectedMood,
          apiKey: apiKey || null,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to send message.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let donePayload = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          let eventType = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);

          if (eventType === 'session' && payload.sessionId) {
            setActiveSessionId(payload.sessionId);
          } else if (eventType === 'delta') {
            setStreamingText(payload.text || '');
          } else if (eventType === 'done') {
            donePayload = payload;
          } else if (eventType === 'error') {
            throw new Error(payload.error || 'Streaming failed.');
          }
        }
      }

      if (!donePayload) {
        throw new Error('Connection closed before response finished.');
      }

      setStreamingText('');
      setActiveSessionId(donePayload.sessionId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        donePayload.userMessage,
        donePayload.assistantMessage,
      ]);
      setQuickReplies(Array.isArray(donePayload.suggestions) ? donePayload.suggestions : []);
      refreshSessions();

      if (autoSpeak && donePayload.assistantMessage?.content) {
        speakText(donePayload.assistantMessage.content, donePayload.meta?.detectedLanguage);
      }
    } catch (err) {
      setStreamingText('');
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      if (!overrideText) setInput(text);
      setErrorMsg(err.message || 'Something went wrong. Please try again.');
    } finally {
      setSending(false);
    }
  }

  function handleMoodClick(preset) {
    setSelectedMood(preset.id);
    setInput(preset.prompt);
    textareaRef.current?.focus();
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          href="#top"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            startNewSession();
          }}
        >
          <span className="brand-mark">
            <UnicornIcon size={24} />
          </span>
          <span className="brand-name">Solace</span>
        </a>

        <div className="topbar-actions">
          <button
            type="button"
            className={`mode-pill hide-mobile ${hasLiveGemini ? 'live' : ''}`}
            onClick={() => setSettingsOpen(true)}
            title={hasLiveGemini ? 'Gemini AI connected' : 'Click to connect free Gemini AI'}
          >
            <span className="mode-dot" />
            <span>{hasLiveGemini ? 'Gemini AI' : 'Connect Gemini'}</span>
          </button>

          <div className="lang-select-wrap" title="Choose language or leave on Auto-detect">
            <Globe size={14} />
            <select
              className="lang-select"
              aria-label="Language"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="pill-btn soft-accent"
            onClick={() => setBreathOpen(true)}
            title="1-minute breathing reset"
          >
            <Wind size={15} />
            <span className="hide-mobile">Breathe</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              const next = !autoSpeak;
              setAutoSpeak(next);
              if (!next) window.speechSynthesis?.cancel?.();
            }}
            title={autoSpeak ? 'Mute voice replies' : 'Read replies aloud'}
            aria-label={autoSpeak ? 'Mute voice replies' : 'Read replies aloud'}
          >
            {autoSpeak ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setHistoryOpen(true)}
            title="Past reflections"
            aria-label="Past reflections"
          >
            <Clock size={16} />
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              onClick={startNewSession}
              title="Start new reflection"
              aria-label="Start new reflection"
            >
              <Plus size={17} />
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      <main className="main-stage">
        <div className="stage-inner">
          {messages.length === 0 ? (
            <section className="welcome-view">
              <div className="welcome-badge">
                <UnicornIcon size={16} />
                <span>Quiet space · Voice &amp; text · Any language</span>
              </div>
              <h1 className="welcome-title">
                Take a slow breath. How is your mind feeling right now?
              </h1>
              <p className="welcome-subtitle">
                Share whatever pressure, worry, or thought you are carrying—by typing or speaking in
                English, हिन्दी, తెలుగు, Español, or any language comfortable for you.
              </p>

              <div className="mood-grid">
                {MOOD_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`mood-chip ${preset.tone} ${selectedMood === preset.id ? 'active' : ''}`}
                    onClick={() => handleMoodClick(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="message-list" role="log" aria-live="polite">
              {messages.map((msg, idx) => {
                const isLatestAssistant =
                  msg.role === 'assistant' && idx === messages.length - 1;
                return (
                  <div key={msg.id} className={`msg-row ${msg.role}`}>
                    <div className="msg-bubble">{msg.content}</div>

                    {msg.role === 'assistant' && msg.widget && (
                      <InlineWidget
                        type={msg.widget}
                        disabled={sending}
                        onSend={(widgetText) => sendMessage(widgetText)}
                      />
                    )}

                    {msg.role === 'assistant' && (
                      <div className="msg-meta">
                        {msg.detectedEmotion &&
                          msg.detectedEmotion !== 'neutral' &&
                          msg.detectedEmotion !== 'greeting' && (
                            <span className="meta-pill">{msg.detectedEmotion}</span>
                          )}
                        {msg.detectedLanguage && (
                          <span>
                            {LANGUAGE_LABELS[msg.detectedLanguage] || msg.detectedLanguage}
                          </span>
                        )}
                        {msg.engineMode === 'gemini' && <span>· Gemini</span>}
                        <button
                          type="button"
                          className="speak-mini-btn"
                          title="Listen to this message"
                          aria-label="Listen to this message"
                          onClick={() => speakText(msg.content, msg.detectedLanguage)}
                        >
                          <Volume2 size={13} />
                        </button>
                      </div>
                    )}

                    {isLatestAssistant && !sending && quickReplies.length > 0 && (
                      <div className="quick-replies" aria-label="Suggested replies" style={{ marginTop: 10 }}>
                        {quickReplies.map((item) => (
                          <button
                            key={item}
                            type="button"
                            className="quick-reply-btn"
                            onClick={() => sendMessage(item)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="msg-row assistant">
                  {streamingText ? (
                    <div className="msg-bubble">{streamingText}</div>
                  ) : (
                    <div className="typing-bubble">
                      <span className="typing-dots">
                        <span />
                        <span />
                        <span />
                      </span>
                      <span>Listening and reflecting…</span>
                    </div>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      <footer className="composer-area">
        {errorMsg && (
          <div className="error-banner" role="alert">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit' }}
            >
              Dismiss
            </button>
          </div>
        )}

        <form
          className="composer-box"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            className="composer-input"
            placeholder={
              listening
                ? 'Listening… speak naturally'
                : "Write or speak what's on your mind, in any language…"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-label="Share your feelings"
          />
          {speechSupported && (
            <button
              type="button"
              className={`mic-btn ${listening ? 'listening' : ''}`}
              onClick={toggleVoiceInput}
              title={listening ? 'Stop voice input' : 'Speak your feelings'}
              aria-label={listening ? 'Stop voice input' : 'Speak your feelings'}
            >
              {listening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
          )}
          <button
            type="submit"
            className="send-btn"
            disabled={!input.trim() || sending}
            aria-label="Send message"
          >
            <ArrowUp size={18} />
          </button>
        </form>
        <p className="composer-note">
          Solace is an empathetic AI companion for reflection and calm, not a substitute for medical care.
        </p>
      </footer>

      <BreathingModal open={breathOpen} onClose={() => setBreathOpen(false)} />
      <HistoryDrawer
        open={historyOpen}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onClose={() => setHistoryOpen(false)}
        onSelectSession={loadSession}
        onDeleteSession={handleDeleteSession}
        onNewSession={startNewSession}
      />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        hasServerKey={hasServerKey}
      />
    </div>
  );
}
