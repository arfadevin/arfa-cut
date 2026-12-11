import {
  computeAEMotion,
  computeCameraState,
  drawCardSheen,
  drawShockwave,
  drawStageParticles,
  getKineticWordTokens,
} from './aeMotionEngine'
import { computeLayerMotion, getFontMeta, getVisibleAnimatedText } from './fontLibrary'
import { drawProMotionIcon, resolveMotionIconKey } from './motionIcons'
import { drawMotionWidget } from './motionWidgets'

const EXPORT_THEMES = {
  pink: { acc: '#FF2E88', acc2: '#FF7AB6', bg: '#0B0610', bg2: '#250B1E', ink: '#FFFFFF' },
  cyan: { acc: '#22D3EE', acc2: '#67E8F9', bg: '#04090F', bg2: '#06222B', ink: '#FFFFFF' },
  purple: { acc: '#A855F7', acc2: '#C4B5FD', bg: '#07060F', bg2: '#1B1033', ink: '#FFFFFF' },
  emerald: { acc: '#34D399', acc2: '#6EE7B7', bg: '#040B08', bg2: '#06251A', ink: '#FFFFFF' },
  amber: { acc: '#F59E0B', acc2: '#FCD34D', bg: '#0C0803', bg2: '#2A1B06', ink: '#FFFFFF' },
}

const EXPORT_TEXT_PRESETS = {
  'title.hero': { font: 'display', weight: 800, size: 120, color: '$ink' },
  'title.neon': { font: 'display', weight: 800, size: 84, color: '$ink' },
  'title.accent': { font: 'display', weight: 800, size: 90, color: '$acc' },
  'sub.muted': { font: 'sans', weight: 600, size: 40, color: '$muted' },
  'label.ink': { font: 'sans', weight: 700, size: 30, color: '$ink' },
  'label.dark': { font: 'sans', weight: 700, size: 30, color: '$dark' },
}

function getCanvasDimensions(ratio) {
  if (ratio === '9:16') return { width: 720, height: 1280 }
  if (ratio === '1:1') return { width: 1080, height: 1080 }
  if (ratio === '4:5') return { width: 864, height: 1080 }
  return { width: 1280, height: 720 }
}

// The preview lays recipe layers out on a fixed 1080/1920 design grid.
function getDesignDimensions(ratio) {
  if (ratio === '9:16') return { width: 1080, height: 1920 }
  if (ratio === '1:1') return { width: 1080, height: 1080 }
  if (ratio === '4:5') return { width: 864, height: 1080 }
  return { width: 1920, height: 1080 }
}

