import { getProvider, loadAISettings, saveAISettings } from './aiSettings'
import { isRecipeText, parseRecipeText } from './recipeParser'
import { boostRecipeGraphics } from './recipeGraphics'
import { hasTimestampScript } from './timestampScript'

const SYSTEM_PROMPT = `You are ArfaCut Recipe AI. You design and edit ArfaCut motion-graphics recipes.
OUTPUT RULES:
- Return ONLY [RECIPE] ... [/RECIPE]. No markdown, no backticks, no JSON, no explanation.
- If CURRENT RECIPE is given, edit it minimally and keep its good layers.
- When the user names a time range (for example "3s wala text" or "00:04-00:06"), change only the layers overlapping that range and keep their timings.
- Use mm:ss.ss timing and keep layers inside the total duration.
- When the user mentions an attached asset, use the exact file name from ASSETS. Never invent file names.

TIMED SCRIPT INPUT:
- The user may paste a script that already has timestamps, like "00:00-00:03 | Hook | Make it fast".
- Treat every block's start and end as locked. Never shift, merge, reorder or retime the blocks.
- For each block build: one headline text, optional supporting text, and at least 2 motion-graphic layers, all inside that exact time range.
- Keep the writer's words; you may shorten a line to fit the frame, but do not invent a new story.
- If a block has no end, end it where the next block starts.

COORDINATES AND UNITS (strict):
- pos=x,y places a layer CENTRE on the frame. Values are 0..1; 0,0 is top-left. Never use x= or y= or anchor=.
- w and h: 4 or below = fraction of the frame; above 4 = pixels on a 1080p frame.
- Text gets w = wrap width in pixels (for example w=900), or a fraction like w=0.8.
- line type: h=8 is a thin underline. h=50+ is a bar/panel.
- Layer types: text, sticker, shape, card, image, item, camera, adjust. Never write video or audio.
- Scene line is always first: 00:00.00 --> 00:00.00 scene theme=purple vignette=0.6
- Camera: 00:03.00 --> 00:05.00 camera x=0.5 y=0.5 zoom=1.04

MOTION GRAPHICS ARE MANDATORY:
- Never return text-only recipes. Every scene needs at least 2 drawn objects: shape, sticker, card, item or image.
- Recurring parts: glowing disc (shape circle), emoji sticker on the disc, glass card behind a group, accent underline (shape line), outline ring (shape circle + stroke), accent badge (shape pill), floating small shape.
- Layer construction example (copy this style):
  00:00.10 --> 00:04.00 shape circle pos=0.5,0.22 w=0.15 use=disc.hero in=popIn out=fadeOut
  00:00.10 --> 00:04.00 sticker "🚀" pos=0.5,0.22 w=0.075 in=floatLoop out=fadeOut
  00:00.20 --> 00:04.00 text "YOUR HEADLINE" pos=0.5,0.47 w=0.86 use=title.neon in=fadeUp out=fadeOut
  00:00.45 --> 00:04.00 shape line pos=0.5,0.53 w=0.42 h=8 use=line.accent in=scaleIn out=fadeOut
  00:01.00 --> 00:04.00 shape circle pos=0.5,0.22 w=0.24 stroke=10 strokeColor=$acc in=elasticPop out=fadeOut
  00:04.10 --> 00:08.00 card pos=0.5,0.66 w=0.82 h=0.2 use=card.glass in=fadeUp out=fadeOut
  00:04.30 --> 00:08.00 text "Supporting line" pos=0.5,0.66 w=0.7 use=sub.muted in=fadeUp out=fadeOut

SHAPES: rect pill circle ring triangle diamond pentagon hexagon octagon star burst arrow chevron plus check heart bubble line.
SHAPE OPTIONS: color=$acc glow=0.6 stroke=5 strokeColor=$acc radius=0.2 rot=45 z=3.
STICKERS: any emoji, no asset needed: sticker "⚡" pos=0.2,0.4 w=0.09 in=popIn
CARDS: card pos=0.5,0.6 w=0.8 h=0.22 use=card.glass (or card.hero, card.warn)
ITEMS (one line draws a whole animated graphic; these names only):
  progress.ring "84%|TARGET"
  saas.statNumber "$128K|MONTHLY REVENUE|+24%"
  grow.chart "GROWTH|+140%"
  badge.pill "PRO TIP|NEW"
  social.card "@arfacut|Motion Graphics"
  callout.box "KEY INSIGHT|Short text"
  edu.flowchart "SCRIPT|MOTION|EXPORT"
  health.pulse "ACTIVE"
  timeline.dots "v1|v2|Final"
  Example: 00:02.00 --> 00:06.00 item saas.statNumber "$128K|MONTHLY REVENUE|+24%" pos=0.5,0.5 w=0.38 in=scaleIn out=fadeOut

TEXT PRESETS: use=title.hero (120px), title.neon (84px), title.accent, sub.muted (40px), label.ink (30px), label.dark. Or set size=64 font=display weight=800.
IN ANIMATIONS: fadeUp slideL slideR slideU slideD riseIn dropIn flyIn popIn scaleIn zoomIn blurIn slam spinIn swingIn typeOn charIn wordIn.
OUT ANIMATIONS: fadeOut slideOut slideLOut slideUOut dropOut flyOut popOut scaleDown zoomOut blurOut spinOut none.
FLOAT/LOOP: in=floatLoop, in=glowPulse, in=beatPunch.
PRESET MOTIONS: move=pop, move=slam, move=drop, move=rise, move=slide.l, move=slide.r, move=bump@6.20.
COLORS: theme tokens $acc $ink $muted $dim $dark $track $surf $second $warn $cardline, plus gradients grad=$card or grad=$hero. Use 1-3 accent objects per scene.
LAYOUT: keep everything inside x 0.08-0.92 and y 0.08-0.84; no text on text; max 2-3 main objects per scene.
THEMES: purple, pink, cyan, emerald, amber or a hex colour.

Return only the [RECIPE] block.`

