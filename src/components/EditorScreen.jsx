import { useEffect, useMemo, useRef, useState } from 'react'
import {
  computeLayerMotion,
  FONT_LIBRARY,
  getTextBoxStyle,
  getVisibleAnimatedText,
  MEDIA_ANIMATIONS,
  TEXT_ANIMATIONS,
  TEXT_STYLE_PRESETS,
} from '../data/fontLibrary'
import { MOCK_ASSETS, SHORTCUTS } from '../data/mockData'
import { MOTION_ICON_KEYS } from '../data/motionIcons'
import { MOTION_WIDGETS } from '../data/motionWidgets'
import { PRO_ICON_CATEGORIES } from '../data/proIconStyles'
import { isRecipeText, parseRecipeText } from '../data/recipeParser'
import { exportRecipeVideo } from '../data/videoExporter'
import { Mdi } from './Mdi'
import { MotionIcon } from './MotionIcon'
import { RecipePreview } from './RecipePreview'
import { Sheet } from './Sheet'

const TAB_ITEMS = [
  { id: 'timeline', label: 'Timeline', icon: 'timeline-outline' },
  { id: 'code', label: 'Code', icon: 'code-tags' },
  { id: 'assets', label: 'Assets', icon: 'image-multiple-outline' },
]

const MEDIA_TILES = [
  { label: 'Video', icon: 'video-plus' },
  { label: 'Photos', icon: 'image-multiple' },
  { label: 'Music', icon: 'music-note-plus' },
  { label: 'Text', icon: 'format-text' },
  { label: 'Shape', icon: 'shape-plus' },
]

function normalizeRecipe(parsed) {
  const tracks = Array.isArray(parsed.tracks)
    ? parsed.tracks.map((track, index) => ({
        id: track.id || `t-${index}`,
        kind: track.kind || 'video',
        label: track.label || `Layer ${index + 1}`,
        start: Number(track.start) || 0,
        end: Number(track.end) || (Number(track.start) || 0) + 3,
        color: track.color || '#FACC15',
      }))
    : []
  const duration =
    Number(parsed.duration) || Math.max(6, ...tracks.map((track) => track.end), 0)
  return {
    project: parsed.project || 'Untitled cut',
    ratio: parsed.ratio || '16:9',
    fps: Number(parsed.fps) || 30,
    duration,
    tracks,
  }
}

function parseCode(code, options = {}) {
  const text = String(code || '').trim()
  if (!text) return null
  if (isRecipeText(text)) {
    try {
      return parseRecipeText(text, options)
    } catch {
      return null
    }
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed.code === 'string' && isRecipeText(parsed.code)) {
        return parseRecipeText(parsed.code, {
          ratio: parsed.ratio || options.ratio,
          fps: parsed.fps || options.fps,
        })
      }
      return normalizeRecipe(parsed)
    } catch {
      return null
    }
  }
  return null
}

function resolveSeed(seed) {
  if (!seed) return { code: '', recipe: null, ratio: '16:9' }
  if (typeof seed === 'string') {
    return { code: seed, recipe: parseCode(seed), ratio: '16:9' }
  }
  if (typeof seed === 'object' && typeof seed.code === 'string') {
    const ratio = seed.ratio || '16:9'
    return {
      code: seed.code,
      recipe: parseCode(seed.code, { ratio, fps: seed.fps }),
      ratio,
    }
  }
  const ratio = seed.ratio || '16:9'
  return {
    code: JSON.stringify(seed, null, 2),
    recipe: normalizeRecipe(seed),
    ratio,
  }
}

const CURVE_OPTIONS = [
  { id: 'linear', label: 'Linear', desc: 'Constant speed from start to end' },
  { id: 'ease-in', label: 'Ease In', desc: 'Starts slow and accelerates' },
  { id: 'ease-out', label: 'Ease Out', desc: 'Starts fast and settles smoothly' },
  { id: 'ease-in-out', label: 'Ease In-Out', desc: 'Smooth acceleration and deceleration' },
  { id: 'spring', label: 'Spring', desc: 'Snappy overshoot settle' },
]

const KIND_ICONS = {
  video: 'video-outline',
  image: 'image-outline',
  audio: 'music-note',
  text: 'format-text',
  shape: 'shape-outline',
}

const KIND_COLORS = {
  video: '#FACC15',
  image: '#FACC15',
  audio: '#FACC15',
  text: '#FACC15',
  shape: '#FACC15',
}

