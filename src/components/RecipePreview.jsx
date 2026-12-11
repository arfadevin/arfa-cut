import { useEffect, useMemo, useRef, useState } from 'react'
import {
  computeAEMotion,
  computeCameraState,
  getKineticWordTokens,
  getStageParticles,
} from '../data/aeMotionEngine'
import { resolveMotionIconKey } from '../data/motionIcons'
import { formatAnimatedStat } from '../data/motionWidgets'
import { MotionIcon } from './MotionIcon'

const THEMES = {
  pink: {
    acc: '#FF2E88', acc2: '#FF7AB6', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)',
    dim: 'rgba(255,255,255,0.34)', dark: '#12040C', track: 'rgba(255,255,255,0.16)',
    surf: '#1E1120', second: '#B03A74', warn: '#FF4D6D', cardline: 'rgba(255,255,255,0.16)',
    bg: '#0B0610', bg2: '#250B1E', glow: '#FF2E88',
  },
  cyan: {
    acc: '#22D3EE', acc2: '#67E8F9', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)',
    dim: 'rgba(255,255,255,0.34)', dark: '#04141A', track: 'rgba(255,255,255,0.16)',
    surf: '#071B23', second: '#0E7490', warn: '#FF4D6D', cardline: 'rgba(255,255,255,0.16)',
    bg: '#04090F', bg2: '#06222B', glow: '#22D3EE',
  },
  purple: {
    acc: '#A78BFA', acc2: '#C4B5FD', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)',
    dim: 'rgba(255,255,255,0.34)', dark: '#100820', track: 'rgba(255,255,255,0.16)',
    surf: '#150F28', second: '#6D28D9', warn: '#FF4D6D', cardline: 'rgba(255,255,255,0.16)',
    bg: '#07060F', bg2: '#1B1033', glow: '#A78BFA',
  },
  emerald: {
    acc: '#34D399', acc2: '#6EE7B7', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)',
    dim: 'rgba(255,255,255,0.34)', dark: '#04140D', track: 'rgba(255,255,255,0.16)',
    surf: '#071A13', second: '#047857', warn: '#FF4D6D', cardline: 'rgba(255,255,255,0.16)',
    bg: '#040B08', bg2: '#06251A', glow: '#34D399',
  },
  amber: {
    acc: '#F59E0B', acc2: '#FCD34D', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.62)',
    dim: 'rgba(255,255,255,0.34)', dark: '#170E02', track: 'rgba(255,255,255,0.16)',
    surf: '#1D1408', second: '#B45309', warn: '#FF4D6D', cardline: 'rgba(255,255,255,0.16)',
    bg: '#0C0803', bg2: '#2A1B06', glow: '#F59E0B',
  },
}

const PRESETS = {
  'title.hero': { font: 'display', weight: 800, size: 120, color: '$ink' },
  'title.neon': { font: 'display', weight: 800, size: 84, color: '$ink' },
  'title.accent': { font: 'display', weight: 800, size: 90, color: '$acc', glow: true },
  'sub.muted': { font: 'sans', weight: 600, size: 40, color: '$muted' },
  'label.ink': { font: 'sans', weight: 700, size: 30, color: '$ink' },
  'label.dark': { font: 'sans', weight: 700, size: 30, color: '$dark' },
  'card.glass': { surface: 'card' },
  'card.hero': { surface: 'hero' },
  'card.warn': { surface: 'warn' },
  'chip.glass': { surface: 'chip' },
  'disc.icon': { surface: 'disc' },
  'disc.hero': { surface: 'hdisc' },
  'pill.accent': { surface: 'pill', color: '$acc' },
  'pill.warn': { surface: 'pill', color: '$warn' },
  'pill.field': { surface: 'field' },
  'line.accent': { surface: 'line', color: '$acc' },
  'ring.soft': { surface: 'ring', color: '$muted' },
  'stamp.accent': { surface: 'stamp', color: '$acc' },
}


function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function easeOut(value) {
  return 1 - Math.pow(1 - clamp(value, 0, 1), 3)
}

function easeInOut(value) {
  const t = clamp(value, 0, 1)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function tokenColor(token, palette) {
  if (!token) return palette.ink
  if (token.startsWith('$')) return palette[token.slice(1)] || palette.ink
  return token
}

function gradientFor(token, palette) {
  switch (token) {
    case '$card':
      return `linear-gradient(150deg, rgba(255,255,255,0.16), rgba(255,255,255,0.04) 55%, rgba(0,0,0,0.28))`
    case '$hero':
      return `linear-gradient(150deg, ${palette.acc}55, ${palette.bg2} 55%, rgba(0,0,0,0.5))`
    case '$disc':
      return `linear-gradient(150deg, rgba(255,255,255,0.22), rgba(255,255,255,0.05))`
    case '$hdisc':
      return `radial-gradient(circle at 32% 24%, ${palette.acc2}, ${palette.acc} 48%, ${palette.bg2} 100%)`
    case '$warnp':
      return `linear-gradient(150deg, ${palette.warn}44, rgba(0,0,0,0.4))`
    default:
      return token
  }
}

function parseKeys(raw) {
  if (!raw) return null
  const tracks = {}
  raw.split(';').forEach((chunk) => {
    const separator = chunk.indexOf(':')
    if (separator === -1) return
    const prop = chunk.slice(0, separator).trim()
    const points = chunk
      .slice(separator + 1)
      .split(',')
      .map((pair) => {
        const [time, value] = pair.split('=')
        return { t: Number(time), v: Number(value) }
      })
      .filter((point) => Number.isFinite(point.t) && Number.isFinite(point.v))
      .sort((a, b) => a.t - b.t)
    if (points.length) tracks[prop] = points
  })
  return Object.keys(tracks).length ? tracks : null
}

function sampleTrack(points, time) {
  if (!points || !points.length) return null
  if (time <= points[0].t) return points[0].v
  if (time >= points[points.length - 1].t) return points[points.length - 1].v
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index]
    const b = points[index + 1]
    if (time >= a.t && time <= b.t) {
      const p = (time - a.t) / Math.max(0.001, b.t - a.t)
      return a.v + (b.v - a.v) * easeInOut(p)
    }
  }
  return points[points.length - 1].v
}

