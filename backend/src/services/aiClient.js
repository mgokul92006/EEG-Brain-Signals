const config = require('../config');

async function callAiJson(path, options = {}) {
  const url = `${config.AI_SERVICE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    signal: options.signal || AbortSignal.timeout(options.timeoutMs || 15000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI service ${path} failed (${res.status}): ${errText}`);
  }
  return res.json();
}

async function analyzeEeg(samples, currentLabel) {
  return callAiJson('/ai/analyze', {
    method: 'POST',
    body: JSON.stringify({ samples, current_label: currentLabel }),
    timeoutMs: 10000,
  });
}

async function getAiStatus() {
  return callAiJson('/ai/status', { timeoutMs: 5000 });
}

async function trainAiModel() {
  return callAiJson('/ai/train', {
    method: 'POST',
    timeoutMs: 120000,
  });
}

async function getModelInfo() {
  return callAiJson('/ai/model-info', { timeoutMs: 5000 });
}

async function getAiHealth() {
  try {
    return await callAiJson('/ai/health', { timeoutMs: 2000 });
  } catch {
    return { status: 'unreachable', model_loaded: false };
  }
}

async function synthesizeTts(text) {
  const url = `${config.AI_SERVICE_URL}/ai/tts`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`TTS failed with status ${res.status}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

module.exports = {
  analyzeEeg,
  getAiStatus,
  trainAiModel,
  getModelInfo,
  getAiHealth,
  synthesizeTts,
};
