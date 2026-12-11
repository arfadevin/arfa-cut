/**
 * After Effects-grade Motion Graphics Engine for Arfa Cut.
 * Shared by RecipePreview (DOM/CSS) and videoExporter (Canvas 2D)
 * so previews and exported videos match frame-for-frame.
 */

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export function easeOut(t) {
  const x = clamp(t, 0, 1)
  return 1 - Math.pow(1 - x, 3)
}

export function easeInOut(t) {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function expoOut(t) {
  const x = clamp(t, 0, 1)
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)
}

export function backOut(t, overshoot = 1.70158) {
  const x = clamp(t, 0, 1)
  const c3 = overshoot + 1
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2)
}

/**
 * Damped harmonic spring curve normalized to [0..1] with natural overshoot & settle.
 */
export function springEase(t, stiffness = 170, damping = 14) {
  const x = clamp(t, 0, 1)
  if (x <= 0) return 0
  if (x >= 1) return 1
  const omega = Math.sqrt(stiffness)
  const zeta = damping / (2 * omega)
  const decay = Math.exp(-zeta * omega * x * 1.4)
  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    return 1 - decay * (Math.cos(wd * x * 1.4) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * x * 1.4))
  }
  return 1 - decay * (1 + omega * x * 1.4)
}

/**
 * Compute After Effects-style transform, opacity, 3D tilt, blur, clip,
 * shockwave ring, and light-sweep sheen progress for a layer at `time`.
 */
