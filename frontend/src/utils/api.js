export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body && typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  return res;
}

export async function apiJson(path, options = {}) {
  const res = await apiFetch(path, options);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export const EMOTIONS = {
  Relaxed: { emoji: '😌', label: 'Relaxed', desc: 'Calm brain state with alpha dominance.' },
  Focused: { emoji: '🎯', label: 'Focused', desc: 'Beta activity indicates attention.' },
  Positive: { emoji: '😊', label: 'Positive', desc: 'Elevated engagement.' },
  Negative: { emoji: '😟', label: 'Negative', desc: 'Increased stress pattern.' },
  Calm: { emoji: '😺', label: 'Calm', desc: 'Steady, peaceful resting rhythm.' },
  Stressed: { emoji: '😰', label: 'Stressed', desc: 'Elevated high-frequency stress pattern.' },
  unknown: { emoji: '🧠', label: 'No reading', desc: 'Signal or model needs more data.' },
};

export const BANDS = [
  { key: 'delta', label: 'Delta', color: 'var(--delta)', desc: '0.5-4 Hz · Deep rest and sleep' },
  { key: 'theta', label: 'Theta', color: 'var(--theta)', desc: '4-8 Hz · Light relaxation and meditation' },
  { key: 'alpha', label: 'Alpha', color: 'var(--alpha)', desc: '8-12 Hz · Relaxed awareness and creativity' },
  { key: 'beta', label: 'Beta', color: 'var(--beta)', desc: '12-30 Hz · Active thinking and focus' },
  { key: 'gamma', label: 'Gamma', color: 'var(--gamma)', desc: '30-100 Hz · High-level cognitive processing' },
];
