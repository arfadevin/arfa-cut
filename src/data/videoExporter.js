import { getFontMeta } from './fontLibrary'

const EXPORT_THEMES = {
  pink: { acc: '#FF2E88', acc2: '#FF7AB6', bg: '#0B0610', bg2: '#250B1E', ink: '#FFFFFF' },
  cyan: { acc: '#22D3EE', acc2: '#67E8F9', bg: '#04090F', bg2: '#06222B', ink: '#FFFFFF' },
  purple: { acc: '#A855F7', acc2: '#C4B5FD', bg: '#07060F', bg2: '#1B1033', ink: '#FFFFFF' },
  emerald: { acc: '#34D399', acc2: '#6EE7B7', bg: '#040B08', bg2: '#06251A', ink: '#FFFFFF' },
  amber: { acc: '#F59E0B', acc2: '#FCD34D', bg: '#0C0803', bg2: '#2A1B06', ink: '#FFFFFF' },
}

function getCanvasDimensions(ratio) {
  if (ratio === '9:16') return { width: 720, height: 1280 }
  if (ratio === '1:1') return { width: 1080, height: 1080 }
  if (ratio === '4:5') return { width: 864, height: 1080 }
  return { width: 1280, height: 720 }
}

function pickMimeType() {
  const candidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type
    }
  }
  return ''
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