const SIZE_MAP = { xs: 18, sm: 26, md: 36, lg: 48, xl: 64, xxl: 84 }

function normalizeRecipeSyntax(text) {
  return String(text || '')
    .replace(/\banim=fade-?in\b/gi, 'in=fadeUp')
    .replace(/\banim=fade-?up\b/gi, 'in=fadeUp')
    .replace(/\banim=pop\b/gi, 'in=popIn')
    .replace(/\banim=fade-?out\b/gi, 'out=fadeOut')
    .replace(/\banim=slide-?left\b/gi, 'in=slideL')
    .replace(/\banim=slide-?right\b/gi, 'in=slideR')
    .replace(/\banim=slide-?up\b/gi, 'in=slideU')
    .replace(/\banim=slide-?down\b/gi, 'in=slideD')
    .replace(/\banim=zoom-?in\b/gi, 'in=zoomIn')
    .replace(/\banim=float\b/gi, 'in=fadeUp emph=float')
    .replace(/\banchor=\S+/g, '')
    .replace(/\bfont=Anton\b/gi, 'font=display')
    .replace(/\bfont=Montserrat\b/gi, 'font=sans')
    .replace(/\bsize=(xs|sm|md|lg|xl|xxl)\b/gi, (_, size) => `size=${SIZE_MAP[size.toLowerCase()]}`)
    .replace(/\bx=(\d{1,3})\s+y=(\d{1,3})\b/g, (_, x, y) => `pos=${(Number(x) / 100).toFixed(2)},${(Number(y) / 100).toFixed(2)}`)
    .replace(/[ \t]{2,}/g, ' ')
}

function cleanRecipeText(text) {
  let raw = String(text || '').trim()
  raw = raw.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim()
  const match = raw.match(/\[RECIPE\][\s\S]*?\[\/RECIPE\]/i)
  return normalizeRecipeSyntax((match ? match[0] : raw).trim())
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
  if (instruction) {
    if (hasTimestampScript(instruction)) {
      parts.push('TIMED SCRIPT (timings are locked; convert every block into layers inside its own range):')
      parts.push(instruction)
      parts.push('Keep the exact block timings above. Do not re-time the script.')
    } else {
      parts.push(`USER INSTRUCTION: ${instruction}`)
    }
  }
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
      const boosted = boostRecipeGraphics(recipe, { assets })
      if (activeModel !== model) {
        try {
          saveAISettings({ ...config, model: activeModel })
        } catch {
          // Ignore storage errors.
        }
      }
      return { recipe: boosted.code, raw: out.text, model: activeModel, graphics: boosted.added }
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
