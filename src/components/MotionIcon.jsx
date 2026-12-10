import { useId } from 'react'
import { getMotionIconNode, resolveMotionIconKey } from '../data/motionIcons'
import { getProIconPalette } from '../data/proIconStyles'

function renderNode(tag, attrs, index, extraOverrides = {}) {
  const common = { key: `${tag}-${index}` }
  const extra = { ...extraOverrides }
  if (attrs.fill && !extraOverrides.fill) {
    extra.fill = attrs.fill === 'currentColor' ? 'currentColor' : attrs.fill
  }

  if (tag === 'path') {
    return <path {...common} {...extra} d={attrs.d} />
  }
  if (tag === 'circle') {
    return <circle {...common} {...extra} cx={attrs.cx} cy={attrs.cy} r={attrs.r} />
  }
  if (tag === 'ellipse') {
    return (
      <ellipse {...common} {...extra} cx={attrs.cx} cy={attrs.cy} rx={attrs.rx} ry={attrs.ry} />
    )
  }
  if (tag === 'rect') {
    return (
      <rect
        {...common}
        {...extra}
        x={attrs.x}
        y={attrs.y}
        width={attrs.width}
        height={attrs.height}
        rx={attrs.rx}
      />
    )
  }
  if (tag === 'line') {
    return <line {...common} {...extra} x1={attrs.x1} y1={attrs.y1} x2={attrs.x2} y2={attrs.y2} />
  }
  if (tag === 'polyline' || tag === 'polygon') {
    const Tag = tag
    return <Tag {...common} {...extra} points={attrs.points} />
  }
  return null
}

/**
 * Renders an Arfa Cut motion icon as inline SVG using the same node data
 * that the canvas exporter draws, so previews and exported videos match.
 * Supports `variant="outline"` (classic) and `variant="pro"` (3D glass + gradient).
 */
export function MotionIcon({
  name,
  size = 24,
  color = '#FFFFFF',
  accent = null,
  strokeWidth = 1.7,
  glow = 0,
  variant = 'outline',
  badge = true,
  className,
  style,
}) {
  const uid = useId().replace(/:/g, '')
  const key = resolveMotionIconKey(name)
  const node = getMotionIconNode(key)

  if (variant === 'pro') {
    const pal = getProIconPalette(key, accent)
    const box = Math.max(12, size)
    const radius = Math.round(box * 0.28)
    const iconSize = badge ? Math.max(8, box * 0.56) : Math.max(10, box * 0.88)
    const gradId = `pro-grad-${uid}`

    const svgElement = (
      <svg
        viewBox="0 0 24 24"
        width={iconSize}
        height={iconSize}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          position: 'relative',
          zIndex: 2,
          filter: `drop-shadow(0 0 ${Math.max(2, box * 0.08)}px ${pal.glow})`,
        }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor={pal.c1} />
            <stop offset="100%" stopColor={pal.c2} />
          </linearGradient>
        </defs>
        {/* Subtle duotone fill layer */}
        <g opacity={0.24}>
          {node.map(([tag, attrs], index) =>
            renderNode(tag, attrs, `fill-${index}`, { fill: pal.c1, stroke: 'none' }),
          )}
        </g>
        {/* Crisp gradient stroke layer */}
        <g stroke={`url(#${gradId})`} strokeWidth={strokeWidth || 1.9}>
          {node.map(([tag, attrs], index) => renderNode(tag, attrs, `stroke-${index}`))}
        </g>
      </svg>
    )

    if (!badge) {
      return (
        <span
          className={className}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: box,
            height: box,
            ...style,
          }}
        >
          {svgElement}
        </span>
      )
    }

    return (
      <span
        className={className}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: box,
          height: box,
          borderRadius: radius,
          background: `linear-gradient(145deg, ${pal.bg1} 0%, ${pal.bg2} 100%)`,
          boxShadow: `0 ${Math.max(2, box * 0.08)}px ${Math.max(6, box * 0.28)}px ${pal.glow}66, inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 ${Math.max(1, box * 0.032)}px ${pal.c1}88`,
          overflow: 'hidden',
          ...style,
        }}
      >
        {/* Inner ambient radial glow */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 25%, ${pal.c1}44 0%, ${pal.c2}18 60%, transparent 100%)`,
            pointerEvents: 'none',
          }}
        />
        {/* Top glass specular sheen */}
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: '45%',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0) 100%)',
            pointerEvents: 'none',
          }}
        />
        {svgElement}
      </span>
    )
  }

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        ...style,
        ...(glow > 0 ? { filter: `drop-shadow(0 0 ${glow}px ${color})` } : null),
      }}
      aria-hidden="true"
    >
      {node.map(([tag, attrs], index) => renderNode(tag, attrs, index))}
    </svg>
  )
}
