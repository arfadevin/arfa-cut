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
  { id: 'fadeUp', label: 'Fade Up' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'bounceDrop', label: 'Bounce Drop' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'glowPulse', label: 'Glow Pulse' },
  { id: 'slideL', label: 'Slide Left' },
  { id: 'slideR', label: 'Slide Right' },
  { id: 'zoomIn', label: 'Zoom In' },
]

export function getFontMeta(fontName) {
  return FONT_LIBRARY.find((f) => f.id === fontName || f.name === fontName) || FONT_LIBRARY[0]
}

export function resolveFontFamily(fontName) {
  return getFontMeta(fontName).family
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
    letterSpacing: meta.id === 'Anton' ? '0.09em' : '0.03em',
    wordSpacing: meta.id === 'Anton' ? '0.12em' : '0.08em',
    lineHeight: 1.18,
    textTransform: meta.id === 'Anton' ? 'uppercase' : 'none',
    color,
    textShadow: '0 2px 12px rgba(0,0,0,0.6)',
  }

  if (styleId === 'bevel-yellow') {
    const strokePx = Math.max(0.5, Math.round(fontSize * 0.018 * 10) / 10)
    return {
      ...base,
      WebkitTextStroke: `${strokePx}px #ffee00`,
      background: 'linear-gradient(180deg, #fff94d 0%, #ffee00 50%, #e6d500 100%)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      textShadow: 'none',
      filter: 'url(#arfa-bevel-yellow) drop-shadow(0 0 8px rgba(255, 238, 0, 0.45))',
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
      filter: 'url(#arfa-bevel-purple) drop-shadow(0 6px 14px rgba(124, 58, 237, 0.5))',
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
