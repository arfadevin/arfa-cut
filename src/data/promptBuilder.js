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
- Typography: Use ONLY two fonts across the entire video — "Anton" (uppercase, bold capital 3D gradient in ${color.hex}) for display headlines/hooks, and "Montserrat" (900 italic in ${color.hex}) for subheadings/callouts. Keep clean character spacing so words are sharp and readable.
- Inbuilt Animations (always assign matching \`enter\`/\`anim\` values):
  • Text: fadeUp, popIn, bounceDrop, typewriter, wordPop, blurReveal, slideL, slideR, zoomIn, glitchSnap, glowPulse
  • Images / Video / Cards: kenBurns, springRise, tilt3d, wipeReveal, beatPunch, floatLoop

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
  [/money|price|cost|₹|dollar|income|salary|paisa|rupee/i, '💰'],
  [/app|application|software|tool/i, '📱'],
  [/video|edit|cut|footage|reel/i, '🎬'],
  [/test|try|experiment/i, '🧪'],
  [/time|second|minute|hour|fast|slow/i, '⏱️'],
  [/idea|think|brain|plan/i, '💡'],
  [/grow|growth|up|increase|profit/i, '📈'],
  [/code|program|develop|build/i, '⌨️'],
  [/chat|talk|say|speak|voice/i, '💬'],
  [/ai|robot|machine|gpt/i, '🤖'],
  [/music|audio|sound|beat/i, '🎧'],
  [/photo|camera|shot|frame/i, '📸'],
  [/final|done|finish|export/i, '✅'],
  [/warning|mistake|wrong|problem/i, '⚠️'],
  [/subscribe|like|follow/i, '🔔'],
  [/money|business|sales|sell/i, '🛒'],
]

function stickerFor(text) {
  const hit = STICKER_BY_WORD.find(([regex]) => regex.test(text))
  return hit ? hit[1] : '✨'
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
      // face stays as the base; graphics sit on the sides
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} shape circle pos=${portrait ? '0.82,0.2' : '0.82,0.26'} w=${portrait ? 130 : 150} use=disc.hero move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} sticker ${sticker} pos=${portrait ? '0.82,0.2' : '0.82,0.26'} w=${portrait ? 70 : 84} move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.22)} --> ${fmt(finish)} text "${headline.replace(/"/g, "'")}" pos=${portrait ? '0.5,0.22' : '0.5,0.2'} w=${portrait ? 900 : 1100} use=title.neon out=none`,
      )
    } else if (index % 3 === 2) {
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} text "${headline.replace(/"/g, "'")}" pos=0.5,0.45 w=${portrait ? 900 : 1300} use=title.hero move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.35)} --> ${fmt(finish)} shape line pos=0.5,0.53 w=${portrait ? 560 : 620} use=line.accent move=draw out=none`,
      )
      lines.push(
        `${fmt(start + 0.5)} --> ${fmt(finish)} text "${segment.text.slice(0, 72).replace(/"/g, "'")}" pos=0.5,0.63 w=${portrait ? 900 : 900} use=sub.muted out=none`,
      )
    } else {
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} card pos=0.5,${portrait ? '0.47' : '0.45'} w=${portrait ? 900 : 1080} h=${portrait ? 720 : 520} use=card.glass move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} shape circle pos=${portrait ? '0.5,0.34' : '0.31,0.38'} w=${portrait ? 180 : 140} use=disc.hero move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.1)} --> ${fmt(finish)} sticker ${sticker} pos=${portrait ? '0.5,0.34' : '0.31,0.38'} w=${portrait ? 96 : 72} move=pop out=none`,
      )
      lines.push(
        `${fmt(start + 0.25)} --> ${fmt(finish)} text "${headline.replace(/"/g, "'")}" pos=${portrait ? '0.5,0.53' : '0.6,0.4'} w=${portrait ? 800 : 700} use=title.neon align=${portrait ? 'center' : 'left'} out=none`,
      )
      lines.push(
        `${fmt(start + 0.45)} --> ${fmt(finish)} text "${segment.text.slice(0, 88).replace(/"/g, "'")}" pos=${portrait ? '0.5,0.65' : '0.6,0.55'} w=${portrait ? 820 : 700} use=sub.muted align=${portrait ? 'center' : 'left'} out=none`,
      )
      lines.push(
        `${fmt(Math.min(finish, start + 0.8))} --> ${fmt(finish)} shape pill pos=${portrait ? '0.5,0.8' : '0.79,0.7'} w=${portrait ? 260 : 210} h=58 use=pill.accent move=slam out=none`,
      )
      lines.push(
        `${fmt(Math.min(finish, start + 0.8))} --> ${fmt(finish)} text "${index + 1} / ${segments.length}" pos=${portrait ? '0.5,0.8' : '0.79,0.7'} w=${portrait ? 240 : 200} size=28 use=label.dark color=$dark move=slam out=none`,
      )
    }
    if (index === segments.length - 1) {
      lines.push(
        `${fmt(Math.min(finish, start + 1))} --> ${fmt(finish)} sticker 🔔 pos=${portrait ? '0.5,0.86' : '0.5,0.78'} w=64 move=pop out=none`,
      )
    }
  })

  lines.push('[/RECIPE]')
  return lines.join('\n')
}
