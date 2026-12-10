import { drawProMotionIcon, resolveMotionIconKey } from './motionIcons'

/**
 * Catalog of built-in motion graphic widgets for `item` layers.
 * Used by the Editor `+` widget picker, RecipePreview, and videoExporter.
 */
export const MOTION_WIDGETS = [
  {
    id: 'progress.ring',
    label: 'Progress Ring',
    icon: 'percent',
    defaultSlots: '84%|TARGET REACHED',
    defaultW: 0.28,
    defaultH: 0.34,
  },
  {
    id: 'saas.statNumber',
    label: 'Stat Counter',
    icon: 'growth',
    defaultSlots: '$128K|MONTHLY REVENUE|+24%',
    defaultW: 0.34,
    defaultH: 0.28,
  },
  {
    id: 'grow.chart',
    label: 'Growth Chart',
    icon: 'chart',
    defaultSlots: 'GROWTH|+140%',
    defaultW: 0.38,
    defaultH: 0.3,
  },
  {
    id: 'badge.pill',
    label: 'Live Badge',
    icon: 'sparkles',
    defaultSlots: 'PRO TIP|NEW ENGINE',
    defaultW: 0.36,
    defaultH: 0.14,
  },
  {
    id: 'social.card',
    label: 'Creator Card',
    icon: 'chat',
    defaultSlots: '@arfacut|Motion Graphics Upgraded!',
    defaultW: 0.44,
    defaultH: 0.22,
  },
  {
    id: 'callout.box',
    label: 'Callout Box',
    icon: 'idea',
    defaultSlots: 'KEY INSIGHT|Use vector motion instead of plain emojis',
    defaultW: 0.46,
    defaultH: 0.22,
  },
  {
    id: 'edu.flowchart',
    label: 'Step Flow',
    icon: 'workflow',
    defaultSlots: 'SCRIPT|MOTION|EXPORT',
    defaultW: 0.44,
    defaultH: 0.24,
  },
  {
    id: 'health.pulse',
    label: 'Pulse Wave',
    icon: 'pulse',
    defaultSlots: 'ACTIVE PULSE',
    defaultW: 0.38,
    defaultH: 0.26,
  },
  {
    id: 'timeline.dots',
    label: 'Milestone Bar',
    icon: 'clock',
    defaultSlots: 'MILESTONE',
    defaultW: 0.4,
    defaultH: 0.22,
  },
]

/**
 * Interpolate numeric strings like "$128K", "99.4%", "1,250+" from 0 to target
 * based on normalized animation progress [0, 1].
 */
export function formatAnimatedStat(rawValue, progress = 1) {
  const str = String(rawValue || '99%').trim()
  const p = Math.max(0, Math.min(1, progress))
  if (p >= 0.995) return str
  const match = str.match(/^([^0-9-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/)
  if (!match) return str
  const [, prefix, numStr, suffix] = match
  const hasComma = numStr.includes(',')
  const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0
  const target = Number(numStr.replace(/,/g, ''))
  if (!Number.isFinite(target)) return str
  const eased = 1 - Math.pow(1 - p, 3)
  const val = target * eased
  let formatted = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val))
  if (hasComma) {
    const parts = formatted.split('.')
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    formatted = parts.join('.')
  }
  return `${prefix}${formatted}${suffix}`
}

function parseSlots(layer) {
  const raw = String(layer.content || '')
  const name = raw.split(/\s+/)[0] || 'item'
  const slotMatch = raw.match(/"([^"]*)"/)
  const slots =
    layer.slots && layer.slots.length ? layer.slots : slotMatch ? slotMatch[1].split('|') : []
  return { name, slots }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function drawGlassShell(ctx, boxW, boxH, palette, designScale, radiusOverride = null) {
  const w = Math.max(8, boxW)
  const h = Math.max(8, boxH)
  const radius = radiusOverride ?? 28 * designScale
  const depth = Math.max(3, 6 * designScale)

  // 3D extruded bottom lip + ambient shadow
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.58)'
  ctx.shadowBlur = 34 * designScale
  ctx.shadowOffsetY = 16 * designScale
  roundRectPath(ctx, -w / 2, -h / 2 + depth, w, h, radius)
  ctx.fillStyle = 'rgba(8,4,18,0.92)'
  ctx.fill()
  ctx.restore()

  // Main 3D glass face
  ctx.save()
  roundRectPath(ctx, -w / 2, -h / 2, w, h, radius)
  const bg = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
  bg.addColorStop(0, `${palette.acc}34`)
  bg.addColorStop(0.55, 'rgba(18,10,34,0.94)')
  bg.addColorStop(1, 'rgba(8,4,18,0.98)')
  ctx.fillStyle = bg
  ctx.fill()
  ctx.strokeStyle = `${palette.acc}88`
  ctx.lineWidth = Math.max(1, 1.8 * designScale)
  ctx.stroke()

  // Top bevel highlight
  ctx.clip()
  const sheen = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 + h * 0.34)
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.34)
  ctx.restore()
}

