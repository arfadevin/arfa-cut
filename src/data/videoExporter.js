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

async function prepareAudio(recipe, assetImages, videoStates) {
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  const audioLayers = allLayers(recipe).filter((layer) => {
    if ((layer.type || layer.kind) !== 'audio') return false
    return Boolean(sourceFor(layer, assetImages))
  })
  const playableVideos = [...videoStates.values()].filter((state) => state.el)
  if (!AudioCtx || (!audioLayers.length && !playableVideos.length)) {
    return { ctx: null, destination: null, buffers: [], sources: [], videoConnected: 0 }
  }

  let ctx
  try {
    ctx = new AudioCtx()
    if (ctx.state === 'suspended') await ctx.resume()
  } catch {
    return { ctx: null, destination: null, buffers: [], sources: [], videoConnected: 0 }
  }

  const destination = ctx.createMediaStreamDestination()
  const buffers = []

  for (const layer of audioLayers) {
    try {
      const response = await fetch(sourceFor(layer, assetImages))
      const arrayBuffer = await response.arrayBuffer()
      const buffer = await ctx.decodeAudioData(arrayBuffer)
      buffers.push({ layer, buffer })
    } catch {
      // Skip audio that cannot be decoded.
    }
  }

  let videoConnected = 0
  for (const state of playableVideos) {
    try {
      const source = ctx.createMediaElementSource(state.el)
      const gain = ctx.createGain()
      gain.gain.value = state.el.volume !== undefined ? state.el.volume : 1
      source.connect(gain)
      gain.connect(destination)
      state.el.muted = false
      state.mediaSource = source
      videoConnected += 1
    } catch {
      try {
        state.el.muted = true
      } catch {
        // Ignore.
      }
    }
  }

  return { ctx, destination, buffers, sources: [], videoConnected }
}