function pickMimeType(withAudio) {
  const candidates = withAudio
    ? [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : [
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

function sourceFor(item, assetImages) {
  const label = item.content || item.label || ''
  const bare = label.replace(/\.[a-z0-9]+$/i, '')
  return item.src || assetImages[label] || assetImages[bare] || ''
}

function allLayers(recipe) {
  return recipe?.format === 'recipe' ? recipe?.layers || [] : recipe?.tracks || []
}

async function preloadLayerImages(recipe, assetImages = {}) {
  const map = new Map()
  const entries = []

  for (const item of allLayers(recipe)) {
    if ((item.type || item.kind) !== 'image') continue
    const src = sourceFor(item, assetImages)
    if (!src || map.has(src)) continue
    map.set(src, null)
    entries.push(
      loadImage(src).then((img) => {
        if (img) map.set(src, img)
      }),
    )
  }
  await Promise.all(entries)
  return map
}

async function preloadVideos(recipe, assetImages = {}) {
  const states = new Map()
  const entries = []

  for (const layer of allLayers(recipe)) {
    if ((layer.type || layer.kind) !== 'video') continue
    const src = sourceFor(layer, assetImages)
    if (!src) continue
    const state = { el: null, started: false, src }
    states.set(layer.id, state)
    entries.push(
      new Promise((resolve) => {
        const video = document.createElement('video')
        video.src = src
        video.muted = true
        video.playsInline = true
        video.preload = 'auto'
        video.crossOrigin = 'anonymous'
        video.loop = false
        const done = () => {
          state.el = video
          resolve()
        }
        video.addEventListener('loadeddata', done, { once: true })
        video.addEventListener('error', () => resolve(), { once: true })
        video.load()
      }),
    )
  }

  await Promise.all(entries)
  return states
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

// Recipe layer sizes: values <= 4 are a fraction of the design width, larger values are design px.
function designSize(value, designWidth, fallbackFraction, designScale) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return fallbackFraction * designWidth * designScale
  return (num <= 4 ? num * designWidth : num) * designScale
}

function drawStar(ctx, cx, cy, outer, inner, points = 5) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = (Math.PI / points) * i - Math.PI / 2
    const x = cx + Math.cos(angle) * radius
    const y = cy + Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

function drawHeart(ctx, cx, cy, size) {
  const s = size / 2
  ctx.beginPath()
  ctx.moveTo(cx, cy + s * 0.72)
  ctx.bezierCurveTo(cx - s * 1.5, cy - s * 0.2, cx - s * 0.6, cy - s * 1.15, cx, cy - s * 0.42)
  ctx.bezierCurveTo(cx + s * 0.6, cy - s * 1.15, cx + s * 1.5, cy - s * 0.2, cx, cy + s * 0.72)
  ctx.closePath()
}

function drawShape(ctx, kind, boxW, boxH, palette, options = {}) {
  const { progress = 1, recipe = true, designScale = 1 } = options
  const w = Math.max(2, boxW)
  const h = Math.max(2, boxH)
  const accent = options.color ? resolveColor(options.color, palette, palette.acc) : palette.acc
  const strokeWidth = Number(options.stroke) || 0
  const strokeColor = resolveColor(options.strokeColor, palette, accent)

  if (kind === 'circle' || kind === 'disc' || kind === 'ring') {
    const r = Math.min(w, h) / 2
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    if (kind === 'ring' || strokeWidth > 0) {
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = Math.max(2, (strokeWidth || r * 0.14) * (kind === 'ring' ? 1 : designScale))
      ctx.stroke()
    } else {
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r)
      grad.addColorStop(0, palette.acc2 || '#FFFFFF')
      grad.addColorStop(0.55, accent)
      grad.addColorStop(1, palette.bg2 || '#1B1033')
      ctx.fillStyle = recipe ? grad : accent
      ctx.fill()
    }
    return
  }

  if (kind === 'line') {
    const grow = Math.max(0.02, Math.min(1, progress))
    drawRoundedRect(ctx, (-w * grow) / 2, -Math.max(2, h / 2), w * grow, Math.max(3, h), h)
    const grad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.5, accent)
    grad.addColorStop(1, 'rgba(255,255,255,0.2)')
    ctx.fillStyle = grad
    ctx.fill()
    return
  }

  if (kind === 'star') {
    drawStar(ctx, 0, 0, Math.min(w, h) / 2, Math.min(w, h) / 4.6)
    ctx.fillStyle = accent
    ctx.fill()
    return
  }

  if (kind === 'heart') {
    drawHeart(ctx, 0, 0, Math.min(w, h))
    ctx.fillStyle = '#FF3D71'
    ctx.fill()
    return
  }

  if (kind === 'check' || kind === 'plus') {
    ctx.strokeStyle = palette.ink || '#FFFFFF'
    ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.14)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const s = Math.min(w, h) * 0.28
    ctx.beginPath()
    if (kind === 'check') {
      ctx.moveTo(-s, 0)
      ctx.lineTo(-s * 0.15, s * 0.85)
      ctx.lineTo(s, -s * 0.75)
    } else {
      ctx.moveTo(-s, 0)
      ctx.lineTo(s, 0)
      ctx.moveTo(0, -s)
      ctx.lineTo(0, s)
    }
    ctx.stroke()
    return
  }

  // pill / card / rect / diamond with 3D depth
  const radius = kind === 'pill' ? h / 2 : kind === 'diamond' ? Math.min(w, h) * 0.16 : 26 * designScale
  const depth = Math.max(3, 6 * designScale)
  ctx.save()
  if (kind === 'diamond') ctx.rotate(Math.PI / 4)
  // 3D extruded bottom lip
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 32 * designScale
  ctx.shadowOffsetY = 14 * designScale
  drawRoundedRect(ctx, -w / 2, -h / 2 + depth, w, h, radius)
  ctx.fillStyle = 'rgba(8,4,18,0.88)'
  ctx.fill()
  ctx.restore()

  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, radius)
  if (recipe) {
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
    grad.addColorStop(0, `${accent}2E`)
    grad.addColorStop(0.55, 'rgba(20,10,38,0.9)')
    grad.addColorStop(1, 'rgba(8,4,18,0.96)')
    ctx.fillStyle = grad
  } else {
    ctx.fillStyle = '#FACC15'
  }
  ctx.fill()
  ctx.strokeStyle = `${accent}88`
  ctx.lineWidth = Math.max(1, 1.8 * designScale)
  ctx.stroke()

  // Top bevel specular highlight
  ctx.clip()
  const sheen = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 + h * 0.32)
  sheen.addColorStop(0, 'rgba(255,255,255,0.24)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.32)
  ctx.restore()
}

function drawCard(ctx, boxW, boxH, palette, designScale) {
  const w = Math.max(4, boxW)
  const h = Math.max(4, boxH)
  const radius = 34 * designScale
  const depth = Math.max(3, 6 * designScale)
  ctx.save()
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.58)'
  ctx.shadowBlur = 38 * designScale
  ctx.shadowOffsetY = 16 * designScale
  drawRoundedRect(ctx, -w / 2, -h / 2 + depth, w, h, radius)
  ctx.fillStyle = 'rgba(8,4,18,0.9)'
  ctx.fill()
  ctx.restore()

  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, radius)
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
  grad.addColorStop(0, `${palette.acc}2C`)
  grad.addColorStop(0.55, 'rgba(18,10,34,0.92)')
  grad.addColorStop(1, 'rgba(8,4,18,0.96)')
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = `${palette.acc}77`
  ctx.lineWidth = Math.max(1, 1.8 * designScale)
  ctx.stroke()

  ctx.clip()
  const sheen = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 + h * 0.3)
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.3)
  ctx.restore()
}

