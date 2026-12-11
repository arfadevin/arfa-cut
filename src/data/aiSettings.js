const STORAGE_KEY = 'arfa-ai-settings'

export const AI_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini (AI Studio)', defaultModel: 'gemini-2.0-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', keyPlaceholder: 'AIza...' },
  { id: 'groq', name: 'Groq', defaultModel: 'llama-3.3-70b-versatile', baseUrl: 'https://api.groq.com/openai/v1', keyPlaceholder: 'gsk_...' },
  { id: 'openrouter', name: 'OpenRouter', defaultModel: 'openai/gpt-4o-mini', baseUrl: 'https://openrouter.ai/api/v1', keyPlaceholder: 'sk-or-...' },
  { id: 'nvidia', name: 'NVIDIA NIM', defaultModel: 'meta/llama-3.1-70b-instruct', baseUrl: 'https://integrate.api.nvidia.com/v1', keyPlaceholder: 'nvapi-...' },
  { id: 'mistral', name: 'Mistral', defaultModel: 'mistral-small-latest', baseUrl: 'https://api.mistral.ai/v1', keyPlaceholder: '...' },
]

export function loadAISettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { provider: '', apiKey: '', model: '' }
    const parsed = JSON.parse(raw)
    return {
      provider: typeof parsed.provider === 'string' ? parsed.provider : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
    }
  } catch {
    return { provider: '', apiKey: '', model: '' }
  }
}

export function saveAISettings(settings) {
  const clean = {
    provider: settings.provider || '',
    apiKey: (settings.apiKey || '').trim(),
    model: (settings.model || '').trim(),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean))
  return clean
}

export function clearAISettings() {
  localStorage.removeItem(STORAGE_KEY)
}

export function isAIConfigured(settings = loadAISettings()) {
  return Boolean(settings.provider && settings.apiKey)
}

export function getProvider(id) {
  return AI_PROVIDERS.find((p) => p.id === id) || null
}
