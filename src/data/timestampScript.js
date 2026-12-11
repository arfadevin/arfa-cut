import { secondsToTime, timeToSeconds } from './recipeParser'
import { pickEmoji } from './recipeGraphics'

const TIME = '(?:\\d{1,2}:)?\\d{1,2}:\\d{2}(?:[.,]\\d{1,2})?'
const RANGE_RE = new RegExp(
  `^\\s*(?:\\[|\\(|#+)?\\s*(${TIME})\\s*(?:-->|-|–|—|to|se)\\s*(${TIME})\\s*(?:\\]|\\))?\\s*[:|\\-–—]?\\s*(.*)$`,
  'i',
)
const SINGLE_RE = new RegExp(
  `^\\s*(?:\\[|\\(|#+)?\\s*(${TIME})\\s*(?:\\]|\\))?\\s*[:|\\-–—]?\\s*(.*)$`,
  'i',
)
const RECIPE_LINE_RE =
  /^\s*\d{1,2}:\d{2}(?:\.\d+)?\s*-->\s*\d{1,2}:\d{2}(?:\.\d+)?\s+(scene|text|shape|card|sticker|item|image|video|audio|camera|adjust)\b/im

const CUE_WORD_RE =
  /^(hook|intro|introduction|outro|ending|opening|scene|shot|clip|title|header|problem|solution|cta|call to action|voiceover|voice over|vo|body|point|step)\b/i

function cleanText(value, max = 180) {
  return String(value || '')
    .replace(/^[\s\-–—•*>]+/, '')
    .replace(/\s+/g, ' ')
    .replace(/"/g, "'")
    .replace(/\|/g, ' ')
    .trim()
    .slice(0, max)
}

function splitHead(head) {
  const text = String(head || '').trim()
  if (!text) return { title: '', body: [] }
  const parts = text
    .split('|')
    .map((part) => cleanText(part))
    .filter(Boolean)
  if (parts.length > 1) return { title: parts[0], body: parts.slice(1) }
  const colon = text.match(/^([^:]{2,48}):\s*(.+)$/)
  if (colon) return { title: cleanText(colon[1]), body: [cleanText(colon[2])] }
  return { title: cleanText(text), body: [] }
}

/**
 * Parses a script that already carries timestamps.
 *
 * Supported shapes (one block per timestamp):
 *   00:00 - 00:03 | Hook | Make your videos in two minutes
 *   0:03-0:06  Problem: Editing takes hours
 *   [00:06 - 00:09] Solution
 *   00:09  Export in one tap
 */
export function parseTimestampScript(text) {
  const source = String(text || '')
  if (!source.trim() || source.includes('[RECIPE]') || RECIPE_LINE_RE.test(source)) return []

  const blocks = []
  let current = null
  const push = () => {
    if (current) blocks.push(current)
    current = null
  }

  source.split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim()
    if (!line) {
      if (current) current.extra.push('')
      return
    }
    if (/^[=\-_*~]{3,}$/.test(line)) {
      push()
      return
    }
    const range = line.match(RANGE_RE)
    if (range) {
      push()
      current = {
        start: timeToSeconds(range[1].replace(',', '.')),
        end: timeToSeconds(range[2].replace(',', '.')),
        head: range[3] || '',
        extra: [],
      }
      return
    }
    const single = line.match(SINGLE_RE)
    if (single) {
      push()
      current = {
        start: timeToSeconds(single[1].replace(',', '.')),
        end: null,
        head: single[2] || '',
        extra: [],
      }
      return
    }
    if (current) current.extra.push(line)
  })
  push()

  blocks.forEach((block, index) => {
    if (block.end === null || block.end === undefined) {
      const next = blocks[index + 1]
      block.end = next ? next.start : block.start + 3
    }
  })

  return blocks
    .map((block) => {
      const head = splitHead(block.head)
      const extra = block.extra.map((line) => cleanText(line)).filter(Boolean)
      let title = head.title
      let body = [...head.body, ...extra]

      if (CUE_WORD_RE.test(title) && body.length) {
        title = body[0]
        body = body.slice(1)
      }

      if (!title && body.length) {
        title = body[0]
        body = body.slice(1)
      }

      const start = Math.max(0, Number(block.start) || 0)
      const end = Math.max(start + 0.8, Number(block.end) || start + 3)
      return { start, end, title: cleanText(title), body: body.filter(Boolean).map((line) => cleanText(line)) }
    })
    .filter((block) => block.end > block.start && (block.title || block.body.length))
}

export function hasTimestampScript(text) {
  return parseTimestampScript(text).length > 0
}

