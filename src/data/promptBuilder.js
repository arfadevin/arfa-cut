import neonLow from './prompts/neon_low.txt?raw'
import neonMid from './prompts/neon_mid.txt?raw'
import neonHigh from './prompts/neon_high.txt?raw'
import neonMax from './prompts/neon_max.txt?raw'
import neonUltra from './prompts/neon_ultra.txt?raw'
import facelessLow from './prompts/faceless_low.txt?raw'
import facelessMid from './prompts/faceless_mid.txt?raw'
import facelessHigh from './prompts/faceless_high.txt?raw'
import facelessMax from './prompts/faceless_max.txt?raw'
import facelessUltra from './prompts/faceless_ultra.txt?raw'
import cinematicLow from './prompts/cinematic_low.txt?raw'
import cinematicMid from './prompts/cinematic_mid.txt?raw'
import cinematicHigh from './prompts/cinematic_high.txt?raw'
import cinematicMax from './prompts/cinematic_max.txt?raw'
import cinematicUltra from './prompts/cinematic_ultra.txt?raw'
import shapeLow from './prompts/shape_low.txt?raw'
import shapeMid from './prompts/shape_mid.txt?raw'
import shapeHigh from './prompts/shape_high.txt?raw'
import shapeMax from './prompts/shape_max.txt?raw'
import shapeUltra from './prompts/shape_ultra.txt?raw'
import facecamSection from './prompts/facecam_section.txt?raw'

const levelSet = (low, mid, high, max, ultra) => ({ low, mid, high, max, ultra })

export const PROMPT_STYLES = [
  {
    id: 'neon_motion',
    name: 'Neon Motion',
    icon: 'creation',
    description:
      'A dark, glassy stage where every idea becomes an object, built on the word that names it. Asks for a theme colour first.',
    theme: 'pink',
    bodies: levelSet(neonLow, neonMid, neonHigh, neonMax, neonUltra),
  },
  {
    id: 'faceless_infographic',
    name: 'Faceless Infographic',
    icon: 'chart-box-outline',
    description:
      '2.5D faceless explainer: glossy white cards, neon words, speech bubbles and handwritten notes on a dark glowing stage.',
    theme: 'cyan',
    bodies: levelSet(facelessLow, facelessMid, facelessHigh, facelessMax, facelessUltra),
  },
  {
    id: 'cinematic_story',
    name: 'Cinematic Story',
    icon: 'movie-open-outline',
    description:
      'Film-still documentary look: AI images, slow parallax camera, film grade, serif titles and counting numbers',
    theme: 'amber',
    bodies: levelSet(cinematicLow, cinematicMid, cinematicHigh, cinematicMax, cinematicUltra),
  },
  {
    id: 'shape_story',
    name: 'Shape Story',
    icon: 'shape-outline',
    description: 'Low-poly shape-drawn explainers, no images',
    theme: 'purple',
    bodies: levelSet(shapeLow, shapeMid, shapeHigh, shapeMax, shapeUltra),
  },
]

export const PROMPT_COMPLEXITIES = [
  { id: 'low', label: 'Low', color: '#2FBF71' },
  { id: 'mid', label: 'Mid', color: '#3B8BFF' },
  { id: 'high', label: 'High', color: '#8A5CFF' },
  { id: 'max', label: 'Max', color: '#FF8A1F' },
  { id: 'ultra', label: 'Ultra', color: '#FF2E6A' },
]

const TIMESTAMP_ANY =
  /(?:\[\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\]|\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*-->)/

const ARROW_STAMP =
  /(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,](\d{1,3}))?\s*-->\s*(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,](\d{1,3}))?/

function clockSeconds(first, second, third, millis) {
  const hours = third !== undefined ? Number(first) : 0
  const minutes = third !== undefined ? Number(second) : Number(first)
  const seconds = third !== undefined ? Number(third) : Number(second)
  const base = hours * 3600 + minutes * 60 + seconds
  if (!millis) return base
  return base + Number(String(millis).padEnd(3, '0').slice(0, 3)) / 1000
}

