import { parseRecipeText, secondsToTime } from './recipeParser'

const GRAPHIC_TYPES = new Set(['shape', 'sticker', 'card', 'item', 'image', 'video'])

const PRESET_SIZES = {
  'title.hero': 120,
  'title.neon': 84,
  'title.accent': 90,
  'sub.muted': 40,
  'label.ink': 30,
  'label.dark': 30,
}

const EMOJI_HINTS = [
  [/money|price|revenue|cost|₹|\$|dollar|earn|profit|income|paisa/i, '💰'],
  [/ai|robot|gpt|model|assistant|chatbot/i, '🤖'],
  [/launch|rocket|grow|growth|boost|speed|fast/i, '🚀'],
  [/code|coding|developer|software|api/i, '💻'],
  [/chart|stats|data|analytics|metric|report/i, '📈'],
  [/time|clock|minute|second|wait|duration/i, '⏱️'],
  [/idea|tip|trick|insight|learn|think/i, '💡'],
  [/video|reel|film|movie|edit|clip/i, '🎬'],
  [/app|phone|mobile|android|ios/i, '📱'],
  [/warn|error|wrong|danger|alert|stop/i, '⚠️'],
  [/heart|love|like|support/i, '❤️'],
  [/star|best|top|premium|quality|review/i, '⭐'],
  [/fire|hot|viral|trending|fast/i, '🔥'],
  [/music|song|audio|sound|voice/i, '🎵'],
  [/world|global|earth|international/i, '🌍'],
  [/buy|cart|shop|sale|order/i, '🛒'],
  [/user|people|team|community|audience/i, '👥'],
  [/check|done|success|complete|ready/i, '✅'],
  [/target|goal|focus|aim/i, '🎯'],
  [/gift|bonus|free|offer|deal/i, '🎁'],
  [/lock|secure|safe|password|private/i, '🔒'],
  [/mail|email|message|inbox/i, '✉️'],
  [/chat|comment|talk|reply/i, '💬'],
  [/photo|image|picture|design|thumbnail/i, '🖼️'],
  [/setting|control|setup|config/i, '⚙️'],
  [/search|find|discover|explore/i, '🔍'],
  [/download|save|export/i, '⬇️'],
  [/share|link|post|publish/i, '🔗'],
  [/calendar|schedule|day|week|month/i, '📅'],
  [/book|guide|tutorial|course|lesson/i, '📚'],
  [/coffee|break|relax|rest/i, '☕'],
  [/sun|light|bright|day/i, '☀️'],
  [/moon|night|dark|sleep/i, '🌙'],
  [/bell|notify|reminder|subscribe/i, '🔔'],
  [/pin|location|place|map/i, '📌'],
  [/trophy|win|award|first|prize/i, '🏆'],
  [/percent|discount|rate/i, '📊'],
  [/zap|power|energy|electric|instant/i, '⚡'],
]

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function pickEmoji(text) {
  const source = String(text || '')
  for (const [pattern, emoji] of EMOJI_HINTS) {
    if (pattern.test(source)) return emoji
  }
  return '✨'
}

function layerPosition(layer) {
  const attrs = layer.attrs || {}
  if (attrs.pos) {
    const [rawX, rawY] = String(attrs.pos).split(',')
    const x = Number(rawX)
    const y = Number(rawY)
    return {
      x: Number.isFinite(x) ? x : 0.5,
      y: Number.isFinite(y) ? y : 0.5,
    }
  }
  const rawX = Number(attrs.x)
  const rawY = Number(attrs.y)
  return {
    x: Number.isFinite(rawX) ? (rawX > 1 ? rawX / 100 : rawX) : 0.5,
    y: Number.isFinite(rawY) ? (rawY > 1 ? rawY / 100 : rawY) : 0.5,
  }
}

function layerWidth(layer) {
  const width = Number(layer.attrs?.w)
  if (!Number.isFinite(width) || width <= 0) return 0.7
  return width <= 4 ? width : width / 1080
}

function textWeight(layer) {
  const attrs = layer.attrs || {}
  const presetSize = attrs.use ? PRESET_SIZES[String(attrs.use).split(',')[0]] : undefined
  const size = Number(attrs.size) || presetSize || 60
  return size * Math.max(3, String(layer.content || '').length)
}

function insertRecipeLines(code, lines) {
  const text = String(code || '')
  const closing = text.lastIndexOf('[/RECIPE]')
  if (closing === -1) return `${text.trim()}\n${lines.join('\n')}`
  return `${text.slice(0, closing)}${lines.join('\n')}\n${text.slice(closing)}`
}

