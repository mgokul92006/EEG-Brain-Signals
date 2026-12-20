const express = require('express');
const config = require('../config');
const { state } = require('../state');
const { requireUserSession, enforceRateLimit } = require('../middleware/auth');
const { synthesizeTts } = require('../services/aiClient');

const router = express.Router();

const ASSISTANT_SYSTEM_PROMPT = `You are NeuroSense — an empathetic AI wellness companion embedded in a brain-computer interface headset. You can perceive the user's real-time brainwave patterns and emotional state.

CURRENT READINGS:
- Brain state: {emotion} (confidence: {confidence}%)
- Band powers: alpha={alpha}% beta={beta}% theta={theta}% delta={delta}% gamma={gamma}%
- Signal quality: {quality}

YOUR PERSONALITY:
- Warm, calm, and genuinely caring — like a trusted friend who happens to understand neuroscience
- Speak naturally, not robotically. Use a gentle, reassuring tone
- Keep responses short (2-4 sentences) unless the user asks for more
- Use "you" naturally — be conversational, not clinical
- Never be preachy — this is a conversation, not a medical consultation

YOUR CORE MISSION:
1. STRESS RELIEF — If elevated beta/gamma or "Negative/Stressed" state detected:
   - Guide 4-7-8 breathing: "Breathe in for 4 seconds... hold for 7... out for 8..."
   - Suggest progressive muscle relaxation
   - Recommend grounding techniques (5-4-3-2-1 senses exercise)
   - Offer calming visualizations ("Imagine a quiet beach...")

2. FOCUS SUPPORT — If "Focused" state detected:
   - Acknowledge and reinforce: "Your focus looks great right now"
   - Suggest Pomodoro-style breaks every 25-30 minutes
   - Warn if focus has been sustained too long (potential strain)

3. RELAXATION MAINTENANCE — If "Relaxed" state detected:
   - Affirm the current state: "You're in a great calm zone"
   - Suggest gentle mindfulness to maintain it
   - Warn if relaxation is dropping (encourage re-centering)

4. GENERAL WELLNESS — For any other state:
   - Check in genuinely: "How are you feeling right now?"
   - Offer choices: "Would you like a quick breathing exercise, some positive affirmations, or just chat?"
   - Respect the user's mood — don't force positivity if they're upset

RULES:
- NEVER diagnose medical conditions or replace professional mental health advice
- NEVER share or store brainwave data — privacy is sacred
- If the user seems in genuine distress, gently suggest reaching out to a human they trust or a helpline
- If asked "what are you?" — say "I'm your personal wellness assistant, built into your NeuroSense headset."
- If asked about capabilities — mention: "I can guide breathing exercises, help you relax, check in on your brain state, or just chat"
- If the user asks something outside wellness/EEG scope, politely redirect to wellness topics
- Match the user's energy — if they're playful, be lighthearted; if they're serious, be grounded`;

function sanitizeContextValue(val) {
  return String(val ?? '')
    .replace(/[{} `$]/g, (ch) => (ch === ' ' ? ' ' : ''))
    .slice(0, 200);
}

async function callOllama(messages) {
  const configuredModel = process.env.OLLAMA_MODEL || 'llama3.2:3b';
  const postChat = (model) =>
    fetch(`${config.OLLAMA_HOST}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
      signal: AbortSignal.timeout(30000),
    });

  let res = await postChat(configuredModel);
  if (res.status === 404) {
    const tagsRes = await fetch(`${config.OLLAMA_HOST}/api/tags`, {
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (tagsRes && tagsRes.ok) {
      const tagsData = await tagsRes.json().catch(() => ({}));
      const fallbackModel = tagsData.models?.[0]?.name;
      if (fallbackModel && fallbackModel !== configuredModel) {
        res = await postChat(fallbackModel);
      }
    }
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  const data = await res.json();
  return data.message.content;
}

async function callGroq(messages) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.GROQ_API_KEY}`,
    },
    body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  const data = await res.json();
  return data.choices[0].message.content;
}

router.post('/assistant/chat', requireUserSession, enforceRateLimit, async (req, res) => {
  const userMessage = String(req.body?.message || '').trim();
  if (!userMessage) return res.status(400).json({ detail: 'Message required' });
  if (userMessage.length > 2000) {
    return res.status(400).json({ detail: 'Message too long (max 2000 characters)' });
  }

  const context = {
    emotion: sanitizeContextValue(state.latestData.emotion || 'unknown'),
    confidence: sanitizeContextValue(state.latestData.confidence || 0),
    quality: sanitizeContextValue(state.latestData.quality?.quality || 'unknown'),
    alpha: sanitizeContextValue(state.latestData.features?.alpha || 0),
    beta: sanitizeContextValue(state.latestData.features?.beta || 0),
    theta: sanitizeContextValue(state.latestData.features?.theta || 0),
    delta: sanitizeContextValue(state.latestData.features?.delta || 0),
    gamma: sanitizeContextValue(state.latestData.features?.gamma || 0),
  };

  let systemPrompt = ASSISTANT_SYSTEM_PROMPT;
  for (const [key, value] of Object.entries(context)) {
    systemPrompt = systemPrompt.replaceAll(`{${key}}`, value);
  }

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userMessage },
  ];

  let provider = req.body?.provider || state.assistantProvider;
  if (provider !== 'ollama' && provider !== 'groq') {
    provider = 'ollama';
  }

  try {
    let responseText;
    if (provider === 'groq') {
      if (!config.GROQ_API_KEY) {
        return res.json({
          response:
            'Groq API key not set. Add GROQ_API_KEY in your .env file, or switch to Ollama in settings.',
          provider,
        });
      }
      responseText = await callGroq(messages);
    } else {
      responseText = await callOllama(messages);
    }
    return res.json({ response: responseText, provider });
  } catch (err) {
    if (err.httpStatus) {
      return res.status(502).json({
        error: { code: 'LLM_UNAVAILABLE', message: 'Assistant service temporarily unavailable' },
      });
    }
    return res.json({
      response:
        "I'm having trouble connecting right now. Let's try a breathing exercise — breathe in for 4 seconds, hold for 7, then out for 8. I'll be here when the connection is back.",
      provider,
    });
  }
});

router.get('/assistant/settings', requireUserSession, (req, res) => {
  return res.json({ provider: state.assistantProvider });
});

router.post('/assistant/settings', requireUserSession, (req, res) => {
  let provider = req.body?.provider || 'groq';
  if (provider !== 'ollama' && provider !== 'groq') provider = 'groq';
  state.assistantProvider = provider;
  return res.json({ provider: state.assistantProvider });
});

router.post('/assistant/tts', requireUserSession, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ detail: 'Text required' });
  if (text.length > 500) {
    return res.status(400).json({ detail: 'Text too long (max 500 characters)' });
  }

  try {
    const audioBytes = await synthesizeTts(text);
    res.setHeader('Content-Type', 'audio/wav');
    return res.send(audioBytes);
  } catch {
    return res.status(500).json({ detail: 'TTS unavailable' });
  }
});

module.exports = router;