function resolveStyle(attrs) {
  const style = {}
  if (attrs.use) {
    attrs.use.split(',').forEach((name) => {
      Object.assign(style, PRESETS[name] || {})
    })
  }
  return style
}

function attrPos(layer) {
  const attrs = layer.attrs || {}
  const parts = attrs.pos !== undefined ? String(attrs.pos).split(',') : []
  const x = Number(parts[0])
  const y = Number(parts[1])
  return {
    x: Number.isFinite(x) ? x : 0.5,
    y: Number.isFinite(y) ? y : 0.5,
  }
}

function motionFor(layer, time) {
  const attrs = layer.attrs || {}
  const ae = computeAEMotion(layer, time)
  let { opacity, tx, ty, scale, rot, rotX, rotY, clip, blur, shockwave, sheenProgress } = ae

  const keys = parseKeys(attrs.keys)
  if (keys) {
    const keyX = sampleTrack(keys.x, time)
    const keyY = sampleTrack(keys.y, time)
    const keyScale = sampleTrack(keys.scale, time)
    const keyOpacity = sampleTrack(keys.opacity, time)
    const keyRot = sampleTrack(keys.rot, time)
    const keyBlur = sampleTrack(keys.blur, time)
    if (keyScale !== null) scale *= keyScale
    if (keyOpacity !== null) opacity *= keyOpacity
    if (keyRot !== null) rot += keyRot
    if (keyBlur !== null) blur += keyBlur
    if (keyX !== null || keyY !== null) {
      return {
        opacity, tx, ty, scale, rot, rotX, rotY, clip, blur, shockwave, sheenProgress,
        keyPos: { x: keyX, y: keyY },
      }
    }
  }

  return { opacity, tx, ty, scale, rot, rotX, rotY, clip, blur, shockwave, sheenProgress }
}

/**
 * Resolve a layer's pose at `time`, riding its parent when the recipe links one.
 * Riders keep their own opacity and entrances; they only inherit the parent's
 * move, rotation and scale (per the Arfa Cut recipe spec).
 */
function poseFor(layer, time, byName, depth = 0) {
  const motion = motionFor(layer, time)
  const base = attrPos(layer)
  let x = motion.keyPos?.x ?? base.x
  let y = motion.keyPos?.y ?? base.y
  let scale = motion.scale
  let rot = motion.rot
  let tx = motion.tx
  let ty = motion.ty

  const parentName = layer.attrs?.parent
  if (parentName && depth < 4) {
    const parent = byName.get(parentName)
    if (parent) {
      const p = poseFor(parent, time, byName, depth + 1)
      const pBase = attrPos(parent)
      const dx = (x - pBase.x) * p.scale
      const dy = (y - pBase.y) * p.scale
      const rad = (p.rot * Math.PI) / 180
      x = p.x + dx * Math.cos(rad) - dy * Math.sin(rad)
      y = p.y + dx * Math.sin(rad) + dy * Math.cos(rad)
      scale *= p.scale
      rot += p.rot
      tx += p.tx
      ty += p.ty
    }
  }

  return { ...motion, x, y, scale, rot, tx, ty }
}

function shapeBackground(attrs, preset, palette) {
  const surface = preset.surface
  if (attrs.grad) {
    const [hi, lo] = attrs.grad.split(',')
    return `linear-gradient(150deg, ${tokenColor(hi, palette)}, ${tokenColor(lo, palette)})`
  }
  if (attrs.gradr) {
    const [hi, lo] = attrs.gradr.split(',')
    return `radial-gradient(circle at 35% 25%, ${tokenColor(hi, palette)}, ${tokenColor(lo, palette)})`
  }
  if (attrs.color) return tokenColor(attrs.color, palette)
  if (surface === 'card') return gradientFor('$card', palette)
  if (surface === 'hero') return gradientFor('$hero', palette)
  if (surface === 'warn') return gradientFor('$warnp', palette)
  if (surface === 'hdisc') return gradientFor('$hdisc', palette)
  if (surface === 'disc') return gradientFor('$disc', palette)
  if (surface === 'chip' || surface === 'field') return gradientFor('$card', palette)
  if (surface === 'pill' || surface === 'line') {
    return preset.color ? tokenColor(preset.color, palette) : palette.acc
  }
  return 'rgba(255,255,255,0.12)'
}