function drawVideoLayer(ctx, video, boxW, boxH, radius, designScale) {
  const vw = video.videoWidth || 1280
  const vh = video.videoHeight || 720
  const scaleFit = Math.max(boxW / vw, boxH / vh)
  const dw = vw * scaleFit
  const dh = vh * scaleFit
  ctx.save()
  drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, Math.max(0, radius))
  ctx.clip()
  try {
    ctx.drawImage(video, -dw / 2, -dh / 2, dw, dh)
  } catch {
    // Frame not ready yet; the next frame will pick it up.
  }
  ctx.restore()
}

function renderFrame(ctx, width, height, recipe, t, imageMap, assetImages = {}, options = {}) {
  const { design, videoStates, playingVideos, deterministic } = options
  const isRecipeFormat = recipe?.format === 'recipe'
  const palette = EXPORT_THEMES[recipe?.theme] || EXPORT_THEMES.purple
  const designScale = Math.min(width / design.width, height / design.height)

  if (isRecipeFormat) {
    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, palette.bg)
    bg.addColorStop(1, palette.bg2)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
    if (recipe?.sceneAttrs?.particles !== '0') {
      drawStageParticles(ctx, t, width, height, palette, 20)
    }
  } else {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
  }

  const camera = isRecipeFormat
    ? computeCameraState(recipe?.cameras || [], t, recipe?.sceneAttrs || {})
    : { x: 0.5, y: 0.5, zoom: 1, rz: 0 }

  ctx.save()
  if (isRecipeFormat) {
    ctx.translate(width / 2, height / 2)
    ctx.scale(camera.zoom, camera.zoom)
    ctx.translate(-camera.x * width, -camera.y * height)
  }

  const layers = allLayers(recipe)
  const active = layers.filter(
    (layer) => t >= (Number(layer.start) || 0) && t <= (Number(layer.end) || 0),
  )
  const baseScale = Math.min(width, height) / 720

  active.forEach((layer) => {
    const start = Number(layer.start) || 0
    const end = Number(layer.end) || start + 3
    const local = t - start
    const animName = layer.attrs?.in || layer.anim || layer.enter || 'springPop'
    const exitProg = Math.min(1, (end - t) / 0.2)
    const progress = Math.min(1, local / Math.max(0.4, (end - start) * 0.6))

    const attrs = layer.attrs || {}
    const posParts = attrs.pos !== undefined ? String(attrs.pos).split(',') : []
    const posX = Number(posParts[0])
    const posY = Number(posParts[1])
    const rawX = Number.isFinite(posX)
      ? posX
      : attrs.x !== undefined
        ? Number(attrs.x)
        : layer.x ?? 0.5
    const rawY = Number.isFinite(posY)
      ? posY
      : attrs.y !== undefined
        ? Number(attrs.y)
        : layer.y ?? 0.5
    const cx = (rawX > 1 ? rawX / 100 : rawX) * width
    const cy = (rawY > 1 ? rawY / 100 : rawY) * height
    const layerScale = Number(layer.scale ?? attrs.scale ?? 1)
    const type = layer.type || layer.kind || 'text'
    const label = layer.content || layer.label || ''

    const ae = isRecipeFormat ? computeAEMotion(layer, t) : null
    const legacy = !isRecipeFormat
      ? computeLayerMotion(animName, Math.max(0, local), Math.max(0.5, end - start))
      : null

    const tx = ae ? ae.tx * designScale : legacy.tx * baseScale * 1.8
    const ty = ae ? ae.ty * designScale : legacy.ty * baseScale * 1.8
    const sc = layerScale * (ae ? ae.scale : legacy.scale)
    const rotDeg = ae ? ae.rot : legacy.rotate
    const rotXRad = ae ? ((ae.rotX || 0) * Math.PI) / 180 : 0
    const rotYRad = ae ? ((ae.rotY || 0) * Math.PI) / 180 : 0
    const alpha = Math.max(0, Math.min(1, ae ? ae.opacity : exitProg * legacy.opacity))
    const blurPx = ae ? ae.blur * designScale : 0
    const shockwave = ae ? ae.shockwave : 0
    const sheenProgress = ae ? ae.sheenProgress : -1

    ctx.save()
    ctx.globalAlpha = alpha
    if (blurPx > 0.2 && 'filter' in ctx) ctx.filter = `blur(${blurPx.toFixed(1)}px)`
    else if (legacy?.filter && 'filter' in ctx) ctx.filter = legacy.filter
    ctx.translate(cx + tx, cy + ty)
    if (rotDeg) ctx.rotate((rotDeg * Math.PI) / 180)
    const pScaleX = Math.max(0.08, Math.cos(rotYRad))
    const pScaleY = Math.max(0.08, Math.cos(rotXRad))
    ctx.scale(sc * pScaleX, sc * pScaleY)

    if (type === 'image') {
      const src = sourceFor(layer, assetImages)
      const img = src ? imageMap.get(src) : null
      if (img) {
        const maxW = attrs.w
          ? designSize(attrs.w, design.width, 0.62, designScale)
          : width * 0.62
        const maxH = attrs.h
          ? designSize(attrs.h, design.height, 0.62, designScale)
          : height * 0.62
        const useFrame = attrs.frame !== 'none'
        if (useFrame) {
          const pad = 8 * designScale
          const fit = Math.min((maxW - pad * 2) / img.width, (maxH - pad * 2) / img.height)
          const dw = img.width * fit
          const dh = img.height * fit
          const fw = dw + pad * 2
          const fh = dh + pad * 2
          const rad = 26 * designScale
          drawCard(ctx, fw, fh, palette, designScale)
          ctx.save()
          drawRoundedRect(ctx, -dw / 2, -dh / 2, dw, dh, Math.max(6, rad - 6 * designScale))
          ctx.clip()
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
          ctx.restore()
        } else {
          const fit = Math.min(maxW / img.width, maxH / img.height)
          const dw = img.width * fit
          const dh = img.height * fit
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
        }
      }
    } else if (type === 'video') {
      const state = videoStates.get(layer.id)
      const video = state?.el
      if (video) {
        const stateTimes = playingVideos.get(state)
        if (t >= start && t <= end) {
          if (!deterministic && !state.started) {
            try {
              video.currentTime = 0
              const playResult = video.play()
              if (playResult && playResult.catch) playResult.catch(() => {})
            } catch {
              // Ignore.
            }
            state.started = true
          }
          if (!stateTimes) playingVideos.set(state, true)
          const boxW = attrs.w
            ? designSize(attrs.w, design.width, 1, designScale)
            : width
          const boxH = attrs.h
            ? designSize(attrs.h, design.height, 1, designScale)
            : height
          const radius = Number(attrs.radius)
            ? Number(attrs.radius) * Math.min(boxW, boxH)
            : 0
          drawVideoLayer(ctx, video, boxW, boxH, radius, designScale)
        } else if (!deterministic && state.started) {
          try {
            video.pause()
          } catch {
            // Ignore.
          }
          state.started = false
        }
      }
    } else if (type === 'text') {
      const presetName = String(attrs.use || '').split(',')[0]
      const preset = EXPORT_TEXT_PRESETS[presetName] || {}
      const fontMeta = getFontMeta(attrs.font || layer.font || preset.font)
      const weight = Number(attrs.weight || layer.weight || preset.weight || fontMeta.defaultWeight || 400)
      const fontStylePrefix = fontMeta.fontStyle === 'italic' ? 'italic ' : ''
      const rawSize = Number(attrs.size || layer.size || preset.size || 28)
      const fontSize = Math.round(
        rawSize * (isRecipeFormat ? designScale : baseScale * 2.1),
      )
      const color = resolveColor(attrs.color || layer.textColor || preset.color, palette, '#FFFFFF')
      const textStyle = attrs.style || layer.textStyle || fontMeta.defaultStyle || 'bevel-yellow'
      const localT = Math.max(0, t - start)
      const rawText = fontMeta.id === 'Anton' ? label.toUpperCase() : label
      const displayLabel = getVisibleAnimatedText(rawText, animName, localT)
      const has3DBox = Boolean(
        attrs.bg ||
        attrs.box ||
        textStyle === 'highlight' ||
        attrs.style === 'highlight',
      )
      const padX = has3DBox ? 22 * baseScale : 6 * baseScale
      const padY = has3DBox ? 14 * baseScale : 4 * baseScale
      const targetBoxW = attrs.w
        ? designSize(attrs.w, design.width, 0.42, designScale)
        : width * 0.84
      const maxTextW = Math.max(40, targetBoxW - padX * 2)

      // Auto-fit fontSize if any single word exceeds maxTextW
      let fittedFontSize = fontSize
      const setFontFor = (fs) => {
        ctx.font = `${fontStylePrefix}${weight} ${fs}px ${fontMeta.family}`
        if ('letterSpacing' in ctx) {
          ctx.letterSpacing =
            fontMeta.id === 'Anton'
              ? `${Math.max(2, Math.round(fs * 0.1))}px`
              : `${Math.max(1, Math.round(fs * 0.04))}px`
        }
      }
      setFontFor(fittedFontSize)
      const wordsAll = displayLabel.split(/\s+/).filter(Boolean)
      const widestWord = wordsAll.reduce((maxW, w) => Math.max(maxW, ctx.measureText(w).width), 0)
      if (widestWord > maxTextW && widestWord > 0) {
        fittedFontSize = Math.max(10, Math.floor(fittedFontSize * (maxTextW / widestWord)))
        setFontFor(fittedFontSize)
      }

      // Wrap lines cleanly inside maxTextW
      const lines = []
      displayLabel.split('\n').forEach((paragraph) => {
        const words = paragraph.split(/\s+/).filter(Boolean)
        if (!words.length) {
          lines.push('')
          return
        }
        let current = words[0]
        for (let i = 1; i < words.length; i += 1) {
          const candidate = `${current} ${words[i]}`
          if (ctx.measureText(candidate).width <= maxTextW) {
            current = candidate
          } else {
            lines.push(current)
            current = words[i]
          }
        }
        lines.push(current)
      })

      const lineHeight = fittedFontSize * 1.22
      const totalH = lines.length * lineHeight
      const maxMeasuredLineW = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0)

      if (has3DBox) {
        const boxW = Math.min(targetBoxW, Math.max(maxMeasuredLineW + padX * 2, 60 * baseScale))
        const boxH = totalH + padY * 2
        if (textStyle === 'highlight') {
          const depth = Math.max(3, 5 * baseScale)
          ctx.save()
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2 + depth, boxW, boxH, 16 * baseScale)
          ctx.fillStyle = 'rgba(18,10,34,0.85)'
          ctx.fill()
          drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 16 * baseScale)
          ctx.fillStyle = '#FACC15'
          ctx.fill()
          ctx.restore()
        } else {
          drawCard(ctx, boxW, boxH, palette, designScale)
        }
      }

      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      const kineticMap = getKineticWordTokens(displayLabel, animName, local)
      const drawLines = (fillStyle) => {
        lines.forEach((lineText, idx) => {
          const ly = -totalH / 2 + lineHeight * (idx + 0.5)
          if (!kineticMap) {
            ctx.fillStyle = fillStyle
            ctx.fillText(lineText, 0, ly)
            return
          }
          const lineTokens = getKineticWordTokens(lineText, animName, local) || []
          const totalLineW = ctx.measureText(lineText).width
          let cursorX = -totalLineW / 2
          lineTokens.forEach((tok) => {
            const tw = ctx.measureText(tok.text).width
            if (!tok.isSpace) {
              ctx.save()
              ctx.globalAlpha *= tok.opacity
              ctx.translate(cursorX + tw / 2, ly + tok.ty * designScale)
              ctx.scale(tok.scale, tok.scale)
              ctx.fillStyle = fillStyle
              ctx.fillText(tok.text, 0, 0)
              ctx.restore()
            }
            cursorX += tw
          })
        })
      }

      if (textStyle === 'bevel-yellow') {
        const grad = ctx.createLinearGradient(0, -totalH / 2, 0, totalH / 2)
        grad.addColorStop(0, '#FFFFFF')
        grad.addColorStop(0.4, palette.acc2 || '#fff94d')
        grad.addColorStop(1, palette.acc || '#ffee00')
        ctx.shadowColor = palette.acc || 'rgba(255, 238, 0, 0.45)'
        ctx.shadowBlur = 14 * baseScale
        drawLines(grad)
      } else if (textStyle === 'bevel-purple') {
        const grad = ctx.createLinearGradient(0, -totalH / 2, 0, totalH / 2)
        grad.addColorStop(0, palette.acc2 || '#a78bfa')
        grad.addColorStop(1, palette.acc || '#7c3aed')
        ctx.shadowColor = palette.acc || 'rgba(124, 58, 237, 0.5)'
        ctx.shadowBlur = 16 * baseScale
        ctx.shadowOffsetY = 5 * baseScale
        drawLines(grad)
      } else if (textStyle === 'highlight') {
        drawLines('#1E0B36')
      } else {
        ctx.shadowColor = textStyle === 'neon' ? color : 'rgba(0, 0, 0, 0.65)'
        ctx.shadowBlur = (textStyle === 'neon' ? 24 : 16) * baseScale
        drawLines(color)
      }
    } else if (type === 'sticker') {
      const size = Math.max(
        16,
        designSize(attrs.w || layer.w, design.width, 0.16, designScale),
      )
      if (shockwave > 0 && shockwave < 1) {
        drawShockwave(ctx, size * 0.68, shockwave, palette.acc, baseScale)
      }
      drawProMotionIcon(ctx, resolveMotionIconKey(label), size * 0.92, {
        accent: attrs.accent || null,
        badge: attrs.badge !== 'false',
        strokeWidth: 1.85,
        glow: 14 * baseScale,
      })
      if (sheenProgress >= 0 && sheenProgress <= 1) {
        drawCardSheen(ctx, size * 0.92, size * 0.92, size * 0.25, sheenProgress)
      }
    } else if (type === 'card') {
      const boxW = attrs.w ? designSize(attrs.w, design.width, 0.6, designScale) : width * 0.6
      const boxH = attrs.h ? designSize(attrs.h, design.height, 0.42, designScale) : height * 0.42
      drawCard(ctx, boxW, boxH, palette, designScale)
      if (sheenProgress >= 0 && sheenProgress <= 1) {
        drawCardSheen(ctx, boxW, boxH, 34 * designScale, sheenProgress)
      }
    } else if (type === 'item') {
      const boxW = attrs.w ? designSize(attrs.w, design.width, 0.34, designScale) : width * 0.34
      const boxH = attrs.h ? designSize(attrs.h, design.height, 0.3, designScale) : height * 0.3
      if (shockwave > 0 && shockwave < 1) {
        drawShockwave(ctx, Math.max(boxW, boxH) * 0.55, shockwave, palette.acc, baseScale)
      }
      drawMotionWidget(ctx, layer, boxW, boxH, palette, {
        progress,
        designScale,
        baseScale,
      })
      if (sheenProgress >= 0 && sheenProgress <= 1) {
        drawCardSheen(ctx, boxW, boxH, 28 * designScale, sheenProgress)
      }
    } else if (type === 'shape' || type === 'adjust') {
      if (type === 'adjust') {
        ctx.restore()
        return
      }
      const kind = String(layer.content || 'rect').trim().toLowerCase()
      const boxW = attrs.w ? designSize(attrs.w, design.width, 0.42, designScale) : width * 0.42
      let boxH
      if (attrs.h) {
        boxH = designSize(attrs.h, design.height, 0.18, designScale)
      } else if (['circle', 'ring', 'star', 'burst', 'check', 'plus', 'heart', 'diamond'].includes(kind)) {
        boxH = boxW
      } else if (kind === 'line') {
        boxH = Math.max(4, 8 * designScale)
      } else {
        boxH = boxW * 0.42
      }
      drawShape(ctx, kind, boxW, boxH, palette, {
        progress,
        recipe: isRecipeFormat,
        designScale,
        color: attrs.color,
        stroke: attrs.stroke,
        strokeColor: attrs.strokeColor,
      })
      if (kind === 'plus' || kind === 'check' || kind === 'heart' || kind === 'star') {
        // Icon shapes already draw their own glyph.
      }
    }

    ctx.restore()
  })
  ctx.restore()
}