export function EditorScreen({
  initialRecipe,
  canEdit = true,
  onRequireToken,
  onExportSuccess,
  onBack,
  onOpenSheet,
  onSaveProject,
}) {
  const [seed] = useState(() => resolveSeed(initialRecipe))
  const [projectId] = useState(() => initialRecipe?.projectId || `proj-${Date.now()}`)
  const [tab, setTab] = useState(seed.recipe ? 'timeline' : 'code')
  const [code, setCode] = useState(seed.code)
  const [past, setPast] = useState([])
  const [future, setFuture] = useState([])
  const [recipe, setRecipe] = useState(seed.recipe)
  const [playhead, setPlayhead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoomLocked, setZoomLocked] = useState(true)
  const [previewHeight, setPreviewHeight] = useState(240)
  const [ratio, setRatio] = useState(seed.recipe?.ratio || seed.ratio || '16:9')
  const [toast, setToast] = useState('')
  const [sheet, setSheet] = useState(null)
  const [exportProgress, setExportProgress] = useState(null)
  const [exportedFile, setExportedFile] = useState(null)
  const [importedAssets, setImportedAssets] = useState({})
  const [assetIndex, setAssetIndex] = useState(0)
  const [selectedTrackId, setSelectedTrackId] = useState(null)
  const [timelineZoom, setTimelineZoom] = useState(1)
  const [cameraKeyframes, setCameraKeyframes] = useState(() =>
    seed.recipe ? [{ id: 'kf-0', time: 0, curve: 'ease-in-out' }] : [],
  )
  const [activeCurve, setActiveCurve] = useState('ease-in-out')
  const [linkedIds, setLinkedIds] = useState([])
  const [codeEditorOpen, setCodeEditorOpen] = useState(false)
  const assetInputRef = useRef(null)
  const pendingAssetRef = useRef(null)
  const galleryInputRef = useRef(null)
  const galleryPendingKindRef = useRef('image')
  const jsonInputRef = useRef(null)
  const toastTimer = useRef(null)
  const timelineAreaRef = useRef(null)
  const timelineScrollRef = useRef(null)
  const isTimelineScrollingRef = useRef(false)
  const canvasBoxRef = useRef(null)
  const pinchRef = useRef(null)
  const dragRef = useRef(null)
  const dirtyRef = useRef(false)
  const leavingRef = useRef(false)

  // Keep the current edit state visible to the hardware/browser back guard.
  useEffect(() => {
    dirtyRef.current = Boolean(recipe || code.trim())
  }, [recipe, code])

  // Hardware and browser back open the save prompt instead of leaving silently.
  useEffect(() => {
    const guardState = { arfaEditorGuard: true }
    try {
      window.history.pushState(guardState, '')
    } catch {
      // Ignore history errors in restricted origins.
    }
    const onPopState = () => {
      if (leavingRef.current || !dirtyRef.current) return
      try {
        window.history.pushState(guardState, '')
      } catch {
        // Ignore history errors in restricted origins.
      }
      setSheet('back-confirm')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const duration = recipe?.duration || 0
  const recipeAssets = recipe?.format === 'recipe' ? recipe.assets || [] : []
  const activeAsset =
    recipeAssets[Math.min(assetIndex, Math.max(0, recipeAssets.length - 1))] || null
  const importedCount = recipeAssets.filter((item) => importedAssets[item.file]).length
  const activeAssetSrc = activeAsset ? importedAssets[activeAsset.file] : null

  const flash = (message) => {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2200)
  }

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  useEffect(() => {
    if (isTimelineScrollingRef.current) return
    const scroller = timelineScrollRef.current
    if (!scroller || !duration) return
    const pxPerSec = 52 * timelineZoom
    scroller.scrollLeft = playhead * pxPerSec
  }, [playhead, timelineZoom, duration])

  useEffect(() => {
    if (!playing || !recipe) return undefined
    const timer = setInterval(() => {
      setPlayhead((prev) => {
        const next = +(prev + 0.1).toFixed(1)
        if (next >= duration) {
          setPlaying(false)
          return 0
        }
        return next
      })
    }, 100)
    return () => clearInterval(timer)
  }, [playing, recipe, duration])

  useEffect(() => {
    setAssetIndex(0)
  }, [recipe])

  const activeTrack = useMemo(() => {
    if (!recipe) return null
    return recipe.tracks.find((track) => playhead >= track.start && playhead < track.end) || null
  }, [recipe, playhead])

  const updateCode = (next) => {
    setPast((prev) => [...prev.slice(-49), code])
    setFuture([])
    setCode(next)
  }

  const undo = () => {
    if (!past.length) return
    const previous = past[past.length - 1]
    setFuture((prev) => [code, ...prev])
    setPast((prev) => prev.slice(0, -1))
    setCode(previous)
  }

  const redo = () => {
    if (!future.length) return
    const next = future[0]
    setPast((prev) => [...prev, code])
    setFuture((prev) => prev.slice(1))
    setCode(next)
  }

  const applyCode = () => {
    if (!canEdit) {
      onRequireToken?.()
      return
    }
    if (!code.trim()) {
      flash('Paste a recipe first')
      return
    }
    try {
      const next = parseCode(code, { ratio })
      if (!next) throw new Error('Unreadable recipe')
      setRecipe(next)
      if (next.ratio) setRatio(next.ratio)
      setPlayhead(0)
      setPlaying(false)
      setTab('timeline')
      flash(next.format === 'recipe' ? 'Recipe applied — the cut is ready' : 'Recipe applied to the preview')
    } catch {
      flash('Could not read the code — check the [ASSETS]/[RECIPE] blocks')
    }
  }

  const saveCode = (silent = false) => {
    const serialized =
      recipe && recipe.format !== 'recipe'
        ? JSON.stringify(recipe, null, 2)
        : code || (recipe ? JSON.stringify(recipe, null, 2) : '')
    if (!serialized.trim() && !recipe) {
      if (!silent) flash('Nothing to save yet')
      return
    }
    try {
      localStorage.setItem('arfa-cut-recipe', serialized)
      onSaveProject?.({
        id: projectId,
        name: recipe?.project || 'Untitled cut',
        code: serialized,
        ratio,
        fps: recipe?.fps || 30,
      })
      if (!silent) flash('Saved to Recent Projects')
    } catch {
      if (!silent) flash('Could not save here')
    }
  }

  useEffect(() => {
    if (!recipe) return
    saveCode(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe, ratio])

  const handleBack = () => {
    if (recipe || code.trim()) {
      setSheet('back-confirm')
      return
    }
    onBack()
  }

  const confirmBack = (save) => {
    if (save) saveCode(true)
    setSheet(null)
    leavingRef.current = true
    onBack()
  }

  const selectedTrack = useMemo(
    () => recipe?.tracks?.find((t) => t.id === selectedTrackId) || null,
    [recipe, selectedTrackId],
  )

  const mutateTracks = (updater) => {
    setRecipe((prev) => {
      if (!prev) return prev
      const nextTracks = updater(prev.tracks || [])
      const nextDuration = Math.max(prev.duration || 6, ...nextTracks.map((t) => t.end), 0)
      return { ...prev, tracks: nextTracks, duration: nextDuration }
    })
  }

  // Keeps newly added layers visible (prevents "text on top of text" confusion)
  const nudgeOverlaps = (tracks, newId) => {
    const added = tracks.find((t) => t.id === newId)
    if (!added) return tracks
    const overlaps = tracks.filter((t) => t.id !== newId && t.start < added.end && t.end > added.start)
    if (overlaps.length === 0) return tracks
    const sameSpot = overlaps.filter((t) => Math.abs((t.x ?? 0.5) - (added.x ?? 0.5)) < 0.06 && Math.abs((t.y ?? 0.5) - (added.y ?? 0.5)) < 0.06)
    if (sameSpot.length === 0) return tracks
    const offset = Math.min(0.18, sameSpot.length * 0.06)
    return tracks.map((t) => {
      if (t.id !== newId) return t
      const nx = Math.min(0.9, Math.max(0.1, (t.x ?? 0.5) + offset))
      const ny = Math.min(0.88, Math.max(0.12, (t.y ?? 0.5) + offset * 0.6))
      return { ...t, x: +nx.toFixed(3), y: +ny.toFixed(3) }
    })
  }

  const openGalleryPicker = (kind) => {
    galleryPendingKindRef.current = kind
    const input = galleryInputRef.current
    if (!input) return
    input.accept = kind === 'video' ? 'video/*' : kind === 'audio' ? 'audio/*' : 'image/*'
    input.click()
  }

  const handleGalleryFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const kind = galleryPendingKindRef.current || 'image'
    const url = URL.createObjectURL(file)
    setImportedAssets((prev) => ({ ...prev, [file.name]: url }))
    addLayerToTimeline(kind, file.name, url)
  }

  const addLayerToTimeline = (kind, label, src = '', extra = {}) => {
    const base = recipe || normalizeRecipe({ project: 'Untitled cut', ratio, fps: 30, duration: 12, tracks: [] })
    const start = Math.max(0, +playhead.toFixed(2))
    const end = +(start + 3).toFixed(2)
    const defaultLabel =
      kind === 'text' ? 'Your Text' : label || `${kind.charAt(0).toUpperCase() + kind.slice(1)} layer`
    const id = `layer-${Date.now()}`
    const newTrack = {
      id,
      kind,
      label: defaultLabel,
      start,
      end,
      color: KIND_COLORS[kind] || '#FACC15',
      src: src || undefined,
      x: 0.5,
      y: 0.5,
      scale: 1,
      font: 'Sora',
      weight: 800,
      textColor: '#FFFFFF',
      anim: 'fadeUp',
      size: 24,
    }
    let nextTracks = [...(base.tracks || []), newTrack]
    nextTracks = nudgeOverlaps(nextTracks, newTrack.id)
    const placed = nextTracks.find((t) => t.id === newTrack.id) || newTrack
    const nextDuration = Math.max(base.duration || 6, end)
    let nextLayers = base.layers
    if (base.format === 'recipe') {
      const layerContent = extra.content || defaultLabel
      const slots = extra.slots ? String(extra.slots).split('|') : []
      nextLayers = [
        ...(base.layers || []),
        {
          id,
          name: null,
          parent: null,
          index: (base.layers || []).length,
          type: kind,
          content: layerContent,
          slots,
          start,
          end,
          z: (base.layers || []).length + 10,
          attrs: {
            x: String(placed.x ?? 0.5),
            y: String(placed.y ?? 0.5),
            w: String(extra.w || (kind === 'sticker' ? 0.16 : 0.36)),
            ...(extra.h ? { h: String(extra.h) } : null),
            move: 'pop',
            out: 'fade',
          },
        },
      ]
    }
    setRecipe({ ...base, tracks: nextTracks, layers: nextLayers, duration: nextDuration })
    setSelectedTrackId(newTrack.id)
    setSheet(kind === 'text' ? 'edit-text' : null)
    setTab('timeline')
    flash(`Added ${newTrack.label}`)
  }

  const updateSelectedTrack = (patch) => {
    if (!selectedTrackId) return
    mutateTracks((tracks) =>
      tracks.map((t) => (t.id === selectedTrackId ? { ...t, ...patch } : t)),
    )
  }

  const startCanvasLayerDrag = (event, track) => {
    event.stopPropagation()
    event.preventDefault?.()
    setSelectedTrackId(track.id)
    const box = canvasBoxRef.current
    if (!box) return
    const rect = box.getBoundingClientRect()
    const startX = event.clientX
    const startY = event.clientY
    const origX = track.x ?? 0.5
    const origY = track.y ?? 0.5

    const onMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startX) / Math.max(1, rect.width)
      const dy = (moveEvent.clientY - startY) / Math.max(1, rect.height)
      const nextX = Math.min(0.95, Math.max(0.05, +(origX + dx).toFixed(3)))
      const nextY = Math.min(0.95, Math.max(0.05, +(origY + dy).toFixed(3)))
      setRecipe((prev) => {
        if (!prev) return prev
        const nextTracks = (prev.tracks || []).map((item) =>
          item.id === track.id ? { ...item, x: nextX, y: nextY } : item,
        )
        const nextLayers = prev.format === 'recipe'
          ? (prev.layers || []).map((layer) =>
              layer.id === track.id
                ? { ...layer, attrs: { ...(layer.attrs || {}), x: String(nextX), y: String(nextY) } }
                : layer,
            )
          : prev.layers
        return { ...prev, tracks: nextTracks, layers: nextLayers }
      })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleCanvasTouchStart = (event) => {
    if (event.touches.length === 2 && selectedTrack) {
      const dx = event.touches[0].clientX - event.touches[1].clientX
      const dy = event.touches[0].clientY - event.touches[1].clientY
      pinchRef.current = {
        dist: Math.hypot(dx, dy),
        scale: selectedTrack.scale ?? 1,
      }
    }
  }

  const handleCanvasTouchMove = (event) => {
    if (event.touches.length === 2 && pinchRef.current && selectedTrack) {
      const dx = event.touches[0].clientX - event.touches[1].clientX
      const dy = event.touches[0].clientY - event.touches[1].clientY
      const dist = Math.hypot(dx, dy)
      const nextScale = Math.min(
        2.5,
        Math.max(0.4, +(pinchRef.current.scale * (dist / Math.max(10, pinchRef.current.dist))).toFixed(2)),
      )
      updateSelectedTrack({ scale: nextScale })
    }
  }

  const toggleKeyframeAtPlayhead = () => {
    const t = +playhead.toFixed(2)
    setCameraKeyframes((prev) => {
      const existing = prev.find((kf) => Math.abs(kf.time - t) < 0.15)
      if (existing) {
        flash(`Removed 3D Cam keyframe at ${existing.time.toFixed(1)}s`)
        return prev.filter((kf) => kf.id !== existing.id)
      }
      flash(`Added 3D Cam keyframe at ${t.toFixed(1)}s`)
      return [...prev, { id: `kf-${Date.now()}`, time: t, curve: activeCurve }].sort(
        (a, b) => a.time - b.time,
      )
    })
  }

  const startTrackDrag = (event, track, mode) => {
    event.stopPropagation()
    setSelectedTrackId(track.id)
    const container = timelineAreaRef.current
    if (!container || !duration) return
    const rect = container.getBoundingClientRect()
    const startX = event.clientX
    const origStart = track.start
    const origEnd = track.end
    const span = origEnd - origStart

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX
      const dt = (dx / rect.width) * duration
      mutateTracks((tracks) =>
        tracks.map((item) => {
          if (item.id !== track.id) return item
          if (mode === 'move') {
            const nextStart = Math.max(0, +(origStart + dt).toFixed(2))
            return { ...item, start: nextStart, end: +(nextStart + span).toFixed(2) }
          }
          if (mode === 'trim-left') {
            const nextStart = Math.min(origEnd - 0.2, Math.max(0, +(origStart + dt).toFixed(2)))
            return { ...item, start: nextStart }
          }
          const nextEnd = Math.max(origStart + 0.2, +(origEnd + dt).toFixed(2))
          return { ...item, end: nextEnd }
        }),
      )
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      dragRef.current = null
    }

    dragRef.current = mode
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const openJsonFile = () => {
    jsonInputRef.current?.click()
  }

  const handleJsonImport = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const raw = String(reader.result || '').trim()
        const parsed = JSON.parse(raw)
        const nextRatio = parsed.ratio || ratio
        if (parsed.ratio) setRatio(parsed.ratio)
        if (typeof parsed.code === 'string' && parsed.code.trim()) {
          updateCode(parsed.code)
          const nextRecipe = parseCode(parsed.code, { ratio: nextRatio, fps: parsed.fps })
          if (nextRecipe) {
            setRecipe(nextRecipe)
            setTab('timeline')
          }
        } else {
          const nextRecipe = normalizeRecipe(parsed)
          setRecipe(nextRecipe)
          updateCode(JSON.stringify(nextRecipe, null, 2))
          setTab('timeline')
        }
        flash(`Imported ${file.name}`)
      } catch {
        flash('Invalid .json file')
      }
    }
    reader.readAsText(file)
  }

  const exportJson = () => {
    if (!recipe && !code.trim()) {
      flash('Nothing to download yet')
      return
    }
    const payload = {
      app: 'Arfa Cut',
      version: 1,
      project: recipe?.project || 'Untitled cut',
      ratio,
      fps: recipe?.fps || 30,
      duration: recipe?.duration || 0,
      tracks: recipe?.tracks || [],
      code: code || '',
      exportedAt: new Date().toISOString(),
    }
    const slug = (payload.project || 'arfa-cut-project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const filename = `${slug || 'arfa-cut-project'}.json`
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
    flash(`Downloaded ${filename}`)
  }

  const pasteCode = async () => {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip) {
        updateCode(clip)
        flash('Pasted from the clipboard')
        return
      }
    } catch {
      // Clipboard access is blocked in some contexts.
    }
    flash('Clipboard empty — paste directly in the editor')
  }

  const copyAssetPrompt = async (asset) => {
    const text = asset.note || asset.file
    try {
      await navigator.clipboard.writeText(text)
      flash('Image prompt copied')
    } catch {
      flash('Copy is blocked here — select the prompt text instead')
    }
  }

  const importAsset = (asset) => {
    pendingAssetRef.current = asset.file
    assetInputRef.current?.click()
  }

  const handleAssetFile = (event) => {
    const file = event.target.files?.[0]
    const target = pendingAssetRef.current
    event.target.value = ''
    if (!file || !target) return
    const reader = new FileReader()
    reader.onload = () => {
      setImportedAssets((prev) => ({ ...prev, [target]: String(reader.result) }))
      flash(`Imported ${target}`)
    }
    reader.readAsDataURL(file)
  }

  const addAsset = (asset) => {
    const base = recipe || normalizeRecipe({})
    const track = {
      id: `t-${Date.now()}`,
      kind: asset.kind.toLowerCase(),
      label: asset.name,
      start: playhead,
      end: Math.min(base.duration, playhead + 4),
      color: asset.kind === 'Audio' ? '#FACC15' : asset.kind === 'Text' ? '#FACC15' : '#FACC15',
    }
    const updated = {
      ...base,
      tracks: [...base.tracks, track],
    }
    setRecipe(updated)
    setCode(JSON.stringify(updated, null, 2))
    setTab('timeline')
    flash(`Added ${asset.name}`)
  }

  const startExport = async () => {
    if (!canEdit) {
      onRequireToken?.()
      return
    }
    if (!recipe || exportProgress !== null) return
    if (exportedFile?.url) URL.revokeObjectURL(exportedFile.url)
    setExportedFile(null)
    setExportProgress(0)
    try {
      const result = await exportRecipeVideo({
        recipe,
        ratio,
        fps: recipe.fps || 30,
        assetImages: importedAssets,
        onProgress: (pct) => setExportProgress(pct),
      })
      setExportedFile(result)
      setExportProgress(null)
      onExportSuccess?.()
      flash(result.savedNatively ? `Saved to Downloads: ${result.filename}` : `Downloaded ${result.filename}`)
    } catch {
      setExportProgress(null)
      flash('Export failed in this browser')
    }
  }

  const changeRatio = (nextRatio) => {
    setRatio(nextRatio)
    if (nextRatio === '16:9') setPreviewHeight(240)
    setRecipe((prev) => (prev ? { ...prev, ratio: nextRatio } : prev))
  }

  const startPreviewResize = (event) => {
    if (ratio === '16:9') return
    event.preventDefault()
    const startY = event.clientY
    const startH = previewHeight

    const onMove = (moveEvent) => {
      const next = Math.min(420, Math.max(240, Math.round(startH + (moveEvent.clientY - startY))))
      setPreviewHeight(next)
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const ratioBoxStyle =
    ratio === '9:16'
      ? { height: '100%', width: 'auto', aspectRatio: '9 / 16', maxWidth: '100%' }
      : ratio === '1:1'
        ? { height: '100%', width: 'auto', aspectRatio: '1 / 1', maxWidth: '100%' }
        : ratio === '4:5'
          ? { height: '100%', width: 'auto', aspectRatio: '4 / 5', maxWidth: '100%' }
          : { width: '100%', height: 'auto', aspectRatio: '16 / 9', maxHeight: '100%' }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
      <div className="mx-auto flex h-full w-full max-w-[720px] flex-1 flex-col overflow-hidden">
        {/* Toolbar */}
        <header className="flex h-[52px] shrink-0 items-center justify-between px-3">
          <button
            type="button"
            aria-label="Back"
            onClick={handleBack}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
          >
            <Mdi name="arrow-left" size={22} />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Save project"
              onClick={() => saveCode(false)}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-[#FACC15] transition-colors hover:bg-[#432075]"
            >
              <Mdi name="content-save-outline" size={20} />
            </button>
            <button
              type="button"
              aria-label="Length, preview quality and export settings"
              onClick={() => setSheet('settings')}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
            >
              <Mdi name="cog" size={21} />
            </button>
            <button
              type="button"
              disabled={!recipe}
              onClick={() => setSheet('export')}
              className={`h-[38px] w-20 shrink-0 rounded-full text-[14.5px] font-bold transition-colors ${
                recipe
                  ? 'cursor-pointer bg-[#FACC15] text-[#1E0B36] hover:opacity-90'
                  : 'cursor-not-allowed bg-[#35185E] text-[#1E0B36]/40'
              }`}
            >
              Export
            </button>
          </div>
        </header>

        {/* Preview */}
        <div className="shrink-0 px-4">
          <div
            className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-[#1E0B36]"
            style={{ height: ratio === '16:9' ? 240 : previewHeight }}
          >
            <div
              ref={canvasBoxRef}
              style={ratioBoxStyle}
              onTouchStart={handleCanvasTouchStart}
              onTouchMove={handleCanvasTouchMove}
              onTouchEnd={() => {
                pinchRef.current = null
              }}
              className="relative flex items-center justify-center overflow-hidden rounded-lg bg-[#000000]"
            >
              {!recipe ? (
                <div className="flex flex-col items-center px-3 text-center">
                  <Mdi name="movie-open-outline" size={34} className="text-[#FACC15]/70" />
                  <div className="mt-1 text-[13.5px] font-semibold text-white/85">No recipe yet</div>
                  <div className="mt-1 text-[11px] text-white/50">{ratio} canvas</div>
                </div>
              ) : recipe.format === 'recipe' ? (
                <>
                  <RecipePreview
                    recipe={recipe}
                    ratio={ratio}
                    playhead={playhead}
                    playing={playing}
                    assetImages={importedAssets}
                  />
                  {/* Drag handles for recipe layers (preview is visual-only) */}
                  <div className="absolute inset-0 z-20">
                    {(recipe.tracks || [])
                      .filter((t) => playhead >= t.start && playhead <= t.end)
                      .map((t) => {
                        const isSelected = selectedTrackId === t.id
                        return (
                          <button
                            key={`drag-${t.id}`}
                            type="button"
                            onPointerDown={(e) => startCanvasLayerDrag(e, t)}
                            onClick={(e) => { e.stopPropagation(); setSelectedTrackId(t.id) }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-md ${isSelected ? 'ring-2 ring-[#FACC15]' : ''}`}
                            style={{
                              left: `${(t.x ?? 0.5) * 100}%`,
                              top: `${(t.y ?? 0.5) * 100}%`,
                              width: '28%',
                              height: '12%',
                              background: 'transparent',
                              touchAction: 'none',
                            }}
                            aria-label={`Move ${t.label || t.kind}`}
                          />
                        )
                      })}
                  </div>
                </>
              ) : (
                <div className="relative h-full w-full overflow-hidden bg-[#000000]">
                  {recipe.tracks
                    .filter((t) => playhead >= t.start && playhead <= t.end)
                    .map((track) => {
                      const imgSrc = track.src || importedAssets[track.label]
                      const isSelected = selectedTrackId === track.id
                      const posX = (track.x ?? 0.5) * 100
                      const posY = (track.y ?? 0.5) * 100
                      const scaleVal = track.scale ?? 1
                      const localT = Math.max(0, playhead - track.start)
                      const motion = computeLayerMotion(
                        track.anim,
                        localT,
                        Math.max(0.5, track.end - track.start),
                      )
                      const visibleText =
                        track.kind === 'text'
                          ? getVisibleAnimatedText(track.label, track.anim, localT)
                          : track.label

                      return (
                        <div
                          key={track.id}
                          onPointerDown={(e) => startCanvasLayerDrag(e, track)}
                          style={{
                            position: 'absolute',
                            left: `${posX}%`,
                            top: `${posY}%`,
                            transform: `translate(-50%, -50%) scale(${scaleVal}) ${motion.transform}`,
                            opacity: motion.opacity,
                            filter: motion.filter || undefined,
                            clipPath: motion.clipPath || undefined,
                            touchAction: 'none',
                          }}
                          className={`cursor-grab select-none active:cursor-grabbing ${
                            isSelected ? 'rounded-lg ring-2 ring-[#FACC15] ring-offset-2 ring-offset-[#1E0B36]' : ''
                          }`}
                        >
                          {track.kind === 'image' && imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={track.label}
                              draggable={false}
                              className="max-h-[140px] max-w-[200px] rounded-md object-contain shadow-lg"
                            />
                          ) : track.kind === 'text' ? (
                            <div
                              style={getTextBoxStyle(track, localT)}
                              className="whitespace-nowrap px-2 py-1 text-center leading-tight"
                            >
                              {visibleText}
                            </div>
                          ) : track.kind === 'sticker' ? (
                            <MotionIcon name={track.label} variant="pro" size={56} />
                          ) : (
                            <div className="rounded-lg bg-[#FACC15] px-3 py-1.5 text-[12.5px] font-extrabold text-[#1E0B36] shadow-md">
                              {track.label}
                            </div>
                          )}
                        </div>
                      )
                    })}
                </div>
              )}
            </div>
          </div>
          {ratio !== '16:9' ? (
            <div
              role="slider"
              tabIndex={0}
              aria-label="Resize the preview"
              aria-valuemin={240}
              aria-valuemax={420}
              aria-valuenow={previewHeight}
              onPointerDown={startPreviewResize}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') setPreviewHeight((h) => Math.min(420, h + 15))
                if (e.key === 'ArrowUp') setPreviewHeight((h) => Math.max(240, h - 15))
              }}
              className="mx-auto flex h-6 w-full cursor-ns-resize touch-none items-center justify-center select-none"
            >
              <span className="h-1 w-12 rounded-full bg-[#FACC15]/55 transition-colors hover:bg-[#FACC15]" />
            </div>
          ) : (
            <div className="h-3" />
          )}
        </div>

        {/* Transport */}
        <div className="flex h-[54px] shrink-0 items-center justify-between px-4">
          <button
            type="button"
            aria-label="Quality, length and canvas size"
            onClick={() => setSheet('settings')}
            className="flex h-10 w-9 cursor-pointer items-center justify-center text-white/80 hover:text-white"
          >
            <Mdi name="tune" size={20} />
          </button>
          <button
            type="button"
            aria-label="Undo"
            onClick={undo}
            disabled={!past.length}
            className="flex h-11 w-9 cursor-pointer items-center justify-center text-white disabled:cursor-default disabled:text-white/40"
          >
            <Mdi name="undo-variant" size={21} />
          </button>
          <button
            type="button"
            aria-label="Redo"
            onClick={redo}
            disabled={!future.length}
            className="flex h-11 w-9 cursor-pointer items-center justify-center text-white disabled:cursor-default disabled:text-white/40"
          >
            <Mdi name="redo-variant" size={21} />
          </button>
          <button
            type="button"
            aria-label="Back to the start. With a layer picked: tap three times for its start, hold to stretch it to the start"
            onClick={() => {
              setPlaying(false)
              setPlayhead(selectedTrack ? selectedTrack.start : 0)
            }}
            disabled={!recipe}
            className="flex h-11 w-9 cursor-pointer items-center justify-center text-white disabled:cursor-default disabled:text-white/40"
          >
            <Mdi name="skip-backward" size={21} />
          </button>
          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => setPlaying((value) => !value)}
            disabled={!recipe}
            className={`flex h-[46px] w-[46px] items-center justify-center rounded-full transition-colors ${
              recipe ? 'cursor-pointer bg-[#FACC15] text-[#1E0B36]' : 'cursor-not-allowed bg-[#35185E] text-[#1E0B36]/40'
            }`}
          >
            <Mdi name={playing ? 'pause' : 'play'} size={26} />
          </button>
          <button
            type="button"
            aria-label="Jump to the end. With a layer picked: tap three times for its end, hold to stretch it to the end"
            onClick={() => {
              setPlaying(false)
              setPlayhead(selectedTrack ? selectedTrack.end : duration)
            }}
            disabled={!recipe}
            className="flex h-11 w-9 cursor-pointer items-center justify-center text-white disabled:cursor-default disabled:text-white/40"
          >
            <Mdi name="skip-forward" size={21} />
          </button>
          <button
            type="button"
            aria-label="Timeline and preview zoom"
            onClick={() => setSheet('zoom')}
            className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white hover:bg-[#432075]"
          >
            <Mdi name="tune-vertical" size={19} />
          </button>
          <button
            type="button"
            aria-label="Add a layer"
            onClick={() => {
              if (!canEdit) {
                onRequireToken?.()
                return
              }
              setSheet('add-layer')
            }}
            className="flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36] transition-colors hover:bg-white"
          >
            <Mdi name="plus" size={22} />
          </button>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-4">
          <div className="grid h-12 grid-cols-3 rounded-full border border-[#FACC15]/40 bg-[#2A124C] p-1">
            {TAB_ITEMS.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full text-[14.5px] font-bold transition-colors ${
                    active ? 'bg-[#FACC15] text-[#1E0B36]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Mdi name={item.icon} size={16} />
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Tab body */}
        <div
          className={`min-h-0 flex-1 px-4 ${
            tab === 'code' ? 'flex flex-col overflow-hidden pb-[74px]' : 'overflow-y-auto pb-6'
          }`}
        >
          {tab === 'code' && (
            <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2">
              <div className="grid shrink-0 grid-cols-4 gap-2">
                {[
                  { label: 'Save', icon: 'content-save-outline', action: () => saveCode(false) },
                  { label: 'Open', icon: 'folder-open-outline', action: openJsonFile },
                  { label: '.json', icon: 'code-json', action: exportJson },
                  { label: 'Paste', icon: 'content-paste', action: pasteCode },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.action}
                    className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#FACC15]/30 bg-[#35185E] text-[12px] font-bold text-white transition-colors hover:bg-[#432075]"
                  >
                    <Mdi name={chip.icon} size={14} />
                    {chip.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Edit the code"
                onClick={() => setCodeEditorOpen(true)}
                className="relative flex min-h-0 w-full flex-1 cursor-pointer items-start overflow-hidden rounded-2xl border border-[#FACC15]/30 bg-[#17082B] p-3 text-left transition-colors hover:border-[#FACC15]/60"
              >
                {!code ? (
                  <div className="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-1">
                    <Mdi name="code-braces" size={26} className="text-[#FACC15]/60" />
                    <span className="text-[11.5px] font-semibold text-white/45">
                      Tap to paste or edit code
                    </span>
                  </div>
                ) : (
                  <pre className="h-full w-full overflow-hidden whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-white/90">
                    {code}
                  </pre>
                )}
              </button>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="mt-3">
              {!recipe ? (
                <div className="flex flex-col items-center">
                  <div className="mt-2 text-[20px] font-extrabold italic text-white">
                    Start editing
                  </div>
                  <p className="mt-2 max-w-[352px] text-center text-[13px] leading-[18px] text-white/40">
                    Pick the frame, add your clips, photos and music, then build on top with
                    text, shapes, stickers and effects from +.
                  </p>

                  <div className="mt-6 grid w-full grid-cols-2 gap-4">
                    {[
                      { id: '16:9', icon: 'crop-landscape', title: 'Landscape', sub: 'YouTube, screens' },
                      { id: '9:16', icon: 'cellphone', title: 'Portrait', sub: 'Reels, Shorts, Stories' },
                    ].map((option) => {
                      const selected = ratio === option.id
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => changeRatio(option.id)}
                          className={`flex h-[115px] cursor-pointer flex-col items-center justify-center rounded-2xl border bg-[#2A124C] transition-colors ${
                            selected ? 'border-[#FACC15]' : 'border-[#FACC15]/30 hover:bg-[#35185E]'
                          }`}
                        >
                          <Mdi
                            name={option.icon}
                            size={option.id === '16:9' ? 25 : 24}
                            className={selected ? 'text-[#FACC15]' : 'text-white/70'}
                          />
                          <div className={`mt-2 text-[13px] font-bold ${selected ? 'text-white' : 'text-white/70'}`}>
                            {option.title}
                          </div>
                          <div className="mt-1 text-[11px] text-white/40">{option.sub}</div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-4 grid w-full grid-cols-3 gap-2">
                    {MEDIA_TILES.map((tile) => (
                      <button
                        key={tile.label}
                        type="button"
                        onClick={() => {
                          if (tile.label === 'Video') openGalleryPicker('video')
                          else if (tile.label === 'Photos') openGalleryPicker('image')
                          else if (tile.label === 'Music') openGalleryPicker('audio')
                          else if (tile.label === 'Text') addLayerToTimeline('text', 'Text title')
                          else addLayerToTimeline('shape', 'Shape / Card')
                        }}
                        className="flex h-[78px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#2A124C] text-white transition-colors hover:bg-[#35185E]"
                      >
                        <Mdi name={tile.icon} size={24} className="text-[#FACC15]" />
                        <span className="text-[13px] font-bold">{tile.label}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setTab('code')}
                    className="mt-6 cursor-pointer text-[13px] font-semibold text-[#FACC15]"
                  >
                    Have code from Prompt? Paste it in Code
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {/* Timeline with fixed center playhead — layers scroll underneath */}
                  <div className="relative overflow-hidden rounded-2xl border border-[#FACC15]/25 bg-[#2A124C]">
                    {/* Fixed Center Playhead Line */}
                    <div className="pointer-events-none absolute bottom-0 left-1/2 top-0 z-20 w-[2px] -translate-x-1/2 bg-[#FACC15]">
                      <span className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#FACC15]" />
                    </div>

                    <div
                      ref={timelineScrollRef}
                      onScroll={(e) => {
                        if (!duration) return
                        isTimelineScrollingRef.current = true
                        const pxPerSec = 52 * timelineZoom
                        const nextTime = Math.min(
                          duration,
                          Math.max(0, +(e.currentTarget.scrollLeft / pxPerSec).toFixed(2)),
                        )
                        setPlayhead(nextTime)
                        requestAnimationFrame(() => {
                          isTimelineScrollingRef.current = false
                        })
                      }}
                      className="no-scrollbar overflow-x-auto py-3"
                    >
                      <div style={{ paddingLeft: '50%', paddingRight: '50%', width: 'max-content' }}>
                        <div
                          ref={timelineAreaRef}
                          className="relative"
                          style={{ width: Math.max(160, Math.round(duration * 52 * timelineZoom)) }}
                          onClick={() => setSelectedTrackId(null)}
                        >
                          {/* Ruler */}
                          <div className="relative mb-2 h-5 select-none">
                            {Array.from({ length: Math.max(2, Math.ceil(duration) + 1) }).map(
                              (_, sec) => (
                                <span
                                  key={sec}
                                  className="absolute top-0 -translate-x-1/2 text-[9.5px] text-white/45 tabular-nums"
                                  style={{ left: sec * 52 * timelineZoom }}
                                >
                                  {sec}s
                                </span>
                              ),
                            )}
                            <div className="absolute bottom-0 left-0 right-0 h-px bg-[#35185E]" />
                          </div>

                          {/* Layer tracks */}
                          <div className="relative flex flex-col gap-1.5">
                            {recipe.tracks.map((track) => {
                              const left = duration ? (track.start / duration) * 100 : 0
                              const width = duration
                                ? Math.max(4, ((track.end - track.start) / duration) * 100)
                                : 10
                              const active = activeTrack?.id === track.id
                              const selected = selectedTrackId === track.id
                              const linked = linkedIds.includes(track.id)
                              const imgSrc =
                                track.kind === 'image'
                                  ? track.src || importedAssets[track.label]
                                  : null
                              return (
                                <div
                                  key={track.id}
                                  className="relative h-9 w-full overflow-hidden rounded-lg bg-[#1E0B36]"
                                >
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onPointerDown={(e) => startTrackDrag(e, track, 'move')}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSelectedTrackId(track.id)
                                    }}
                                    className={`absolute inset-y-1 flex cursor-grab items-center justify-between overflow-hidden rounded-md px-2 text-[11.5px] font-semibold text-[#1E0B36] select-none active:cursor-grabbing ${
                                      selected ? 'ring-2 ring-white' : ''
                                    }`}
                                    style={{
                                      left: `${left}%`,
                                      width: `${width}%`,
                                      backgroundColor: imgSrc ? '#2A124C' : track.color,
                                      opacity: selected || active ? 1 : 0.78,
                                    }}
                                  >
                                    <span
                                      onPointerDown={(e) => startTrackDrag(e, track, 'trim-left')}
                                      className="absolute bottom-0 left-0 top-0 z-10 w-2 cursor-ew-resize bg-[#17082B]/30 hover:bg-[#17082B]/50"
                                    />
                                    {imgSrc ? (
                                      <img
                                        src={imgSrc}
                                        alt={track.label}
                                        draggable={false}
                                        className="pointer-events-none h-full w-full object-cover"
                                      />
                                    ) : (
                                      <span className="flex min-w-0 items-center gap-1 pl-1">
                                        <Mdi
                                          name={KIND_ICONS[track.kind] || 'layers-outline'}
                                          size={13}
                                        />
                                        <span className="truncate">{track.label}</span>
                                        {linked && <Mdi name="link-variant" size={12} />}
                                      </span>
                                    )}
                                    <span
                                      onPointerDown={(e) => startTrackDrag(e, track, 'trim-right')}
                                      className="absolute bottom-0 right-0 top-0 z-10 w-2 cursor-ew-resize bg-[#17082B]/30 hover:bg-[#17082B]/50"
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Selected layer options — shown only when a layer is clicked */}
                  {selectedTrack && (
                    <div className="flex flex-col gap-2.5 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[12.5px] font-bold text-white">
                          {selectedTrack.kind === 'image' ? 'Image Layer' : selectedTrack.label}
                        </span>
                        <span className="text-[11.5px] text-white/45 tabular-nums">
                          {selectedTrack.start.toFixed(1)}s – {selectedTrack.end.toFixed(1)}s
                        </span>
                        <div className="ml-auto flex items-center gap-1.5">
                          {selectedTrack.kind === 'text' ? (
                            <button
                              type="button"
                              onClick={() => setSheet('edit-text')}
                              className="cursor-pointer rounded-full bg-[#FACC15] px-2.5 py-1 text-[11.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
                            >
                              Edit Text
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSheet('edit-media-anim')}
                              className="cursor-pointer rounded-full bg-[#FACC15] px-2.5 py-1 text-[11.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
                            >
                              Animate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const copy = {
                                ...selectedTrack,
                                id: `layer-${Date.now()}`,
                                label: `${selectedTrack.label} copy`,
                                start: +(selectedTrack.end).toFixed(2),
                                end: +(selectedTrack.end + (selectedTrack.end - selectedTrack.start)).toFixed(2),
                              }
                              mutateTracks((tracks) => [...tracks, copy])
                              setSelectedTrackId(copy.id)
                              flash('Duplicated layer')
                            }}
                            className="cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-[#432075]"
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              mutateTracks((tracks) => tracks.filter((t) => t.id !== selectedTrack.id))
                              setSelectedTrackId(null)
                              flash('Deleted layer')
                            }}
                            className="cursor-pointer rounded-full border border-red-400/30 bg-red-500/10 px-2.5 py-1 text-[11.5px] font-bold text-red-300 hover:bg-red-500/20"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            aria-label="Clear the selection"
                            onClick={() => setSelectedTrackId(null)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/30 bg-[#35185E] text-white/60 hover:text-white"
                          >
                            <Mdi name="close" size={14} />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[11.5px] font-bold text-white/70">Zoom</span>
                        <input
                          type="range"
                          min={0.4}
                          max={2.5}
                          step={0.05}
                          value={selectedTrack.scale ?? 1}
                          onChange={(e) => updateSelectedTrack({ scale: Number(e.target.value) })}
                          className="flex-1 accent-[#FACC15]"
                        />
                        <span className="w-10 text-right text-[11.5px] font-bold tabular-nums text-[#FACC15]">
                          {(selectedTrack.scale ?? 1).toFixed(1)}×
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'assets' && (
            <div className="mt-3">
              {!recipe ? (
                <div className="flex flex-col items-center pt-14 text-center">
                  <Mdi name="image-multiple-outline" size={40} className="text-white/40" />
                  <div className="mt-2 text-[16px] font-semibold text-white/70">
                    No assets required
                  </div>
                  <p className="mt-2 max-w-[336px] text-[13px] leading-4 text-white/40">
                    Images the recipe uses appear here one at a time, in the order they are shown.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('code')}
                    className="mt-6 cursor-pointer text-[13px] font-semibold text-[#FACC15]"
                  >
                    Go to Code
                  </button>
                </div>
              ) : recipe.format === 'recipe' ? (
                recipeAssets.length && activeAsset ? (
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[17px] font-bold text-white">Assets</span>
                        <span className="rounded-full bg-[#35185E] px-2 py-0.5 text-[11px] font-bold text-white/80">
                          {recipeAssets.length}
                        </span>
                      </div>
                      <span className="text-[12px] text-white/45">
                        {importedCount} of {recipeAssets.length} imported
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      {recipeAssets.map((item, index) => {
                        const thumb = importedAssets[item.file]
                        const selected = index === assetIndex
                        return (
                          <button
                            key={`${item.file}-${index}`}
                            type="button"
                            aria-label={`Asset ${index + 1}, ${item.file}, ${
                              thumb ? 'imported' : 'not imported'
                            }`}
                            onClick={() => setAssetIndex(index)}
                            className={`relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border text-[13px] font-bold transition-colors ${
                              selected
                                ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FACC15]'
                                : 'border-[#FACC15]/30 bg-[#141418] text-white/60 hover:bg-[#1b1b21]'
                            }`}
                          >
                            {thumb ? (
                              <img src={thumb} alt="" className="h-full w-full object-contain" />
                            ) : (
                              index + 1
                            )}
                            {thumb ? (
                              <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-[#FACC15]" />
                            ) : null}
                          </button>
                        )
                      })}
                      <span className="ml-auto text-[12px] tabular-nums text-white/45">
                        {assetIndex + 1} / {recipeAssets.length}
                      </span>
                    </div>

                    <div className="mt-3 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#FACC15]/30 bg-[#1E0B36] text-white/50">
                          {activeAssetSrc ? (
                            <img
                              src={activeAssetSrc}
                              alt={activeAsset.file}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <Mdi name="image-outline" size={22} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14.5px] font-semibold text-white">
                            {activeAsset.file}
                          </div>
                          <div
                            className={`mt-0.5 text-[12px] ${
                              activeAssetSrc ? 'text-[#FACC15]' : 'text-[#FACC15]'
                            }`}
                          >
                            {activeAssetSrc ? 'imported' : 'not imported'} · asked for{' '}
                            {activeAsset.kind}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 text-[10.5px] font-bold tracking-[0.12em] text-white/40">
                        IMAGE PROMPT
                      </div>
                      <p className="mt-1.5 text-[13px] leading-5 text-white/80">
                        {activeAsset.note || 'No prompt supplied for this slot.'}
                      </p>

                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => copyAssetPrompt(activeAsset)}
                          className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-[#35185E] text-[12.5px] font-semibold text-white transition-colors hover:bg-[#432075]"
                        >
                          <Mdi name="content-copy" size={16} /> Copy prompt
                        </button>
                        <button
                          type="button"
                          onClick={() => importAsset(activeAsset)}
                          className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[12.5px] font-bold text-[#1E0B36] transition-colors hover:opacity-90"
                        >
                          <Mdi name="image-plus" size={16} />
                          {activeAssetSrc ? 'Replace image' : 'Import image'}
                        </button>
                      </div>
                      <p className="mt-3 text-[11.5px] leading-4 text-white/35">
                        Import puts the file in this slot whatever it is called on your phone, so
                        there is nothing to rename. Only the recipe needs the name above.
                      </p>
                    </div>

                    <div className="mt-1 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={assetIndex === 0}
                        onClick={() => setAssetIndex((value) => Math.max(0, value - 1))}
                        className="flex h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold text-white/70 disabled:cursor-default disabled:text-white/25"
                      >
                        <Mdi name="chevron-left" size={18} /> Back
                      </button>
                      <button
                        type="button"
                        disabled={assetIndex >= recipeAssets.length - 1}
                        onClick={() =>
                          setAssetIndex((value) => Math.min(recipeAssets.length - 1, value + 1))
                        }
                        className="flex h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold text-white/70 disabled:cursor-default disabled:text-white/25"
                      >
                        Next <Mdi name="chevron-right" size={18} />
                      </button>
                    </div>

                    <input
                      ref={assetInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAssetFile}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center pt-10 text-center">
                    <Mdi name="shape-outline" size={40} className="text-white/40" />
                    <div className="mt-2 text-[16px] font-semibold text-white/70">
                      No external assets
                    </div>
                    <p className="mt-2 max-w-[320px] text-[13px] leading-4 text-white/40">
                      This style draws everything itself. Images you need to supply would appear
                      here, in the order the recipe shows them.
                    </p>
                  </div>
                )
              ) : (
                <div className="flex flex-col gap-2">
                  {MOCK_ASSETS.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => addAsset(asset)}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[#FACC15]/30 bg-[#2A124C] px-4 py-3 text-left transition-colors hover:bg-[#35185E]"
                    >
                      <span>
                        <span className="block text-[14px] font-semibold text-white">
                          {asset.name}
                        </span>
                        <span className="block text-[12px] text-white/40">
                          {asset.kind} · {asset.duration}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#35185E] px-3 py-1 text-[12px] font-semibold text-white">
                        + Add
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/30 bg-[#35185E] px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Shortcuts sheet */}
      <Sheet open={sheet === 'shortcuts'} title="Keyboard shortcuts" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-1">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="flex items-center justify-between gap-4 py-2">
              <span className="text-[13.5px] text-white/70">{shortcut.action}</span>
              <kbd className="shrink-0 rounded-md border border-[#FACC15]/30 bg-[#35185E] px-2 py-1 font-mono text-[11.5px] text-white">
                {shortcut.keys}
              </kbd>
            </div>
          ))}
        </div>
      </Sheet>

      {/* Settings sheet (opens from top) */}
      <Sheet open={sheet === 'settings'} title="Sequence settings" position="top" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-4">
          <div>
            <div className="text-[13px] font-bold text-white">Canvas</div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {['16:9', '9:16', '1:1', '4:5'].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => changeRatio(option)}
                  className={`h-10 cursor-pointer rounded-full border text-[13px] font-bold transition-colors ${
                    ratio === option
                      ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FACC15]'
                      : 'border-[#FACC15]/30 bg-[#35185E] text-white'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-4 py-3">
            <span className="text-[13.5px] text-white/70">Preview quality</span>
            <span className="text-[13.5px] font-semibold text-white">High</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-4 py-3">
            <span className="text-[13.5px] text-white/70">Frame rate</span>
            <span className="text-[13.5px] font-semibold text-white">{recipe?.fps || 30} fps</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-4 py-3">
            <span className="text-[13.5px] text-white/70">Length</span>
            <span className="text-[13.5px] font-semibold text-white">
              {duration ? `${duration.toFixed(1)}s` : 'Empty'}
            </span>
          </div>
        </div>
      </Sheet>

      {/* Export sheet */}
      <Sheet open={sheet === 'export'} title="Export video" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[#FACC15]/30 bg-[#17082B] p-3">
            <div className="flex aspect-video items-center justify-center rounded-lg bg-gradient-to-br from-[#35185E] to-[#17082B] text-center">
              <span className="text-[12px] font-semibold text-white/60">
                {recipe?.project} · {ratio} · {recipe?.fps || 30} fps
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[13.5px]">
            <span className="text-white/60">Format</span>
            <span className="font-semibold">MP4 / WebM (auto)</span>
          </div>
          <div className="flex items-center justify-between text-[13.5px]">
            <span className="text-white/60">Resolution</span>
            <span className="font-semibold">
              {ratio === '9:16'
                ? '720 × 1280'
                : ratio === '1:1'
                  ? '1080 × 1080'
                  : ratio === '4:5'
                    ? '864 × 1080'
                    : '1280 × 720'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[13.5px]">
            <span className="text-white/60">Layers &amp; audio</span>
            <span className="font-semibold text-[#FACC15]">Included</span>
          </div>
          {exportProgress !== null && (
            <div className="h-2 overflow-hidden rounded-full bg-[#35185E]">
              <div
                className="h-full rounded-full bg-[#FACC15] transition-all"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
          )}
          <button
            type="button"
            onClick={startExport}
            disabled={exportProgress !== null}
            className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {exportProgress !== null ? `Rendering video… ${exportProgress}%` : 'Export & Download'}
          </button>
          {exportedFile && (
            exportedFile.savedNatively ? (
              <div className="flex items-center justify-center gap-2 rounded-full border border-[#FACC15]/40 bg-[#35185E] px-4 py-2.5 text-[13px] font-bold text-[#FACC15]">
                <Mdi name="check-circle-outline" size={16} />
                Saved to Downloads · {exportedFile.filename}
              </div>
            ) : (
              <a
                href={exportedFile.url}
                download={exportedFile.filename}
                className="flex h-10 items-center justify-center gap-2 rounded-full border border-[#FACC15]/40 bg-[#35185E] text-[13px] font-bold text-[#FACC15] hover:bg-[#432075]"
              >
                <Mdi name="download" size={16} />
                Download {exportedFile.filename}
              </a>
            )
          )}
        </div>
      </Sheet>

      {/* Add layer sheet */}
      <Sheet open={sheet === 'add-layer'} title="Add a layer" onClose={() => setSheet(null)}>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { kind: 'text', label: 'TEXT', icon: 'format-text' },
            { kind: 'sticker', label: 'PRO ICON', icon: 'creation' },
            { kind: 'item', label: 'WIDGET', icon: 'chart-box-outline' },
            { kind: 'shape', label: 'SHAPE', icon: 'shape-plus' },
            { kind: 'image', label: 'IMAGE', icon: 'image-multiple' },
            { kind: 'audio', label: 'AUDIO', icon: 'music-note-plus' },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.kind === 'sticker') {
                  setSheet('pick-pro-icon')
                } else if (item.kind === 'item') {
                  setSheet('pick-widget')
                } else if (item.kind === 'video' || item.kind === 'image' || item.kind === 'audio') {
                  setSheet(null)
                  openGalleryPicker(item.kind)
                } else {
                  addLayerToTimeline(item.kind, item.label)
                }
              }}
              className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#FACC15]/35 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
            >
              <Mdi name={item.icon} size={24} className="text-[#FACC15]" />
              <span className="text-[13px] font-bold">{item.label}</span>
            </button>
          ))}
        </div>
      </Sheet>

      {/* Pro Motion Icon picker sheet */}
      <Sheet open={sheet === 'pick-pro-icon'} title="Pro Motion Icons" onClose={() => setSheet(null)}>
        <div className="grid max-h-[56vh] grid-cols-4 gap-2.5 overflow-y-auto pr-1">
          {(PRO_ICON_CATEGORIES.flatMap((c) => c.keys || []).length
            ? [...new Set([...PRO_ICON_CATEGORIES.flatMap((c) => c.keys || []), ...MOTION_ICON_KEYS])]
            : MOTION_ICON_KEYS
          ).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => addLayerToTimeline('sticker', key, '', { content: key, w: 0.16 })}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#1E0B36] p-2.5 transition-colors hover:border-[#FACC15]/60 hover:bg-[#35185E]"
            >
              <MotionIcon name={key} variant="pro" size={44} />
              <span className="w-full truncate text-center text-[10.5px] font-bold text-white/75">
                {key}
              </span>
            </button>
          ))}
        </div>
      </Sheet>

      {/* Motion Graphic Widgets picker sheet */}
      <Sheet open={sheet === 'pick-widget'} title="Motion Graphic Widgets" onClose={() => setSheet(null)}>
        <div className="flex max-h-[56vh] flex-col gap-2 overflow-y-auto pr-1">
          {MOTION_WIDGETS.map((widget) => (
            <button
              key={widget.id}
              type="button"
              onClick={() =>
                addLayerToTimeline('item', widget.id, '', {
                  content: `${widget.id} "${widget.defaultSlots}"`,
                  slots: widget.defaultSlots,
                  w: widget.defaultW,
                  h: widget.defaultH,
                })
              }
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#1E0B36] p-3 text-left transition-colors hover:border-[#FACC15] hover:bg-[#35185E]"
            >
              <MotionIcon name={widget.icon} variant="pro" size={42} />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-extrabold text-white">{widget.label}</div>
                <div className="truncate text-[11.5px] text-white/50">
                  {widget.id} · {widget.defaultSlots.replace(/\|/g, ' · ')}
                </div>
              </div>
              <Mdi name="plus-circle-outline" size={20} className="text-[#FACC15]" />
            </button>
          ))}
        </div>
      </Sheet>

      {/* Curves sheet */}
      <Sheet open={sheet === 'curves'} title="Keyframe curves" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-2">
          {CURVE_OPTIONS.map((curve) => {
            const selected = activeCurve === curve.id
            return (
              <button
                key={curve.id}
                type="button"
                onClick={() => {
                  setActiveCurve(curve.id)
                  setCameraKeyframes((prev) => prev.map((kf) => ({ ...kf, curve: curve.id })))
                  setSheet(null)
                  flash(`Applied ${curve.label} to all keyframes`)
                }}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                  selected
                    ? 'border-[#FACC15] bg-[#FACC15]/15 text-white'
                    : 'border-[#FACC15]/30 bg-[#1E0B36] text-white/80 hover:bg-white/[0.06]'
                }`}
              >
                <div>
                  <div className="text-[14px] font-bold">{curve.label}</div>
                  <div className="text-[12px] text-white/45">{curve.desc}</div>
                </div>
                {selected && <Mdi name="check" size={18} className="text-[#FACC15]" />}
              </button>
            )
          })}
        </div>
      </Sheet>

      {/* Zoom sheet */}
      <Sheet open={sheet === 'zoom'} title="Timeline & preview zoom" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between text-[13px] font-bold text-white">
              <span>Timeline zoom</span>
              <span className="tabular-nums text-[#FACC15]">{timelineZoom.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={1}
              max={4}
              step={0.5}
              value={timelineZoom}
              onChange={(e) => setTimelineZoom(Number(e.target.value))}
              className="mt-2 w-full accent-[#FACC15]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between text-[13px] font-bold text-white">
              <span>Preview height</span>
              <span className="tabular-nums text-[#FACC15]">{previewHeight}px</span>
            </div>
            <input
              type="range"
              min={120}
              max={340}
              value={previewHeight}
              onChange={(e) => setPreviewHeight(Number(e.target.value))}
              className="mt-2 w-full accent-[#FACC15]"
            />
          </div>
        </div>
      </Sheet>

      {/* Edit Text & Animation sheet */}
      <Sheet
        open={sheet === 'edit-text' && selectedTrack?.kind === 'text'}
        title="Edit Text & Style"
        onClose={() => setSheet(null)}
      >
        {selectedTrack && (
          <div className="flex flex-col gap-4">
            <div>
              <div className="text-[12.5px] font-bold text-white/70">Text</div>
              <input
                type="text"
                autoFocus
                value={selectedTrack.label}
                onChange={(e) => updateSelectedTrack({ label: e.target.value })}
                placeholder="Type your text..."
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FACC15]/40 bg-[#1E0B36] px-3.5 text-[15px] font-bold text-white outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <div className="text-[12.5px] font-bold text-white/70">Font</div>
                <span className="text-[11px] font-bold text-[#FACC15]">2 Fonts</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {FONT_LIBRARY.map((font) => {
                  const active = (selectedTrack.font || 'Anton') === font.id
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() =>
                        updateSelectedTrack({
                          font: font.id,
                          weight: font.defaultWeight,
                          textStyle: font.defaultStyle,
                        })
                      }
                      style={{
                        fontFamily: font.family,
                        fontStyle: font.fontStyle,
                      }}
                      className={`flex h-12 cursor-pointer items-center justify-between rounded-xl border px-3 text-left text-[14px] font-bold ${
                        active
                          ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                          : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/90'
                      }`}
                    >
                      <span className="truncate">{font.name}</span>
                      <span
                        className={`ml-1.5 shrink-0 font-sans text-[9.5px] uppercase ${
                          active ? 'text-[#1E0B36]/75' : 'text-[#FACC15]'
                        }`}
                      >
                        {font.category}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-bold text-white/70">Text Style Preset</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TEXT_STYLE_PRESETS.map((preset) => {
                  const active = (selectedTrack.textStyle || 'bevel-yellow') === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateSelectedTrack({ textStyle: preset.id })}
                      className={`h-8 cursor-pointer rounded-full border px-3 text-[11.5px] font-bold ${
                        active
                          ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                          : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-bold text-white/70">Bold / Weight</div>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {[
                  { label: 'Regular', weight: 500 },
                  { label: 'Bold', weight: 700 },
                  { label: 'Extra Bold', weight: 900 },
                ].map((w) => {
                  const active = (selectedTrack.weight || 800) === w.weight
                  return (
                    <button
                      key={w.weight}
                      type="button"
                      onClick={() => updateSelectedTrack({ weight: w.weight })}
                      className={`h-9 cursor-pointer rounded-xl border text-[12px] font-bold ${
                        active
                          ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                          : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80'
                      }`}
                    >
                      {w.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-bold text-white/70">Color</div>
              <div className="mt-1.5 flex items-center gap-2.5">
                {['#FFFFFF', '#FACC15', '#A855F7', '#22D3EE', '#FF2E88'].map((col) => {
                  const active = (selectedTrack.textColor || '#FFFFFF') === col
                  return (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Text color ${col}`}
                      onClick={() => updateSelectedTrack({ textColor: col })}
                      className={`h-8 w-8 cursor-pointer rounded-full border-2 ${
                        active ? 'scale-110 border-white' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-[12.5px] font-bold text-white/70">Animation</div>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {TEXT_ANIMATIONS.map((anim) => {
                  const active = (selectedTrack.anim || 'fadeUp') === anim.id
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => updateSelectedTrack({ anim: anim.id })}
                      className={`h-9 cursor-pointer rounded-xl border text-[12px] font-bold ${
                        active
                          ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                          : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80'
                      }`}
                    >
                      {anim.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSheet(null)}
              className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
            >
              Done
            </button>
          </div>
        )}
      </Sheet>

      {/* Edit Media / Shape Animation sheet */}
      <Sheet
        open={sheet === 'edit-media-anim' && selectedTrack && selectedTrack.kind !== 'text'}
        title="Layer Animation"
        onClose={() => setSheet(null)}
      >
        {selectedTrack && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-2">
              {MEDIA_ANIMATIONS.map((anim) => {
                const active = (selectedTrack.anim || 'none') === anim.id
                return (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => updateSelectedTrack({ anim: anim.id })}
                    className={`h-10 cursor-pointer rounded-xl border text-[12px] font-bold ${
                      active
                        ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                        : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80'
                    }`}
                  >
                    {anim.label}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
            >
              Done
            </button>
          </div>
        )}
      </Sheet>

      {/* Leave editor confirmation */}
      <Sheet open={sheet === 'back-confirm'} title="Leave the editor?" onClose={() => setSheet(null)}>
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] leading-5 text-white/50">
            Save this cut to Recent Projects before going back?
          </p>
          <button
            type="button"
            onClick={() => confirmBack(true)}
            className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            <Mdi name="content-save-outline" size={17} />
            Save &amp; back
          </button>
          <button
            type="button"
            onClick={() => confirmBack(false)}
            className="h-11 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#1E0B36] text-[14px] font-bold text-white hover:bg-[#35185E]"
          >
            Don&apos;t save
          </button>
        </div>
      </Sheet>

      {/* Fixed bottom Apply bar on Code tab */}
      {tab === 'code' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#FACC15]/25 bg-[#1E0B36]/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-[720px] items-center gap-2">
            <button
              type="button"
              aria-label="Edit the code"
              onClick={() => setCodeEditorOpen(true)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/35 bg-[#2A124C] text-[#FACC15] transition-colors hover:bg-[#35185E]"
            >
              <Mdi name="pencil-outline" size={18} />
            </button>
            <button
              type="button"
              onClick={applyCode}
              className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90"
            >
              <Mdi name="play" size={18} />
              Apply &amp; preview
            </button>
          </div>
        </div>
      )}

      {/* Hidden gallery picker for Video / Photos / Music */}
      <input
        ref={galleryInputRef}
        type="file"
        className="hidden"
        onChange={handleGalleryFile}
      />

      {/* Hidden .json project importer */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleJsonImport}
      />

      {/* Full-screen slide-in Code Editor page */}
      {codeEditorOpen && (
        <div className="sheet-up fixed inset-0 z-50 flex flex-col bg-[#1E0B36]">
          <header className="mx-auto flex w-full max-w-[720px] items-center gap-2 border-b border-[#FACC15]/25 bg-[#2A124C] px-4 py-3">
            <button
              type="button"
              onClick={() => updateCode('')}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-[#35185E]"
            >
              <Mdi name="eraser" size={15} className="text-[#FACC15]" />
              Clear
            </button>
            <button
              type="button"
              onClick={pasteCode}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-[#35185E]"
            >
              <Mdi name="content-paste" size={15} className="text-[#FACC15]" />
              Paste
            </button>
            <button
              type="button"
              onClick={() => setCodeEditorOpen(false)}
              className="ml-auto flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FACC15] px-5 text-[13.5px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90"
            >
              <Mdi name="check" size={16} />
              Done
            </button>
          </header>
          <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col p-4">
            <textarea
              aria-label="Full screen code editor"
              value={code}
              onChange={(event) => updateCode(event.target.value)}
              placeholder="Paste or type your Arfa Cut recipe here..."
              spellCheck={false}
              className="h-full w-full flex-1 resize-none rounded-2xl border border-[#FACC15]/25 bg-[#17082B] p-4 font-mono text-[13px] leading-relaxed text-white outline-none placeholder:text-white/35"
            />
          </div>
        </div>
      )}
    </div>
  )
}
