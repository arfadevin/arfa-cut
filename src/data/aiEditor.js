import { getProvider, loadAISettings, saveAISettings } from './aiSettings'
import { isRecipeText, parseRecipeText } from './recipeParser'

const SYSTEM_PROMPT = `You are ArfaCut Recipe AI. You generate and edit ArfaCut motion-video recipes.
OUTPUT RULES:
- Return ONLY a valid recipe wrapped in [RECIPE] and [/RECIPE].
- No markdown, no explanation, no backticks, no JSON.
- Use mm:ss.ss timing. Keep layers inside total duration.
- If CURRENT RECIPE is provided, modify it minimally; keep existing good layers unless user asked to change/remove them.
- When user asks to use an attached asset, you MUST use the exact asset file name in the layer content.
- Never invent asset file names. Only use asset names from ASSETS list.

RECIPE FORMAT:
[RECIPE]
v1 fps=30 ratio=9:16 duration=12.00 theme=purple bg=#0A0A0F
00:00.00 --> 00:03.00 scene "Hook"
00:00.00 --> 00:03.00 text "HELLO" anim=fade-up color=#FFFFFF size=xl x=50 y=50 anchor=center
00:00.00 --> 00:03.00 image "logo.png" x=50 y=20 w=20 anim=pop
00:03.00 --> 00:08.00 video "clip.mp4" x=50 y=50 w=100 anim=fade-in
[/RECIPE]

ALLOWED TYPES: scene,camera,text,sticker,shape,card,image,item,video,audio,adjust.
COMMON ATTRS: anim=, color=, size=xs|sm|md|lg|xl|xxl, x=0-100 y=0-100, w=0-100, h=0-100, anchor=center, font=Anton|Montserrat, weight=black, opacity=, rotate=, scale=.
Safe animations: fade-in, fade-up, pop, slide-left, slide-right, zoom-in, float.`

function cleanRecipeText(text) {
  let raw = String(text || '').trim()
  raw = raw.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim()
  const match = raw.match(/\[RECIPE\][\s\S]*?\[\/RECIPE\]/i)
  return (match ? match[0] : raw).trim()
}

function extractRecipe(text) {
  const recipe = cleanRecipeText(text)
  if (!isRecipeText(recipe)) throw new Error('AI did not return a valid recipe.')
  parseRecipeText(recipe)
  return recipe
}

function validateAssetUsage(recipe, assets = []) {
  if (!assets.length) return
  const names = assets.map((a) => a.name).filter(Boolean)
  if (!names.length) return
  const missing = names.filter((name) => !recipe.includes(name))
  // Don't hard-fail if user didn't ask to use all assets; this is only a soft guard.
  if (missing.length === names.length && /image|video|logo|asset|photo|clip/i.test(recipe) === false) return
}

function buildUserMessage({ brief, instruction, currentRecipe, assets = [] }) {
  const parts = []
  parts.push('TASK: ' + (currentRecipe ? 'Edit existing recipe' : 'Generate new recipe'))
  if (brief) {
    parts.push('BRIEF:')
    parts.push(`Script: ${brief.script || ''}`)
    parts.push(`Ratio: ${brief.ratio || '16:9'} FPS: ${brief.fps || 30}`)
    parts.push(`Style: ${brief.styleName || brief.styleId || 'Neon Motion'}`)
    parts.push(`Complexity: ${brief.complexity || 'mid'}`)
    parts.push(`Theme color: ${brief.color || '#A855F7'}`)
    parts.push(`Facecam: ${brief.facecam ? 'yes' : 'no'}`)
  }
  if (assets.length) {
    parts.push('ASSETS (use these exact file names in image/video/audio layers when user asks):')
    assets.forEach((a) => parts.push(`- ${a.id}: ${a.name} (${a.type})`))
    parts.push('ASSET RULE: if user says "use this image/video/logo", put that exact file name as layer content, example: 00:00.00 --> 00:03.00 image "logo.png" x=50 y=20 w=18 anim=pop')
  } else {
    parts.push('ASSETS: none')
  }
  if (instruction) parts.push(`USER INSTRUCTION: ${instruction}`)
  if (currentRecipe) {
    parts.push('CURRENT RECIPE (modify this):')
    parts.push(currentRecipe)
  }
  parts.push('Return only [RECIPE]...[/RECIPE].')
  return parts.join('\n')
}