function base64FromChunk(bytes) {
  let binary = ''
  const size = 0x8000
  for (let i = 0; i < bytes.length; i += size) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + size))
  }
  return btoa(binary)
}

async function saveThroughAndroidBridge(blob, filename) {
  const bridge = typeof window !== 'undefined' ? window.AndroidBridge : null
  if (!bridge || typeof bridge.saveFileStart !== 'function') return false
  let started = false
  try {
    started = bridge.saveFileStart(filename, blob.type || 'video/mp4')
    if (!started) return false
    const chunkSize = 512 * 1024
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const chunk = blob.slice(offset, Math.min(blob.size, offset + chunkSize))
      const buffer = await chunk.arrayBuffer()
      const ok = bridge.saveFileChunk(base64FromChunk(new Uint8Array(buffer)))
      if (!ok) {
        bridge.saveFileAbort?.()
        return false
      }
    }
    bridge.saveFileFinish?.()
    return true
  } catch {
    try {
      bridge.saveFileAbort?.()
    } catch {
      // Ignore.
    }
    return false
  }
}

function cleanupVideoStates(videoStates) {
  try {
    videoStates?.forEach((state) => {
      state.el?.pause?.()
      if (state.el) {
        state.el.removeAttribute('src')
        state.el.load?.()
      }
    })
  } catch {
    // Ignore.
  }
}