function startAudioLayer(bufferItem, ctx, destination) {
  try {
    const source = ctx.createBufferSource()
    source.buffer = bufferItem.buffer
    source.connect(destination)
    const layerStart = Number(bufferItem.layer.start) || 0
    const layerEnd = Number(bufferItem.layer.end) || layerStart + bufferItem.buffer.duration
    const playFor = Math.max(0.05, Math.min(bufferItem.buffer.duration, layerEnd - layerStart))
    source.start(ctx.currentTime + Math.max(0, layerStart), 0, playFor)
    return source
  } catch {
    return null
  }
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

function drawShape(ctx, kind, boxW, boxH, palette, { progress = 1, recipe = true, designScale = 1 } = {}) {
  const w = Math.max(2, boxW)
  const h = Math.max(2, boxH)
  const accent = palette.acc

  if (kind === 'circle' || kind === 'disc' || kind === 'ring') {
    const r = Math.min(w, h) / 2
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r)
    grad.addColorStop(0, palette.acc2 || '#FFFFFF')
    grad.addColorStop(0.55, accent)
    grad.addColorStop(1, palette.bg2 || '#1B1033')
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    if (kind === 'ring') {
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(2, r * 0.14)
      ctx.stroke()
    } else {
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
  const { design, videoStates, playingVideos } = options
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
    const cx = (attrs.x !== undefined ? Number(attrs.x) : layer.x ?? 0.5) * width
    const cy = (attrs.y !== undefined ? Number(attrs.y) : layer.y ?? 0.5) * height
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
          if (!state.started) {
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
        } else if (state.started) {
          try {
            video.pause()
          } catch {
            // Ignore.
          }
          state.started = false
        }
      }
    } else if (type === 'text') {
      const fontMeta = getFontMeta(layer.font)
      const weight = Number(layer.weight || attrs.weight || fontMeta.defaultWeight || 400)
      const fontStylePrefix = fontMeta.fontStyle === 'italic' ? 'italic ' : ''
      const rawSize = Number(layer.size || attrs.size || 28)
      const fontSize = Math.round(
        rawSize * (isRecipeFormat ? designScale : baseScale * 2.1),
      )
      const color = resolveColor(layer.textColor || attrs.color, palette, '#FFFFFF')
      const textStyle = layer.textStyle || fontMeta.defaultStyle || 'bevel-yellow'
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

      const kineticMap = getKineticWordTokens(displayLabel, animName, local, { stagger: 0.045, wordDur: 0.32 })
      const drawLines = (fillStyle) => {
        lines.forEach((lineText, idx) => {
          const ly = -totalH / 2 + lineHeight * (idx + 0.5)
          if (!kineticMap) {
            ctx.fillStyle = fillStyle
            ctx.fillText(lineText, 0, ly)
            return
          }
          const lineTokens = getKineticWordTokens(lineText, animName, local, { stagger: 0.045, wordDur: 0.32 }) || []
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

  onProgress?.(2)
  const [imageMap, videoStates] = await Promise.all([
    preloadLayerImages(recipe, assetImages),
    preloadVideos(recipe, assetImages),
  ])
  const { width, height } = getCanvasDimensions(ratio)
  const design = getDesignDimensions(ratio)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  onProgress?.(6)
  const audio = await prepareAudio(recipe, assetImages, videoStates)
  const hasAudio = Boolean(
    audio.destination &&
      (audio.buffers.length || audio.videoConnected) &&
      audio.destination.stream.getAudioTracks().length,
  )
  const mimeType = pickMimeType(hasAudio)
  const canvasStream = canvas.captureStream(fps)
  const stream = new MediaStream()
  canvasStream.getVideoTracks().forEach((track) => stream.addTrack(track))
  if (hasAudio) {
    audio.destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track))
  }

  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 })
    : new MediaRecorder(stream)
  const chunks = []

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }

  const duration = Math.max(1, Number(recipe?.duration) || 6)
  const safeSlug = String(recipe?.project || 'arfa-cut')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm'
  const filename = `${safeSlug || 'arfa-cut'}-${Date.now().toString().slice(-4)}.${ext}`

  const playingVideos = new Map()

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      try {
        videoStates.forEach((state) => {
          state.el?.pause?.()
          if (state.el) {
            state.el.removeAttribute('src')
            state.el.load?.()
          }
        })
      } catch {
        // Ignore.
      }
      try {
        audio.sources?.forEach((source) => source?.stop?.())
        audio.ctx?.close?.()
      } catch {
        // Ignore.
      }
      try {
        canvasStream.getTracks().forEach((track) => track.stop())
      } catch {
        // Ignore.
      }
    }

    recorder.onerror = () => {
      cleanup()
      reject(new Error('Recording failed'))
    }

    recorder.onstop = async () => {
      try {
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' })
        const url = URL.createObjectURL(blob)
        const savedNatively = await saveThroughAndroidBridge(blob, filename)
        if (!savedNatively) {
          const link = document.createElement('a')
          link.href = url
          link.download = filename
          link.rel = 'noopener'
          document.body.appendChild(link)
          link.click()
          link.remove()
        }
        cleanup()
        resolve({
          url,
          filename,
          mimeType: blob.type,
          sizeBytes: blob.size,
          savedNatively,
        })
      } catch (error) {
        cleanup()
        reject(error)
      }
    }

    recorder.start(100)
    const startTime = performance.now()

    // Schedule decoded audio and unpause the audio graph exactly at t=0.
    if (audio.ctx && audio.buffers.length) {
      audio.buffers.forEach((item) => {
        const source = startAudioLayer(item, audio.ctx, audio.destination)
        if (source) audio.sources.push(source)
      })
    }

    const step = (now) => {
      const elapsed = (now - startTime) / 1000
      const clamped = Math.min(duration, elapsed)
      renderFrame(ctx, width, height, recipe, clamped, imageMap, assetImages, {
        design,
        videoStates,
        playingVideos,
      })
      onProgress?.(Math.min(99, Math.max(6, Math.round((clamped / duration) * 96) + 3)))

      if (elapsed < duration) {
        requestAnimationFrame(step)
      } else {
        onProgress?.(100)
        setTimeout(() => recorder.stop(), 160)
      }
    }

    requestAnimationFrame(step)
  })
}
