/**
 * Solace Multilingual Interactive Empathetic AI Engine
 *
 * Supports:
 * 1. Google Gemini API (when GEMINI_API_KEY is configured on server or supplied by client)
 * 2. Interactive multi-turn multilingual empathetic engine (never repeats in a session,
 *    tracks conversation stage, responds to greetings/short replies/topics/choices)
 */

export const SUPPORTED_LANGUAGES = [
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

const SCRIPT_PATTERNS = [
  { code: 'te', regex: /[\u0C00-\u0C7F]/ },
  { code: 'ta', regex: /[\u0B80-\u0BFF]/ },
  { code: 'hi', regex: /[\u0900-\u097F]/ },
  { code: 'ar', regex: /[\u0600-\u06FF]/ },
  { code: 'ja', regex: /[\u3040-\u309F\u30A0-\u30FF]/ },
  { code: 'zh', regex: /[\u4E00-\u9FFF]/ },
  { code: 'ko', regex: /[\uAC00-\uD7AF]/ },
];

const LATIN_HINTS = [
  {
    code: 'hinglish',
    words: [
      'kaise', 'bahut', 'yaar', 'mann', 'samajh', 'pareshan', 'kuch', 'nahi',
      'theek', 'hoon', 'hai', 'karna', 'lag', 'raha', 'rahi', 'dost', 'thak',
      'gaya', 'gayi', 'bura', 'dil', 'tension', 'zindagi', 'dar', 'akela', 'haan',
      'kya', 'kyun', 'mujhe', 'mera', 'meri', 'namaste', 'shukriya', 'himmat',
    ],
  },
  {
    code: 'tenglish',
    words: [
      'chala', 'bagoledu', 'badha', 'emito', 'naku', 'enduku', 'kashtam',
      'manasu', 'unnanu', 'cheyyali', 'ardham', 'kavatledu', 'bhayam', 'alasi',
      'avunu', 'ledu', 'kavali', 'undi', 'ela', 'unnav', 'cheppu', 'dhairyam',
    ],
  },
  {
    code: 'es',
    words: [
      'hola', 'estoy', 'tengo', 'mucho', 'miedo', 'triste', 'ansiedad', 'presion',
      'presión', 'cansado', 'cansada', 'gracias', 'siento', 'ayuda', 'nada', 'solo',
      'sola', 'estres', 'estrés', 'trabajo', 'vida', 'porque', 'si', 'no', 'bueno',
    ],
  },
  {
    code: 'fr',
    words: [
      'bonjour', 'salut', 'suis', 'triste', 'peur', 'fatigué', 'fatiguée', 'pression',
      'merci', 'beaucoup', 'stress', 'angoisse', 'seul', 'seule', 'besoin', 'aide',
      'travail', 'pourquoi', 'difficile', 'rien', 'oui', 'non',
    ],
  },
  {
    code: 'de',
    words: [
      'hallo', 'ich', 'bin', 'traurig', 'angst', 'druck', 'müde', 'gestresst',
      'danke', 'hilfe', 'allein', 'warum', 'arbeit', 'schwer', 'nichts', 'fühle',
    ],
  },
  {
    code: 'pt',
    words: [
      'olá', 'ola', 'estou', 'muito', 'triste', 'medo', 'pressão', 'pressao',
      'cansado', 'cansada', 'obrigado', 'obrigada', 'ajuda', 'sozinho', 'sozinha',
      'ansioso', 'ansiosa', 'trabalho', 'vida',
    ],
  },
];

/**
 * Detect the language of user text, honoring explicit preference when not 'auto'.
 */
export function detectLanguage(text = '', preferredLanguage = 'auto', history = []) {
  if (preferredLanguage && preferredLanguage !== 'auto') {
    return preferredLanguage;
  }

  const trimmed = String(text).trim();
  if (!trimmed) return 'en';

  for (const { code, regex } of SCRIPT_PATTERNS) {
    if (regex.test(trimmed)) return code;
  }

  const tokens = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\s']/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let bestCode = 'en';
  let bestScore = 0;

  for (const hint of LATIN_HINTS) {
    let score = 0;
    for (const token of tokens) {
      if (hint.words.includes(token)) score += 1;
    }
    if (score > bestScore && score >= 1) {
      bestScore = score;
      bestCode = hint.code;
    }
  }

  if (bestScore === 1 && ['es', 'fr', 'de', 'pt'].includes(bestCode)) {
    const strongMarkers = new Set([
      'hola', 'estoy', 'ansiedad', 'presión', 'estrés',
      'bonjour', 'angoisse', 'fatigué', 'fatiguée',
      'ich', 'müde', 'gestresst', 'fühle',
      'olá', 'pressão', 'obrigado', 'obrigada',
    ]);
    const hasStrong = tokens.some((t) => strongMarkers.has(t));
    if (!hasStrong) bestCode = 'en';
  }

  // If user sends a very short reply like "yes" or "ok", stick to the session's previous language if non-English
  if (bestCode === 'en' && tokens.length <= 2 && history.length > 0) {
    const prevLang = [...history].reverse().find((m) => m.detectedLanguage)?.detectedLanguage;
    if (prevLang && ['hi', 'hinglish', 'te', 'tenglish', 'es', 'fr', 'de', 'pt', 'ta', 'ar', 'ja'].includes(prevLang)) {
      const englishWords = new Set(['yes', 'no', 'ok', 'okay', 'sure', 'thanks', 'help', 'hi', 'hey']);
      if (tokens.every((t) => englishWords.has(t))) {
        return prevLang;
      }
    }
  }

  return bestCode;
}

const EMOTION_PATTERNS = [
  {
    emotion: 'crisis',
    keywords: [
      'kill myself', 'end my life', 'want to die', 'suicide', 'self harm', 'self-harm',
      'hurt myself', 'no reason to live', 'better off dead', 'marna chahta', 'jeena nahi',
      'chavali', 'suicidio', 'me quiero morir',
    ],
  },
  {
    emotion: 'greeting',
    keywords: [
      'hi', 'hii', 'hello', 'hey', 'hlo', 'good morning', 'good evening', 'good afternoon',
      'namaste', 'hola', 'bonjour', 'hallo', 'olá', 'ela unnav', 'kaise ho', 'how are you',
    ],
  },
  {
    emotion: 'pressure',
    keywords: [
      'pressure', 'overwhelmed', 'overwhelm', 'stress', 'stressed', 'deadline', 'exam',
      'exams', 'burden', 'expectations', 'too much', 'workload', 'drowning', 'crush',
      'tension', 'dabav', 'bojh', 'pariksha', 'ottidi', 'kashtam', 'presión', 'presion',
      'estrés', 'estres', 'pression', 'druck', 'pressão', 'दबाव', 'तनाव', 'ఒత్తిడి',
    ],
  },
  {
    emotion: 'anxiety',
    keywords: [
      'anxious', 'anxiety', 'panic', 'worried', 'worry', 'scared', 'fear', 'nervous',
      'overthinking', 'restless', 'racing thoughts', 'uncertain', 'afraid', 'dar', 'ghabrahat',
      'bhayam', 'ansiedad', 'miedo', 'angoisse', 'peur', 'angst', 'medo', 'चिंता', 'डर', 'భయం',
    ],
  },
  {
    emotion: 'sadness',
    keywords: [
      'sad', 'lonely', 'alone', 'cry', 'crying', 'empty', 'heartbroken', 'hurt',
      'depressed', 'down', 'low', 'hopeless', 'miss', 'grief', 'udaas', 'akela', 'rona',
      'badha', 'bagoledu', 'triste', 'solo', 'sola', 'sozinho', 'traurig', 'उदास', 'अकेला', 'బాధ',
    ],
  },
  {
    emotion: 'anger',
    keywords: [
      'angry', 'mad', 'frustrated', 'frustrating', 'annoyed', 'irritated', 'unfair',
      'hate', 'furious', 'gussa', 'chidh', 'kopam', 'enojado', 'colère', 'wütend', 'गुस्सा', 'కోపం',
    ],
  },
  {
    emotion: 'exhaustion',
    keywords: [
      'tired', 'exhausted', 'burnout', 'burned out', 'burnt out', 'drained', 'fatigue',
      'sleep', 'insomnia', 'no energy', 'worn out', 'thak', 'neend', 'alasata',
      'cansado', 'cansada', 'fatigué', 'fatiguée', 'müde', 'थकान', 'नींद', 'అలసట',
    ],
  },
  {
    emotion: 'motivation',
    keywords: [
      'motivate', 'motivation', 'stuck', 'give up', 'confidence', 'focus', 'procrastinating',
      'lost', 'direction', 'purpose', 'fail', 'failure', 'himmat', 'haar', 'aatmavishwas',
      'dhairyam', 'motivación', 'motivacion', 'सफलता', 'हिम्मत', 'ధైర్యం', 'small step', 'one step',
    ],
  },
  {
    emotion: 'positive',
    keywords: [
      'thank you', 'thanks', 'better', 'relieved', 'calm', 'peaceful', 'happy', 'grateful',
      'helped', 'good now', 'shukriya', 'dhanyawad', 'theek hoon', 'bagundi', 'gracias', 'merci', 'danke',
    ],
  },
];

/**
 * Detect the primary emotional theme in a message.
 */
export function detectEmotion(text = '', fallbackMood = null) {
  const lower = String(text).toLowerCase().trim();
  const cleanWords = lower.replace(/[^\p{L}\s']/gu, '').trim();

  // Only classify as greeting if the message is predominantly a short greeting
  const greetingGroup = EMOTION_PATTERNS.find((g) => g.emotion === 'greeting');
  if (cleanWords.split(/\s+/).length <= 4) {
    for (const kw of greetingGroup.keywords) {
      if (cleanWords === kw || cleanWords.startsWith(`${kw} `) || cleanWords.endsWith(` ${kw}`)) {
        return 'greeting';
      }
    }
  }

  for (const group of EMOTION_PATTERNS) {
    if (group.emotion === 'greeting') continue;
    for (const kw of group.keywords) {
      if (lower.includes(kw)) {
        return group.emotion;
      }
    }
  }

  if (fallbackMood && ['pressure', 'anxiety', 'sadness', 'anger', 'exhaustion', 'motivation'].includes(fallbackMood)) {
    return fallbackMood;
  }

  return 'neutral';
}

function detectTopic(text = '') {
  const lower = text.toLowerCase();
  if (/(work|job|boss|office|career|manager|project|meeting|coworker|salary|client)/.test(lower)) return 'work';
  if (/(exam|study|studies|college|school|university|grade|marks|assignment|class|result|test)/.test(lower)) return 'studies';
  if (/(family|parents|mom|dad|mother|father|home|brother|sister|marriage|relative)/.test(lower)) return 'family';
  if (/(love|partner|breakup|relationship|friend|friends|boyfriend|girlfriend|spouse|wife|husband)/.test(lower)) return 'relationship';
  if (/(sleep|night|morning|body|health|headache|eating|tired)/.test(lower)) return 'rest';
  if (/(money|bills|debt|rent|financial|loan)/.test(lower)) return 'finances';
  return null;
}

function detectDialogueIntent(text = '') {
  const lower = text.toLowerCase().trim();
  if (/^(yes|yeah|yep|yup|sure|ok|okay|haan|ha|avunu|si|oui|ja|sim|1|please|go ahead)/.test(lower)) {
    return 'affirmative';
  }
  if (/^(no|nope|nah|not really|nahi|ledu|non|nein|não|2|nothing|don't know|idk|dont know)/.test(lower)) {
    return 'negative_or_unsure';
  }
  if (/(vent|just listen|just talk|share more|let it out|listen to me)/.test(lower)) {
    return 'want_vent';
  }
  if (/(advice|what should i do|help me|small step|solution|tip|steps|guide|suggest|motivate|motivation)/.test(lower)) {
    return 'want_action';
  }
  if (/(calm|breathe|breathing|relax|ground|panic|racing)/.test(lower)) {
    return 'want_grounding';
  }
  if (/(still|worse|doesn't help|not helping|hard to|can't|cant|impossible)/.test(lower)) {
    return 'struggling_more';
  }
  return 'sharing';
}

const LANGUAGE_NAMES = {
  auto: 'the same language and script as the user',
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  hinglish: 'natural Hinglish (conversational Hindi in Latin script)',
  te: 'Telugu (తెలుగు)',
  tenglish: 'natural Tenglish (conversational Telugu in Latin script)',
  ta: 'Tamil (தமிழ்)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  de: 'German (Deutsch)',
  pt: 'Portuguese (Português)',
  ar: 'Arabic (العربية)',
  ja: 'Japanese (日本語)',
  zh: 'Chinese',
  ko: 'Korean',
};

function buildSystemInstruction(targetLanguage) {
  const langName = LANGUAGE_NAMES[targetLanguage] || 'the exact language the user writes in';
  return `You are Solace, a warm, deeply interactive, emotionally intelligent human-like AI wellness companion.

Core purpose:
- Users come to you when they feel pressure, stress, emotional heaviness, loneliness, self-doubt, or just want someone calm and real to talk with.
- Always reply in ${langName}. Match the user's exact language, script, and conversational warmth (including Hinglish/Tenglish if they use it).

Conversation rules:
1. Keep replies short, natural, and conversational—like a caring friend texting in real time (2 to 3 brief paragraphs max, never long essays).
2. Reference the exact details, people, or situations the user just shared so they feel truly heard.
3. Validate & normalize feelings genuinely before offering gentle perspective or one tiny realistic step.
4. Keep the dialogue interactive: end with one natural follow-up question or gentle choice.
5. Interactive widgets (use sparingly, at most once every few turns when genuinely helpful):
   - Append [WIDGET:checkin] at the very end if asking them to rate how heavy/stressed they feel from 1 to 10.
   - Append [WIDGET:breathe] at the very end if they seem anxious, panicky, or overwhelmed and a 30-second breathing pause right inside the chat would help.
   - Append [WIDGET:release] at the very end if they are looping on a specific worry or regret and letting it go visually would feel soothing.
6. If the user expresses self-harm or suicidal thoughts, respond with immediate care and provide crisis helplines (988 US/Canada, 111/116 123 UK, Tele-MANAS 14416 in India, findahelpline.com globally).`;
}

const WIDGET_REGEX = /\[WIDGET:(checkin|breathe|release)\]\s*$/i;

export function parseWidgetTag(text = '') {
  const match = text.match(WIDGET_REGEX);
  if (!match) {
    return { cleanText: text.trim(), widget: null };
  }
  return {
    cleanText: text.replace(WIDGET_REGEX, '').trim(),
    widget: match[1].toLowerCase(),
  };
}

/**
 * Verify a Google Gemini API key with a minimal request.
 */
export async function testGeminiKey(apiKey, model = 'gemini-2.5-flash') {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    return { valid: false, error: 'Please paste a Gemini API key first.' };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Reply with only: ok' }] }],
      generationConfig: { maxOutputTokens: 8 },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    return { valid: false, error: `Key check failed (${response.status}): ${errText.slice(0, 120)}` };
  }
  return { valid: true };
}

async function generateGeminiReply({ apiKey, model, history, userMessage, targetLanguage }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const recentHistory = history.slice(-16).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  const contents = [
    ...recentHistory,
    { role: 'user', parts: [{ text: userMessage }] },
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: buildSystemInstruction(targetLanguage) }],
      },
      contents,
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 600,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 180)}`);
  }

  const data = await response.json();
  const replyText = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!replyText) {
    throw new Error('Gemini API returned an empty response.');
  }

  return replyText;
}

function pickFresh(options, usedTexts) {
  const unused = options.filter((opt) => !usedTexts.has(opt));
  if (unused.length > 0) {
    return unused[usedTexts.size % unused.length];
  }
  return options[usedTexts.size % options.length];
}

function extractUserSnippet(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length < 6 || cleaned.length > 70) return null;
  return cleaned.replace(/[.?!]+$/, '');
}

const ENGLISH_TOPIC_LINES = {
  work: [
    'Work stress has a sneaky way of following us home long after the laptop closes.',
    'When deadlines or workplace expectations keep piling up, anyone would feel stretched thin.',
    'You are more than your output at work—even on days when everything at your job feels urgent.',
  ],
  studies: [
    'Academic pressure can make a single exam or grade feel like your whole future, even though it truly isn’t.',
    'Studying under constant worry makes it twice as hard for your brain to absorb anything—be gentle with yourself.',
    'Your worth has never been measured by a mark sheet or one test.',
  ],
  family: [
    'Family dynamics carry extra emotional weight precisely because you care deeply about those relationships.',
    'Trying to live up to family expectations while honoring your own peace is a genuinely tough balancing act.',
  ],
  relationship: [
    'When someone close to us hurts us or pulls away, it shakes our sense of steadiness right at the core.',
    'Navigating relationships takes so much heart—it makes complete sense that you feel tender right now.',
  ],
  finances: [
    'Money worry sits right in the back of the mind and quietly drains your calm—carrying that alone is heavy.',
  ],
  rest: [
    'When your body and sleep are off-balance, every emotion automatically feels twice as sharp.',
  ],
};

const ENGLISH_STAGE_POOLS = {
  greeting: [
    "Hey there—I'm really glad you stopped by. Take your time and settle in.\n\nHow has your mind been feeling today? You can share whatever is on your chest, big or small.",
    "Hi! Welcome to a quieter corner of your day. No rush at all here.\n\nWhat kind of headspace are you in right now—feeling pressured, tired, or just wanting someone to talk with?",
    "Hello! It's good to talk with you. Consider this a judgment-free space where you don't have to pretend everything is fine.\n\nWhat's been on your mind lately?",
  ],
  pressure: [
    "Carrying that much pressure all at once is genuinely exhausting. When everything demands your attention at the same time, it is completely normal for your mind to feel crowded.\n\nYou don't have to solve the whole week right now—just this hour. Is it mostly one specific responsibility weighing on you, or a pile of smaller things?",
    "I hear how heavy that pressure feels. Stress often tricks us into thinking every single thing has to be finished perfectly and immediately.\n\nLet's take some air back for a moment: drop your shoulders, unclench your jaw, and take one slow exhale. Would you rather vent about what's piling up, or break it down into one tiny step together?",
    "That sounds like a lot to hold on your own. Anyone in your shoes would feel squeezed under that kind of expectation.\n\nSometimes simply naming the heaviest piece out loud shrinks it down to size. If you could set just ONE thing aside until tomorrow, what would give you the biggest relief?",
  ],
  anxiety: [
    "When your thoughts start racing ahead into worst-case scenarios, your body feels like it's on high alert even when you're just sitting there. That's exhausting, and it isn't your fault.\n\nLet's do a quick anchor together: look around the room and notice one steady thing you can see, and let your exhale be a tiny bit longer than your inhale. What thought keeps looping back the loudest right now?",
    "Overthinking has a way of turning uncertainty into a thousand scary stories at once. Remember—a thought being loud doesn't make it a prediction.\n\nI'm right here with you, no hurry at all. What feels like the biggest 'what if' sitting in your head right now?",
    "Feeling anxious can make everything feel urgent at the exact same second. Let's slow the tempo down.\n\nYou are safe in this moment, and we can look at one piece at a time. Has something specific triggered this wave today, or did it sneak up gradually?",
  ],
  sadness: [
    "I'm really glad you didn't keep this heaviness all to yourself. Sadness can make the world feel oddly quiet and distant, even when people are around.\n\nYou don't have to force a smile or rush to 'fix' your mood right now. If you feel up to sharing, what has been weighing on your heart most lately?",
    "Feeling low or lonely takes a lot of quiet energy out of you. Please don't judge yourself for having a heavy day—it just means your heart has been carrying more than its share.\n\nI'm listening with zero rush. Do you want to tell me what happened, or would some gentle comfort and distraction feel better right now?",
    "Thank you for trusting me with how you're feeling. Hurt doesn't disappear just because we stay busy—it asks to be acknowledged gently.\n\nTake a sip of water if you have some nearby, and let yourself breathe. How long have you been holding onto this feeling?",
  ],
  anger: [
    "It makes complete sense that you're frustrated. Feeling pushed around, unheard, or treated unfairly creates real heat inside, and pretending it doesn't bother you only makes it simmer longer.\n\nBefore deciding your next move, let's let the steam out safely here. What happened that crossed the line for you?",
    "Your anger is telling you that an important boundary or value of yours got stepped on—it's okay to feel upset about that.\n\nYou don't have to act from the peak of the frustration. Tell me the unfiltered version of what's irritating you—I'm listening.",
  ],
  exhaustion: [
    "Deep mental exhaustion makes even simple decisions—like what to eat or what message to reply to—feel like lifting a boulder. Your mind isn't being lazy; it's asking for real rest.\n\nIf you give yourself permission to lower the bar to just 'bare essentials' today, what can you honestly let go of tonight?",
    "Running on an empty tank is brutal, especially when life expects you to keep smiling and performing anyway.\n\nRest isn't something you have to earn after finishing everything—it's what keeps you human. What has been draining your energy the fastest this week?",
  ],
  motivation: [
    "Feeling stuck or doubting yourself almost always shows up right when something actually matters to you. Usually it isn't a lack of willpower—it's overwhelm wearing a disguise.\n\nForget waiting for a burst of inspiration. Pick one ridiculously tiny 5-minute action—even opening the page or writing two lines counts as momentum. What is one small thing you'd feel glad to touch for just five minutes today?",
    "When our confidence dips, our inner critic turns up the volume. Yet the fact that you're here trying to reset your mindset proves you haven't given up on yourself.\n\nTalk to yourself today the way you'd encourage a close friend who's tired. What's the one goal or task you've been putting off because it feels too big right now?",
    "You don't have to see the whole mountain peak to take one steady step forward. Small, imperfect progress beats waiting for the 'perfect' mood every single time.\n\nIf we shrank your next step down until it felt almost too easy to fail, what would that tiny step be?",
  ],
  positive: [
    "I'm genuinely happy to hear a bit of lightness coming through! Those moments of relief or calm matter—take a second to actually feel proud of yourself for slowing down and checking in.\n\nWhat helped shift your mood even a little bit?",
    "That is wonderful to hear. Peace doesn't always arrive as fireworks—often it's just your shoulders dropping an inch and your breathing feeling easier.\n\nWould you like to talk through anything else, or lock in one kind intention for the rest of your day?",
  ],
  neutral: [
    "I'm right here listening. You don't need to have a polished story—just share whatever fragment of thought or feeling is closest to the surface right now.\n\nIs your mind leaning more toward stress, tiredness, or just needing a quiet chat?",
    "Thank you for sharing that with me. Talking things out often helps untangle thoughts that feel messy inside our heads.\n\nTell me a little more—what part of your day or week has been sitting with you the most?",
    "I hear you. Let's take this conversation one gentle step at a time.\n\nWhen you check in with yourself right this second, what emotion fits closest: pressured, anxious, low, tired, or something else entirely?",
  ],
};

const INTENT_FOLLOWUPS_EN = {
  want_vent: [
    "Let it all out—no filtering needed and no advice unless you ask for it. I'm right here listening.\n\nWhat's been the hardest part to keep inside?",
    "You have the floor completely. Say it messy, say it unfiltered—what's been bothering you most?",
  ],
  want_action: [
    "Let's make this super practical and gentle—no overwhelming to-do list:\n\n1. **Drop one non-urgent thing** from today so you have breathing room.\n2. **Pick one 5-minute micro-step** on what matters most, and stop when the 5 minutes are up if you want.\n3. **Drink water & step away from the screen** for two minutes right after.\n\nWhich single 5-minute step sounds most doable for you right now?",
    "Here is a calm reset plan you can actually use today:\n\n• **Name the #1 priority** (just one, not five).\n• **Set a gentle 10-minute timer**—promise yourself you only have to start, not finish.\n• **Remind yourself:** done imperfectly today is miles ahead of frozen in stress.\n\nWhat will your one 10-minute focus be?",
  ],
  want_grounding: [
    "Let's do a quick 20-second reset right here together:\n\n• Drop your shoulders away from your ears.\n• Breathe in slowly for **4 seconds**, hold for **2**, and breathe out gently for **6 seconds**.\n• Look around and silently name **2 things you can see** and **1 comforting sound or texture**.\n\nTake that breath first—how does your chest feel right after?",
  ],
  affirmative: [
    "I'm glad we're on the same page. Let's take it gently from here—tell me the part that's on your mind right now, in your own words.",
    "Let's go step by step together. Start with whatever detail feels most important to you right now.",
  ],
  negative_or_unsure: [
    "Honestly, not even knowing where to start or feeling 'I don't know' is completely valid when your mind is tired.\n\nInstead of figuring everything out, let's keep it simple: on a scale from 1 (calm) to 10 (overloaded), where is your stress sitting right now?",
    "That's totally okay—you don't have to have neat answers here. Let's just sit quietly with it for a second. Is today feeling harder than yesterday, or about the same?",
  ],
  struggling_more: [
    "I hear you—and thank you for being honest instead of pretending it's helping. When something feels stuck or heavy, gentle words alone don't magically erase it.\n\nLet's drop all pressure to 'fix' anything right now. You survived every hard day before today, and right now all you need to get through is this next hour. What would make the next 30 minutes even 5% kinder on you?",
  ],
};

const MULTILINGUAL_POOLS = {
  hi: {
    greeting: [
      "नमस्ते! मुझे खुशी है कि आप यहाँ बात करने आए। यहाँ कोई जल्दबाज़ी नहीं है।\n\nअभी आपका मन कैसा महसूस कर रहा है? जो भी बात दिल में है, आराम से साझा करें।",
      "नमस्ते दोस्त! यह एक शांत और सुरक्षित जगह है जहाँ आप बिना किसी झिझक के अपनी बात कह सकते हैं।\n\nआज आपके मन में सबसे ज़्यादा क्या चल रहा है?",
    ],
    pressure: [
      "इतना सारा दबाव एक साथ झेलना सच में बहुत थका देने वाला होता है। जब ज़िम्मेदारियाँ बढ़ जाती हैं, तो मन का भारी होना बिल्कुल स्वाभाविक है।\n\nअभी पूरे हफ़्ते की चिंता एक साथ मत उठाइए—बस अगले 15 मिनट पर ध्यान दें। क्या आप सिर्फ़ मन हल्का करना चाहते हैं, या हम मिलकर एक छोटा सा कदम तय करें?",
      "मैं समझ सकता हूँ कि आप अभी कितना दबाव महसूस कर रहे हैं। तनाव अक्सर हमें यह सोचने पर मजबूर करता है कि हर काम अभी और बिल्कुल परफेक्ट होना चाहिए—जबकि ऐसा नहीं है।\n\nअपने कंधों को थोड़ा ढीला छोड़ें और एक लंबी सांस लें। इस समय सबसे ज़्यादा बोझ किस बात का लग रहा है?",
      "आप जितना संभाल रहे हैं, वह सच में बहुत ज़्यादा है। पहले भी आप कई मुश्किल दौर से निकले हैं, भले ही बीच में रास्ता धुंधला लगा हो।\n\nअगर आज आप सिर्फ़ एक काम कल के लिए टाल सकें, तो किस काम को रोकने से आपको सबसे ज़्यादा राहत मिलेगी?",
    ],
    anxiety: [
      "जब मन बार-बार आगे की चिंताओं में उलझ जाता है, तो बेचैनी महसूस होना आम बात है। याद रखिए—हर डरावना विचार सच नहीं होता।\n\nआइए एक छोटा सा ठहराव लें: 4 सेकंड सांस अंदर लें, 2 सेकंड रोकें, और 6 सेकंड धीरे-धीरे बाहर छोड़ें। कौन सा खयाल बार-बार सबसे ज़्यादा परेशान कर रहा है?",
      "चिंता में सब कुछ एक साथ बहुत बड़ा और डरावना दिखने लगता है। यहाँ कोई हड़बड़ी नहीं है, हम एक-एक बात आराम से देख सकते हैं।\n\nक्या आज कोई खास बात हुई जिससे यह बेचैनी बढ़ी, या यह धीरे-धीरे जमा हो रही थी?",
    ],
    sadness: [
      "दिल भारी होने पर भी आपने यहाँ बात की, यह बहुत अच्छी बात है। उदासी में अक्सर लगता है कि कोई हमारी बात नहीं समझेगा, लेकिन आपकी भावनाएँ पूरी तरह मायने रखती हैं।\n\nआज खुद पर मुस्कराने का दबाव न डालें। क्या आप बताना चाहेंगे कि किस बात ने दिल को सबसे ज़्यादा ठेस पहुँचाई है?",
      "जब मन उदास होता है तो छोटी-सी बात भी बहुत भारी लगती है। खुद को दोष मत दीजिए—यह बस इस बात का संकेत है कि आपको अभी थोड़ी नरमी और सुकून की ज़रूरत है।\n\nथोड़ा पानी पिएं और आराम से बैठें। यह भारीपन कब से महसूस हो रहा है?",
    ],
    motivation: [
      "कभी-कभी अटक जाना या आत्मविश्वास कम लगना हर किसी के साथ होता है। इसका मतलब यह नहीं कि आप कमजोर हैं—बस मन थोड़ा थका हुआ है।\n\nबड़े लक्ष्य की जगह आज सिर्फ़ 5 मिनट का एक छोटा कदम उठाइए। आज कौन सा एक छोटा काम पूरा करने से आपको खुद पर अच्छा लगेगा?",
      "हिम्मत हमेशा बड़े बदलाव से नहीं, बल्कि छोटे-छोटे कदमों से वापस आती है। आज खुद से वैसे ही प्यार से बात करें जैसे आप अपने किसी करीबी दोस्त से करते।\n\nऐसा कौन सा काम है जिसे आप बड़ा मानकर टाल रहे हैं?",
    ],
    neutral: [
      "मैं पूरी तरह ध्यान से आपकी बात सुन रहा हूँ। बिना किसी हिचकिचाहट के, जो भी आपके मन या दिल में है, खुलकर लिखिए।\n\nअभी सबसे ज़्यादा तनाव, थकान, या कोई और भावना महसूस हो रही है?",
      "अपनी बात साझा करने के लिए शुक्रिया। अक्सर विचारों को शब्दों में लिख देने से ही मन थोड़ा हल्का होने लगता है।\n\nबताइए, आज के दिन की कौन सी बात आपके मन में सबसे ज़्यादा घूम रही है?",
    ],
    crisis: [
      "मुझे बहुत खुशी है कि आपने यह दर्द अकेले सहने के बजाय यहाँ बात की। आप अभी बहुत गहरे दर्द से गुजर रहे हैं, और इस समय आपको असली मानवीय सहारे की ज़रूरत है।\n\nकृपया अभी किसी भरोसेमंद व्यक्ति या हेल्पलाइन से जुड़ें:\n• **भारत:** Tele-MANAS `14416` या किरण हेल्पलाइन `1800-599-0019`\n• **अन्य देश:** अपने स्थानीय आपातकालीन नंबर या findahelpline.com पर संपर्क करें।\n\nअभी एक गहरी और धीमी सांस लें। क्या आप किसी करीबी को बता सकते हैं कि आपको इस वक्त साथ की ज़रूरत है?",
    ],
  },
  hinglish: {
    greeting: [
      "Hey! Bahut accha laga ki aap aaye. Yahan bilkul aaram se baat kar sakte ho—koi jaldi nahi hai.\n\nAaj aapka mood aur mind kaisa chal raha hai? Dil mein jo bhi hai share karo.",
      "Hello dost! Main yahin hoon sunne ke liye. Bina kisi filter ya tension ke batao, aaj kaisa feel ho raha hai?",
    ],
    pressure: [
      "Itna saara pressure ek saath handle karna sach mein bahut thaka dene wala hota hai yaar. Jab kaam aur expectations ek saath badh jaate hain, toh mind ka heavy feel karna bilkul normal hai.\n\nAbhi poore hafte ki tension ek saath mat lo—bas agle 15 minute par focus karo. Kya aap bas dil halka karna chahte ho, ya hum milkar ek chhota sa solution dekhein?",
      "Samajh sakta hoon ki abhi kitna dabav lag raha hoga. Stress mein lagta hai sab kuch abhi aur perfect hona chahiye, par aisa bilkul nahi hai.\n\nEk lambi saans chhodo aur shoulders relax karo. Abhi sabse zyada kis cheez ka pressure lag raha hai—kaam, padhai, ya ghar ki expectations?",
      "Aap already bahut kuch sambhal rahe ho. Mushkil waqt ke beech mein rasta heavy lagta hai, par aap pehle bhi tough days se nikle ho.\n\nAgar aaj ek cheez kal par chhod sako, toh kis cheez ko pause karne se sabse zyada relief milega?",
    ],
    anxiety: [
      "Jab dimaag overthinking mein atak jaata hai, toh dil restless feel karne lagta hai. Yeh aapki galti nahi hai—bas aapka nervous system thoda overloaded hai.\n\nChalo 10 second ka pause lete hain: 4 second saans andar, 2 second hold, aur 6 second dheere se bahar. Kaunsa khayal sabse zyada ghoom raha hai dimaag mein?",
      "Overthinking har chhoti baat ko bahut bada bana deti hai. Par yaad rakho—har dar wala khayal sach nahi hota.\n\nAaj achanak koi baat hui hai ya yeh bechaini kuch din se chal rahi hai?",
    ],
    sadness: [
      "Samajh sakta hoon ki abhi dil kitna bhaari aur udaas lag raha hoga. Jab hum low feel karte hain, toh lagta hai koi samajh nahi paayega—par aapki feelings bilkul valid hain.\n\nKhud par zabardasti khush dikhne ka pressure mat daalo. Batao, kis baat ne dil ko sabse zyada hurt kiya hai?",
      "Low feel karna koi kamzori nahi hai—bas iska matlab hai aapka dil kaafi waqt se bahut kuch sah raha hai aur ab thoda sukoon chahta hai.\n\nThoda paani piyo aur aaram se baitho. Kab se aisa bhaari lag raha hai?",
    ],
    motivation: [
      "Stuck feel karna ya khud par doubt aana har kisi ke saath hota hai, khaaskar jab aap genuinely kuch accha karna chahte ho.\n\nAaj poora pahaad chadhne ki zaroorat nahi hai—bas ek 5-minute ka chhota step lo. Aaj kaunsa ek chhota step lene se aapko thoda proud feel hoga?",
      "Jab confidence kam hota hai toh andar ki aawaz bahut critical ho jaati hai. Par aap yahan apna mindset theek karne aaye ho—yehi prove karta hai ki aapne haar nahi maani hai.\n\nKaunsa kaam sabse bada lag raha hai jise hum chhote hisson mein baant sakte hain?",
    ],
    neutral: [
      "Main yahan hoon aur aaram se aapki baat sun raha hoon. Bina kisi hesitation ke jo bhi dil mein chal raha hai likh do.\n\nAbhi sabse zyada kya feel ho raha hai—pressure, udaasi, thakan, ya kuch aur?",
      "Baat share karne ke liye shukriya. Jab hum apni baatein bahar bolte hain toh mind thoda clear hone lagta hai.\n\nThoda aur batao—aaj ya is hafte ki kaunsi baat aapko sabse zyada pareshaan kar rahi hai?",
    ],
    crisis: [
      "Main sach mein shukarguzaar hoon ki aapne yeh dard akele rakhne ke bajaye yahan share kiya. Aap is waqt bahut bhaari phase se guzar rahe hain, aur aapko turant apno ya professional madad ki zaroorat hai.\n\nPlease abhi kisi bharosemand dost, family member ya helpline se baat karein:\n• **India:** Tele-MANAS `14416` ya Kiran `1800-599-0019`\n• **International:** Apne local emergency number ya findahelpline.com par call karein.\n\nAbhi ek gehri saans lein. Kya aap kisi apne ko message karke bata sakte hain ki aapko abhi unke saath ki zaroorat hai?",
    ],
  },
  te: {
    greeting: [
      "నమస్కారం! మీరు ఇక్కడకు వచ్చినందుకు చాలా సంతోషం. ఇక్కడ ఎలాంటి తొందర లేదు.\n\nఇప్పుడు మీ మనసు ఎలా ఉంది? మీకు అనిపిస్తున్న ఏ విషయాన్నైనా ప్రశాంతంగా పంచుకోండి.",
      "హలో! ఇది మీ మనసులోని భారాన్ని దించుకోవడానికి ఒక ప్రశాంతమైన చోటు. ఈరోజు మీ మనసులో ఏం నడుస్తోంది?",
    ],
    pressure: [
      "ఒకేసారి ఇంత ఒత్తిడి మోయడం నిజంగా చాలా అలసటగా ఉంటుంది. బాధ్యతలు పెరిగినప్పుడు మనసు భారంగా అనిపించడం చాలా సహజం.\n\nఇప్పుడు వారం మొత్తం గురించి ఆలోచించకండి—వచ్చే 15 నిమిషాలపై మాత్రమే దృష్టి పెట్టండి. మీరు మీ బాధను చెప్పి మనసు తేలిక చేసుకోవాలనుకుంటున్నారా, లేదా కలిసి ఒక చిన్న పరిష్కారం చూద్దామా?",
      "మీపై ఎంత ఒత్తిడి ఉందో నేను అర్థం చేసుకోగలను. కొన్నిసార్లు అన్నీ ఇప్పుడే పరిపూర్ణంగా చేయాలనే ఆలోచన మనసును మరింత కంగారుపెడుతుంది.\n\nఒక్కసారి భుజాలను వదులుగా చేసి నెమ్మదిగా ఊపిరి వదలండి. ప్రస్తుతం మీకు అత్యంత భారంగా అనిపిస్తున్న విషయం ఏమిటి?",
    ],
    anxiety: [
      "మనసు ఆలోచనలతో నిండిపోయినప్పుడు ఆందోళన కలగడం సహజమే. కానీ ప్రతి భయపెట్టే ఆలోచన నిజం కాదు.\n\n4 సెకన్లు నెమ్మదిగా శ్వాస లోపలికి తీసుకొని, 6 సెకన్లు బయటకు వదలండి. ఈ క్షణంలో మిమ్మల్ని ఎక్కువగా కలవరపెడుతున్న ఆలోచన ఏమిటి?",
    ],
    sadness: [
      "మీ మనసు ఇప్పుడు ఎంత భారంగా ఉందో నేను అర్థం చేసుకోగలను. బాధలో ఉన్నప్పుడు ఎవరూ అర్థం చేసుకోలేరని అనిపించడం సహజం, కానీ మీ భావాలు చాలా ముఖ్యమైనవి.\n\nఈరోజు బలవంతంగా నవ్వాల్సిన అవసరం లేదు. మీ మనసును ఎక్కువగా బాధపెట్టిన విషయం ఏమిటో చెప్పగలరా?",
    ],
    motivation: [
      "కొన్నిసార్లు ముందుకు కదలలేక పోవడం లేదా ఆత్మవిశ్వాసం తగ్గడం ప్రతి ఒక్కరికీ జరుగుతుంది. పెద్ద లక్ష్యాలన్నీ ఒకేసారి చేయాల్సిన అవసరం లేదు.\n\nఈరోజు కేవలం 5 నిమిషాల ఒక చిన్న అడుగు వేయండి. ఈరోజు మీరు మొదలుపెట్టగల చిన్న పని ఏమిటి?",
    ],
    neutral: [
      "నేను ఇక్కడే ఉన్నాను, మీ మాటలు ప్రశాంతంగా వినడానికి సిద్ధంగా ఉన్నాను. మీ మనసులో ఉన్న ఏ విషయాన్నైనా నిస్సంకోచంగా పంచుకోవచ్చు.\n\nఇప్పుడు మీకు ఒత్తిడిగా ఉందా, అలసటగా ఉందా, లేదా ఏదైనా బాధగా ఉందా?",
      "మీరు పంచుకున్నందుకు ధన్యవాదాలు. మనసులోని మాటలు బయటకు చెబితే చాలా తేలికగా అనిపిస్తుంది.\n\nఇంకా కొంచెం చెప్పండి—ఈ మధ్య మిమ్మల్ని ఎక్కువగా ఆలోచింపజేస్తున్న విషయం ఏమిటి?",
    ],
    crisis: [
      "ఈ భారమైన బాధను ఒంటరిగా మోయకుండా ఇక్కడ పంచుకున్నందుకు నిజంగా ధన్యవాదాలు. మీరు ఇప్పుడు చాలా కష్టమైన పరిస్థితిలో ఉన్నారు, మీకు వెంటనే మనుషుల ఆదరణ మరియు సహాయం అవసరం.\n\nదయచేసి వెంటనే మీకు నమ్మకమైన వ్యక్తిని లేదా హెల్ప్‌లైన్‌ను సంప్రదించండి:\n• **భారతదేశం:** Tele-MANAS `14416` లేదా Kiran `1800-599-0019`\n• **ఇతర దేశాలు:** మీ స్థానిక అత్యవసర నంబర్ లేదా findahelpline.com చూడండి.\n\nఇప్పుడు ఒక్కసారి నెమ్మదిగా ఊపిరి తీసుకోండి. మీ పక్కన ఉన్న ఎవరికైనా మీరు సహాయం కావాలని చెప్పగలరా?",
    ],
  },
  tenglish: {
    greeting: [
      "Hey! Ela unnav? Ikada meeru eppudaina free ga maatladachu—no rush at all.\n\nIppudu mee manasu ela undi? Edaina tension or thought unte share cheskondi.",
      "Hello! Meeku comfort ga unna language lo free ga cheppandi. Eeroju mee mind lo ekkuva em nadustondi?",
    ],
    pressure: [
      "Okkesari intha pressure moyadam nijamga chala tiring ga untundi. Responsibilities ekkuva ayinappudu manasu heavy ga anipinchadam completely normal.\n\nIppudu mottam week gurinchi aalochinchakandi—just next 15 minutes gurinchi maatrame chudandi. Meeru just share cheskoni manasu light cheskovalani unda, leda oka small step plan cheddama?",
      "Ardham avtundi meeku entha pressure undho. Stress lo prathi pani ippude perfect ga avvali anipistundi, kani ala kaadu.\n\nDeep ga slow breath teeskoni shoulders relax cheyandi. Present mee manasuku ekkuva weight ga anipistunna vishayam enti?",
    ],
    anxiety: [
      "Mind lo thoughts nonstop ga tirugutunnappudu bhayam or restlessness ravadam natural. Prathi negative thought nijam avvadu.\n\nOka 10 seconds aagi 4 seconds breath teeskoni 6 seconds slow ga vadalandi. Meeku ekkuva bayam vestunna thought enti?",
    ],
    sadness: [
      "Mee manasu ippudu entha badha ga undo ardham cheskogalanu. Low ga feel ayinappudu mana feelings valid ani marchipokandi.\n\nEe roju mee meeda meeru konchem gentle ga undandi. Mee manasunu ekkuva hurt chesina vishayam enti?",
    ],
    motivation: [
      "Stuck ga feel avvadam or confidence taggadam andariki jarugutundi. Mottam okesari cheyyalsina avasaram ledu.\n\nEeroju just oka 5-minute small step teeskondi—chinna start chala difference testundi. Eeroju meeru start cheyagalige chinna pani enti?",
    ],
    neutral: [
      "Nenu ikkade unnanu, mee maatalu calm ga vintaanu. Mee manasulo unna ye tension ayina free ga share cheskondi.\n\nIppudu meeku ekkuva pressure anipistonda, tired ga unda, leda inka emaina?",
      "Share cheskunnanduku thanks. Manasulo unna maatalu chepthe chala light ga anipistundi.\n\nKonchem detail ga cheppandi—ee madhya mimmalni ekkuva disturb chestunna vishayam enti?",
    ],
  },
  es: {
    greeting: [
      "¡Hola! Qué bueno que estés aquí. Tómate tu tiempo, no hay ninguna prisa.\n\n¿Cómo se siente tu mente en este momento?",
    ],
    pressure: [
      "Llevar tanta presión encima al mismo tiempo agota de verdad. Cuando todo parece urgente, es completamente natural que tu mente se sienta saturada.\n\nNo tienes que resolver toda la semana hoy. ¿Prefieres desahogarte un rato o buscar juntos un paso muy pequeño para hoy?",
      "Entiendo lo pesado que se siente todo esto. Respira hondo y suelta un poco los hombros.\n\n¿Qué es lo que más peso te está generando en este momento?",
    ],
    anxiety: [
      "Cuando la mente empieza a dar vueltas sin parar, el cuerpo también se tensa. Respira conmigo un segundo: inhala en 4 segundos y exhala suavemente en 6.\n\n¿Qué pensamiento es el que más ruido te está haciendo?",
    ],
    sadness: [
      "Siento mucho que estés cargando con esa tristeza. No tienes que fingir que estás bien ni apresurarte a sentirte mejor de golpe.\n\n¿Te gustaría contarme qué ha estado pesando en tu corazón?",
    ],
    motivation: [
      "Sentirse estancado no significa que estés fallando; muchas veces solo significa que estás cansado y necesitas dividir el camino en pasos pequeños.\n\nHoy basta con un paso de cinco minutos. ¿Cuál sería un pequeño avance que te haría sentir más tranquilo hoy?",
    ],
    neutral: [
      "Estoy aquí para escucharte con calma y sin juicios. Puedes compartir lo que sientas a tu propio ritmo.\n\n¿Cómo te sientes exactamente ahora?",
    ],
  },
};

function buildInteractiveEnglishReply({
  userMessage,
  detectedEmotion,
  history,
  usedTexts,
}) {
  const intent = detectDialogueIntent(userMessage);
  const topic = detectTopic(userMessage);
  const snippet = extractUserSnippet(userMessage);
  const assistantCount = history.filter((m) => m.role === 'assistant').length;

  // Handle explicit interactive conversational intents on follow-up turns
  if (assistantCount > 0 && INTENT_FOLLOWUPS_EN[intent] && detectedEmotion !== 'crisis') {
    const intentReply = pickFresh(INTENT_FOLLOWUPS_EN[intent], usedTexts);
    if (!usedTexts.has(intentReply)) {
      return intentReply;
    }
  }

  const pool = ENGLISH_STAGE_POOLS[detectedEmotion] || ENGLISH_STAGE_POOLS.neutral;
  let reply = pickFresh(pool, usedTexts);

  // Personalize with detected topic without repeating the same topic line
  if (topic && ENGLISH_TOPIC_LINES[topic] && detectedEmotion !== 'crisis' && detectedEmotion !== 'greeting') {
    const topicLine = pickFresh(ENGLISH_TOPIC_LINES[topic], usedTexts);
    const alreadyUsedTopic = [...usedTexts].some((t) => t.includes(topicLine));
    if (!alreadyUsedTopic) {
      const parts = reply.split('\n\n');
      parts.splice(1, 0, topicLine);
      reply = parts.join('\n\n');
    }
  } else if (assistantCount > 0 && snippet && detectedEmotion === 'neutral') {
    const customOpener = `Thank you for sharing "${snippet}"—it makes sense that sitting with that takes energy.`;
    if (![...usedTexts].some((t) => t.includes(customOpener))) {
      const parts = reply.split('\n\n');
      parts[0] = customOpener;
      reply = parts.join('\n\n');
    }
  }

  // Final safety: never return an exact duplicate of an earlier assistant message in this session
  if (usedTexts.has(reply)) {
    const allFallbacks = [
      "I'm still right here with you. Sometimes words feel repetitive when the feeling itself hasn't shifted yet—and that's okay.\n\nWould it help to try a quick 20-second breathing reset together, or switch to talking about one small distraction or comfort for tonight?",
      "Thank you for staying in the conversation with me. You don't have to carry all of this in one breath.\n\nIf a close friend told you what you just told me, what is one gentle thing you'd remind them of right now?",
      "I hear you. Let's pause the heavy thoughts for just one moment—what is one tiny thing within arm's reach (a glass of water, stepping near a window, resting your eyes) that could feel 5% soothing right now?",
    ];
    reply = pickFresh(allFallbacks, usedTexts);
  }

  return reply;
}

function handleWidgetInteractionResponse(userMessage) {
  const sliderMatch = userMessage.match(/(\d{1,2})\s*\/\s*10/);
  if (sliderMatch) {
    const score = Number(sliderMatch[1]);
    if (score >= 8) {
      return `Thank you for checking in honestly—${score}/10 is genuinely heavy to carry. You don't have to fix anything big right now; let's just take 30 seconds to soften that edge together.\n\nTry the breathing pause below, or tell me what's pushing it up toward ${score} right now.`;
    }
    if (score >= 5) {
      return `Sitting around ${score}/10 takes steady energy. It's heavy enough to feel draining, yet you're still here talking it through.\n\nWhat's one thing that would bring that ${score}/10 down by just one notch tonight?`;
    }
    return `${score}/10 sounds a bit steadier—I'm really glad you checked in with yourself.\n\nWhat helped keep things at ${score} today, or what's still lingering on your mind?`;
  }

  if (/completed the calm breathing/i.test(userMessage)) {
    return "Nice job taking that slow minute for yourself. Even 30 seconds of deliberate breathing tells your nervous system it doesn't have to stay on high alert.\n\nHow does your chest or mind feel right now compared to a minute ago?";
  }

  if (/let go of a heavy worry/i.test(userMessage)) {
    return "You set that thought down—even for a moment, giving it space outside your head makes a real difference.\n\nWhenever a thought tries to creep back in, remember you already chose peace over carrying it tonight. Would you like to share what else is on your mind, or end on a quiet note?";
  }

  return null;
}