export function computeAEMotion(layer, time) {
  const attrs = layer.attrs || {}
  const local = time - layer.start
  const remain = layer.end - time
  const dur = Math.max(0.1, layer.end - layer.start)
  const inDur = Number(attrs.inDur) || 0.48
  const outDur = Number(attrs.outDur) || 0.34
  const inName = attrs.in || layer.anim || 'springPop'
  const outName = attrs.out === undefined ? 'fadeOut' : attrs.out

  let opacity = 1
  let tx = 0
  let ty = 0
  let scale = 1
  let rot = Number(attrs.rot) || 0
  let rotX = 0
  let rotY = 0
  let clip = null
  let blur = 0
  let shockwave = 0

  if (local < inDur && inName !== 'none') {
    const p = clamp(local / inDur, 0, 1)
    const e = expoOut(p)
    const sp = springEase(p, 185, 13)
    const bk = backOut(p, 1.85)
    if (inName !== 'typeOn' && inName !== 'typewriter' && inName !== 'wipeReveal') {
      opacity *= clamp(p * 2.2, 0, 1)
    }

    switch (inName) {
      case 'springPop':
        scale = 0.35 + 0.65 * sp
        ty = (1 - sp) * 26
        shockwave = p < 0.85 ? p / 0.85 : 0
        break
      case 'elasticPop':
        scale = 0.25 + 0.75 * springEase(p, 240, 10)
        shockwave = p < 0.9 ? p / 0.9 : 0
        break
      case 'slam':
        scale = 1.65 - 0.65 * bk
        blur = (1 - e) * 8
        shockwave = p > 0.25 && p < 0.95 ? (p - 0.25) / 0.7 : 0
        break
      case 'flip3d':
        rotY = (1 - sp) * 78
        rotX = (1 - sp) * -18
        scale = 0.78 + 0.22 * sp
        break
      case 'tilt3d':
        rotX = (1 - sp) * 28
        rot = -(1 - sp) * 10
        scale = 0.84 + 0.16 * sp
        break
      case 'whipL':
        tx = -(1 - e) * 240
        blur = (1 - p) * 10
        scale = 0.92 + 0.08 * e
        break
      case 'whipR':
        tx = (1 - e) * 240
        blur = (1 - p) * 10
        scale = 0.92 + 0.08 * e
        break
      case 'whipU':
        ty = -(1 - e) * 180
        blur = (1 - p) * 10
        break
      case 'whipD':
        ty = (1 - e) * 180
        blur = (1 - p) * 10
        break
      case 'fadeUp':
        ty = (1 - e) * 38
        break
      case 'slideL':
        tx = -(1 - sp) * 130
        break
      case 'slideR':
        tx = (1 - sp) * 130
        break
      case 'slideU':
        ty = -(1 - sp) * 100
        break
      case 'slideD':
        ty = (1 - sp) * 100
        break
      case 'riseIn':
      case 'springRise':
        ty = (1 - sp) * 68
        scale = 0.88 + 0.12 * sp
        break
      case 'dropIn':
      case 'bounceDrop':
        ty = -(1 - springEase(p, 190, 11)) * 120
        break
      case 'flyIn':
        tx = -(1 - e) * 190
        ty = (1 - e) * 40
        break
      case 'scaleIn':
      case 'popIn':
        scale = 0.55 + 0.45 * bk
        break
      case 'zoomIn':
        scale = 1.48 - 0.48 * e
        blur = (1 - e) * 5
        break
      case 'blurIn':
      case 'blurReveal':
        blur = (1 - e) * 14
        scale = 1.06 - 0.06 * e
        break
      case 'kenBurns':
        scale = 1 + 0.12 * clamp(local / Math.max(0.8, dur), 0, 1)
        break
      case 'glitchSnap':
        if (local < 0.28) {
          tx += Math.sin(local * 95) * 7
          ty += Math.cos(local * 70) * 4
        }
        break
      case 'glowPulse':
        scale = 1 + 0.045 * Math.sin(local * 5)
        break
      case 'beatPunch':
        scale = 1 + 0.09 * Math.max(0, 1 - Math.abs((local % 0.8) - 0.1) * 5)
        break
      case 'floatLoop':
        ty += Math.sin(local * 3.2) * 7
        rot += Math.sin(local * 2.1) * 1.8
        break
      case 'spinIn':
        rot -= (1 - sp) * 45
        scale = 0.65 + 0.35 * sp
        break
      case 'swingIn':
        rot -= (1 - sp) * 24
        break
      case 'typeOn':
      case 'typewriter':
      case 'wipeReveal':
        clip = `inset(0 ${Math.round((1 - e) * 100)}% 0 0)`
        opacity = 1
        break
      case 'wordPop':
      case 'charRise':
      case 'kineticSlam':
      case 'charIn':
      case 'charFade':
      case 'wordIn':
      case 'wordFade':
      case 'lineIn':
      case 'charPop':
        opacity = 1
        break
      default:
        break
    }
  } else if (inName === 'floatLoop') {
    ty += Math.sin(local * 3.2) * 7
    rot += Math.sin(local * 2.1) * 1.8
  } else if (inName === 'kenBurns') {
    scale = 1 + 0.12 * clamp(local / Math.max(0.8, dur), 0, 1)
  } else if (inName === 'beatPunch') {
    scale = 1 + 0.09 * Math.max(0, 1 - Math.abs((local % 0.8) - 0.1) * 5)
  } else if (inName === 'glowPulse') {
    scale = 1 + 0.045 * Math.sin(local * 5)
  }

  if (remain < outDur && outName !== 'none') {
    const p = clamp(1 - remain / outDur, 0, 1)
    const e = expoOut(p)
    opacity *= 1 - p
    switch (outName) {
      case 'slideOut':
      case 'slideLOut':
        tx -= e * 120
        break
      case 'slideUOut':
        ty -= e * 90
        break
      case 'slideDOut':
        ty += e * 90
        break
      case 'dropOut':
        ty += e * 150
        break
      case 'flyOut':
        tx += e * 180
        ty -= e * 30
        break
      case 'scaleDown':
      case 'popOut':
        scale *= 1 - e * 0.3
        break
      case 'zoomOut':
        scale *= 1 + e * 0.4
        break
      case 'blurOut':
        blur += e * 10
        break
      case 'spinOut':
        rot += e * 40
        break
      default:
        break
    }
  }

  if (attrs.move) {
    const move = String(attrs.move).toLowerCase()
    const [kindRaw, atRaw] = move.split('@')
    const kind = kindRaw.trim()
    const at = atRaw ? Number(atRaw) : 0
    const since = local - at
    const md = Number(attrs.moveDur) || 0.42
    if (since >= 0) {
      const mp = clamp(since / md, 0, 1)
      const msp = springEase(mp, 190, 13)
      const me = expoOut(mp)
      if (kind === 'pop') {
        scale *= 0.45 + 0.55 * msp
        if (mp < 0.85) shockwave = Math.max(shockwave, mp / 0.85)
      } else if (kind === 'slam') {
        scale *= 1.55 - 0.55 * backOut(mp, 1.8)
        if (mp > 0.2 && mp < 0.92) shockwave = Math.max(shockwave, (mp - 0.2) / 0.72)
      } else if (kind === 'flip') {
        rotY += (1 - msp) * 75
      } else if (kind === 'drop') {
        ty -= (1 - msp) * 95
      } else if (kind === 'rise') {
        ty += (1 - msp) * 85
      } else if (kind === 'slide.l') {
        tx -= (1 - me) * 140
      } else if (kind === 'slide.r') {
        tx += (1 - me) * 140
      } else if (kind === 'slide.u') {
        ty -= (1 - me) * 120
      } else if (kind === 'slide.d') {
        ty += (1 - me) * 120
      } else if (kind === 'bump') {
        const bp = Math.sin(clamp(since / 0.35, 0, 1) * Math.PI)
        scale *= 1 + bp * 0.24
      }
    } else if (kind !== 'bump') {
      opacity = 0
    }
  }

  // Periodic light sweep sheen across 3D cards, items, and stickers
  const sheenEnabled = attrs.sheen !== '0'
  const sheenCycle = local >= 0.25 ? ((local - 0.25) % 2.8) : -1
  const sheenProgress = sheenEnabled && sheenCycle >= 0 && sheenCycle <= 0.75 ? sheenCycle / 0.75 : -1

  return {
    opacity: clamp(opacity, 0, 1),
    tx,
    ty,
    scale,
    rot,
    rotX,
    rotY,
    clip,
    blur,
    shockwave,
    sheenProgress,
  }
}

