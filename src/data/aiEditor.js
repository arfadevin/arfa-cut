import { getProvider, loadAISettings } from './aiSettings'
import { isRecipeText, parseRecipeText } from './recipeParser'

const SYSTEM_PROMPT = `You are ArfaCut Recipe AI. You generate and edit ArfaCut motion-video recipes.
OUTPUT RULES:
- Return ONLY a valid recipe wrapped in [RECIPE] and [/RECIPE].
- If assets are needed, include [ASSETS]...[/ASSETS] before recipe.
- No markdown, no explanation, no backticks.
- Use mm:ss.ss timing. Keep scenes within total duration.
- Prefer editing the current recipe when provided; only change what user asked.

RECIPE FORMAT:
[RECIPE]
v1 fps=30 ratio=16:9 duration=12.00 theme=purple bg=#0A0A0F
00:00.00 --> 00:03.00 scene "Hook"
00:00.00 --> 00:03.00 text "HELLO" anim=fade-up color=#FFFFFF size=xl x=50 y=50 anchor=center
[/RECIPE]

ALLOWED TYPES: scene,camera,text,sticker,shape,card,image,item,video,audio,adjust.
COMMON ATTRS: anim=, color=, size=xs|sm|md|lg|xl|xxl, x=0-100 y=0-100 anchor=center, font=Anton|Montserrat, weight=black, tracking=, opacity=, rotate=, scale=.
Use simple, safe animations like fade-in, fade-up, pop, slide-left, slide-right, zoom-in.`

function extractRecipe(text) {
  const raw = String(text || '').trim()
  const match = raw.match(/\[RECIPE\][\s\S]*?\[\/RECIPE\]/i)
  const recipe = match ? match[0] : raw
  if (!isRecipeText(recipe)) throw new Error('AI did not return a valid recipe.')
  parseRecipeText(recipe)
  return recipe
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
    parts.push('ASSETS (use these exact file names in image/video layers when user asks):')
    assets.forEach((a) => parts.push(`- ${a.id}: ${a.name} (${a.type})`))
  }
  if (instruction) parts.push(`USER INSTRUCTION: ${instruction}`)
  if (currentRecipe) {
    parts.push('CURRENT RECIPE (modify this):')
    parts.push(currentRecipe)
  }
  parts.push('Return only [RECIPE]...[/RECIPE].')
  return parts.join('\n')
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
    if (!res.ok) throw new Error(data.error?.message || 'Gemini request failed.')
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
    if (!text) throw new Error('Gemini ne empty response diya.')
    return text
  }

  // OpenAI-compatible providers: Groq, OpenRouter, NVIDIA NIM, Mistral
  const url = `${provider.baseUrl}/chat/completions`
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${apiKey}`,
  }
  if (providerId === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin
    headers['X-Title'] = 'Arfa Cut'
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.7,
      max_tokens: 4096,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error?.message || data.message || `${provider.name} request failed.`)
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
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const text = await callProvider({ providerId: config.provider, apiKey, model, signal, messages: attempt === 0 ? messages : [...messages, { role: 'user', content: 'Your previous output was invalid. Return ONLY a valid [RECIPE]...[/RECIPE] block.' }] })
      const recipe = extractRecipe(text)
      return { recipe, raw: text }
    } catch (err) {
      lastError = err
      if (attempt === 0 && /valid recipe|parse|JSON|empty/i.test(err.message || '')) continue
      if (attempt === 0) continue
    }
  }
  throw lastError || new Error('AI recipe generate nahi kar paya.')
}

export async function testAIConnection(settings) {
  const provider = getProvider(settings.provider)
  if (!provider) throw new Error('Provider select karo.')
  const model = (settings.model || provider.defaultModel).trim()
  const text = await callProvider({
    providerId: settings.provider,
    apiKey: (settings.apiKey || '').trim(),
    model,
    messages: [
      { role: 'system', content: 'Reply with exactly: OK' },
      { role: 'user', content: 'Say OK' },
    ],
  })
  return text.slice(0, 40)
}