function selectLocalWidget({ userMessage, detectedEmotion, history }) {
  if (detectedEmotion === 'crisis' || detectedEmotion === 'greeting' || detectedEmotion === 'positive') {
    return null;
  }

  // Avoid showing a widget right after the user just submitted one or on consecutive assistant messages
  const lastAssistant = [...history].reverse().find((m) => m.role === 'assistant');
  if (lastAssistant?.widget) return null;
  if (/(\/\s*10|completed the calm breathing|let go of a heavy worry)/i.test(userMessage)) {
    return /8|9|10\s*\/\s*10/.test(userMessage) ? 'breathe' : null;
  }

  const assistantCount = history.filter((m) => m.role === 'assistant').length;
  if (detectedEmotion === 'anxiety' || /panic|calm|breathe/i.test(userMessage)) {
    return 'breathe';
  }
  if (assistantCount === 0 && (detectedEmotion === 'pressure' || detectedEmotion === 'exhaustion')) {
    return 'checkin';
  }
  if (detectedEmotion === 'sadness' || /overthinking|worry|regret|can't stop thinking/i.test(userMessage)) {
    return 'release';
  }
  if (assistantCount >= 1 && assistantCount % 3 === 1) {
    return 'checkin';
  }
  return null;
}

function generateLocalEmpatheticReply({ userMessage, detectedLanguage, detectedEmotion, history }) {
  const widgetReply = handleWidgetInteractionResponse(userMessage);
  if (widgetReply && detectedLanguage === 'en') {
    return widgetReply;
  }

  const usedTexts = new Set(
    history.filter((m) => m.role === 'assistant').map((m) => m.content)
  );

  if (detectedLanguage === 'en') {
    return buildInteractiveEnglishReply({
      userMessage,
      detectedEmotion,
      history,
      usedTexts,
    });
  }

  const langBank = MULTILINGUAL_POOLS[detectedLanguage];
  if (langBank) {
    const candidates =
      langBank[detectedEmotion] ||
      langBank.neutral ||
      ENGLISH_STAGE_POOLS[detectedEmotion] ||
      ENGLISH_STAGE_POOLS.neutral;

    const chosen = pickFresh(candidates, usedTexts);
    if (!usedTexts.has(chosen)) {
      return chosen;
    }

    // If all candidates for this emotion were already used, pull from neutral or cross-turn pool
    const extraPool = (langBank.neutral || []).filter((t) => !usedTexts.has(t));
    if (extraPool.length > 0) {
      return extraPool[0];
    }
  }

  // Graceful multilingual fallback for languages with fewer local templates (fr/de/pt/ar/ja/ta)
  return buildInteractiveEnglishReply({
    userMessage,
    detectedEmotion,
    history,
    usedTexts,
  });
}