const MODEL_ERROR_PATTERN =
  /model[^.]*(does not exist|not exist|not found|no access|not have access|decommission|deprecated|unknown|invalid|not supported)|(does not exist|not found)[^.]*model/i

function modelError(message, status) {
  const err = new Error(message)
  err.status = status
  err.modelUnavailable = Number(status) === 404 || MODEL_ERROR_PATTERN.test(String(message || ''))
  return err
}

function providerHeaders(providerId, apiKey) {
  const headers = { authorization: `Bearer ${apiKey}` }
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://arfacut.pages.dev'
    headers['X-Title'] = 'Arfa Cut'
  }
  return headers
}

function isChatModel(providerId, id) {
  const value = String(id || '').toLowerCase()
  if (!value) return false
  return !/whisper|tts|text-to-speech|speech|orpheus|guard|moderation|embed|rerank|dall|stable-diffusion|flux|audio|transcrib|translate|playai|canopy/.test(value)
}

const MODEL_PRIORITY = {
  gemini: [/gemini-2\.5-flash/, /gemini-2\.5-pro/, /gemini-2\.0-flash/, /gemini-1\.5-flash/],
  groq: [/gpt-oss-120b/, /gpt-oss-20b/, /llama-3\.3-70b/, /llama-3\.1-8b/],
  openrouter: [/gpt-4o-mini/, /gpt-4\.1-mini/, /gemini-2\.0-flash|gemini-2\.5-flash/, /llama-3\.3-70b/],
  nvidia: [/llama-3\.3-70b/, /llama-3\.1-70b/, /nemotron/, /mistral/],
  mistral: [/mistral-small-latest/, /mistral-medium-latest/, /mistral-large-latest/, /open-mistral-nemo/],
}

function modelRank(providerId, value) {
  const priority = MODEL_PRIORITY[providerId] || []
  for (let i = 0; i < priority.length; i += 1) {
    if (priority[i].test(value)) return i
  }
  return 999
}

export function pickPreferredModel(providerId, models = []) {
  const values = models.map((m) => (typeof m === 'string' ? m : m?.value)).filter(Boolean)
  for (const re of MODEL_PRIORITY[providerId] || []) {
    const hit = values.find((value) => re.test(value))
    if (hit) return hit
  }
  return values[0] || ''
}