function seekVideoElement(video, time) {
  if (!video) return Promise.resolve()
  const limit = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : time
  const target = Math.max(0, Math.min(limit, time))
  if (Math.abs((video.currentTime || 0) - target) < 0.06) return Promise.resolve()
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      video.removeEventListener('seeked', finish)
      resolve()
    }
    video.addEventListener('seeked', finish)
    try {
      video.currentTime = target
    } catch {
      finish()
    }
    setTimeout(finish, 320)
  })
}

async function renderAudioMix(recipe, assetImages, duration) {
  const audioLayers = allLayers(recipe).filter(
    (layer) => (layer.type || layer.kind) === 'audio' && sourceFor(layer, assetImages),
  )
  if (!audioLayers.length) return null
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!AudioCtx || typeof OfflineAudioContext === 'undefined') return null
  let decodeCtx
  try {
    decodeCtx = new AudioCtx()
  } catch {
    return null
  }
  try {
    const sampleRate = 48000
    const offline = new OfflineAudioContext(2, Math.ceil(Math.max(1, duration) * sampleRate), sampleRate)
    let placed = 0
    for (const layer of audioLayers) {
      try {
        const response = await fetch(sourceFor(layer, assetImages))
        const data = await response.arrayBuffer()
        const buffer = await decodeCtx.decodeAudioData(data)
        const start = Math.max(0, Number(layer.start) || 0)
        const end = Math.min(duration, Number(layer.end) || start + buffer.duration)
        if (end <= start) continue
        const source = offline.createBufferSource()
        source.buffer = buffer
        source.connect(offline.destination)
        source.start(start, 0, Math.min(buffer.duration, end - start))
        placed += 1
      } catch {
        // Skip audio that cannot be decoded.
      }
    }
    if (!placed) return null
    return await offline.startRendering()
  } catch {
    return null
  } finally {
    try {
      await decodeCtx.close()
    } catch {
      // Ignore.
    }
  }
}