async function preloadLayerImages(recipe, assetImages = {}) {
  const map = new Map()
  const items = recipe?.layers || recipe?.tracks || []
  const entries = []

  for (const item of items) {
    const label = item.content || item.label || ''
    const bare = label.replace(/\.[a-z0-9]+$/i, '')
    const src = item.src || assetImages[label] || assetImages[bare]
    if (src && !map.has(src)) {
      map.set(src, null)
      entries.push(
        loadImage(src).then((img) => {
          if (img) map.set(src, img)
        }),
      )
    }
  }
  await Promise.all(entries)
  return map
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function resolveColor(token, palette, fallback = '#FFFFFF') {
  if (!token) return fallback
  if (token === '$acc') return palette.acc
  if (token === '$acc2') return palette.acc2
  if (token === '$ink') return palette.ink
  if (token === '$dark') return palette.bg
  if (token === '$muted') return 'rgba(255,255,255,0.68)'
  return token
}

function renderFrame(ctx, width, height, recipe, t, imageMap, assetImages = {}) {
  const isRecipeFormat = recipe?.format === 'recipe'
  const palette = EXPORT_THEMES[recipe?.theme] || EXPORT_THEMES.purple

  if (isRecipeFormat) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, palette.bg)
    bg.addColorStop(1, palette.bg2)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  } else {
    // Pure black Canva matching the timeline editor preview
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
  }

  const layers = isRecipeFormat ? recipe?.layers || [] : recipe?.tracks || []
  const active = layers.filter((layer) => t >= (Number(layer.start) || 0) && t <= (Number(layer.end) || 0))
  const baseScale = Math.min(width, height) / 720

  active.forEach((layer) => {
    const start = Number(layer.start) || 0
    const end = Number(layer.end) || start + 3
    const dur = Math.max(0.2, end - start)
    const local = t - start
    const animName = layer.anim || layer.enter || 'fadeUp'
    const animProg = Math.min(1, local / 0.35)
    const exitProg = Math.min(1, (end - t) / 0.2)
    const progress = Math.min(1, local / Math.max(0.4, dur * 0.6))

    const attrs = layer.attrs || {}
    const cx = (attrs.x !== undefined ? Number(attrs.x) : layer.x ?? 0.5) * width
    const cy = (attrs.y !== undefined ? Number(attrs.y) : layer.y ?? 0.5) * height
    const layerScale = Number(layer.scale ?? attrs.scale ?? 1)
    const type = layer.type || layer.kind || 'text'
    const label = layer.content || layer.label || ''

    let tx = 0
    let ty = 0
    let sc = layerScale
    let alpha = Math.max(0, Math.min(1, exitProg))

    if (animName === 'fadeUp' || animName === 'riseIn') {
      ty = (1 - animProg) * 32 * baseScale
      alpha *= animProg
    } else if (animName === 'popIn' || animName === 'scaleIn') {
      sc *= 0.6 + 0.4 * animProg
      alpha *= animProg
    } else if (animName === 'slideL') {
      tx = -(1 - animProg) * 80 * baseScale
      alpha *= animProg
    } else if (animName === 'slideR') {
      tx = (1 - animProg) * 80 * baseScale
      alpha *= animProg
    } else if (animName === 'zoomIn') {
      sc *= 1.35 - 0.35 * animProg
      alpha *= animProg
    } else if (animName !== 'none') {
      alpha *= animProg
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx + tx, cy + ty)
    ctx.scale(sc, sc)

    if (type === 'image') {
      const bare = label.replace(/\.[a-z0-9]+$/i, '')
      const src = layer.src || assetImages[label] || assetImages[bare]
      const img = src ? imageMap.get(src) : null
      if (img) {
        const maxW = attrs.w ? Number(attrs.w) * width : width * 0.62
        const maxH = attrs.h ? Number(attrs.h) * height : height * 0.62
        const ratio = Math.min(maxW / img.width, maxH / img.height)
        const dw = img.width * ratio
        const dh = img.height * ratio
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
      }
    } else if (type === 'text') {
      const fontMeta = getFontMeta(layer.font)
      const weight = Number(layer.weight || attrs.weight || fontMeta.defaultWeight || 400)
      const fontStylePrefix = fontMeta.fontStyle === 'italic' ? 'italic ' : ''
      const rawSize = Number(layer.size || attrs.size || 28)
      const fontSize = Math.round(rawSize * baseScale * (isRecipeFormat ? 0.65 : 2.1))
      const color = resolveColor(layer.textColor || attrs.color, palette, '#FFFFFF')
      const textStyle = layer.textStyle || fontMeta.defaultStyle || 'bevel-yellow'
      const localT = Math.max(0, t - (layer.start || 0))
      const rawText = fontMeta.id === 'Anton' ? label.toUpperCase() : label
      const displayLabel =
        layer.anim === 'typewriter'
          ? rawText.slice(
              0,
              Math.max(
                1,
                Math.ceil(rawText.length * Math.min(1, localT / Math.max(0.4, rawText.length * 0.055))),
              ),
            )
          : rawText
      const clipped = displayLabel.slice(0, 60)

      ctx.font = `${fontStylePrefix}${weight} ${fontSize}px ${fontMeta.family}`
      if ('letterSpacing' in ctx) {
        ctx.letterSpacing =
          fontMeta.id === 'Anton'
            ? `${Math.max(2, Math.round(fontSize * 0.09))}px`
            : `${Math.max(1, Math.round(fontSize * 0.03))}px`
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      if (textStyle === 'bevel-yellow') {
        const grad = ctx.createLinearGradient(0, -fontSize / 2, 0, fontSize / 2)
        grad.addColorStop(0, '#fff94d')
        grad.addColorStop(0.5, '#ffee00')
        grad.addColorStop(1, '#e6d500')
        ctx.shadowColor = 'rgba(255, 238, 0, 0.45)'
        ctx.shadowBlur = 12 * baseScale
        ctx.strokeStyle = '#ffee00'
        ctx.lineWidth = Math.max(1, fontSize * 0.02)
        ctx.strokeText(clipped, 0, 0)
        ctx.fillStyle = grad
        ctx.fillText(clipped, 0, 0)
      } else if (textStyle === 'bevel-purple') {
        const grad = ctx.createLinearGradient(0, -fontSize / 2, 0, fontSize / 2)
        grad.addColorStop(0, '#a78bfa')
        grad.addColorStop(0.5, '#7c3aed')
        grad.addColorStop(1, '#5b21b6')
        ctx.shadowColor = 'rgba(124, 58, 237, 0.5)'
        ctx.shadowBlur = 16 * baseScale
        ctx.shadowOffsetY = 6 * baseScale
        ctx.fillStyle = grad
        ctx.fillText(clipped, 0, 0)
      } else if (textStyle === 'highlight') {
        const metrics = ctx.measureText(clipped)
        const padX = 16 * baseScale
        const boxW = metrics.width + padX * 2
        const boxH = fontSize * 1.35
        ctx.fillStyle = '#FACC15'
        drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 10 * baseScale)
        ctx.fill()
        ctx.fillStyle = '#1E0B36'
        ctx.fillText(clipped, 0, 0)
      } else {
        ctx.fillStyle = color
        ctx.shadowColor = textStyle === 'neon' ? color : 'rgba(0, 0, 0, 0.65)'
        ctx.shadowBlur = (textStyle === 'neon' ? 24 : 16) * baseScale
        ctx.fillText(clipped, 0, 0)
      }
    } else if (type === 'shape' || type === 'card' || type === 'item') {
      const boxW = attrs.w ? Number(attrs.w) * width : width * 0.42
      const boxH = attrs.h ? Number(attrs.h) * height : height * 0.18
      ctx.fillStyle = isRecipeFormat ? 'rgba(255,255,255,0.1)' : '#FACC15'
      ctx.strokeStyle = resolveColor(attrs.color || layer.color, palette, '#FACC15')
      ctx.lineWidth = 3 * baseScale
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 20 * baseScale)
      ctx.fill()
      if (isRecipeFormat) ctx.stroke()

      if (type === 'item' || /chart|graph|bar/i.test(label)) {
        const bars = [0.35, 0.58, 0.48, 0.82, 0.96]
        const barW = boxW * 0.1
        const gap = boxW * 0.05
        const startX = -boxW * 0.34
        const baseY = boxH * 0.32
        bars.forEach((v, bIdx) => {
          const bh = v * boxH * 0.54 * progress
          ctx.fillStyle = bIdx === bars.length - 1 ? palette.acc : 'rgba(255,255,255,0.55)'
          drawRoundedRect(ctx, startX + bIdx * (barW + gap), baseY - bh, barW, Math.max(4, bh), 5)
          ctx.fill()
        })
      } else {
        ctx.fillStyle = isRecipeFormat ? '#FFFFFF' : '#1E0B36'
        ctx.font = `800 ${Math.round(28 * baseScale)}px Sora, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label.slice(0, 32), 0, 0)
      }
    }

    ctx.restore()
  })
}

export async function exportRecipeVideo({
  recipe,
  ratio = '16:9',
  fps = 30,
  assetImages = {},
  onProgress,
}) {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser')
  }

  const imageMap = await preloadLayerImages(recipe, assetImages)
  const { width, height } = getCanvasDimensions(ratio)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  const mimeType = pickMimeType()
  const stream = canvas.captureStream(fps)
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 })
    : new MediaRecorder(stream)
  const chunks = []

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }

  const duration = Math.max(1, Number(recipe?.duration) || 6)
  const safeSlug = (recipe?.project || 'arfa-cut')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm'
  const filename = `${safeSlug || 'arfa-cut'}-${Date.now().toString().slice(-4)}.${ext}`

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Recording failed'))
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      resolve({ url, filename, mimeType: blob.type, sizeBytes: blob.size })
    }

    recorder.start(100)
    const startTime = performance.now()

    const step = (now) => {
      const elapsed = (now - startTime) / 1000
      const clamped = Math.min(duration, elapsed)
      renderFrame(ctx, width, height, recipe, clamped, imageMap, assetImages)
      onProgress?.(Math.min(99, Math.round((clamped / duration) * 100)))

      if (elapsed < duration) {
        requestAnimationFrame(step)
      } else {
        onProgress?.(100)
        setTimeout(() => recorder.stop(), 120)
      }
    }

    requestAnimationFrame(step)
  })
}
