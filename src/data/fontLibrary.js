export const FONT_LIBRARY = [
  {
    id: 'Anton',
    name: 'Anton',
    family: "'Anton', sans-serif",
    category: 'Yellow 3D',
    defaultWeight: 400,
    fontStyle: 'normal',
    defaultStyle: 'bevel-yellow',
  },
  {
    id: 'Montserrat',
    name: 'Montserrat Italic',
    family: "'Montserrat', sans-serif",
    category: 'Purple 3D',
    defaultWeight: 900,
    fontStyle: 'italic',
    defaultStyle: 'bevel-purple',
  },
]

export const FONT_CATEGORIES = ['All']

export const TEXT_STYLE_PRESETS = [
  { id: 'bevel-yellow', label: 'Yellow 3D' },
  { id: 'bevel-purple', label: 'Purple 3D' },
  { id: 'clean', label: 'Clean' },
  { id: 'neon', label: 'Neon Glow' },
  { id: 'highlight', label: 'Highlight' },
]

export const TEXT_ANIMATIONS = [
  { id: 'none', label: 'None' },
  { id: 'wordPop', label: 'AE Word Pop' },
  { id: 'kineticSlam', label: 'AE Kinetic Slam' },
  { id: 'charRise', label: 'AE Stagger Rise' },
  { id: 'springPop', label: 'AE Spring Pop' },
  { id: 'flip3d', label: 'AE 3D Flip' },
  { id: 'whipL', label: 'AE Whip Left' },
  { id: 'whipR', label: 'AE Whip Right' },
  { id: 'fadeUp', label: 'Fade Up' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'bounceDrop', label: 'Bounce Drop' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'blurReveal', label: 'Blur Reveal' },
  { id: 'slideL', label: 'Slide Left' },
  { id: 'slideR', label: 'Slide Right' },
  { id: 'zoomIn', label: 'Zoom Punch' },
  { id: 'glitchSnap', label: 'Glitch Snap' },
  { id: 'glowPulse', label: 'Glow Pulse' },
]

export const MEDIA_ANIMATIONS = [
  { id: 'none', label: 'None' },
  { id: 'springPop', label: 'AE Spring Pop' },
  { id: 'elasticPop', label: 'AE Elastic Pop' },
  { id: 'flip3d', label: 'AE 3D Flip' },
  { id: 'tilt3d', label: 'AE 3D Tilt In' },
  { id: 'whipL', label: 'AE Whip Left' },
  { id: 'whipR', label: 'AE Whip Right' },
  { id: 'kenBurns', label: 'Ken Burns' },
  { id: 'springRise', label: 'Spring Rise' },
  { id: 'wipeReveal', label: 'Wipe Reveal' },
  { id: 'beatPunch', label: 'Beat Punch' },
  { id: 'floatLoop', label: 'Float Loop' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'fadeUp', label: 'Fade Up' },
]

export function getFontMeta(fontName) {
  return FONT_LIBRARY.find((f) => f.id === fontName || f.name === fontName) || FONT_LIBRARY[0]
}

export function resolveFontFamily(fontName) {
  return getFontMeta(fontName).family
}

function easeOutBack(t) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

