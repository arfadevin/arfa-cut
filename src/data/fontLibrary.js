export const FONT_LIBRARY = [
  { id: 'Sora', name: 'Sora', family: '"Sora", sans-serif', category: 'Sans' },
  { id: 'Space Grotesk', name: 'Space Grotesk', family: '"Space Grotesk", sans-serif', category: 'Sans' },
  { id: 'Anton', name: 'Anton', family: '"Anton", sans-serif', category: 'Display' },
  { id: 'Bebas Neue', name: 'Bebas Neue', family: '"Bebas Neue", sans-serif', category: 'Display' },
  { id: 'Archivo Black', name: 'Archivo Black', family: '"Archivo Black", sans-serif', category: 'Display' },
  { id: 'Syne', name: 'Syne', family: '"Syne", sans-serif', category: 'Display' },
  { id: 'Oswald', name: 'Oswald', family: '"Oswald", sans-serif', category: 'Display' },
  { id: 'Montserrat', name: 'Montserrat', family: '"Montserrat", sans-serif', category: 'Sans' },
  { id: 'Poppins', name: 'Poppins', family: '"Poppins", sans-serif', category: 'Sans' },
  { id: 'Rubik', name: 'Rubik', family: '"Rubik", sans-serif', category: 'Sans' },
  { id: 'Playfair Display', name: 'Playfair', family: '"Playfair Display", serif', category: 'Editorial' },
  { id: 'JetBrains Mono', name: 'JetBrains Mono', family: '"JetBrains Mono", monospace', category: 'Mono' },
  { id: 'System', name: 'System', family: 'system-ui, sans-serif', category: 'Sans' },
]

export const FONT_CATEGORIES = ['All', 'Display', 'Sans', 'Editorial', 'Mono']

export const TEXT_STYLE_PRESETS = [
  { id: 'clean', label: 'Clean' },
  { id: 'neon', label: 'Neon Glow' },
  { id: 'highlight', label: 'Highlight' },
  { id: 'boxed', label: 'Boxed' },
  { id: 'outline', label: 'Outline' },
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

export function resolveFontFamily(fontName) {
  const match = FONT_LIBRARY.find((f) => f.id === fontName || f.name === fontName)
  return match ? match.family : '"Sora", sans-serif'
}

export function getTextBoxStyle(track, localT = 0) {
  const color = track.textColor || '#FFFFFF'
  const styleId = track.textStyle || 'clean'
  const base = {
    fontFamily: resolveFontFamily(track.font),
    fontWeight: track.weight || 800,
    color,
    fontSize: `${track.size || 24}px`,
    textShadow: '0 2px 12px rgba(0,0,0,0.6)',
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
  if (styleId === 'boxed') {
    return {
      ...base,
      backgroundColor: 'rgba(30, 11, 54, 0.88)',
      border: `2px solid ${color}`,
      borderRadius: '12px',
      padding: '6px 14px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
    }
  }
  if (styleId === 'outline') {
    return {
      ...base,
      color: 'transparent',
      WebkitTextStroke: `1.5px ${color}`,
      textShadow: 'none',
    }
  }
  return base
}