async function audioConfigFor(audioBuffer) {
  if (typeof AudioEncoder === 'undefined' || !audioBuffer) return null
  const config = {
    codec: 'mp4a.40.2',
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: Math.min(2, audioBuffer.numberOfChannels),
    bitrate: 128_000,
  }
  try {
    const support = await AudioEncoder.isConfigSupported(config)
    return support.supported ? config : null
  } catch {
    return null
  }
}

async function encodeAudioTrack(muxer, audioBuffer, config) {
  let failure = null
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addAudioChunk(chunk, meta)
      } catch (error) {
        failure = failure || error
      }
    },
    error: (error) => {
      failure = failure || error
    },
  })
  encoder.configure(config)
  const channels = config.numberOfChannels
  const frames = audioBuffer.length
  const chunkFrames = 1024
  const scratch = new Float32Array(chunkFrames * channels)
  for (let offset = 0; offset < frames; offset += chunkFrames) {
    if (failure) throw failure
    const count = Math.min(chunkFrames, frames - offset)
    for (let channel = 0; channel < channels; channel += 1) {
      const source = audioBuffer.getChannelData(Math.min(channel, audioBuffer.numberOfChannels - 1))
      scratch.set(source.subarray(offset, offset + count), channel * chunkFrames)
    }
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: audioBuffer.sampleRate,
      numberOfFrames: count,
      numberOfChannels: channels,
      timestamp: Math.round((offset / audioBuffer.sampleRate) * 1_000_000),
      data: count === chunkFrames ? scratch : scratch.slice(0, count * channels),
    })
    encoder.encode(audioData)
    audioData.close()
    if (encoder.encodeQueueSize > 20) await new Promise((resolve) => setTimeout(resolve, 2))
  }
  await encoder.flush()
  encoder.close()
}