/**
 * Per-word kinetic typography tokens with staggered spring-pop / slam / rise.
 * Used identically by DOM TextLayer and Canvas videoExporter.
 */
export function getKineticWordTokens(text, animName, localTime, opts = {}) {
  const words = String(text || '').split(/(\s+)/)
  const isKinetic =
    animName === 'wordPop' ||
    animName === 'kineticSlam' ||
    animName === 'charRise' ||
    animName === 'wordIn' ||
    animName === 'wordFade' ||
    animName === 'charPop'
  if (!isKinetic) return null

  const stagger = Number(opts.stagger) || 0.045
  const wordDur = Number(opts.wordDur) || 0.32
  let wordIndex = 0
  return words.map((token) => {
    if (!token.trim()) return { text: token, isSpace: true }
    const start = wordIndex * stagger
    wordIndex += 1
    const p = clamp((localTime - start) / wordDur, 0, 1)
    const sp = springEase(p, 210, 13)
    const e = expoOut(p)
    let ty = 0
    let scale = 1
    let blur = 0
    // Avoid fully invisible words at t=0 (causes "missing text" feeling on static frames/exports).
    const opacity = 0.18 + 0.82 * clamp(p * 1.8, 0, 1)
    if (animName === 'kineticSlam') {
      scale = 1.35 - 0.35 * backOut(p, 1.7)
      blur = (1 - e) * 4
    } else if (animName === 'charRise') {
      ty = (1 - sp) * 18
      scale = 0.92 + 0.08 * sp
    } else {
      scale = 0.72 + 0.28 * sp
      ty = (1 - sp) * 12
    }
    return { text: token, isSpace: false, opacity, ty, scale, blur }
  })
}

/**
 * Deterministic seeded ambient bokeh particles for the stage background.
 */