function escapeAttr(value) {
  return cleanText(value).replace(/[\\]/g, '\\')
}

/**
 * Deterministically turns a timestamped script into an ArfaCut recipe with
 * motion-graphics layers, so it can be previewed/exported even without AI.
 */
export function scriptToRecipe(text, options = {}) {
  const blocks = parseTimestampScript(text)
  if (!blocks.length) throw new Error('Timestamp script samajh nahi aaya')

  const ratio = options.ratio || '16:9'
  const fps = Number(options.fps) || 30
  const theme = options.theme || 'purple'
  const last = blocks[blocks.length - 1]
  const duration = Math.min(180, Math.max(2, Math.ceil(last.end * 10) / 10))
  const t = (value) => secondsToTime(Math.max(0, Math.min(duration, value)))

  const lines = ['[RECIPE]']
  lines.push(`v1 fps=${fps} ratio=${ratio} duration=${duration.toFixed(2)} theme=${theme} bg=#0A0A0F`)
  lines.push(`00:00.00 --> 00:00.00 scene theme=${theme} vignette=0.55`)

  blocks.forEach((block, index) => {
    const start = Math.min(duration - 0.3, block.start)
    const end = Math.min(duration, Math.max(start + 0.8, block.end))
    if (end <= start) return

    const headline = escapeAttr(block.title || `Scene ${index + 1}`)
    const supporting = escapeAttr(block.body.join(' '))
    const hasBody = supporting.length > 0
    const emoji = pickEmoji(`${block.title} ${supporting}`)
    const pillLabel = escapeAttr(
      (block.title && block.title.length <= 20 ? block.title : `SCENE ${index + 1}`).toUpperCase(),
    )
    const inAnim = /[!?]$/.test(block.title) ? 'popIn' : /^[\d₹$]/.test(block.title) ? 'slam' : 'wordIn'

    lines.push(
      `${t(start + 0.04)} --> ${t(end)} shape circle pos=0.5,0.2 w=0.135 use=disc.hero in=popIn out=fadeOut`,
    )
    lines.push(
      `${t(start + 0.1)} --> ${t(end)} sticker "${emoji}" pos=0.5,0.2 w=0.068 in=floatLoop out=fadeOut`,
    )
    lines.push(
      `${t(start + 0.16)} --> ${t(end)} shape circle pos=0.5,0.2 w=0.2 stroke=8 strokeColor=$acc in=elasticPop out=fadeOut`,
    )
    lines.push(
      `${t(start + 0.12)} --> ${t(end)} shape pill pos=0.5,0.32 w=0.3 h=0.07 use=pill.accent in=popIn out=fadeOut`,
    )
    lines.push(
      `${t(start + 0.16)} --> ${t(end)} text "${pillLabel}" pos=0.5,0.32 w=0.26 size=26 use=label.dark in=fadeUp out=fadeOut`,
    )

    if (hasBody) {
      lines.push(
        `${t(start + 0.08)} --> ${t(end)} card pos=0.5,0.6 w=0.86 h=0.36 use=card.glass in=fadeUp out=fadeOut`,
      )
    }

    lines.push(
      `${t(start + 0.2)} --> ${t(end)} text "${headline}" pos=0.5,${hasBody ? '0.46' : '0.5'} w=0.84 size=${headline.length > 34 ? 56 : 74} font=display weight=800 in=${inAnim} out=fadeOut`,
    )
    lines.push(
      `${t(start + 0.36)} --> ${t(end)} shape line pos=0.5,${hasBody ? '0.535' : '0.575'} w=0.4 h=8 use=line.accent in=scaleIn out=fadeOut`,
    )

    if (hasBody) {
      lines.push(
        `${t(start + 0.44)} --> ${t(end)} text "${supporting}" pos=0.5,0.63 w=0.74 size=34 use=sub.muted in=fadeUp out=fadeOut`,
      )
    }

    const sparkX = index % 2 === 0 ? 0.16 : 0.84
    lines.push(
      `${t(start + 0.5)} --> ${t(end)} shape star pos=${sparkX},${hasBody ? '0.42' : '0.44'} w=0.045 color=$acc opacity=0.75 glow=0.5 in=floatLoop out=fadeOut`,
    )
    lines.push(`${t(start)} --> ${t(end)} camera x=0.5 y=0.5 zoom=1.03`)
  })

  lines.push('[/RECIPE]')
  return { code: lines.join('\n'), duration, blocks: blocks.length }
}

export function timestampScriptLabel(text) {
  const blocks = parseTimestampScript(text)
  if (!blocks.length) return ''
  return `${blocks.length} scenes • ${Math.ceil(blocks[blocks.length - 1].end)}s`
}