async function exportWithWebCodecs({ recipe, ratio, fps, assetImages, onProgress }) {
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
  onProgress?.(2)
  const [imageMap, videoStates] = await Promise.all([
    preloadLayerImages(recipe, assetImages),
    preloadVideos(recipe, assetImages),
  ])
  try {
    const { width, height } = getCanvasDimensions(ratio)
    const design = getDesignDimensions(ratio)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not available')

    const duration = Math.max(1, Number(recipe?.duration) || 6)
    const rate = Math.min(60, Math.max(12, Math.round(Number(fps) || 30)))
    const frameCount = Math.max(1, Math.round(duration * rate))
    const audioBuffer = await renderAudioMix(recipe, assetImages, duration)
    const audioConfig = await audioConfigFor(audioBuffer)
    onProgress?.(8)

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: 'avc', width, height, frameRate: rate },
      ...(audioConfig
        ? {
            audio: {
              codec: 'aac',
              sampleRate: audioConfig.sampleRate,
              numberOfChannels: audioConfig.numberOfChannels,
            },
          }
        : {}),
      fastStart: 'in-memory',
    })

    const codec = width * height > 921_600 ? 'avc1.4d0028' : 'avc1.42001f'
    let encoderError = null
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta)
        } catch (error) {
          encoderError = encoderError || error
        }
      },
      error: (error) => {
        encoderError = encoderError || error
      },
    })
    encoder.configure({
      codec,
      width,
      height,
      bitrate: Math.min(14_000_000, Math.max(3_500_000, Math.round(width * height * rate * 0.16))),
      framerate: rate,
      avc: { format: 'avc' },
      latencyMode: 'quality',
    })

    if (audioConfig && audioBuffer) {
      await encodeAudioTrack(muxer, audioBuffer, audioConfig)
    }

    const playingVideos = new Map()
    const videoLayers = allLayers(recipe).filter((layer) => (layer.type || layer.kind) === 'video')
    for (let index = 0; index < frameCount; index += 1) {
      if (encoderError) throw encoderError
      const time = Math.min(duration, index / rate)
      if (videoLayers.length) {
        for (const layer of videoLayers) {
          const state = videoStates.get(layer.id)
          if (state?.el) await seekVideoElement(state.el, time - (Number(layer.start) || 0))
        }
      }
      renderFrame(ctx, width, height, recipe, time, imageMap, assetImages, {
        design,
        videoStates,
        playingVideos,
        deterministic: true,
      })
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((index * 1_000_000) / rate),
        duration: Math.round(1_000_000 / rate),
      })
      encoder.encode(frame, { keyFrame: index % (rate * 2) === 0 })
      frame.close()
      if (index % Math.max(1, Math.round(rate / 3)) === 0) {
        onProgress?.(Math.min(96, 10 + Math.round((index / frameCount) * 86)))
      }
      if (encoder.encodeQueueSize > 6) {
        await new Promise((resolve) => setTimeout(resolve, 3))
      }
    }
    if (encoderError) throw encoderError
    await encoder.flush()
    encoder.close()
    muxer.finalize()
    const buffer = muxer.target.buffer
    const blob = new Blob([buffer], { type: 'video/mp4' })
    if (!blob.size || blob.size < 2048) throw new Error('Video encoder returned an empty file')
    onProgress?.(100)
    return blob
  } finally {
    cleanupVideoStates(videoStates)
  }
}