export function computeLayerMotion(anim, localT = 0, duration = 3) {
  const p = Math.max(0, Math.min(1, localT / 0.42))
  const spring = easeOutBack(p)
  let tx = 0
  let ty = 0
  let scale = 1
  let rotate = 0
  let opacity = 1
  let blur = 0
  let clipPath = ''

  switch (anim) {
    case 'fadeUp':
      ty = (1 - p) * 20
      opacity = p
      break
    case 'popIn':
      scale = Math.max(0.2, 0.55 + 0.45 * spring)
      opacity = Math.min(1, p * 1.4)
      break
    case 'bounceDrop': {
      const bounce = p < 1 ? Math.sin(p * Math.PI * 1.35) * (1 - p) * 18 : 0
      ty = -(1 - p) * 44 - bounce
      opacity = Math.min(1, p * 1.5)
      break
    }
    case 'blurReveal':
      blur = (1 - p) * 10
      scale = 0.94 + 0.06 * p
      opacity = p
      break
    case 'slideL':
      tx = -(1 - spring) * 48
      opacity = Math.min(1, p * 1.4)
      break
    case 'slideR':
      tx = (1 - spring) * 48
      opacity = Math.min(1, p * 1.4)
      break
    case 'zoomIn':
      scale = 1.42 - 0.42 * spring
      opacity = Math.min(1, p * 1.5)
      break
    case 'glitchSnap': {
      if (localT < 0.28) {
        tx = Math.sin(localT * 95) * 6
        ty = Math.cos(localT * 70) * 3
        opacity = localT < 0.06 ? 0.5 : 1
      }
      break
    }
    case 'glowPulse':
      scale = 1 + 0.045 * Math.sin(localT * 5)
      break
    case 'kenBurns': {
      const life = Math.max(0, Math.min(1, localT / Math.max(0.8, duration)))
      scale = 1 + 0.14 * life
      tx = -8 * life
      ty = -4 * life
      opacity = Math.min(1, localT / 0.25)
      break
    }
    case 'springRise':
      ty = (1 - spring) * 36
      opacity = Math.min(1, p * 1.35)
      break
    case 'tilt3d':
      rotate = (1 - spring) * -8
      scale = 0.85 + 0.15 * spring
      opacity = Math.min(1, p * 1.4)
      break
    case 'wipeReveal': {
      const pct = Math.round((1 - p) * 100)
      clipPath = `inset(0 ${pct}% 0 0)`
      opacity = Math.min(1, p * 2)
      break
    }
    case 'beatPunch': {
      const beat = Math.max(0, 1 - Math.abs((localT % 0.8) - 0.1) * 5)
      scale = 1 + 0.08 * beat
      opacity = Math.min(1, localT / 0.2)
      break
    }
    case 'floatLoop':
      ty = Math.sin(localT * 3.2) * 6
      rotate = Math.sin(localT * 2.1) * 1.5
      opacity = Math.min(1, localT / 0.25)
      break
    default:
      break
  }

  return {
    tx,
    ty,
    scale,
    rotate,
    opacity,
    blur,
    clipPath,
    transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(2)}deg)`,
    filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : '',
  }
}

export function getVisibleAnimatedText(text, anim, localT = 0) {
  const str = String(text || '')
  if (anim === 'typewriter') {
    const ratio = Math.min(1, Math.max(0, localT) / Math.max(0.4, str.length * 0.055))
    return str.slice(0, Math.max(1, Math.ceil(str.length * ratio)))
  }
  if (anim === 'wordPop') {
    const words = str.split(/\s+/).filter(Boolean)
    if (words.length <= 1) return str
    const step = 0.22
    const count = Math.max(1, Math.min(words.length, Math.floor(Math.max(0, localT) / step) + 1))
    return words.slice(0, count).join(' ')
  }
  return str
}

export function getTextBoxStyle(track, localT = 0) {
  const meta = getFontMeta(track.font)
  const color = track.textColor || '#FFFFFF'
  const styleId = track.textStyle || meta.defaultStyle || 'bevel-yellow'
  const fontSize = track.size || 28

  const base = {
    fontFamily: meta.family,
    fontWeight: track.weight || meta.defaultWeight,
    fontStyle: meta.fontStyle || 'normal',
    fontSize: `${fontSize}px`,
    letterSpacing: meta.id === 'Anton' ? '0.14em' : '0.06em',
    wordSpacing: meta.id === 'Anton' ? '0.24em' : '0.14em',
    lineHeight: 1.25,
    textTransform: meta.id === 'Anton' ? 'uppercase' : 'none',
    color,
    textShadow: '0 2px 12px rgba(0,0,0,0.6)',
  }

  if (styleId === 'bevel-yellow') {
    return {
      ...base,
      background: 'linear-gradient(180deg, #fff94d 0%, #ffee00 50%, #e6d500 100%)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      textShadow: 'none',
      filter: 'drop-shadow(0 0 8px rgba(255, 238, 0, 0.45))',
    }
  }

  if (styleId === 'bevel-purple') {
    return {
      ...base,
      background: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 50%, #5b21b6 100%)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      textShadow: 'none',
      filter: 'drop-shadow(0 6px 14px rgba(124, 58, 237, 0.5))',
    }
  }

  if (styleId === 'neon') {
    const pulse = track.anim === 'glowPulse' ? 0.65 + 0.35 * Math.sin(localT * 6) : 1
    return {
      ...base,
      textShadow: `0 0 ${Math.round(10 * pulse)}px ${color}, 0 0 ${Math.round(24 * pulse)}px ${color}`,
    }
  }

  if (styleId === 'highlight') {
    return {
      ...base,
      backgroundColor: '#FACC15',
      color: '#1E0B36',
      borderRadius: '8px',
      padding: '4px 12px',
      textShadow: 'none',
    }
  }

  return base
}
