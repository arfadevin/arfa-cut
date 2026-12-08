const TYPE_COLORS = {
  text: '#8EA2FF',
  sticker: '#F472B6',
  shape: '#A855F7',
  card: '#A78BFA',
  image: '#34D399',
  item: '#22D3EE',
  video: '#A855F7',
  audio: '#6EE7B7',
  adjust: '#94A3B8',
}

const LAYER_TYPES = new Set([
  'text', 'sticker', 'shape', 'card', 'image', 'item', 'video', 'audio', 'adjust',
])

export function timeToSeconds(value) {
  const parts = String(value).trim().split(':')
  if (parts.length === 1) return Number(parts[0]) || 0
  if (parts.length === 2) return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0)
  return (Number(parts[0]) || 0) * 3600 + (Number(parts[1]) || 0) * 60 + (Number(parts[2]) || 0)
}

export function secondsToTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0)
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(2).padStart(5, '0')}`
}

export function isRecipeText(value) {
  const text = String(value || '')
  return text.includes('[RECIPE]') || /-->/.test(text)
}

function parseAttributes(source) {
  const attrs = {}
  const regex = /([A-Za-z][\w-]*)=(?:"((?:[^"\\]|\\.)*)"|(\S+))/g
  let match = regex.exec(source)
  while (match) {
    const key = match[1]
    const raw = match[2] !== undefined ? match[2].replace(/\\"/g, '"') : match[3]
    attrs[key] = raw
    match = regex.exec(source)
  }
  return attrs
}

function splitContent(rest) {
  const trimmed = rest.trim()
  if (trimmed.startsWith('"')) {
    const end = trimmed.lastIndexOf('"')
    if (end > 0) {
      return {
        content: trimmed.slice(1, end).replace(/\\n/g, '\n').replace(/\\"/g, '"'),
        attrs: parseAttributes(trimmed.slice(end + 1)),
      }
    }
  }
  const firstSpace = trimmed.search(/\s/)
  if (firstSpace === -1) return { content: trimmed, attrs: {} }
  return {
    content: trimmed.slice(0, firstSpace),
    attrs: parseAttributes(trimmed.slice(firstSpace + 1)),
  }
}

const LINE_REGEX =
  /^(\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s+(scene|camera|[a-z]+)\b\s*(.*)$/

function scoreBlock(block) {
  const lines = block.split(/\r?\n/)
  let score = 0
  lines.forEach((raw) => {
    const line = raw.trim()
    if (!line || line.startsWith('v1')) return
    const match = line.match(LINE_REGEX)
    if (!match) return
    if (line.includes('...')) return
    score += 1
  })
  return score
}

function pickRecipeBlock(text) {
  const blocks = []
  const regex = /\[RECIPE\]([\s\S]*?)\[\/RECIPE\]/gi
  let match = regex.exec(text)
  while (match) {
    blocks.push(match[1])
    match = regex.exec(text)
  }
  if (!blocks.length) {
    return text.replace(/\[ASSETS\][\s\S]*?\[\/ASSETS\]/gi, '')
  }
  let best = blocks[0]
  let bestScore = scoreBlock(best)
  blocks.forEach((block) => {
    const score = scoreBlock(block)
    if (score > bestScore) {
      best = block
      bestScore = score
    }
  })
  return best
}

function parseAssets(text) {
  const assets = []
  const assetMatch = text.match(/\[ASSETS\]([\s\S]*?)\[\/ASSETS\]/i)
  if (!assetMatch) return assets
  assetMatch[1]
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const [file, kind, alpha, ...rest] = line.split('|').map((part) => part.trim())
      if (file) assets.push({ file, kind: kind || 'image', alpha: alpha || '', note: rest.join(' | ') })
    })
  return assets
}

export function parseRecipeText(input, options = {}) {
  const text = String(input || '')
  const assets = parseAssets(text)
  const block = pickRecipeBlock(text)
  const rawLines = block.split(/\r?\n/)

  let theme = 'pink'
  let vignette = 0.6
  let grid = 'rgba(0,0,0,0)'
  let sceneLine = null
  const layers = []
  const cameras = []
  const scenes = []
  let duration = 0
  let project = ''

  rawLines.forEach((raw, index) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line === 'v1' || line === '[/RECIPE]') {
      if (line.startsWith('#')) {
        const range = line.match(/(\d{1,2}:\d{2}(?:\.\d+)?)\s*-\s*(\d{1,2}:\d{2}(?:\.\d+)?)/)
        const label = line.replace(/^#+\s*/, '').trim()
        if (range) {
          scenes.push({
            label,
            start: timeToSeconds(range[1]),
            end: timeToSeconds(range[2]),
          })
        }
      }
      return
    }
    // Skip the "..." placeholder lines used inside the master prompt examples.
    if (line.includes('...')) return
    const match = line.match(LINE_REGEX)
    if (!match) return
    const start = timeToSeconds(match[1].replace(',', '.'))
    const end = timeToSeconds(match[2].replace(',', '.'))
    const type = match[3]
    const rest = match[4] || ''

    if (type === 'scene') {
      const attrs = parseAttributes(rest)
      sceneLine = { start, end, attrs }
      if (attrs.theme) theme = attrs.theme
      if (attrs.vignette) vignette = Number(attrs.vignette) || vignette
      if (attrs.grid) grid = attrs.grid
      return
    }

    if (type === 'camera') {
      const attrs = parseAttributes(rest)
      cameras.push({
        start,
        end,
        x: attrs.x !== undefined ? Number(attrs.x) : 0.5,
        y: attrs.y !== undefined ? Number(attrs.y) : 0.5,
        zoom: attrs.zoom !== undefined ? Number(attrs.zoom) : 1,
        rx: Number(attrs.rx) || 0,
        ry: Number(attrs.ry) || 0,
        rz: Number(attrs.rz) || 0,
      })
      duration = Math.max(duration, end)
      return
    }

    if (!LAYER_TYPES.has(type)) return

    let content = ''
    let attrs = {}
    let slots = []
    if (type === 'card' || type === 'adjust') {
      content = type
      attrs = parseAttributes(rest)
    } else if (type === 'shape') {
      const parts = rest.match(/^(\S+)\s*([\s\S]*)$/) || []
      content = parts[1] || 'rect'
      attrs = parseAttributes(parts[2] || '')
    } else if (type === 'item') {
      const parts = rest.match(/^(\S+)\s*([\s\S]*)$/) || []
      content = parts[1] || 'item'
      const after = parts[2] || ''
      const quoted = after.match(/"([^"]*)"/)
      slots = quoted ? quoted[1].split('|') : []
      attrs = parseAttributes(after.replace(/"[^"]*"/, ' '))
    } else {
      const split = splitContent(rest)
      content = split.content
      attrs = split.attrs
    }

    if (type === 'text' && content && !project) project = content.split('\n')[0].slice(0, 40)
    if (type === 'item' && !project) project = content.split(/\s+/)[0]
    const layer = {
      id: `L${index}`,
      name: attrs.id || null,
      parent: attrs.parent || null,
      index,
      type,
      content,
      slots,
      start,
      end: Math.max(end, start + 0.02),
      attrs,
      z: attrs.z !== undefined ? Number(attrs.z) : index,
    }
    layers.push(layer)
    duration = Math.max(duration, layer.end)
  })

  layers.sort((a, b) => a.start - b.start || a.index - b.index)

  if (!layers.length) throw new Error('No layers found in the recipe')

  if (duration <= 0.1) duration = Math.max(...layers.map((layer) => layer.end), 5)
  scenes.sort((a, b) => a.start - b.start)

  const ratio = options.ratio || '16:9'
  const fps = Number(options.fps) || 30

  return {
    format: 'recipe',
    project: project || 'Arfa Cut recipe',
    ratio,
    fps,
    duration,
    theme,
    grid,
    vignette,
    scene: sceneLine,
    layers,
    cameras,
    scenes,
    assets,
    tracks: layers.map((layer) => ({
      id: layer.id,
      kind: layer.type,
      label:
        layer.type === 'text'
          ? layer.content.replace(/\n/g, ' ').slice(0, 34)
          : layer.type === 'sticker'
            ? layer.content
            : layer.type === 'item'
              ? layer.content
              : layer.type === 'image'
                ? layer.content
                : layer.type === 'card'
                  ? 'Card'
                  : layer.type,
      start: layer.start,
      end: layer.end,
      color: TYPE_COLORS[layer.type] || '#A855F7',
    })),
  }
}

export { TYPE_COLORS }