export async function listProviderModels({ provider, apiKey }) {
  const info = getProvider(provider)
  if (!info) throw new Error('Provider select karo.')
  if (!apiKey) throw new Error('API key missing hai.')

  if (provider === 'gemini') {
    const res = await fetch(`${info.baseUrl}/models?key=${encodeURIComponent(apiKey)}&pageSize=1000`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error?.message || 'Gemini models fetch failed.')
    const rows = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => {
        const id = String(m.name || '').replace(/^models\//, '')
        return { value: id, label: id, hint: m.displayName || '' }
      })
      .filter((m) => m.value && isChatModel(provider, m.value))
    return rows
      .sort((a, b) => modelRank(provider, a.value) - modelRank(provider, b.value) || a.value.localeCompare(b.value))
      .slice(0, 80)
  }

  const res = await fetch(`${info.baseUrl}/models`, { headers: providerHeaders(provider, apiKey) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error?.message || data.message || `${info.name} models fetch failed.`)
  const rows = (data.data || data.models || [])
    .map((m) => {
      const id = m.id || String(m.name || '').replace(/^models\//, '')
      return { value: id, label: id, hint: m.owned_by || '' }
    })
    .filter((m) => m.value && isChatModel(provider, m.value))
  return rows
    .sort((a, b) => modelRank(provider, a.value) - modelRank(provider, b.value) || a.value.localeCompare(b.value))
    .slice(0, 80)
}

async function callWithModelFallback({ providerId, apiKey, model, messages, signal }) {
  try {
    const text = await callProvider({ providerId, apiKey, model, messages, signal })
    return { text, model }
  } catch (err) {
    if (err?.name === 'AbortError' || !err?.modelUnavailable) throw err
    const models = await listProviderModels({ provider: providerId, apiKey })
    const next = pickPreferredModel(providerId, models)
    if (!next || next === model) throw err
    const text = await callProvider({ providerId, apiKey, model: next, messages, signal })
    return { text, model: next }
  }
}

async function callProvider({ providerId, apiKey, model, messages, signal }) {
  const provider = getProvider(providerId)
  if (!provider) throw new Error('Provider select karo.')
  if (!apiKey) throw new Error('API key missing hai.')

  if (providerId === 'gemini') {
    const url = `${provider.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }))
    const system = messages.find((m) => m.role === 'system')?.content || ''
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw modelError(data.error?.message || 'Gemini request failed.', res.status)
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
    if (!text) throw new Error('Gemini ne empty response diya.')
    return text
  }

  // OpenAI-compatible providers: Groq, OpenRouter, NVIDIA NIM, Mistral
  const url = `${provider.baseUrl}/chat/completions`
  const headers = {
    'content-type': 'application/json',
    ...providerHeaders(providerId, apiKey),
  }
  const reasoning = providerId === 'groq' && /gpt-oss/i.test(model)
  const body = {
    model,
    messages,
    ...(reasoning ? { max_completion_tokens: 4096 } : { temperature: 0.7, max_tokens: 4096 }),
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw modelError(data.error?.message || data.message || `${provider.name} request failed.`, res.status)
  const text = data.choices?.[0]?.message?.content || ''
  if (!text) throw new Error(`${provider.name} ne empty response diya.`)
  return text
}

export async function generateRecipeEdit({ brief, instruction, currentRecipe, assets, history = [], settings, signal }) {
  const config = settings || loadAISettings()
  const provider = getProvider(config.provider)
  if (!provider) throw new Error('Profile me AI provider select karo.')
  const model = (config.model || provider.defaultModel).trim()
  const apiKey = (config.apiKey || '').trim()
  if (!apiKey) throw new Error('Profile me API key daalo.')

  const compactHistory = history
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: m.role === 'assistant' && m.recipe ? '[Applied recipe edit]' : String(m.content || '').slice(0, 800),
    }))

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...compactHistory,
    { role: 'user', content: buildUserMessage({ brief, instruction, currentRecipe, assets }) },
  ]

  let lastError = null
  let activeModel = model
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const repair = attempt === 0
        ? messages
        : [...messages, { role: 'user', content: attempt === 1
          ? 'Your previous output was invalid. Return ONLY a valid [RECIPE]...[/RECIPE] block. No markdown.'
          : `Return ONLY valid [RECIPE]...[/RECIPE]. If assets were provided, use exact asset file names. Assets: ${assets.map((a)=>a.name).join(', ') || 'none'}` }]
      const out = await callWithModelFallback({ providerId: config.provider, apiKey, model: activeModel, signal, messages: repair })
      activeModel = out.model
      const recipe = extractRecipe(out.text)
      validateAssetUsage(recipe, assets)
      // Soft enforcement: when user explicitly referenced an asset name but recipe omitted it, retry once.
      const mentioned = assets.filter((a) => a?.name && new RegExp(a.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'i').test(instruction || ''))
      if (attempt < 2 && mentioned.length && !mentioned.some((a) => recipe.includes(a.name))) {
        throw new Error('AI recipe me mentioned asset use nahi hua.')
      }
      if (activeModel !== model) {
        try {
          saveAISettings({ ...config, model: activeModel })
        } catch {
          // Ignore storage errors.
        }
      }
      return { recipe, raw: out.text, model: activeModel }
    } catch (err) {
      lastError = err
      if (err?.name === 'AbortError') throw err
      if (attempt < 2) continue
    }
  }
  throw lastError || new Error('AI recipe generate nahi kar paya.')
}

export async function testAIConnection(settings) {
  const provider = getProvider(settings.provider)
  if (!provider) throw new Error('Provider select karo.')
  const model = (settings.model || provider.defaultModel).trim()
  const out = await callWithModelFallback({
    providerId: settings.provider,
    apiKey: (settings.apiKey || '').trim(),
    model,
    messages: [
      { role: 'system', content: 'Reply with exactly: OK' },
      { role: 'user', content: 'Say OK' },
    ],
  })
  if (out.model !== model) {
    try {
      saveAISettings({ ...settings, model: out.model })
    } catch {
      // Ignore storage errors.
    }
  }
  return out.model
}