/**
 * Suggest 2-3 minimal interactive quick-reply options based on current emotion and language.
 */
export function getQuickSuggestions(detectedEmotion, detectedLanguage) {
  if (detectedEmotion === 'crisis') return [];

  const byLang = {
    hi: ['बस मन हल्का करना है', 'एक छोटा कदम बताइए', 'सांस रोकने/शांत होने में मदद करें'],
    hinglish: ['Bas vent karna hai', 'Ek chhota step batao', 'Calm hone mein help karo'],
    te: ['మనసు తేలిక చేసుకోవాలి', 'ఒక చిన్న అడుగు చెప్పండి', 'శాంతంగా ఉండటానికి సహాయం చేయండి'],
    tenglish: ['Just vent cheyyali', 'Oka chinna step cheppu', 'Calm avvadaniki help chey'],
    es: ['Solo quiero desahogarme', 'Dame un paso pequeño', 'Ayúdame a calmarme'],
  };

  if (byLang[detectedLanguage]) {
    return byLang[detectedLanguage];
  }

  if (detectedEmotion === 'greeting') {
    return ["I'm feeling under pressure", 'My mind is overthinking', 'I need some motivation'];
  }
  if (detectedEmotion === 'positive') {
    return ['Share a little more', 'Set one calm intention'];
  }
  return ['I just want to vent', 'Give me one small step', 'Help me calm down'];
}

