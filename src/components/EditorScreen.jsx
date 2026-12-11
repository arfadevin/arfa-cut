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
import { isRecipeText, parseRecipeText, secondsToTime } from '../data/recipeParser'
import { exportRecipeVideo } from '../data/videoExporter'
import { generateRecipeEdit } from '../data/aiEditor'
import { getProvider, isAIConfigured, loadAISettings } from '../data/aiSettings'
import { Mdi } from './Mdi'
import { MotionIcon } from './MotionIcon'
import { RecipePreview } from './RecipePreview'
import { Sheet } from './Sheet'

const TAB_ITEMS = [
  { id: 'chat', label: 'Chat', icon: 'message-text-outline' },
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
  const [tab, setTab] = useState('chat')
  const [code, setCode] = useState(seed.code)
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const [chatMessages, setChatMessages] = useState(() => {
    if (initialRecipe?.autoBuild) return [{ role:'system', content:'AI edit ready. Brief mila hai, video bana raha hoon...' }]
    return [{ role:'assistant', content:'Hi! Script ya edit instruction bhejo. Main ArfaCut recipe bana kar preview me apply kar dunga.' }]
  })
  const autoBuildRef = useRef(initialRecipe?.autoBuild || null)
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
    setTab((t)=>t==='chat'?t:t)
  }

  const applyRecipeCode = (nextCode, source='AI') => {
    try {
      const next = parseCode(nextCode, { ratio })
      if (!next) throw new Error('Unreadable recipe')
      setRecipe(next)
      if (next.ratio) setRatio(next.ratio)
      setPlayhead(0)
      setPlaying(false)
      setCode(nextCode)
      flash(source === 'AI' ? 'AI edit preview me apply ho gaya' : 'Recipe apply ho gaya')
      return true
    } catch (err) {
      flash(err.message || 'Recipe apply nahi ho saka')
      return false
    }
  }

  const downloadRecipeFile = () => {
    const serialized = recipe && recipe.format !== 'recipe' ? JSON.stringify(recipe, null, 2) : (code || '')
    if (!serialized.trim()) { flash('Code available nahi hai'); return }
    const blob = new Blob([serialized], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${(recipe?.project || 'arfa-cut').toLowerCase().replace(/[^a-z0-9]+/g,'-')}-recipe.txt`
    link.click()
    URL.revokeObjectURL(url)
    flash('Code file download ho gayi')
  }

  const sendChat = async (forcedText) => {
    const text = String(forcedText ?? chatInput).trim()
    if (!text || chatBusy) return
    if (/\b(code|recipe|file)\b.*\b(do|de|dena|bhejo|send|download)\b|\bcode do\b|\brecipe do\b/i.test(text) && (recipe || code.trim())) {
      setChatMessages((m)=>[...m, {role:'user', content:text}, {role:'assistant', content:'Recipe code file ready hai.'}])
      setChatInput('')
      downloadRecipeFile()
      return
    }
    const settings = loadAISettings()
    if (!isAIConfigured(settings)) {
      setChatMessages((m)=>[...m, {role:'user', content:text}, {role:'assistant', content:'AI API set nahi hai. Profile > AI Settings me provider aur API key daalo. Tab tak manual prompt flow use karo.'}])
      setChatInput('')
      return
    }
    const nextMessages = [...chatMessages, { role:'user', content:text }]
    setChatMessages(nextMessages)
    setChatInput('')
    setChatBusy(true)
    try {
      const brief = autoBuildRef.current?.brief || initialRecipe?.autoBuild?.brief || { script:text, ratio, fps: recipe?.fps || 30, color:'#A855F7', styleName:'Auto' }
      const assets = (recipe?.assets || []).map((a,i)=>({ id:`a${i+1}`, name:a.file || a.label || `asset-${i+1}`, type:a.type || 'file' }))
      const result = await generateRecipeEdit({ brief, instruction:text, currentRecipe: code || (recipe?.format==='recipe' ? '' : ''), assets, history: nextMessages, settings })
      const ok = applyRecipeCode(result.recipe, 'AI')
      setChatMessages((m)=>[...m, { role:'assistant', content: ok ? 'Done. Preview update ho gaya. Agar change chahiye to bolo.' : 'Recipe aaya lekin apply nahi ho saka. Thoda aur clear instruction do.', recipe: result.recipe }])
    } catch (err) {
      setChatMessages((m)=>[...m, { role:'assistant', content: `Error: ${err.message || 'AI request failed'}` }])
    } finally {
      setChatBusy(false)
    }
  }

  useEffect(() => {
    const auto = autoBuildRef.current
    if (!auto?.instruction) return
    autoBuildRef.current = null
    sendChat(auto.instruction)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
    const nextTracks = [...(base.tracks || []), newTrack]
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
            x: '0.5',
            y: '0.5',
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
      mutateTracks((tracks) =>
        tracks.map((item) => (item.id === track.id ? { ...item, x: nextX, y: nextY } : item)),
      )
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
                <RecipePreview
                  recipe={recipe}
                  ratio={ratio}
                  playhead={playhead}
                  playing={playing}
                  assetImages={importedAssets}
                />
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
          <div className={`grid h-12 rounded-full border border-[#FACC15]/40 bg-[#2A124C] p-1 ${( (recipe?.assets?.length > 0) || Object.keys(importedAssets).length > 0) ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {TAB_ITEMS.filter((item)=> item.id !== 'assets' || (recipe?.assets?.length > 0) || Object.keys(importedAssets).length > 0).map((item) => {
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
        <div className="min-h-0 flex-1 overflow-hidden px-4 pb-2">
          {tab === 'chat' && (
            <div className="flex h-full min-h-0 flex-col pt-3">
              <div className="flex-1 overflow-y-auto rounded-2xl border border-[#FACC15]/20 bg-[#17082B] p-3">
                <div className="space-y-3">
                  {chatMessages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${
                        m.role === 'user'
                          ? 'bg-[#FACC15] text-[#1E0B36]'
                          : m.role === 'system'
                            ? 'bg-white/10 text-white/70'
                            : 'bg-[#2A124C] text-white/90 border border-[#FACC15]/15'
                      }`}>
                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                      </div>
                    </div>
                  ))}
                  {chatBusy && (
                    <div className="flex justify-start">
                      <div className="rounded-2xl border border-[#FACC15]/15 bg-[#2A124C] px-3.5 py-2.5 text-[13px] text-white/70">AI video edit kar raha hai...</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {['Make it faster','Change color to yellow','Add bold captions','Fix timing','Code do'].map((chip)=>(
                  <button key={chip} type="button" onClick={()=> chip==='Code do' ? sendChat('code do') : setChatInput(chip)} className="shrink-0 rounded-full border border-[#FACC15]/25 bg-[#2A124C] px-3 py-1.5 text-[11px] font-semibold text-white/80">{chip}</button>
                ))}
              </div>

              <div className="mt-2 flex items-end gap-2 rounded-2xl border border-[#FACC15]/25 bg-[#17082B] p-2">
                <button type="button" onClick={()=>openGalleryPicker('image')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2A124C] text-[#FACC15]" aria-label="Attach asset">
                  <Mdi name="paperclip" size={20} />
                </button>
                <textarea
                  value={chatInput}
                  onChange={(e)=>setChatInput(e.target.value)}
                  placeholder={isAIConfigured(loadAISettings()) ? 'Script ya edit bolo... (e.g. color yellow karo)' : 'API key set nahi hai — Profile me AI Settings kholo'}
                  rows={1}
                  className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-[13px] text-white outline-none placeholder:text-white/35"
                />
                <button type="button" onClick={()=>sendChat()} disabled={chatBusy || !chatInput.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36] disabled:opacity-40" aria-label="Send">
                  <Mdi name="send" size={18} />
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-white/35">
                <span>{isAIConfigured(loadAISettings()) ? `AI ready (${getProvider(loadAISettings().provider)?.name || 'provider'})` : 'Manual mode: Profile me API key daalo'}</span>
                <button type="button" onClick={downloadRecipeFile} className="text-[#FACC15]/80">Download code</button>
              </div>
            </div>
          )}

          {tab === 'assets' && (
            <div className="h-full overflow-y-auto pt-4 pb-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <span className="text-[17px] font-bold text-white">Assets</span>
                  <p className="mt-0.5 text-[12px] text-white/45">Chat me attach karo ya yahan se add karo.</p>
                </div>
                <button type="button" onClick={()=>openGalleryPicker('image')} className="rounded-full bg-[#FACC15] px-4 py-2 text-[12px] font-bold text-[#1E0B36]">Add</button>
              </div>
              {Object.keys(importedAssets).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#FACC15]/30 bg-[#2A124C] px-4 py-8 text-center text-[13px] text-white/50">No assets yet. Chat me image/video attach karo.</div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(importedAssets).map(([name, src]) => (
                    <button key={name} type="button" onClick={()=>{ setSelectedTrackId(null); flash(`Asset: ${name}`) }} className="overflow-hidden rounded-xl border border-[#FACC15]/20 bg-[#17082B]">
                      {/\.(mp4|webm|mov)$/i.test(name) ? <div className="flex aspect-square items-center justify-center text-[#FACC15]"><Mdi name="video-outline" size={28}/></div> : <img src={src} alt={name} className="aspect-square w-full object-cover" />}
                      <div className="truncate px-2 py-1.5 text-[10px] text-white/65">{name}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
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