/**
 * Canvas 2D renderer for all Motion Graphic Widgets (`item` layers),
 * matching `RecipePreview.jsx` ItemGraphic.
 */
export function drawMotionWidget(ctx, layer, boxW, boxH, palette, options = {}) {
  const { progress = 1, designScale = 1, baseScale = 1 } = options
  const { name, slots } = parseSlots(layer)
  const draw = 1 - Math.pow(1 - Math.max(0, Math.min(1, progress * 1.25)), 3)

  const isChart = name === 'grow.chart' || name === 'fin.growth' || name === 'fin.compound'
  const isFlow = name === 'edu.flowchart' || name === 'biz.funnel'
  const isStat = name === 'saas.statNumber' || name === 'saas.glassCard'
  const isRing = name === 'progress.ring' || name === 'stat.ring'
  const isBadge = name === 'badge.pill' || name === 'cta.badge'
  const isSocial = name === 'social.card' || name === 'quote.card'
  const isCallout = name === 'callout.box' || name === 'alert.card'
  const isPulse = name === 'health.pulse'
  const isTimeline = name === 'timeline.dots'

  if (isBadge) {
    drawGlassShell(ctx, boxW, boxH, palette, designScale, boxH / 2)
    const iconSize = Math.min(boxH * 0.68, boxW * 0.22)
    ctx.save()
    ctx.translate(-boxW / 2 + iconSize * 0.78, 0)
    drawProMotionIcon(ctx, resolveMotionIconKey(slots[0] || name), iconSize, {
      accent: palette.acc,
      glow: 8 * baseScale,
    })
    ctx.restore()

    const title = (slots[0] || 'PRO TIP').toUpperCase()
    const sub = slots[1] ? String(slots[1]) : ''
    ctx.save()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#FFFFFF'
    const fs = Math.max(10, boxH * 0.3)
    ctx.font = `800 ${fs}px Sora, sans-serif`
    ctx.fillText(title, -boxW / 2 + iconSize * 1.45, sub ? -boxH * 0.13 : 0)
    if (sub) {
      ctx.fillStyle = palette.acc2 || palette.acc
      ctx.font = `700 ${Math.max(8, boxH * 0.2)}px Sora, sans-serif`
      ctx.fillText(sub, -boxW / 2 + iconSize * 1.45, boxH * 0.17)
    }
    ctx.restore()
    return
  }

  drawGlassShell(ctx, boxW, boxH, palette, designScale)

  if (isRing) {
    const rawPct = String(slots[0] || '84%')
    const numMatch = rawPct.match(/[\d.]+/)
    const pct = Math.max(0, Math.min(100, numMatch ? Number(numMatch[0]) : 84))
    const r = Math.min(boxW, boxH) * 0.28
    const cx = 0
    const cy = slots[1] ? -boxH * 0.08 : 0
    const lw = Math.max(4, r * 0.22)

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = lw
    ctx.stroke()

    const arcGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
    arcGrad.addColorStop(0, palette.acc)
    arcGrad.addColorStop(1, palette.acc2 || '#FFFFFF')
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pct / 100) * draw)
    ctx.strokeStyle = arcGrad
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.shadowColor = palette.acc
    ctx.shadowBlur = 14 * baseScale
    ctx.stroke()

    ctx.shadowBlur = 0
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `900 ${Math.max(12, r * 0.56)}px Sora, sans-serif`
    ctx.fillText(formatAnimatedStat(rawPct, draw), cx, cy)

    if (slots[1]) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.font = `700 ${Math.max(9, boxH * 0.08)}px Sora, sans-serif`
      ctx.fillText(String(slots[1]).toUpperCase(), 0, boxH * 0.34)
    }
    ctx.restore()
    return
  }

  if (isChart) {
    const padX = boxW * 0.1
    const padY = boxH * 0.16
    const chartW = boxW - padX * 2
    const chartH = boxH * 0.54
    const baseY = -boxH / 2 + padY + chartH
    const bars = [0.28, 0.48, 0.4, 0.7, 0.94]
    const step = chartW / bars.length
    const barW = step * 0.56

    ctx.save()
    bars.forEach((val, idx) => {
      const h = Math.max(3, val * chartH * draw)
      const x = -chartW / 2 + idx * step + (step - barW) / 2
      const y = baseY - h
      const g = ctx.createLinearGradient(0, y, 0, baseY)
      g.addColorStop(0, palette.acc2 || palette.acc)
      g.addColorStop(1, `${palette.acc}33`)
      roundRectPath(ctx, x, y, barW, h, 5 * designScale)
      ctx.fillStyle = g
      ctx.fill()
    })

    // Rising trend line
    const pts = bars.map((val, idx) => ({
      x: -chartW / 2 + idx * step + step / 2,
      y: baseY - val * chartH * 0.95 - 6 * designScale,
    }))
    ctx.beginPath()
    pts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y)
      else ctx.lineTo(pt.x, pt.y)
    })
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = Math.max(2, 3 * designScale)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = palette.acc
    ctx.shadowBlur = 10 * baseScale
    ctx.stroke()

    const last = pts[pts.length - 1]
    ctx.beginPath()
    ctx.arc(last.x, last.y, 4.5 * designScale, 0, Math.PI * 2)
    ctx.fillStyle = palette.acc
    ctx.fill()

    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = `800 ${Math.max(10, boxH * 0.1)}px Sora, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((slots[0] || name.replace(/\./g, ' ')).toUpperCase(), 0, boxH * 0.34)
    ctx.restore()
    return
  }

  if (isStat) {
    const valText = formatAnimatedStat(slots[0] || '99%', draw)
    const subText = (slots[1] || 'ACTIVE GROWTH').toUpperCase()
    const delta = slots[2] ? String(slots[2]) : ''

    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = palette.acc
    ctx.shadowColor = palette.acc
    ctx.shadowBlur = 18 * baseScale
    ctx.font = `900 ${Math.max(16, boxH * 0.32)}px Sora, sans-serif`
    ctx.fillText(valText, 0, delta ? -boxH * 0.12 : -boxH * 0.06)

    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    ctx.font = `700 ${Math.max(9, boxH * 0.09)}px Sora, sans-serif`
    ctx.fillText(subText, 0, delta ? boxH * 0.14 : boxH * 0.2)

    if (delta) {
      const pw = Math.max(54 * designScale, ctx.measureText(delta).width + 24 * designScale)
      const ph = boxH * 0.16
      roundRectPath(ctx, -pw / 2, boxH * 0.25, pw, ph, ph / 2)
      ctx.fillStyle = `${palette.acc}33`
      ctx.fill()
      ctx.fillStyle = palette.acc2 || '#FFFFFF'
      ctx.font = `800 ${Math.max(8, ph * 0.58)}px Sora, sans-serif`
      ctx.fillText(delta, 0, boxH * 0.25 + ph / 2)
    }
    ctx.restore()
    return
  }

  if (isSocial || isCallout) {
    const iconSize = Math.min(boxH * 0.56, boxW * 0.22)
    if (isCallout) {
      ctx.save()
      roundRectPath(ctx, -boxW / 2 + 8 * designScale, -boxH * 0.34, 5 * designScale, boxH * 0.68, 3 * designScale)
      ctx.fillStyle = palette.acc
      ctx.shadowColor = palette.acc
      ctx.shadowBlur = 12 * baseScale
      ctx.fill()
      ctx.restore()
    }
    ctx.save()
    ctx.translate(-boxW / 2 + iconSize * 0.9, 0)
    drawProMotionIcon(ctx, resolveMotionIconKey(slots[0] || (isSocial ? 'chat' : 'idea')), iconSize, {
      accent: palette.acc,
      glow: 8 * baseScale,
    })
    ctx.restore()

    const title = String(slots[0] || (isSocial ? '@arfacut' : 'KEY INSIGHT'))
    const body = String(slots[1] || (isSocial ? 'Motion graphics ready' : 'Highlight your key point here'))
    const textX = -boxW / 2 + iconSize * 1.6
    ctx.save()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = palette.acc2 || palette.acc
    ctx.font = `800 ${Math.max(10, boxH * 0.15)}px Sora, sans-serif`
    ctx.fillText(title, textX, -boxH * 0.16)

    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.font = `600 ${Math.max(9, boxH * 0.13)}px Sora, sans-serif`
    ctx.fillText(body.slice(0, 38), textX, boxH * 0.12)
    ctx.restore()
    return
  }

  if (isFlow) {
    const steps = (slots.length ? slots : ['INPUT', 'PROCESS', 'RESULT']).slice(0, 3)
    const nodeW = boxW * 0.24
    const nodeH = boxH * 0.36
    const gap = boxW * 0.08
    const totalW = steps.length * nodeW + (steps.length - 1) * gap
    ctx.save()
    steps.forEach((step, idx) => {
      const x = -totalW / 2 + idx * (nodeW + gap)
      const active = draw >= idx / steps.length
      roundRectPath(ctx, x, -nodeH / 2 - boxH * 0.05, nodeW, nodeH, 10 * designScale)
      ctx.fillStyle = active ? `${palette.acc}44` : 'rgba(255,255,255,0.06)'
      ctx.fill()
      ctx.strokeStyle = active ? palette.acc : 'rgba(255,255,255,0.22)'
      ctx.lineWidth = Math.max(1, 1.5 * designScale)
      ctx.stroke()

      ctx.fillStyle = '#FFFFFF'
      ctx.font = `800 ${Math.max(8, boxH * 0.1)}px Sora, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(step).slice(0, 10).toUpperCase(), x + nodeW / 2, -boxH * 0.05)

      if (idx < steps.length - 1) {
        ctx.beginPath()
        ctx.moveTo(x + nodeW + 2 * designScale, -boxH * 0.05)
        ctx.lineTo(x + nodeW + gap - 2 * designScale, -boxH * 0.05)
        ctx.strokeStyle = palette.acc2 || palette.acc
        ctx.lineWidth = Math.max(1.5, 2 * designScale)
        ctx.stroke()
      }
    })
    ctx.restore()
    return
  }

  if (isPulse) {
    const pw = boxW * 0.78
    const ph = boxH * 0.4
    const pts = [
      [0, 0],
      [0.24, 0],
      [0.34, -0.42],
      [0.44, 0.45],
      [0.54, -0.5],
      [0.64, 0.2],
      [0.74, 0],
      [1, 0],
    ]
    ctx.save()
    ctx.beginPath()
    const count = Math.max(2, Math.ceil(pts.length * draw))
    for (let i = 0; i < count; i += 1) {
      const [px, py] = pts[i]
      const x = -pw / 2 + px * pw
      const y = py * ph - boxH * 0.06
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = palette.acc2 || palette.acc
    ctx.lineWidth = Math.max(2, 3.5 * designScale)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = palette.acc
    ctx.shadowBlur = 12 * baseScale
    ctx.stroke()

    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    ctx.font = `800 ${Math.max(9, boxH * 0.1)}px Sora, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((slots[0] || 'PULSE').toUpperCase(), 0, boxH * 0.32)
    ctx.restore()
    return
  }

  if (isTimeline) {
    const lineW = boxW * 0.74
    const y = -boxH * 0.06
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-lineW / 2, y)
    ctx.lineTo(lineW / 2, y)
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.lineWidth = Math.max(2, 3 * designScale)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(-lineW / 2, y)
    ctx.lineTo(-lineW / 2 + lineW * draw, y)
    ctx.strokeStyle = palette.acc
    ctx.lineWidth = Math.max(2, 3.5 * designScale)
    ctx.stroke()

    ;[0, 0.5, 1].forEach((stop) => {
      const active = draw >= stop
      const cx = -lineW / 2 + stop * lineW
      ctx.beginPath()
      ctx.arc(cx, y, (active ? 7 : 5) * designScale, 0, Math.PI * 2)
      ctx.fillStyle = active ? palette.acc : 'rgba(255,255,255,0.3)'
      ctx.fill()
    })

    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = `800 ${Math.max(9, boxH * 0.1)}px Sora, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((slots[0] || 'TIMELINE').toUpperCase(), 0, boxH * 0.3)
    ctx.restore()
    return
  }

  // Default Pro Item Card
  const iconSize = Math.min(boxW, boxH) * 0.44
  ctx.save()
  ctx.translate(0, -boxH * 0.12)
  drawProMotionIcon(ctx, resolveMotionIconKey(name), iconSize, {
    accent: palette.acc,
    glow: 10 * baseScale,
  })
  ctx.restore()

  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.font = `800 ${Math.max(10, boxH * 0.1)}px Sora, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((slots[0] || name.replace(/\./g, ' ')).toUpperCase(), 0, boxH * 0.31)
  ctx.restore()
}