/**
 * Adds tasteful motion-graphics objects around plain text-only recipes.
 *
 * The AI is told to design graphics, but some models still return text alone.
 * This pass guarantees every scene has drawn objects (disc, sticker, underline,
 * ring burst, optional attached image) using the app's own recipe syntax.
 */
export function boostRecipeGraphics(code, options = {}) {
  const assets = options.assets || []
  let parsed
  try {
    parsed = parseRecipeText(code)
  } catch {
    return { code, added: 0 }
  }

  const texts = parsed.layers.filter((layer) => layer.type === 'text' && String(layer.content || '').trim())
  if (!texts.length) return { code, added: 0 }

  const clusters = []
  ;[...texts]
    .sort((a, b) => a.start - b.start)
    .forEach((layer) => {
      const current = clusters[clusters.length - 1]
      if (current && layer.start <= current.end - 0.02) {
        current.layers.push(layer)
        current.start = Math.min(current.start, layer.start)
        current.end = Math.max(current.end, layer.end)
      } else {
        clusters.push({ start: layer.start, end: layer.end, layers: [layer] })
      }
    })

  const graphics = parsed.layers.filter((layer) => GRAPHIC_TYPES.has(layer.type))
  const lines = []
  let added = 0

  clusters.forEach((cluster) => {
    if (cluster.end - cluster.start < 1) return
    const occupied = graphics.some(
      (layer) => layer.start < cluster.end - 0.05 && layer.end > cluster.start + 0.05,
    )
    if (occupied) return

    const hero = cluster.layers.reduce(
      (best, layer) => (textWeight(layer) > textWeight(best) ? layer : best),
      cluster.layers[0],
    )
    const { x, y } = layerPosition(hero)
    const textW = layerWidth(hero)
    const start = +(cluster.start + 0.08).toFixed(2)
    const end = +cluster.end.toFixed(2)
    if (end - start < 0.9) return

    const emoji = pickEmoji(hero.content)
    const discW = +clamp(Math.min(0.15, Math.max(0.085, textW * 0.24)), 0.08, 0.17).toFixed(3)
    const discY = +clamp(y >= 0.34 ? y - 0.245 : y + 0.26, 0.13, 0.82).toFixed(3)
    const discX = +clamp(x, 0.16, 0.84).toFixed(3)

    lines.push(`${secondsToTime(start)} --> ${secondsToTime(end)} shape circle pos=${discX},${discY} w=${discW} use=disc.hero in=popIn out=fadeOut`)
    lines.push(`${secondsToTime(start + 0.08)} --> ${secondsToTime(end)} sticker "${emoji}" pos=${discX},${discY} w=${+(discW * 0.52).toFixed(3)} in=popIn out=fadeOut`)
    lines.push(`${secondsToTime(start + 0.16)} --> ${secondsToTime(Math.min(end, start + 0.86))} shape circle pos=${discX},${discY} w=${+(discW * 1.55).toFixed(3)} stroke=10 strokeColor=$acc in=elasticPop out=fadeOut`)

    const singleLine = !String(hero.content).includes('\n') && String(hero.content).length <= 26
    if (singleLine) {
      const lineY = +clamp(y + 0.07, 0.14, 0.84).toFixed(3)
      const lineW = +clamp(textW * 0.52, 0.2, 0.68).toFixed(3)
      lines.push(`${secondsToTime(start + 0.3)} --> ${secondsToTime(end)} shape line pos=${+clamp(x, 0.2, 0.8).toFixed(3)},${lineY} w=${lineW} h=8 use=line.accent in=scaleIn out=fadeOut`)
    }

    const sparkX = +clamp(discX < 0.5 ? discX + 0.3 : discX - 0.3, 0.14, 0.86).toFixed(3)
    lines.push(`${secondsToTime(start + 0.55)} --> ${secondsToTime(end)} shape star pos=${sparkX},${+(discY - 0.02).toFixed(3)} w=0.045 color=$acc opacity=0.75 glow=0.5 in=floatLoop out=fadeOut`)

    added += 5
  })

  const usesImage = parsed.layers.some((layer) => layer.type === 'image')
  const firstAsset = assets.find((asset) => asset?.name && !/\.(mp4|webm|mov|mp3|wav|m4a)$/i.test(asset.name))
  if (!usesImage && firstAsset) {
    const cluster = clusters[0]
    const start = +(cluster.start + 0.3).toFixed(2)
    const end = +Math.max(cluster.end, start + 1.5).toFixed(2)
    lines.push(`${secondsToTime(start)} --> ${secondsToTime(end)} image "${firstAsset.name}" pos=0.5,0.76 w=0.2 in=scaleIn out=fadeOut`)
    added += 1
  }

  if (!lines.length) return { code, added: 0 }
  return { code: insertRecipeLines(code, lines), added }
}