export function getStageParticles(time, width, height, count = 22) {
  const particles = []
  for (let i = 0; i < count; i += 1) {
    const seed1 = Math.sin(i * 127.1 + 31.7) * 43758.5453
    const seed2 = Math.sin(i * 269.5 + 183.3) * 43758.5453
    const rx = seed1 - Math.floor(seed1)
    const ry = seed2 - Math.floor(seed2)
    const speed = 0.018 + (i % 5) * 0.006
    const x = ((rx + time * speed * (i % 2 === 0 ? 1 : -0.6)) % 1 + 1) % 1 * width
    const y = ((ry - time * speed * 0.85) % 1 + 1) % 1 * height
    const r = (2.2 + (i % 4) * 1.4) * (Math.min(width, height) / 720)
    const alpha = 0.12 + 0.16 * (0.5 + 0.5 * Math.sin(time * 1.8 + i))
    particles.push({ x, y, r: Math.max(1.2, r), alpha, accent: i % 3 === 0 })
  }
  return particles
}

export function drawStageParticles(ctx, time, width, height, palette, count = 22) {
  const particles = getStageParticles(time, width, height, count)
  ctx.save()
  for (const p of particles) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fillStyle = p.accent ? (palette.acc2 || palette.acc) : '#FFFFFF'
    ctx.globalAlpha = p.alpha
    ctx.fill()
  }
  ctx.restore()
}

export function drawShockwave(ctx, radius, progress, color, baseScale = 1) {
  if (progress <= 0 || progress >= 1) return
  const r = radius * (0.55 + progress * 1.15)
  const alpha = (1 - progress) * 0.72
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.strokeStyle = color
  ctx.globalAlpha *= alpha
  ctx.lineWidth = Math.max(1.5, (1 - progress) * 5 * baseScale)
  ctx.shadowColor = color
  ctx.shadowBlur = 14 * baseScale
  ctx.stroke()
  ctx.restore()
}

export function drawCardSheen(ctx, w, h, radius, sheenProgress) {
  if (sheenProgress < 0 || sheenProgress > 1) return
  ctx.save()
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(-w / 2 + r, -h / 2)
  ctx.arcTo(w / 2, -h / 2, w / 2, h / 2, r)
  ctx.arcTo(w / 2, h / 2, -w / 2, h / 2, r)
  ctx.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r)
  ctx.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r)
  ctx.closePath()
  ctx.clip()

  const bandX = -w * 0.8 + sheenProgress * w * 1.6
  const grad = ctx.createLinearGradient(bandX - w * 0.25, -h / 2, bandX + w * 0.25, h / 2)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.22)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.restore()
}

/**
 * Smooth After Effects camera rig with expoOut interpolation + subtle handheld float.
 */
export function computeCameraState(cameras = [], playhead = 0, sceneAttrs = {}) {
  const floatAmp = sceneAttrs.camFloat === '0' ? 0 : 0.0035
  const driftX = Math.sin(playhead * 1.1) * floatAmp
  const driftY = Math.cos(playhead * 0.85) * floatAmp

  if (!cameras.length) {
    return { x: 0.5 + driftX, y: 0.5 + driftY, zoom: 1, rz: 0 }
  }
  let previous = { x: 0.5, y: 0.5, zoom: 1, rz: 0 }
  for (let i = 0; i < cameras.length; i += 1) {
    const current = cameras[i]
    if (playhead < current.start) {
      return {
        x: previous.x + driftX,
        y: previous.y + driftY,
        zoom: previous.zoom,
        rz: previous.rz,
      }
    }
    if (playhead <= current.end) {
      const p = expoOut((playhead - current.start) / Math.max(0.001, current.end - current.start))
      return {
        x: previous.x + (current.x - previous.x) * p + driftX,
        y: previous.y + (current.y - previous.y) * p + driftY,
        zoom: previous.zoom + (current.zoom - previous.zoom) * p,
        rz: (previous.rz || 0) + ((current.rz || 0) - (previous.rz || 0)) * p,
      }
    }
    previous = current
  }
  return {
    x: previous.x + driftX,
    y: previous.y + driftY,
    zoom: previous.zoom,
    rz: previous.rz || 0,
  }
}
