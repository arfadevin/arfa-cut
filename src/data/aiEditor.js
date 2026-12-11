import { getProvider, loadAISettings } from './aiSettings'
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
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const repair = attempt === 0
        ? messages
        : [...messages, { role: 'user', content: attempt === 1
          ? 'Your previous output was invalid. Return ONLY a valid [RECIPE]...[/RECIPE] block. No markdown.'
          : `Return ONLY valid [RECIPE]...[/RECIPE]. If assets were provided, use exact asset file names. Assets: ${assets.map((a)=>a.name).join(', ') || 'none'}` }]
      const text = await callProvider({ providerId: config.provider, apiKey, model, signal, messages: repair })
      const recipe = extractRecipe(text)
      validateAssetUsage(recipe, assets)
      // Soft enforcement: when user explicitly referenced an asset name but recipe omitted it, retry once.
      const mentioned = assets.filter((a) => a?.name && new RegExp(a.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'i').test(instruction || ''))
      if (attempt < 2 && mentioned.length && !mentioned.some((a) => recipe.includes(a.name))) {
        throw new Error('AI recipe me mentioned asset use nahi hua.')
      }
      return { recipe, raw: text }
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