function Shape({ layer, preset, palette, style, progress = 1 }) {
  const attrs = layer.attrs || {}
  const kind = layer.content || 'rect'
  const surface = preset.surface
  const outline = !attrs.color && !attrs.grad && !attrs.gradr && (attrs.stroke || surface === 'stamp')
  const radiusAttr = attrs.radius !== undefined ? Number(attrs.radius) : undefined
  const strokeColor = tokenColor(attrs.color || attrs.strokeColor || preset.color || '$acc', palette)
  const draw = easeOut(clamp(progress * 1.35, 0, 1))

  if (kind === 'arrow' || kind === 'arrowCurved') {
    const sw = Math.max(4, (Number(attrs.stroke) || 10) * style.scale)
    const d =
      kind === 'arrowCurved'
        ? 'M 14 78 Q 48 16 86 24'
        : 'M 10 50 L 84 50'
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          width: style.width,
          height: style.height,
          overflow: 'visible',
          filter: `drop-shadow(0 0 ${12 * style.scale}px ${strokeColor}88)`,
        }}
      >
        <defs>
          <linearGradient id={`arr-${layer.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.acc2 || strokeColor} />
            <stop offset="100%" stopColor={strokeColor} />
          </linearGradient>
        </defs>
        <path
          d={d}
          fill="none"
          stroke={`url(#arr-${layer.id})`}
          strokeWidth={sw / Math.max(0.25, style.scale * 2.2)}
          strokeLinecap="round"
          strokeDasharray="140"
          strokeDashoffset={140 * (1 - draw)}
        />
        <path
          d={kind === 'arrowCurved' ? 'M 74 14 L 90 25 L 76 38' : 'M 68 30 L 90 50 L 68 70'}
          fill="none"
          stroke={strokeColor}
          strokeWidth={sw / Math.max(0.25, style.scale * 2.2)}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ opacity: draw > 0.65 ? (draw - 0.65) / 0.35 : 0 }}
        />
      </svg>
    )
  }

  if (kind === 'chart' || kind === 'graph' || kind === 'bar') {
    const bars = [0.34, 0.56, 0.48, 0.78, 0.96]
    return (
      <svg
        viewBox="0 0 160 100"
        style={{
          width: style.width,
          height: style.height,
          overflow: 'visible',
          filter: `drop-shadow(0 ${8 * style.scale}px ${18 * style.scale}px rgba(0,0,0,0.45))`,
        }}
      >
        <defs>
          <linearGradient id={`bar-${layer.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.acc2 || strokeColor} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.45" />
          </linearGradient>
        </defs>
        {bars.map((val, idx) => {
          const h = val * 70 * draw
          const x = 14 + idx * 28
          return (
            <rect
              key={idx}
              x={x}
              y={88 - h}
              width="18"
              height={Math.max(2, h)}
              rx="5"
              fill={`url(#bar-${layer.id})`}
            />
          )
        })}
        <path
          d="M 22 66 L 50 48 L 78 54 L 106 30 L 134 14"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="180"
          strokeDashoffset={180 * (1 - draw)}
        />
        <circle cx="134" cy="14" r="4.5" fill={palette.acc2 || '#FFF'} style={{ opacity: draw }} />
      </svg>
    )
  }

  let radius = 26 * style.scale
  if (kind === 'circle' || kind === 'ring' || kind === 'star' || kind === 'burst') radius = '50%'
  else if (kind === 'pill') radius = 999
  else if (radiusAttr !== undefined) radius = radiusAttr <= 1 ? `${radiusAttr * 100}%` : radiusAttr * style.scale
  else if (surface === 'card' || surface === 'hero' || surface === 'warn') radius = 34 * style.scale
  else if (surface === 'pill' || surface === 'field' || surface === 'line') radius = 999
  else if (surface === 'stamp') radius = 20 * style.scale

  const isRounded3D =
    !outline &&
    ['rect', 'pill', 'card', 'chip', 'field'].includes(kind) &&
    kind !== 'line'

  const background = outline ? 'transparent' : shapeBackground(attrs, preset, palette)
  const border = outline
    ? `${Math.max(2, (Number(attrs.stroke) || 5) * style.scale)}px solid ${tokenColor(attrs.strokeColor || preset.color || '$acc', palette)}`
    : isRounded3D
      ? `${Math.max(1, 1.5 * style.scale)}px solid ${palette.acc}66`
      : 'none'

  const clipPaths = {
    triangle: 'polygon(50% 0%, 100% 100%, 0% 100%)',
    diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
    pentagon: 'polygon(50% 0%, 100% 38%, 81% 100%, 19% 100%, 0% 38%)',
    hexagon: 'polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)',
    octagon: 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)',
    star: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
    burst: 'polygon(50% 0%, 60% 16%, 78% 8%, 78% 27%, 98% 32%, 84% 48%, 98% 64%, 78% 70%, 82% 90%, 62% 82%, 50% 100%, 38% 82%, 18% 90%, 22% 70%, 2% 64%, 16% 48%, 2% 32%, 22% 27%, 22% 8%, 40% 16%)',
    chevron: 'polygon(0% 15%, 42% 50%, 0% 85%, 22% 85%, 64% 50%, 22% 15%)',
    bubble: 'polygon(6% 0%, 94% 0%, 100% 8%, 100% 78%, 94% 86%, 42% 86%, 26% 100%, 28% 86%, 6% 86%, 0% 78%, 0% 8%)',
    heart: 'path("M50 88 C20 68 4 52 4 32 C4 16 16 6 30 6 C39 6 47 11 50 18 C53 11 61 6 70 6 C84 6 96 16 96 32 C96 52 80 68 50 88 Z")',
  }

  let clipPath = clipPaths[kind]
  let transform = ''
  if (kind === 'diamond') transform = 'rotate(45deg)'
  if (kind === 'heart') {
    clipPath = undefined
  }
  if (kind === 'line') {
    transform = `scaleX(${draw})`
  }

  const glow = Number(attrs.glow) || 0
  const depth3DShadow = `0 ${6 * style.scale}px 0 rgba(8,4,18,0.82), 0 ${18 * style.scale}px ${38 * style.scale}px rgba(0,0,0,0.55), inset 0 ${1.5 * style.scale}px 0 rgba(255,255,255,0.28), inset 0 -${3 * style.scale}px 0 rgba(0,0,0,0.32)`
  const shadow = preset.surface === 'hdisc'
    ? `0 0 ${42 * style.scale}px ${palette.acc}88, inset 0 ${2 * style.scale}px ${8 * style.scale}px rgba(255,255,255,0.28)`
    : isRounded3D || preset.surface === 'card' || preset.surface === 'hero'
      ? depth3DShadow
      : undefined

  return (
    <div
      style={{
        width: style.width,
        height: style.height,
        borderRadius: kind === 'diamond' ? 12 : radius,
        background,
        border,
        clipPath: clipPath && !kind.startsWith('heart') ? clipPath : undefined,
        transform: transform || undefined,
        boxShadow: glow > 0
          ? `0 0 ${36 * glow * style.scale}px ${palette.acc}AA${shadow ? `, ${shadow}` : ''}`
          : shadow,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: tokenColor(attrs.color || '$ink', palette),
        fontSize: Math.max(10, 56 * style.scale),
        fontWeight: 800,
        overflow: 'hidden',
      }}
    >
      {kind === 'plus' ? '+' : null}
      {kind === 'check' ? '✓' : null}
      {kind === 'heart' ? <span style={{ fontSize: 60 * style.scale }}>♥</span> : null}
      {kind === 'ring' ? (
        <span
          style={{
            position: 'absolute',
            inset: `${Math.max(2, (Number(attrs.thick) || 0.02) * Math.min(style.widthPx, style.heightPx))}px`,
            borderRadius: '50%',
            border: `${Math.max(2, (Number(attrs.thick) || 0.02) * Math.min(style.widthPx, style.heightPx) * 2)}px solid ${tokenColor(attrs.color || '$acc', palette)}`,
          }}
        />
      ) : null}
    </div>
  )
}