export function detectTimestamps(text) {
  return TIMESTAMP_ANY.test(String(text || ''))
}

function cleanLine(line) {
  return line
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .replace(/^\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*-->\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function fmt(seconds) {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  return `${String(m).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}`
}

/** Split a transcript into timed lines. Falls back to 2.4 words per second. */
export function transcriptSegments(transcript) {
  const raw = String(transcript || '').split(/\r?\n/)
  const entries = []

  for (let index = 0; index < raw.length; index += 1) {
    const line = raw[index]

    const arrow = line.match(ARROW_STAMP)
    if (arrow) {
      const start = clockSeconds(arrow[1], arrow[2], arrow[3], arrow[4])
      const end = clockSeconds(arrow[5], arrow[6], arrow[7], arrow[8])
      let text = cleanLine(line.slice(arrow.index + arrow[0].length))
      if (!text) {
        // SRT style: the caption text sits on the line(s) after the timing line.
        const parts = []
        let next = index + 1
        while (next < raw.length) {
          const candidate = raw[next]
          if (!candidate.trim() || ARROW_STAMP.test(candidate)) break
          if (/^\s*\d+\s*$/.test(candidate) && raw[next + 1] && ARROW_STAMP.test(raw[next + 1])) break
          parts.push(candidate.trim())
          next += 1
        }
        text = parts.join(' ').replace(/\s+/g, ' ').trim()
        index = next - 1
      }
      if (text) entries.push({ at: start, end, text })
      continue
    }

    // SRT cue number on its own line.
    if (/^\s*\d+\s*$/.test(line) && raw[index + 1] && ARROW_STAMP.test(raw[index + 1])) {
      continue
    }

    const stamps = [
      ...line.matchAll(/\[(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,](\d{1,3}))?\]/g),
    ]
    if (stamps.length) {
      const lastStamp = stamps[stamps.length - 1]
      const trailing = line.slice(lastStamp.index + lastStamp[0].length).trim()

      if (stamps.length === 1 && !trailing) {
        // Timestamp on its own line, caption on the next line.
        const parts = []
        let next = index + 1
        while (next < raw.length) {
          const candidate = raw[next]
          if (!candidate.trim() || ARROW_STAMP.test(candidate) || /^\s*\[\d{1,2}:\d{2}/.test(candidate)) break
          parts.push(candidate.trim())
          next += 1
        }
        const text = parts.join(' ').replace(/\s+/g, ' ').trim()
        if (text) {
          entries.push({
            at: clockSeconds(lastStamp[1], lastStamp[2], lastStamp[3], lastStamp[4]),
            text,
          })
          index = next - 1
        }
        continue
      }

      stamps.forEach((stamp, stampIndex) => {
        const from = stamp.index + stamp[0].length
        const to = stampIndex + 1 < stamps.length ? stamps[stampIndex + 1].index : line.length
        const text = line.slice(from, to).replace(/\s+/g, ' ').trim()
        if (text) {
          entries.push({ at: clockSeconds(stamp[1], stamp[2], stamp[3], stamp[4]), text })
        }
      })
      continue
    }

    const text = cleanLine(line)
    if (text) entries.push({ at: null, end: null, text })
  }

  if (!entries.length) return []

  const wordCount = (text) => text.split(/\s+/).filter(Boolean).length
  const timed = entries.some((entry) => entry.at !== null)
  let totalWords = 0
  entries.forEach((entry) => {
    totalWords += wordCount(entry.text)
  })
  const estimated = Math.max(4, totalWords / 2.4)

  let cursor = 0
  const segments = []
  entries.forEach((entry, index) => {
    const span = Math.max(1.6, wordCount(entry.text) / 2.4)
    const start = timed && entry.at !== null ? entry.at : cursor
    let end = entry.end && entry.end > start ? entry.end : null
    if (!end) {
      const nextTimed = entries
        .slice(index + 1)
        .find((candidate) => candidate.at !== null)
      if (timed && nextTimed) end = nextTimed.at
      else end = start + span
    }
    if (end <= start) end = start + span
    segments.push({ start, end, text: entry.text })
    cursor = end
  })

  if (!timed) {
    let t = 0
    segments.forEach((segment) => {
      const length = Math.max(1.8, wordCount(segment.text) / 2.4)
      segment.start = t
      segment.end = t + length
      t = segment.end
    })
  } else {
    const last = segments[segments.length - 1]
    if (last) last.end = Math.max(last.end, last.start + 1.6, estimated)
  }
  return segments
}

export function buildMasterPrompt({
  transcript,
  ratio,
  fps,
  facecam,
  styleId,
  complexityId,
  color = { id: 'purple', label: 'Purple', hex: '#A855F7' },
}) {
  const style = PROMPT_STYLES.find((item) => item.id === styleId) || PROMPT_STYLES[0]
  const complexity =
    PROMPT_COMPLEXITIES.find((item) => item.id === complexityId) || PROMPT_COMPLEXITIES[1]
  const full = style.bodies[complexity.id] || style.bodies.mid
  const cut = full.lastIndexOf('\n## VIDEO SETTINGS')
  const body = (cut > 0 ? full.slice(0, cut) : full).trimEnd()

  const face = facecam ? facecamSection.trim() : ''
  const step = fps >= 60 ? 0.017 : fps >= 30 ? 0.033 : 0.042
  const timestamps = detectTimestamps(transcript)
  const timing = timestamps
    ? 'Timestamps are provided in the transcript. Land each visual on the word that carries its meaning and use the transcript times exactly; never invent or shift them.'
    : 'No timestamps were provided. Infer a natural, punchy pace and set timings so the total duration roughly matches the spoken length.'

  const settings = `## VIDEO SETTINGS
- Aspect ratio: ${ratio}
- Resolution: 1080p
- Frame rate: ${fps} fps (the finest useful timing step is ${step.toFixed(3)}s)
- Theme color: ${color.label} (${color.hex}) — use ${color.hex} as the primary accent/3D gradient color across the ENTIRE video (all capital headlines, subheadings, charts, arrows, and cards). Do NOT switch to fixed yellow or purple unless the user selected that color.
- Typography: Use ONLY two fonts across the entire video — "Anton" (uppercase, bold capital 3D gradient in ${color.hex}) for display headlines/hooks, and "Montserrat" (900 italic in ${color.hex}) for subheadings/callouts. Keep text ULTRA-SHORT (2–4 words max per headline) so motion graphics lead the frame.
- Visual-First Motion Graphics Rule (CRITICAL):
  • Do NOT overload scenes with long text blocks. Prioritize visual motion graphics, charts, and animated widgets (\`item\`) matched to the script meaning!
  • Available \`item\` widgets (use these heavily based on script context):
    - \`grow.chart "LABEL|+140%"\` (growth, revenue, analytics, scale)
    - \`saas.statNumber "$128K|SUBTITLE|+24%"\` (any number, %, money, multiplier, stat)
    - \`progress.ring "84%|TARGET"\` (completion, accuracy, score, percentage)
    - \`edu.flowchart "STEP 1|STEP 2|STEP 3"\` (process, workflow, steps, how-to)
    - \`timeline.dots "MILESTONE"\` (progress, roadmap, journey, time)
    - \`health.pulse "ACTIVE PULSE"\` (energy, speed, live, health, momentum)
    - \`callout.box "KEY INSIGHT|Short 4-6 word takeaway"\` (tips, secrets, warnings)
    - \`social.card "@handle|Short creator note"\` (social, comments, community)
    - \`badge.pill "PRO TIP|NEW"\` (compact floating callout badges)
- Pro Animated Icons ONLY (NO EMOJIS):
  • NEVER output raw Unicode emojis (no 🚀, 💰, 📈, 🔔, ✨, etc.) in \`sticker\` lines.
  • ALWAYS use the app's built-in Pro Motion Icon keys: \`rocket\`, \`money\`, \`dollar\`, \`growth\`, \`chart\`, \`chart-line\`, \`flame\`, \`zap\`, \`idea\`, \`ai\`, \`code\`, \`app\`, \`video\`, \`film\`, \`play\`, \`mic\`, \`music\`, \`photo\`, \`target\`, \`trophy\`, \`star\`, \`heart\`, \`like\`, \`bell\`, \`megaphone\`, \`check\`, \`verified\`, \`warning\`, \`clock\`, \`calendar\`, \`chat\`, \`users\`, \`lock\`, \`key\`, \`workflow\`, \`layers\`, \`sparkles\`.
- After Effects Motion Engine (ALWAYS assign matching \`in\` / \`move\` values):
  • Text: wordPop, kineticSlam, charRise, springPop, flip3d, whipL, whipR, fadeUp, popIn, bounceDrop, typewriter, blurReveal, glitchSnap, glowPulse
  • Widgets / Icons / Cards / Images: springPop, elasticPop, flip3d, tilt3d, whipL, whipR, kenBurns, springRise, wipeReveal, beatPunch, floatLoop
  • Optional stage/layer polish: \`sheen=1\` (glossy light sweep on 3D cards/icons), \`particles=1\` (ambient bokeh on scene), \`camFloat=1\` (subtle handheld camera drift)

## TIMING
${timing}

## TRANSCRIPT
${String(transcript || '').trim()}`

  const text = [body, face, settings].filter(Boolean).join('\n\n')
  return {
    text,
    style,
    complexity,
    sizes: {
      body: body.length,
      transcript: String(transcript || '').trim().length,
      settings: settings.length,
      total: text.length,
    },
  }
}

const STICKER_BY_WORD = [
  [/money|price|cost|₹|\$|dollar|income|salary|paisa|rupee|earn|profit|revenue/i, 'money'],
  [/rocket|launch|fast|boost|skyrocket|viral/i, 'rocket'],
  [/fire|hot|trend|crazy|insane|epic/i, 'flame'],
  [/energy|power|bolt|instant|speed|magic/i, 'zap'],
  [/app|application|software|tool|phone|mobile/i, 'app'],
  [/video|edit|cut|footage|reel|shorts|youtube/i, 'video'],
  [/test|try|experiment|lab/i, 'test'],
  [/time|second|minute|hour|slow|wait|day/i, 'time'],
  [/idea|think|brain|plan|smart|tip|secret/i, 'idea'],
  [/grow|growth|up|increase|chart|graph|scale|analytics|roi|views/i, 'growth'],
  [/code|program|develop|build|script|tech/i, 'code'],
  [/chat|talk|say|speak|voice|comment/i, 'chat'],
  [/ai|robot|machine|gpt|auto|bot/i, 'ai'],
  [/music|audio|sound|beat|song/i, 'music'],
  [/photo|camera|shot|frame|image/i, 'photo'],
  [/final|done|finish|export|win|success|correct/i, 'check'],
  [/warning|mistake|wrong|problem|stop|avoid|danger/i, 'warning'],
  [/subscribe|follow|notify|bell|alert/i, 'bell'],
  [/business|sales|sell|buy|shop|store/i, 'cart'],
  [/goal|aim|focus|target|hit/i, 'target'],
  [/award|best|top|rank|number one|trophy/i, 'trophy'],
  [/lock|safe|secure|private|secret/i, 'lock'],
  [/love|like|heart|health|pulse/i, 'heart'],
]

function stickerFor(text) {
  const hit = STICKER_BY_WORD.find(([regex]) => regex.test(text))
  return hit ? hit[1] : 'sparkles'
}

function widgetForSegment(text, index, headline) {
  const t = String(text || '')
  const metricMatch = t.match(/([$₹]?\s?\d+(?:[.,]\d+)?\s?(?:%|k|m|x|\+)?)/i)
  const metric = metricMatch ? metricMatch[1].replace(/\s+/g, '').toUpperCase() : null

  if (/grow|growth|increase|chart|graph|profit|sales|scale|analytics|roi|revenue|views|sub/i.test(t)) {
    return {
      kind: 'grow.chart',
      slots: `${headline.slice(0, 18)}|${metric || '+140%'}`,
    }
  }
  if (metric && /%/.test(metric)) {
    return {
      kind: 'progress.ring',
      slots: `${metric}|${headline.slice(0, 18)}`,
    }
  }
  if (metric) {
    return {
      kind: 'saas.statNumber',
      slots: `${metric}|${headline.slice(0, 20)}|+24%`,
    }
  }
  if (/step|process|flow|how|method|system|build|workflow|pipeline|first|then/i.test(t)) {
    return {
      kind: 'edu.flowchart',
      slots: 'INPUT|MOTION|EXPORT',
    }
  }
  if (/pulse|heart|health|energy|live|speed|beat|momentum/i.test(t)) {
    return {
      kind: 'health.pulse',
      slots: headline.slice(0, 18),
    }
  }
  if (/tip|secret|warning|mistake|important|insight|rule|remember|avoid/i.test(t)) {
    return {
      kind: 'callout.box',
      slots: `${headline.slice(0, 18)}|${t.slice(0, 42).replace(/"/g, "'")}`,
    }
  }
  if (/follow|subscribe|comment|dm|share|creator|channel|social/i.test(t)) {
    return {
      kind: 'social.card',
      slots: `@arfacut|${t.slice(0, 40).replace(/"/g, "'")}`,
    }
  }
  if (/time|day|week|month|year|journey|milestone|roadmap/i.test(t)) {
    return {
      kind: 'timeline.dots',
      slots: headline.slice(0, 18),
    }
  }

  const cycle = [
    { kind: 'grow.chart', slots: `${headline.slice(0, 18)}|+120%` },
    { kind: 'progress.ring', slots: `88%|${headline.slice(0, 18)}` },
    { kind: 'badge.pill', slots: `${headline.slice(0, 16)}|STEP ${index + 1}` },
    { kind: 'callout.box', slots: `${headline.slice(0, 18)}|${t.slice(0, 40).replace(/"/g, "'")}` },
  ]
  return cycle[index % cycle.length]
}

function headlineFor(text) {
  const words = text.replace(/[^\p{L}\p{N}\s'’&-]/gu, '').split(/\s+/).filter(Boolean)
  const stop = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'so', 'we', 'i', 'you', 'it', 'is', 'are', 'was',
    'to', 'of', 'in', 'on', 'for', 'with', 'that', 'this', 'then', 'now', 'just', 'very',
    'can', 'will', 'be', 'do', 'does', 'did', 'ka', 'ki', 'ke', 'hai', 'hain', 'ko', 'se',
    'me', 'mein', 'aur', 'par', 'bhi', 'yeh', 'ye', 'woh',
  ])
  const picked = words.filter((word) => !stop.has(word.toLowerCase())).slice(0, 3)
  const source = picked.length ? picked : words.slice(0, 3)
  return source
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 34)
}

/**
 * Deterministic recipe in the exact Arfa Cut [ASSETS]/[RECIPE] text format.
 * Used so the Clone can show the full prompt -> recipe -> editor loop offline.
 */
export function buildDemoRecipe({
  transcript,
  ratio = '16:9',
  fps = 30,
  facecam = false,
  styleId = 'neon_motion',
  color = null,
}) {
  const style = PROMPT_STYLES.find((item) => item.id === styleId) || PROMPT_STYLES[0]
  const theme = color?.id && color.id !== 'custom' ? color.id : style.theme
  const accAttr = color?.hex ? ` acc=${color.hex}` : ''
  const segments = transcriptSegments(transcript)
  if (!segments.length) return ''

  const portrait = ratio === '9:16'
  const lines = []

  lines.push('[ASSETS]')
  if (facecam) {
    lines.push('facecam.mp4 | video | opaque | Your facecam recording - the same one the transcript was made from')
  }
  lines.push('[/ASSETS]')
  lines.push('')
  lines.push('[RECIPE]')
  lines.push('v1')
  lines.push(`00:00.00 --> 00:00.00 scene theme=${theme}${accAttr} grid=rgba(0,0,0,0) vignette=0.6`)

  const end = segments[segments.length - 1].end

  if (facecam) {
    lines.push(
      `00:00.00 --> ${fmt(end)} video facecam.mp4 pos=0.5,0.5 w=1.04 h=1.04 fit=cover radius=0.08 z=5 chrome=1 in=none out=none volume=1`,
    )
  }

  segments.forEach((segment, index) => {
    const start = segment.start
    const finish = segment.end
    const headline = headlineFor(segment.text)
    const sticker = stickerFor(segment.text)
    const sceneEnd = finish
    lines.push(
      `${fmt(start)} --> ${fmt(Math.min(finish, start + 2.6))} camera x=0.5 y=${portrait ? '0.44' : '0.46'} zoom=1.04`,
    )
    lines.push(
      `${fmt(Math.min(finish, start + 2.65))} --> ${fmt(Math.min(finish, start + 2.8))} camera x=0.5 y=${portrait ? '0.44' : '0.46'} zoom=1`,
    )
    lines.push(`# S${index + 1} ${headline.toUpperCase()} ${fmt(start)}-${fmt(sceneEnd)}`)

    if (facecam) {
      const widget = widgetForSegment(segment.text, index, headline)
      // face stays as the base; graphics sit on the sides
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} sticker ${sticker} pos=${portrait ? '0.82,0.2' : '0.82,0.26'} w=${portrait ? 96 : 110} in=springPop out=none`,
      )
      lines.push(
        `${fmt(start + 0.2)} --> ${fmt(finish)} item ${widget.kind} "${widget.slots}" pos=${portrait ? '0.5,0.78' : '0.24,0.72'} w=${portrait ? 780 : 540} h=${portrait ? 260 : 280} in=flip3d out=none`,
      )
      lines.push(
        `${fmt(start + 0.22)} --> ${fmt(finish)} text "${headline.replace(/"/g, "'")}" pos=${portrait ? '0.5,0.18' : '0.5,0.18'} w=${portrait ? 900 : 1100} use=title.neon in=wordPop out=none`,
      )
    } else {
      const widget = widgetForSegment(segment.text, index, headline)
      const isBadge = widget.kind === 'badge.pill'
      const widgetIn = index % 3 === 0 ? 'springPop' : index % 3 === 1 ? 'flip3d' : 'whipR'
      const textIn = index % 2 === 0 ? 'wordPop' : 'kineticSlam'
      lines.push(
        `${fmt(start + 0.08)} --> ${fmt(finish)} text "${headline.replace(/"/g, "'")}" pos=${portrait ? '0.5,0.22' : '0.5,0.2'} w=${portrait ? 920 : 1200} use=title.neon in=${textIn} out=none`,
      )
      lines.push(
        `${fmt(start + 0.16)} --> ${fmt(finish)} item ${widget.kind} "${widget.slots}" pos=${portrait ? '0.5,0.52' : '0.56,0.54'} w=${portrait ? 860 : 760} h=${isBadge ? 140 : portrait ? 480 : 420} in=${widgetIn} out=none`,
      )
      lines.push(
        `${fmt(start + 0.22)} --> ${fmt(finish)} sticker ${sticker} pos=${portrait ? '0.18,0.82' : '0.18,0.54'} w=${portrait ? 118 : 140} in=elasticPop out=none`,
      )
      lines.push(
        `${fmt(Math.min(finish, start + 0.65))} --> ${fmt(finish)} text "${index + 1} / ${segments.length}" pos=${portrait ? '0.82,0.82' : '0.86,0.84'} w=220 size=26 use=label.dark box=1 in=springPop out=none`,
      )
    }
    if (index === segments.length - 1) {
      lines.push(
        `${fmt(Math.min(finish, start + 1))} --> ${fmt(finish)} sticker bell pos=${portrait ? '0.5,0.88' : '0.5,0.86'} w=88 in=elasticPop out=none`,
      )
    }
  })

  lines.push('[/RECIPE]')
  return lines.join('\n')
}