/**
 * Generate an empathetic, multilingual response using Gemini if available,
 * otherwise gracefully using the built-in interactive multilingual engine.
 */
export async function generateConsultantReply({
  userMessage,
  preferredLanguage = 'auto',
  initialMood = null,
  history = [],
  apiKeyOverride = null,
  modelOverride = null,
}) {
  const detectedLanguage = detectLanguage(userMessage, preferredLanguage, history);
  const detectedEmotion = detectEmotion(userMessage, initialMood);
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  const model = (modelOverride || process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const suggestions = getQuickSuggestions(detectedEmotion, detectedLanguage);

  if (apiKey) {
    try {
      const rawReply = await generateGeminiReply({
        apiKey,
        model,
        history,
        userMessage,
        targetLanguage: detectedLanguage,
      });
      const { cleanText, widget } = parseWidgetTag(rawReply);
      return {
        reply: cleanText,
        widget,
        detectedLanguage,
        detectedEmotion,
        engineMode: 'gemini',
        model,
        suggestions,
      };
    } catch (error) {
      const fallbackReply = generateLocalEmpatheticReply({
        userMessage,
        detectedLanguage,
        detectedEmotion,
        history,
      });
      const widget = selectLocalWidget({ userMessage, detectedEmotion, history });
      return {
        reply: fallbackReply,
        widget,
        detectedLanguage,
        detectedEmotion,
        engineMode: 'local-fallback',
        warning: error.message,
        suggestions,
      };
    }
  }

  const reply = generateLocalEmpatheticReply({
    userMessage,
    detectedLanguage,
    detectedEmotion,
    history,
  });
  const widget = selectLocalWidget({ userMessage, detectedEmotion, history });

  return {
    reply,
    widget,
    detectedLanguage,
    detectedEmotion,
    engineMode: 'local',
    suggestions,
  };
}

/**
 * Stream an empathetic reply chunk-by-chunk (live Gemini SSE or smooth word streaming locally).
 */
export async function streamConsultantReply({
  userMessage,
  preferredLanguage = 'auto',
  initialMood = null,
  history = [],
  apiKeyOverride = null,
  modelOverride = null,
  onDelta,
}) {
  const detectedLanguage = detectLanguage(userMessage, preferredLanguage, history);
  const detectedEmotion = detectEmotion(userMessage, initialMood);
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  const model = (modelOverride || process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const suggestions = getQuickSuggestions(detectedEmotion, detectedLanguage);

  if (apiKey) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const recentHistory = history.slice(-16).map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: buildSystemInstruction(detectedLanguage) }],
          },
          contents: [...recentHistory, { role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 600 },
        }),
      });

      if (!response.ok || !response.body) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Gemini stream error (${response.status}): ${errText.slice(0, 160)}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const delta = parsed?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text)
              .filter(Boolean)
              .join('') || '';
            if (delta) {
              fullText += delta;
              // Hold back partial widget tag near the end during streaming
              const safeDisplay = fullText.replace(/\[WIDGET:[^\]]*\]?$/i, '');
              onDelta(delta, safeDisplay);
            }
          } catch {
            // Ignore incomplete SSE JSON fragments
          }
        }
      }

      const { cleanText, widget } = parseWidgetTag(fullText);
      if (!cleanText) {
        throw new Error('Gemini stream returned empty text.');
      }

      return {
        reply: cleanText,
        widget,
        detectedLanguage,
        detectedEmotion,
        engineMode: 'gemini',
        model,
        suggestions,
      };
    } catch (error) {
      const fallbackReply = generateLocalEmpatheticReply({
        userMessage,
        detectedLanguage,
        detectedEmotion,
        history,
      });
      await streamTextChunks(fallbackReply, onDelta);
      return {
        reply: fallbackReply,
        widget: selectLocalWidget({ userMessage, detectedEmotion, history }),
        detectedLanguage,
        detectedEmotion,
        engineMode: 'local-fallback',
        warning: error.message,
        suggestions,
      };
    }
  }

  const reply = generateLocalEmpatheticReply({
    userMessage,
    detectedLanguage,
    detectedEmotion,
    history,
  });
  await streamTextChunks(reply, onDelta);

  return {
    reply,
    widget: selectLocalWidget({ userMessage, detectedEmotion, history }),
    detectedLanguage,
    detectedEmotion,
    engineMode: 'local',
    suggestions,
  };
}

async function streamTextChunks(fullText, onDelta) {
  const tokens = fullText.split(/(\s+)/);
  let accumulated = '';
  for (let i = 0; i < tokens.length; i += 2) {
    const chunk = (tokens[i] || '') + (tokens[i + 1] || '');
    accumulated += chunk;
    onDelta(chunk, accumulated);
    await new Promise((r) => setTimeout(r, 18));
  }
}

/**
 * Derive a short, calm session title from the user's first message.
 */
export function deriveSessionTitle(text = '') {
  const cleaned = String(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Quiet Reflection';
  if (cleaned.length <= 42) return cleaned;
  return `${cleaned.slice(0, 39).trim()}...`;
}