function ItemGraphic({ layer, palette, style, progress = 1 }) {
  const raw = layer.content || ''
  const name = raw.split(/\s+/)[0] || 'item'
  const slotMatch = raw.match(/"([^"]*)"/)
  const slots =
    layer.slots && layer.slots.length ? layer.slots : slotMatch ? slotMatch[1].split('|') : []
  const iconKey = resolveMotionIconKey(name)
  const draw = easeOut(clamp(progress * 1.25, 0, 1))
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
    const badgeIconSize = Math.max(18, Math.min(style.heightPx * 0.68, style.widthPx * 0.22))
    return (
      <div
        style={{
          width: style.width,
          height: style.height,
          borderRadius: 9999,
          background: `linear-gradient(145deg, ${palette.acc}30, rgba(18,10,34,0.9) 55%, rgba(9,4,20,0.95))`,
          border: `${Math.max(1, 2 * style.scale)}px solid ${palette.acc}88`,
          boxShadow: `0 ${14 * style.scale}px ${32 * style.scale}px rgba(0,0,0,0.48), 0 0 ${24 * style.scale}px ${palette.acc}33, inset 0 1px 0 rgba(255,255,255,0.24)`,
          display: 'flex',
          alignItems: 'center',
          gap: 14 * style.scale,
          padding: `0 ${18 * style.scale}px`,
          color: palette.ink,
          overflow: 'hidden',
          fontFamily: '"Sora", "Space Grotesk", system-ui, sans-serif',
        }}
      >
        <MotionIcon
          name={resolveMotionIconKey(slots[0] || name)}
          variant="pro"
          size={badgeIconSize}
          accent={palette.acc}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: Math.max(10, style.heightPx * 0.3), fontWeight: 800, letterSpacing: 0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {(slots[0] || 'PRO TIP').toUpperCase()}
          </div>
          {slots[1] && (
            <div style={{ fontSize: Math.max(8, style.heightPx * 0.2), fontWeight: 700, color: palette.acc2 || palette.acc, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {slots[1]}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (isSocial || isCallout) {
    const cardIconSize = Math.max(20, Math.min(style.heightPx * 0.56, style.widthPx * 0.22))
    return (
      <div
        style={{
          position: 'relative',
          width: style.width,
          height: style.height,
          borderRadius: 28 * style.scale,
          background: `linear-gradient(145deg, ${palette.acc}28, rgba(18,10,34,0.92) 55%, rgba(9,4,20,0.95))`,
          border: `${Math.max(1, 2 * style.scale)}px solid ${palette.acc}88`,
          boxShadow: `0 ${18 * style.scale}px ${40 * style.scale}px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.22)`,
          display: 'flex',
          alignItems: 'center',
          gap: 16 * style.scale,
          padding: `0 ${22 * style.scale}px`,
          color: palette.ink,
          overflow: 'hidden',
          fontFamily: '"Sora", "Space Grotesk", system-ui, sans-serif',
        }}
      >
        {isCallout && (
          <div
            style={{
              position: 'absolute',
              left: 8 * style.scale,
              top: '16%',
              bottom: '16%',
              width: Math.max(3, 5 * style.scale),
              borderRadius: 4,
              background: palette.acc,
              boxShadow: `0 0 ${12 * style.scale}px ${palette.acc}`,
            }}
          />
        )}
        <MotionIcon
          name={resolveMotionIconKey(slots[0] || (isSocial ? 'chat' : 'idea'))}
          variant="pro"
          size={cardIconSize}
          accent={palette.acc}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: Math.max(10, style.heightPx * 0.15), fontWeight: 800, color: palette.acc2 || palette.acc }}>
            {slots[0] || (isSocial ? '@arfacut' : 'KEY INSIGHT')}
          </div>
          <div style={{ marginTop: 4 * style.scale, fontSize: Math.max(9, style.heightPx * 0.13), fontWeight: 600, color: 'rgba(255,255,255,0.9)', lineHeight: 1.25 }}>
            {slots[1] || (isSocial ? 'Motion graphics ready' : 'Highlight your key point here')}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        width: style.width,
        height: style.height,
        borderRadius: 34 * style.scale,
        background: `linear-gradient(150deg, ${palette.acc}30, rgba(18,10,34,0.88) 55%, rgba(9,4,20,0.92))`,
        border: `${Math.max(1, 2 * style.scale)}px solid ${palette.acc}77`,
        boxShadow: `0 ${24 * style.scale}px ${50 * style.scale}px rgba(0,0,0,0.5), 0 0 ${32 * style.scale}px ${palette.acc}33, inset 0 1px 0 rgba(255,255,255,0.22)`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12 * style.scale,
        padding: 22 * style.scale,
        color: palette.ink,
        overflow: 'hidden',
        fontFamily: '"Sora", "Space Grotesk", system-ui, sans-serif',
      }}
    >
      {isChart ? (
        <svg viewBox="0 0 220 110" style={{ width: '88%', height: '54%', overflow: 'visible' }}>
          <defs>
            <linearGradient id={`ig-${layer.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={palette.acc2} />
              <stop offset="100%" stopColor={palette.acc} stopOpacity="0.25" />
            </linearGradient>
          </defs>
          {[0.28, 0.48, 0.4, 0.7, 0.94].map((val, idx) => {
            const h = val * 76 * draw
            return (
              <rect
                key={idx}
                x={14 + idx * 40}
                y={96 - h}
                width="24"
                height={Math.max(3, h)}
                rx="6"
                fill={`url(#ig-${layer.id})`}
              />
            )
          })}
          <path
            d="M 24 72 L 64 52 L 104 58 L 144 30 L 184 12"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="240"
            strokeDashoffset={240 * (1 - draw)}
          />
          <path
            d="M 172 10 L 186 11 L 182 24"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ opacity: draw > 0.7 ? 1 : 0 }}
          />
        </svg>
      ) : isFlow ? (
        <svg viewBox="0 0 240 80" style={{ width: '90%', height: '42%', overflow: 'visible' }}>
          {[24, 120, 216].map((cx, i) => (
            <g key={cx}>
              {i < 2 && (
                <line
                  x1={cx + 22}
                  y1="40"
                  x2={cx + 74}
                  y2="40"
                  stroke={palette.acc2}
                  strokeWidth="3"
                  strokeDasharray="60"
                  strokeDashoffset={60 * (1 - draw)}
                />
              )}
              <circle
                cx={cx}
                cy="40"
                r={18 * (0.6 + 0.4 * draw)}
                fill={i === 2 ? palette.acc : 'rgba(255,255,255,0.12)'}
                stroke={palette.acc2}
                strokeWidth="2.5"
              />
              <text
                x={cx}
                y="45"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="13"
                fontWeight="800"
              >
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      ) : isRing ? (
        (() => {
          const rawPct = String(slots[0] || '84%')
          const numMatch = rawPct.match(/[\d.]+/)
          const pct = Math.max(0, Math.min(100, numMatch ? Number(numMatch[0]) : 84))
          const ringR = 38
          const circ = 2 * Math.PI * ringR
          return (
            <div style={{ position: 'relative', width: '58%', aspectRatio: '1 / 1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)', overflow: 'visible' }}>
                <defs>
                  <linearGradient id={`ring-${layer.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={palette.acc} />
                    <stop offset="100%" stopColor={palette.acc2 || '#FFFFFF'} />
                  </linearGradient>
                </defs>
                <circle cx="50" cy="50" r={ringR} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r={ringR}
                  fill="none"
                  stroke={`url(#ring-${layer.id})`}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={circ * (1 - (pct / 100) * draw)}
                  style={{ filter: `drop-shadow(0 0 6px ${palette.acc})` }}
                />
              </svg>
              <div
                style={{
                  position: 'absolute',
                  fontSize: Math.max(12, Math.min(style.widthPx, style.heightPx) * 0.16),
                  fontWeight: 900,
                  color: '#FFFFFF',
                }}
              >
                {formatAnimatedStat(rawPct, draw)}
              </div>
            </div>
          )
        })()
      ) : isStat ? (
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: Math.max(22, 64 * style.scale),
              fontWeight: 800,
              letterSpacing: '-0.03em',
              background: `linear-gradient(135deg, #FFFFFF, ${palette.acc2})`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            {formatAnimatedStat(slots[0] || '+240%', draw)}
          </div>
        </div>
      ) : isPulse ? (
        <svg viewBox="0 0 220 70" style={{ width: '90%', height: '40%', overflow: 'visible' }}>
          <path
            d="M 5 38 L 55 38 L 74 14 L 94 58 L 116 10 L 136 46 L 152 38 L 215 38"
            fill="none"
            stroke={palette.acc2}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="320"
            strokeDashoffset={320 * (1 - draw)}
          />
        </svg>
      ) : isTimeline ? (
        <svg viewBox="0 0 220 50" style={{ width: '90%', height: '32%', overflow: 'visible' }}>
          <line x1="20" y1="25" x2={20 + 180 * draw} y2="25" stroke={palette.acc} strokeWidth="4" strokeLinecap="round" />
          {[20, 80, 140, 200].map((cx, i) => (
            <circle
              key={cx}
              cx={cx}
              cy="25"
              r={draw > i * 0.25 ? 8 : 4}
              fill={draw > i * 0.25 ? '#FFFFFF' : 'rgba(255,255,255,0.25)'}
            />
          ))}
        </svg>
      ) : (
        <MotionIcon
          name={iconKey}
          variant="pro"
          size={Math.max(22, Math.min(style.widthPx, style.heightPx) * 0.42)}
          accent={palette.acc}
        />
      )}
      <div style={{ fontSize: Math.max(9, 24 * style.scale), fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', color: palette.muted }}>
        {name.replace(/\./g, ' ')}
      </div>
      <div style={{ display: 'flex', gap: 8 * style.scale, flexWrap: 'wrap', justifyContent: 'center' }}>
        {slots.slice(isStat || isRing ? 1 : 0, 4).map((slot, index) => (
          <span
            key={`${slot}-${index}`}
            style={{
              borderRadius: 999,
              padding: `${6 * style.scale}px ${14 * style.scale}px`,
              background: index === 0 ? palette.acc : 'rgba(255,255,255,0.14)',
              color: index === 0 ? palette.dark : palette.ink,
              fontSize: Math.max(8, 20 * style.scale),
              fontWeight: 800,
              maxWidth: style.widthPx * 0.8,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {slot}
          </span>
        ))}
      </div>
    </div>
  )
}

function ImageLayer({ layer, palette, style, src }) {
  const name = layer.content || 'image'
  const clean = name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')
  const useFrame = layer.attrs?.frame !== 'none'
  const frameRadius = 26 * style.scale
  const frameShadow = `0 ${6 * style.scale}px 0 rgba(8,4,18,0.85), 0 ${18 * style.scale}px ${36 * style.scale}px rgba(0,0,0,0.55), inset 0 ${1.5 * style.scale}px 0 rgba(255,255,255,0.26), inset 0 -${3 * style.scale}px 0 rgba(0,0,0,0.34)`

  if (src) {
    if (!useFrame) {
      return (
        <img
          src={src}
          alt={clean}
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            filter: `drop-shadow(0 ${10 * style.scale}px ${22 * style.scale}px rgba(0,0,0,0.5))`,
            pointerEvents: 'none',
          }}
        />
      )
    }
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: frameRadius,
          background: `linear-gradient(155deg, ${palette.acc}28 0%, rgba(22,12,42,0.92) 55%, rgba(8,4,18,0.96) 100%)`,
          border: `${Math.max(1, 1.5 * style.scale)}px solid ${palette.acc}66`,
          boxShadow: frameShadow,
          padding: 8 * style.scale,
          boxSizing: 'border-box',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={src}
          alt={clean}
          draggable={false}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            borderRadius: Math.max(8, frameRadius - 6 * style.scale),
            pointerEvents: 'none',
          }}
        />
      </div>
    )
  }

  return (
    <div
      style={{
        width: style.width,
        height: style.height,
        borderRadius: frameRadius,
        background: `linear-gradient(155deg, ${palette.acc}26, rgba(22,12,42,0.9) 55%, rgba(8,4,18,0.95))`,
        border: `${Math.max(1, 1.5 * style.scale)}px solid ${palette.acc}55`,
        boxShadow: frameShadow,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: palette.muted,
        gap: 6 * style.scale,
        padding: 12 * style.scale,
        boxSizing: 'border-box',
        overflow: 'hidden',
        textAlign: 'center',
      }}
    >
      <span style={{ fontSize: Math.max(14, Math.min(style.widthPx, style.heightPx) * 0.2) }}>🖼️</span>
      <span
        style={{
          fontSize: Math.max(7, 17 * style.scale),
          fontWeight: 700,
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {clean}
      </span>
      <span style={{ fontSize: Math.max(6, 12 * style.scale), opacity: 0.7, letterSpacing: 0.5 }}>
        IMPORT IN ASSETS
      </span>
    </div>
  )
}

function VideoLayer({ layer, palette, style }) {
  const name = layer.content || 'video'
  const isFace = /face/i.test(name)
  return (
    <div
      style={{
        width: style.width,
        height: style.height,
        borderRadius: 18 * style.scale,
        overflow: 'hidden',
        background: isFace
          ? `radial-gradient(circle at 50% 34%, ${palette.acc}33, rgba(20,16,24,0.9) 52%, #050508)`
          : `linear-gradient(150deg, ${palette.acc}30, ${palette.bg2}, #050508)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: `${Math.max(1, 2 * style.scale)}px solid rgba(255,255,255,0.14)`,
      }}
    >
      {isFace ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 * style.scale }}>
          <div
            style={{
              width: Math.min(style.widthPx, style.heightPx) * 0.2,
              height: Math.min(style.widthPx, style.heightPx) * 0.2,
              borderRadius: '50%',
              background: `linear-gradient(150deg, ${palette.acc}, ${palette.bg2})`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: Math.min(style.widthPx, style.heightPx) * 0.1,
            }}
          >
            👤
          </div>
          <span style={{ color: palette.muted, fontSize: 20 * style.scale, fontWeight: 700, letterSpacing: 2 }}>
            FACECAM
          </span>
        </div>
      ) : (
        <span style={{ fontSize: 60 * style.scale }}>🎞️</span>
      )}
    </div>
  )
}

function TextLayer({ layer, preset, palette, style, playhead = 0 }) {
  const attrs = layer.attrs || {}
  const font = attrs.font || preset.font || 'sans'
  const size = Number(attrs.size) || preset.size || 44
  const color = tokenColor(attrs.color || preset.color || '$ink', palette)
  const align = attrs.align || 'center'
  const animName = attrs.in || layer.anim || 'springPop'
  const localTime = Math.max(0, playhead - layer.start)
  const kineticTokens = getKineticWordTokens(layer.content, animName, localTime, { stagger: 0.045, wordDur: 0.32 })
  const gradStyle = attrs.grad
    ? {
        background: `linear-gradient(135deg, ${attrs.grad
          .split(',')
          .map((c) => tokenColor(c, palette))
          .join(', ')})`,
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      }
    : {}
  const isYellowDisplay = font === 'display'
  const has3DBox = Boolean(
    attrs.bg ||
    attrs.box ||
    preset.surface === 'card' ||
    preset.surface === 'pill' ||
    preset.surface === 'chip' ||
    attrs.style === 'highlight',
  )
  const padX = has3DBox ? Math.max(8, 22 * style.scale) : 4 * style.scale
  const padY = has3DBox ? Math.max(6, 14 * style.scale) : 2 * style.scale
  const availWidth = Math.max(24, (style.widthPx || 200) - padX * 2)
  const rawText = String(layer.content || '')
  const longestWordLen = Math.max(
    1,
    ...rawText.split(/\s+/).map((w) => w.length),
  )
  const charFactor = isYellowDisplay ? 0.78 : 0.68
  const maxSafeFontForWord = availWidth / (longestWordLen * charFactor)
  const computedSize = Math.max(8, Math.min(size * style.scale, maxSafeFontForWord))
  const accentMain = palette.acc || '#A855F7'
  const accentLight = palette.acc2 || '#E9D5FF'
  const bevelStyle = isYellowDisplay
    ? {
        fontFamily: "'Anton', sans-serif",
        fontWeight: 400,
        fontStyle: 'normal',
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        wordSpacing: '0.18em',
        background: `linear-gradient(180deg, #FFFFFF 0%, ${accentLight} 38%, ${accentMain} 100%)`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        filter: `drop-shadow(0 0 ${10 * style.scale}px ${accentMain}88)`,
      }
    : {
        fontFamily: "'Montserrat', sans-serif",
        fontWeight: 900,
        fontStyle: 'italic',
        letterSpacing: '0.04em',
        wordSpacing: '0.12em',
        background: `linear-gradient(180deg, ${accentLight} 0%, ${accentMain} 100%)`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        filter: `drop-shadow(0 ${4 * style.scale}px ${12 * style.scale}px ${accentMain}77)`,
      }

  const boxWrapperStyle = has3DBox
    ? {
        borderRadius: preset.surface === 'pill' ? 999 : 22 * style.scale,
        background: `linear-gradient(155deg, ${accentMain}32 0%, rgba(22,12,42,0.92) 55%, rgba(8,4,18,0.96) 100%)`,
        border: `${Math.max(1, 1.5 * style.scale)}px solid ${accentMain}77`,
        boxShadow: `0 ${6 * style.scale}px 0 rgba(8,4,18,0.85), 0 ${16 * style.scale}px ${32 * style.scale}px rgba(0,0,0,0.52), inset 0 ${1.5 * style.scale}px 0 rgba(255,255,255,0.26), inset 0 -${3 * style.scale}px 0 rgba(0,0,0,0.32)`,
        padding: `${padY}px ${padX}px`,
      }
    : {
        padding: `${padY}px ${padX}px`,
      }

  return (
    <div
      style={{
        width: style.width,
        maxWidth: style.width,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
        opacity: attrs.opacity !== undefined ? Number(attrs.opacity) : 1,
        ...boxWrapperStyle,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '100%',
          color,
          fontSize: computedSize,
          lineHeight: 1.18,
          textAlign: align,
          whiteSpace: 'normal',
          wordBreak: 'normal',
          overflowWrap: 'break-word',
          overflow: 'visible',
          ...bevelStyle,
          ...(gradStyle || {}),
        }}
      >
        {kineticTokens ? (
          kineticTokens.map((tok, i) =>
            tok.isSpace ? (
              <span key={`s-${i}`} style={{ whiteSpace: 'pre-wrap' }}>{tok.text}</span>
            ) : (
              <span
                key={`${i}-${tok.text}`}
                style={{
                  display: 'inline-block',
                  opacity: tok.opacity,
                  transform: `translateY(${(tok.ty || 0) * style.scale}px) scale(${tok.scale ?? 1})`,
                  filter: tok.blur ? `blur(${tok.blur * style.scale}px)` : undefined,
                  whiteSpace: 'pre',
                }}
              >
                {tok.text}
              </span>
            ),
          )
        ) : (
          <span style={{ whiteSpace: 'pre-line' }}>{layer.content}</span>
        )}
      </div>
    </div>
  )
}

export function RecipePreview({ recipe, ratio, playhead, playing, assetImages }) {
  const hostRef = useRef(null)
  const [host, setHost] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = hostRef.current
    if (!element) return undefined
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (box) setHost({ width: box.width, height: box.height })
    })
    observer.observe(element)
    setHost({ width: element.clientWidth, height: element.clientHeight })
    return () => observer.disconnect()
  }, [])

  const dims = useMemo(() => {
    if (ratio === '9:16') return { w: 1080, h: 1920 }
    if (ratio === '1:1') return { w: 1080, h: 1080 }
    if (ratio === '4:5') return { w: 1080, h: 1350 }
    return { w: 1920, h: 1080 }
  }, [ratio])

  const basePalette = THEMES[recipe.theme] || THEMES.purple
  const palette = recipe.sceneAttrs?.acc
    ? { ...basePalette, acc: recipe.sceneAttrs.acc, acc2: recipe.sceneAttrs.acc }
    : basePalette
  const byName = useMemo(() => {
    const map = new Map()
    ;(recipe.layers || []).forEach((layer) => {
      if (layer.name) map.set(layer.name, layer)
    })
    return map
  }, [recipe.layers])
  const fit = host.width && host.height
    ? Math.min(host.width / dims.w, host.height / dims.h)
    : 0
  const frameW = dims.w * fit
  const frameH = dims.h * fit
  const scale = fit

  const camera = useMemo(
    () => computeCameraState(recipe.cameras || [], playhead, recipe.sceneAttrs || {}),
    [recipe.cameras, recipe.sceneAttrs, playhead],
  )
  const stageParticles = useMemo(
    () => (recipe.sceneAttrs?.particles === '0' ? [] : getStageParticles(playhead, frameW || 1, frameH || 1, 20)),
    [playhead, frameW, frameH, recipe.sceneAttrs?.particles],
  )

  const visible = (recipe.layers || []).filter(
    (layer) => playhead >= layer.start - 0.001 && playhead <= layer.end + 0.001,
  )

  const adjust = visible.find((layer) => layer.type === 'adjust')
  const adjustAttrs = adjust?.attrs || {}
  const stageEffects = String(adjustAttrs.fx || '')
    .split(/[+;]/)
    .map((part) => part.trim())
    .filter(Boolean)
  const stageFilter = []
  if (stageEffects.includes('bw') || stageEffects.includes('grayscale')) stageFilter.push('grayscale(1)')
  if (stageEffects.includes('blur')) stageFilter.push('blur(3px)')
  if (stageEffects.includes('sepia')) stageFilter.push('sepia(0.6)')
  const vignetteToken = stageEffects.find((part) => part.startsWith('vignette:'))
  const adjustVignette = vignetteToken
    ? Number(vignetteToken.split(':')[1].replace(/^amount=/, '')) || null
    : adjustAttrs.vignette !== undefined
      ? Number(adjustAttrs.vignette) || null
      : null
  const vignette = adjustVignette ?? recipe.vignette ?? 0.6

  if (!frameW || !frameH) {
    return <div ref={hostRef} className="h-full w-full" />
  }

  return (
    <div ref={hostRef} className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#120822]">
      <div
        className="relative overflow-hidden"
        style={{
          width: frameW,
          height: frameH,
          background: `radial-gradient(circle at 22% 16%, ${palette.acc}24, transparent 46%), radial-gradient(circle at 82% 82%, ${palette.acc}18, transparent 42%), linear-gradient(155deg, ${palette.bg} 0%, ${palette.bg2} 58%, #050508 100%)`,
          filter: stageFilter.length ? stageFilter.join(' ') : undefined,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 45%, transparent 38%, rgba(0,0,0,${vignette}) 100%)`,
            pointerEvents: 'none',
            zIndex: 40,
          }}
        />
        {stageParticles.length > 0 && (
          <svg
            width={frameW}
            height={frameH}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
          >
            {stageParticles.map((p, idx) => (
              <circle
                key={idx}
                cx={p.x}
                cy={p.y}
                r={p.r}
                fill={p.accent ? (palette.acc2 || palette.acc) : '#FFFFFF'}
                opacity={p.alpha}
              />
            ))}
          </svg>
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: `translate(${(0.5 - camera.x) * frameW * camera.zoom}px, ${(0.5 - camera.y) * frameH * camera.zoom}px) scale(${camera.zoom})`,
            transformOrigin: '50% 50%',
            transition: playing ? 'none' : 'transform 120ms linear',
          }}
        >
          {visible.map((layer) => {
            const attrs = layer.attrs || {}
            const preset = resolveStyle(attrs)
            const motion = motionFor(layer, playhead)
            const pose = poseFor(layer, playhead, byName)
            const clamp01 = (v) => Math.min(1, Math.max(0, v))
            const posX = clamp01(pose.x)
            const posY = clamp01(pose.y)
            const opacity = clamp(motion.opacity, 0, 1) * (attrs.opacity !== undefined ? Number(attrs.opacity) : 1)

            let widthPx = attrs.w !== undefined ? Number(attrs.w) : 0.4
            widthPx = widthPx <= 4 ? widthPx * dims.w : widthPx
            let heightPx = attrs.h !== undefined ? Number(attrs.h) : undefined
            if (heightPx !== undefined) heightPx = heightPx <= 4 ? heightPx * dims.h : heightPx

            let wStyle = widthPx * scale
            let hStyle = heightPx !== undefined ? heightPx * scale : undefined
            // keep content inside frame
            const maxWStyle = frameW * 0.92
            if (layer.type === 'text' || layer.type === 'card' || layer.type === 'item') {
              wStyle = Math.min(wStyle, maxWStyle)
            }

            if (layer.type === 'text') hStyle = undefined
            if (layer.type === 'sticker') {
              wStyle = (Number(attrs.w) || 0.15) * (Number(attrs.w) <= 4 ? dims.w : 1) * scale
              hStyle = wStyle
            }
            if (layer.type === 'image' || layer.type === 'video' || layer.type === 'item') {
              if (hStyle === undefined) hStyle = wStyle
            }
            if (layer.type === 'shape') {
              if (hStyle === undefined) {
                const square = ['circle', 'ring', 'star', 'burst', 'check', 'plus', 'heart', 'diamond'].includes(layer.content)
                const line = layer.content === 'line'
                hStyle = square ? wStyle : line ? 8 * scale : wStyle * 0.42
              }
            }

            if (layer.type === 'adjust') return null

            const style = {
              width: wStyle,
              height: hStyle,
              widthPx: wStyle,
              heightPx: hStyle || wStyle,
              scale,
            }

            const transform = `translate(-50%, -50%) perspective(900px) translate(${pose.tx * scale}px, ${pose.ty * scale}px) rotate(${pose.rot}deg) rotateX(${pose.rotX || 0}deg) rotateY(${pose.rotY || 0}deg) scale(${pose.scale})`

            const progress = clamp((playhead - layer.start) / Math.max(0.45, (layer.end - layer.start) * 0.65), 0, 1)

            let content = null
            if (layer.type === 'text') {
              content = <TextLayer layer={layer} preset={preset} palette={palette} style={style} playhead={playhead} />
            } else if (layer.type === 'sticker') {
              const iconKey = resolveMotionIconKey(layer.content)
              content = (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MotionIcon
                    name={iconKey}
                    variant="pro"
                    size={Math.max(16, wStyle * 0.92)}
                    accent={attrs.accent || null}
                    badge={attrs.badge !== 'false'}
                    strokeWidth={1.85}
                  />
                </div>
              )
            } else if (layer.type === 'shape') {
              content = <Shape layer={layer} preset={preset} palette={palette} style={style} progress={progress} />
            } else if (layer.type === 'card') {
              content = (
                <Shape
                  layer={{ ...layer, type: 'shape', content: 'rect' }}
                  preset={preset.surface ? preset : { ...preset, surface: 'card' }}
                  palette={palette}
                  style={style}
                  progress={progress}
                />
              )
            } else if (layer.type === 'item') {
              content = <ItemGraphic layer={layer} palette={palette} style={style} progress={progress} />
            } else if (layer.type === 'image') {
              const bare = layer.content.replace(/\.[a-z0-9]+$/i, '')
              const src = assetImages?.[layer.content] || assetImages?.[bare]
              content = <ImageLayer layer={layer} palette={palette} style={style} src={src} />
            } else if (layer.type === 'video') {
              content = <VideoLayer layer={layer} palette={palette} style={style} />
            }

            if (!content) return null

            return (
              <div
                key={layer.id}
                style={{
                  position: 'absolute',
                  left: `${posX * 100}%`,
                  top: `${posY * 100}%`,
                  width: wStyle,
                  height: hStyle,
                  transform,
                  opacity,
                  filter: motion.blur ? `blur(${motion.blur * scale}px)` : undefined,
                  clipPath: motion.clip || undefined,
                  zIndex: attrs.z !== undefined ? Number(attrs.z) + 10 : layer.index,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  willChange: 'transform, opacity',
                }}
              >
                {motion.shockwave > 0 && motion.shockwave < 1 && (layer.type === 'sticker' || layer.type === 'item') && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      width: (wStyle || 80) * (0.65 + motion.shockwave * 0.95),
                      height: (wStyle || 80) * (0.65 + motion.shockwave * 0.95),
                      borderRadius: '50%',
                      border: `${Math.max(1.5, (1 - motion.shockwave) * 4 * scale)}px solid ${palette.acc}`,
                      opacity: (1 - motion.shockwave) * 0.72,
                      boxShadow: `0 0 ${14 * scale}px ${palette.acc}`,
                      pointerEvents: 'none',
                    }}
                  />
                )}
                {content}
                {motion.sheenProgress >= 0 && motion.sheenProgress <= 1 && (layer.type === 'card' || layer.type === 'item' || layer.type === 'sticker') && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: layer.type === 'sticker' ? '28%' : 28 * scale,
                      overflow: 'hidden',
                      pointerEvents: 'none',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: '-20%',
                        bottom: '-20%',
                        left: `${-40 + motion.sheenProgress * 160}%`,
                        width: '34%',
                        transform: 'skewX(-22deg)',
                        background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)',
                      }}
                    />
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {recipe.theme ? (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 4 * scale,
              background: `linear-gradient(90deg, transparent, ${palette.acc}AA, transparent)`,
              zIndex: 45,
            }}
          />
        ) : null}
      </div>
    </div>
  )
}