async function exportWithMediaRecorder({ recipe, ratio, fps, assetImages, onProgress }) {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    throw new Error('This browser cannot record video')
  }
  const [imageMap, videoStates] = await Promise.all([
    preloadLayerImages(recipe, assetImages),
    preloadVideos(recipe, assetImages),
  ])
  try {
    const { width, height } = getCanvasDimensions(ratio)
    const design = getDesignDimensions(ratio)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not available')

    const duration = Math.max(1, Number(recipe?.duration) || 6)
    const rate = Math.min(60, Math.max(12, Math.round(Number(fps) || 30)))
    const mimeType = pickMimeType(false)
    const stream = canvas.captureStream(rate)
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 })
      : new MediaRecorder(stream)
    const chunks = []
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data)
    }

    return await new Promise((resolve, reject) => {
      let settled = false
      const finish = (callback) => {
        if (settled) return
        settled = true
        try {
          stream.getTracks().forEach((track) => track.stop())
        } catch {
          // Ignore.
        }
        callback()
      }
      recorder.onerror = () => finish(() => reject(new Error('Recording failed')))
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' })
        if (!blob.size) {
          finish(() => reject(new Error('Recorder produced an empty file')))
          return
        }
        finish(() => resolve(blob))
      }
      recorder.start(100)
      const startTime = performance.now()
      const playingVideos = new Map()
      const step = (now) => {
        try {
          const elapsed = Math.min(duration, (now - startTime) / 1000)
          renderFrame(ctx, width, height, recipe, elapsed, imageMap, assetImages, {
            design,
            videoStates,
            playingVideos,
          })
          onProgress?.(Math.min(99, Math.max(6, Math.round((elapsed / duration) * 92) + 4)))
          if ((now - startTime) / 1000 < duration) {
            requestAnimationFrame(step)
          } else {
            setTimeout(() => {
              if (recorder.state !== 'inactive') recorder.stop()
            }, 160)
          }
        } catch (error) {
          finish(() => reject(error))
        }
      }
      requestAnimationFrame(step)
    })
  } finally {
    cleanupVideoStates(videoStates)
  }
}

export function triggerDownload(url, filename) {
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } catch {
    return false
  }
}

export async function shareVideoBlob(blob, filename) {
  try {
    if (typeof File === 'undefined' || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return false
    }
    const file = new File([blob], filename, { type: blob.type || 'video/mp4' })
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) return false
    await navigator.share({ files: [file], title: filename })
    return true
  } catch {
    return false
  }
}

export async function saveVideoToDevice(blob, filename) {
  if (!blob) return 'failed'
  if (await saveThroughAndroidBridge(blob, filename)) return 'bridge'
  const picker = typeof window !== 'undefined' ? window.showSaveFilePicker : null
  if (typeof picker === 'function') {
    try {
      const extension = filename.toLowerCase().endsWith('.webm') ? '.webm' : '.mp4'
      const mime = String(blob.type || 'video/mp4').split(';')[0]
      const handle = await picker({
        suggestedName: filename,
        types: [{ description: 'Video', accept: { [mime]: [extension] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return 'picker'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  if (await shareVideoBlob(blob, filename)) return 'share'
  triggerDownload(url, filename)
  return 'download'
}

export async function exportRecipeVideo({
  recipe,
  ratio = '16:9',
  fps = 30,
  assetImages = {},
  onProgress,
}) {
  let blob = null
  let encoder = 'webcodecs'
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && typeof VideoEncoder.isConfigSupported === 'function') {
    try {
      blob = await exportWithWebCodecs({ recipe, ratio, fps, assetImages, onProgress })
    } catch (error) {
      console.warn('WebCodecs export failed, trying MediaRecorder', error)
      blob = null
    }
  } else {
    encoder = 'media-recorder'
  }

  if (!blob) {
    encoder = 'media-recorder'
    blob = await exportWithMediaRecorder({ recipe, ratio, fps, assetImages, onProgress })
  }
  if (!blob || !blob.size) {
    throw new Error('Video export produced an empty file. Update Chrome/WebView and try again.')
  }

  const safeSlug = String(recipe?.project || 'arfa-cut')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm'
  const filename = `${safeSlug || 'arfa-cut'}-${Date.now().toString().slice(-4)}.${ext}`
  const url = URL.createObjectURL(blob)
  const savedNatively = await saveThroughAndroidBridge(blob, filename)
  if (!savedNatively) triggerDownload(url, filename)
  onProgress?.(100)
  return {
    url,
    blob,
    filename,
    mimeType: blob.type,
    sizeBytes: blob.size,
    savedNatively,
    encoder,
  }
}
