import { useEffect, useRef, useState } from 'react'
import { isRecipeText, parseRecipeText } from '../data/recipeParser'
import { exportRecipeVideo, saveVideoToDevice, triggerDownload } from '../data/videoExporter'
import { hasTimestampScript, scriptToRecipe, timestampScriptLabel } from '../data/timestampScript'
import { generateRecipeEdit } from '../data/aiEditor'
import { getProvider, isAIConfigured, loadAISettings } from '../data/aiSettings'
import { Mdi } from './Mdi'
import { RecipePreview } from './RecipePreview'
import { Sheet } from './Sheet'

const EDITOR_TABS = [
  { id: 'chat', label: 'Chat', icon: 'message-text-outline' },
  { id: 'video', label: 'Video', icon: 'movie-open-outline' },
]

function parseCode(code, options = {}) {
  const text = String(code || '').trim()
  if (!text) return null
  if (isRecipeText(text)) {
    try { return parseRecipeText(text, options) } catch { return null }
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed.code === 'string' && isRecipeText(parsed.code)) {
        return parseRecipeText(parsed.code, { ratio: parsed.ratio || options.ratio, fps: parsed.fps || options.fps })
      }
      return null
    } catch { return null }
  }
  return null
}

function resolveSeed(seed) {
  if (!seed) return { code: '', recipe: null, ratio: '16:9', autoBuild: null }
  if (typeof seed === 'string') return { code: seed, recipe: parseCode(seed), ratio: '16:9', autoBuild: null }
  if (typeof seed === 'object') {
    if (seed.autoBuild) return { code: '', recipe: null, ratio: seed.ratio || '16:9', autoBuild: seed.autoBuild }
    if (typeof seed.code === 'string') {
      const ratio = seed.ratio || '16:9'
      return { code: seed.code, recipe: parseCode(seed.code, { ratio, fps: seed.fps }), ratio, autoBuild: null }
    }
  }
  return { code: '', recipe: null, ratio: '16:9', autoBuild: null }
}

export function EditorScreen({ initialRecipe, canEdit = true, onRequireToken, onExportSuccess, onBack, onSaveProject }) {
  const [seed] = useState(() => resolveSeed(initialRecipe))
  const [projectId] = useState(() => initialRecipe?.projectId || `proj-${Date.now()}`)
  const [tab, setTab] = useState('chat')
  const [code, setCode] = useState(seed.code)
  const [recipe, setRecipe] = useState(seed.recipe)
  const [ratio, setRatio] = useState(seed.recipe?.ratio || seed.ratio || '16:9')
  const [playhead, setPlayhead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [toast, setToast] = useState('')
  const [sheet, setSheet] = useState(null)
  const [exportProgress, setExportProgress] = useState(null)
  const [exportResult, setExportResult] = useState(null)
  const [exportError, setExportError] = useState('')
  const [importedAssets, setImportedAssets] = useState({})
  const [chatInput, setChatInput] = useState('')
  const [scriptText, setScriptText] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const chatKey = `arfa-ai-chat-${projectId}`
  const [chatMessages, setChatMessages] = useState(() => {
    try {
      const raw = localStorage.getItem(chatKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length) return parsed
      }
    } catch {}
    return seed.autoBuild
      ? [{ role: 'system', content: 'Brief mila hai. AI se video generate ho raha hai...' }]
      : [{ role: 'assistant', content: 'Hi! Script ya edit instruction bhejo. Main ArfaCut recipe bana kar preview me apply kar dunga.' }]
  })
  const autoBuildRef = useRef(seed.autoBuild)
  const briefRef = useRef(seed.autoBuild?.brief || null)
  const fileInputRef = useRef(null)
  const toastTimer = useRef(null)
  const chatEndRef = useRef(null)
  const abortRef = useRef(null)
  const lastInstructionRef = useRef('')

  const duration = recipe?.duration || 0
  const aiSettings = loadAISettings()
  const aiReady = isAIConfigured(aiSettings)

  const flash = (message) => {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2200)
  }
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  useEffect(() => {
    try { localStorage.setItem(chatKey, JSON.stringify(chatMessages.slice(-30))) } catch {}
  }, [chatMessages, chatKey])

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [chatMessages, chatBusy])

  useEffect(() => {
    if (!playing || !recipe) return undefined
    const timer = setInterval(() => {
      setPlayhead((prev) => {
        const next = +(prev + 0.1).toFixed(1)
        if (next >= duration) { setPlaying(false); return 0 }
        return next
      })
    }, 100)
    return () => clearInterval(timer)
  }, [playing, recipe, duration])

  const saveCode = (silent = false) => {
    const serialized = code || (recipe?.format === 'recipe' ? '' : recipe ? JSON.stringify(recipe, null, 2) : '')
    if (!serialized.trim() && !recipe) { if (!silent) flash('Nothing to save yet'); return }
    try {
      localStorage.setItem('arfa-cut-recipe', serialized)
      onSaveProject?.({ id: projectId, name: recipe?.project || 'Untitled cut', code: serialized, ratio, fps: recipe?.fps || 30 })
      if (!silent) flash('Saved to Recent Projects')
    } catch { if (!silent) flash('Could not save here') }
  }

  useEffect(() => { if (recipe) saveCode(true) }, [recipe, ratio]) // eslint-disable-line react-hooks/exhaustive-deps

  const applyRecipeCode = (nextCode, source = 'AI') => {
    try {
      const next = parseCode(nextCode, { ratio })
      if (!next) throw new Error('Recipe samajh nahi aaya')
      setRecipe(next)
      if (next.ratio) setRatio(next.ratio)
      setCode(nextCode)
      setPlayhead(0)
      setPlaying(false)
      flash(source === 'AI' ? 'AI edit preview me apply ho gaya' : 'Recipe apply ho gaya')
      return true
    } catch (err) {
      flash(err.message || 'Recipe apply nahi ho saka')
      return false
    }
  }

  const downloadRecipeFile = () => {
    const serialized = code || ''
    if (!serialized.trim()) { flash('Abhi koi code nahi hai'); return }
    const blob = new Blob([serialized], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${(recipe?.project || 'arfa-cut').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-recipe.txt`
    link.click()
    URL.revokeObjectURL(url)
    flash('Code file download ho gayi')
  }

  const buildFromTimestampScript = (source, opts = {}) => {
    try {
      const built = scriptToRecipe(source, { ratio, fps: recipe?.fps || 30 })
      const ok = applyRecipeCode(built.code, 'Script')
      if (ok) {
        setScriptText('')
        setSheet(null)
        setTab('video')
        if (!opts.silent) flash(`${built.blocks} scenes ki video ban gayi`)
      }
      return ok
    } catch (err) {
      flash(err?.message || 'Timestamp script samajh nahi aaya')
      return false
    }
  }

  const sendScriptToAI = () => {
    const source = scriptText.trim()
    if (!source) return
    setSheet(null)
    setTab('chat')
    sendChat(source)
  }

  const stopChat = () => {
    try { abortRef.current?.abort() } catch {}
    abortRef.current = null
    setChatBusy(false)
  }

  const sendChat = async (forcedText, opts = {}) => {
    const text = String(forcedText ?? chatInput).trim()
    if (!text || chatBusy) return
    lastInstructionRef.current = text

    if (/\b(code|recipe)\b.*\b(do|de|dena|bhejo|send|download|file)\b|\b(code do|recipe do)\b/i.test(text) && (recipe || code.trim())) {
      setChatMessages((m) => [...m, { role: 'user', content: text }, { role: 'assistant', content: 'Recipe code file ready hai. Download kar lo.' }])
      setChatInput('')
      downloadRecipeFile()
      return
    }

    const settings = loadAISettings()
    if (!isAIConfigured(settings)) {
      if (hasTimestampScript(text)) {
        const built = buildFromTimestampScript(text, { silent: true })
        setChatMessages((m) => [...m, { role: 'user', content: text }, { role: 'assistant', content: built ? 'Timestamp script se video ban gayi. Video tab kholo.' : 'Script ke timestamps padh nahi paya. Format: 00:00 - 00:03 | Hook | text' }])
        setChatInput('')
        return
      }
      if (isRecipeText(text) || text.trim().startsWith('{')) {
        const ok = applyRecipeCode(text, 'Manual')
        setChatMessages((m) => [...m, { role: 'user', content: '[Recipe pasted]' }, { role: 'assistant', content: ok ? 'Recipe apply ho gaya. Preview ready hai.' : 'Recipe read nahi ho paya. Format check karo.' }])
        setChatInput('')
        return
      }
      setChatMessages((m) => [...m, { role: 'user', content: text }, { role: 'assistant', content: 'AI API set nahi hai. Profile > AI Settings me provider + API key daalo for auto edit.\n\nManual mode: bahar se recipe/code copy karke yahin chat me paste kar do, main apply kar dunga.' }])
      setChatInput('')
      return
    }

    const nextMessages = opts.skipUser ? chatMessages : [...chatMessages, { role: 'user', content: text }]
    if (!opts.skipUser) setChatMessages(nextMessages)
    setChatInput('')
    setChatBusy(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const brief = briefRef.current || autoBuildRef.current?.brief || { script: text, ratio, fps: recipe?.fps || 30, color: '#A855F7', styleName: 'Auto', facecam: false, complexity: 'mid' }
      if (!briefRef.current) briefRef.current = brief
      const assets = Object.keys(importedAssets).map((name, i) => ({ id: `asset-${i + 1}`, name, type: /\.(mp4|webm|mov)$/i.test(name) ? 'video' : 'image' }))
      const result = await generateRecipeEdit({ brief, instruction: text, currentRecipe: code, assets, history: nextMessages, settings, signal: controller.signal })
      const ok = applyRecipeCode(result.recipe, 'AI')
      const switched = result.model && settings.model && result.model !== settings.model
      setChatMessages((m) => [
        ...m,
        ...(switched ? [{ role: 'system', content: `Model \"${settings.model}\" available nahi tha, isliye automatically \"${result.model}\" use kiya. Profile me ye model save ho gaya.` }] : []),
        { role: 'assistant', content: ok ? 'Done. Preview update ho gaya. Koi change chahiye to chat me bolo.' : 'Recipe aaya, lekin apply nahi ho saka. Thoda clear instruction do.' },
      ])
      if (opts.autoBuild && ok) setTab('video')
    } catch (err) {
      if (err?.name === 'AbortError') {
        setChatMessages((m) => [...m, { role: 'system', content: 'Generation stop kar diya.' }])
      } else {
        setChatMessages((m) => [...m, { role: 'assistant', content: `Error: ${err.message || 'AI request failed'}` }])
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setChatBusy(false)
    }
  }

  useEffect(() => {
    const auto = autoBuildRef.current
    if (!auto?.instruction) return
    autoBuildRef.current = null
    sendChat(auto.instruction, { autoBuild: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleAssetFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const url = URL.createObjectURL(file)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-') || `asset-${Date.now()}`
    const assetType = file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'image'
    setImportedAssets((prev) => ({ ...prev, [safeName]: url }))
    setChatMessages((m) => [...m, { role: 'user', content: `[Asset attached: ${safeName}]`, asset: { name: safeName, url, type: assetType } }, { role: 'assistant', content: `Asset mil gaya (${safeName}). Batao isko kahan lagana hai — jaise \"${safeName} ko intro me 0:00-0:03 par lagao\".` }])
    setTab('chat')
    flash(`Asset added: ${safeName}`)
  }

  const removeAsset = (name) => {
    setImportedAssets((prev) => {
      const next = { ...prev }
      delete next[name]
      return next
    })
    flash(`Asset removed: ${name}`)
  }

  const handleExport = async () => {
    if (!recipe || recipe.format !== 'recipe') { flash('Export ke liye AI recipe chahiye'); return }
    if (!canEdit) { onRequireToken?.(); return }
    if (exportResult?.url) {
      try { URL.revokeObjectURL(exportResult.url) } catch {}
    }
    setExportResult(null)
    setExportError('')
    setSheet('export')
    setExportProgress(0)
    try {
      const result = await exportRecipeVideo({
        recipe,
        ratio: recipe.ratio || ratio,
        fps: recipe.fps || 30,
        assetImages: importedAssets,
        onProgress: (pct) => setExportProgress(pct),
      })
      setExportResult(result)
      setExportProgress(null)
      onExportSuccess?.()
      flash(`Video ready: ${(result.sizeBytes / 1048576).toFixed(1)} MB`)
    } catch (err) {
      setExportProgress(null)
      setExportError(err?.message || 'Export failed')
      flash('Export failed — detail sheet me dekho')
    }
  }

  const saveExportAgain = async () => {
    if (!exportResult) return
    const method = await saveVideoToDevice(exportResult.blob, exportResult.filename)
    if (method === 'share') flash('Share sheet khul gaya — save karo')
    else if (method === 'picker') flash('Save location chun li — file save ho gayi')
    else if (method === 'bridge') flash('Video gallery me save ho gaya')
    else if (method === 'cancelled') flash('Save cancel ho gaya')
    else if (method === 'download') flash('Download shuru kiya')
    else flash('Save nahi ho paya — Open video karke long-press karo')
  }

  const openExportVideo = () => {
    if (!exportResult) return
    try {
      const opened = window.open(exportResult.url, '_blank')
      if (!opened) flash('New tab block hua — video par long-press karke save karo')
    } catch {
      flash('Open nahi hua — video par long-press karke save karo')
    }
  }

  useEffect(() => () => {
    if (exportResult?.url) {
      try { URL.revokeObjectURL(exportResult.url) } catch {}
    }
  }, [exportResult])

  const ratioBoxStyle = ratio === '9:16'
    ? { height: '100%', width: 'auto', aspectRatio: '9 / 16', maxWidth: '100%' }
    : ratio === '1:1'
      ? { height: '100%', width: 'auto', aspectRatio: '1 / 1', maxWidth: '100%' }
      : ratio === '4:5'
        ? { height: '100%', width: 'auto', aspectRatio: '4 / 5', maxWidth: '100%' }
        : { width: '100%', height: 'auto', aspectRatio: '16 / 9', maxHeight: '100%' }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
      <div className="mx-auto flex h-full w-full max-w-[720px] flex-1 flex-col overflow-hidden">
        <header className="flex h-[52px] shrink-0 items-center justify-between px-3">
          <button type="button" aria-label="Back" onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white">
            <Mdi name="arrow-left" size={22} />
          </button>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Save" onClick={() => saveCode(false)} className="flex h-10 w-10 items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-[#FACC15]">
              <Mdi name="content-save-outline" size={20} />
            </button>
            <button type="button" disabled={!recipe} onClick={handleExport} className={`h-[38px] rounded-full px-5 text-[14px] font-bold ${recipe ? 'bg-[#FACC15] text-[#1E0B36]' : 'bg-[#35185E] text-[#1E0B36]/40'}`}>
              Export
            </button>
          </div>
        </header>

        <div className="shrink-0 px-4 pb-2">
          <div className="grid grid-cols-2 rounded-2xl border border-[#FACC15]/30 bg-[#17082B] p-1">
            {EDITOR_TABS.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex h-11 items-center justify-center gap-2 rounded-xl text-[14px] font-extrabold transition-all ${
                    active ? 'bg-[#FACC15] text-[#1E0B36] shadow-lg shadow-[#FACC15]/25' : 'text-white/60'
                  }`}
                >
                  <Mdi name={item.icon} size={18} />
                  {item.label}
                  {item.id === 'video' && recipe && !active && (
                    <span className="absolute right-3 top-3 h-1.5 w-1.5 rounded-full bg-[#FACC15]" />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 px-4 pb-2">
          {tab === 'chat' && (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex items-center justify-between px-0.5 pb-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/35">Chat</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSheet('script')}
                    className="flex items-center gap-1.5 rounded-full border border-[#FACC15]/25 bg-[#2A124C] px-3 py-1.5 text-[11px] font-bold text-[#FACC15]"
                  >
                    <Mdi name="script-text-outline" size={14} />
                    Timestamp script
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheet('assets')}
                    className="flex items-center gap-1.5 rounded-full border border-[#FACC15]/25 bg-[#2A124C] px-3 py-1.5 text-[11px] font-bold text-[#FACC15]"
                  >
                    <Mdi name="image-multiple-outline" size={14} />
                    Assets{Object.keys(importedAssets).length ? ` (${Object.keys(importedAssets).length})` : ''}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto rounded-2xl border border-[#FACC15]/20 bg-[#17082B] p-3">
                <div className="space-y-3">
                  {chatMessages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${m.role === 'user' ? 'bg-[#FACC15] text-[#1E0B36]' : m.role === 'system' ? 'bg-white/10 text-white/70' : 'bg-[#2A124C] text-white/90 border border-[#FACC15]/15'}`}>
                        {m.asset?.url && (
                          <div className="mb-2 overflow-hidden rounded-xl border border-black/10 bg-black/10">
                            {m.asset.type === 'video' ? <div className="flex h-28 items-center justify-center text-[12px] font-semibold">Video: {m.asset.name}</div> : <img src={m.asset.url} alt={m.asset.name} className="max-h-40 w-full object-cover" />}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                        {m.role === 'assistant' && /code file ready|Download/i.test(m.content || '') && (code || recipe) && (
                          <button type="button" onClick={downloadRecipeFile} className="mt-2 rounded-full bg-[#FACC15] px-3 py-1.5 text-[11px] font-bold text-[#1E0B36]">Download code file</button>
                        )}
                      </div>
                    </div>
                  ))}
                  {chatBusy && <div className="flex justify-start"><div className="rounded-2xl border border-[#FACC15]/15 bg-[#2A124C] px-3.5 py-2.5 text-[13px] text-white/70">AI video edit kar raha hai...</div></div>}
                  <div ref={chatEndRef} />
                </div>
              </div>

              <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                {['Timestamp script', 'Add motion graphics', 'Make it faster', 'Change color to yellow', 'Add bold captions', 'Code do'].map((chip) => (
                  <button key={chip} type="button" onClick={() => chip === 'Code do' ? sendChat('code do') : chip === 'Timestamp script' ? setSheet('script') : setChatInput(chip)} className="shrink-0 rounded-full border border-[#FACC15]/25 bg-[#2A124C] px-3 py-1.5 text-[11px] font-semibold text-white/80">{chip}</button>
                ))}
              </div>

              <div className="mt-2 flex items-end gap-2 rounded-2xl border border-[#FACC15]/25 bg-[#17082B] p-2">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2A124C] text-[#FACC15]" aria-label="Attach asset">
                  <Mdi name="paperclip" size={20} />
                </button>
                <textarea
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e)=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); sendChat(); } }}
                  placeholder={aiReady ? 'Script ya edit bolo...' : 'API key set nahi hai — Profile me AI Settings kholo'}
                  rows={1}
                  className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-[13px] text-white outline-none placeholder:text-white/35"
                />
                {chatBusy ? (
                  <button type="button" onClick={stopChat} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white" aria-label="Stop">
                    <Mdi name="stop" size={18} />
                  </button>
                ) : (
                  <button type="button" onClick={() => sendChat()} disabled={!chatInput.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36] disabled:opacity-40" aria-label="Send">
                    <Mdi name="send" size={18} />
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center justify-between px-1 text-[10px] text-white/35">
                <span>{aiReady ? `AI ready (${getProvider(aiSettings.provider)?.name || 'provider'})` : 'Manual mode: Profile me API key daalo'}</span>
                <div className="flex items-center gap-3">
                  {recipe && <button type="button" onClick={()=>setTab('video')} className="font-bold text-[#FACC15]/90">Video dekho</button>}
                  {lastInstructionRef.current && !chatBusy && <button type="button" onClick={()=>sendChat(lastInstructionRef.current, {skipUser:true})} className="text-white/55">Retry</button>}
                  <button type="button" onClick={()=>{ setChatMessages([{role:'assistant', content:'Naya chat shuru. Script ya edit instruction bhejo.'}]); try{localStorage.removeItem(chatKey)}catch{} }} className="text-white/55">New chat</button>
                  <button type="button" onClick={downloadRecipeFile} className="text-[#FACC15]/80">Download code</button>
                </div>
              </div>
            </div>
          )}

          {tab === 'video' && (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-[#FACC15]/20 bg-black">
                <div style={ratioBoxStyle} className="relative flex items-center justify-center overflow-hidden bg-black">
                  {!recipe ? (
                    <div className="px-6 text-center">
                      <Mdi name="movie-open-outline" size={38} className="mx-auto text-[#FACC15]/70" />
                      <div className="mt-3 text-[14px] font-bold text-white/85">Abhi video nahi bana</div>
                      <div className="mt-1 text-[12px] leading-5 text-white/45">Chat tab me script bhejo — AI motion graphics ke sath video banayega</div>
                      <button type="button" onClick={() => setTab('chat')} className="mt-3 rounded-full bg-[#FACC15] px-4 py-2 text-[12px] font-extrabold text-[#1E0B36]">Chat kholo</button>
                    </div>
                  ) : recipe.format === 'recipe' ? (
                    <RecipePreview recipe={recipe} ratio={ratio} playhead={playhead} playing={playing} assetImages={importedAssets} />
                  ) : (
                    <div className="p-4 text-center text-[12px] text-white/60">Recipe preview ready nahi hai. AI se naya recipe banao.</div>
                  )}
                </div>
              </div>

              <div className="mt-2 flex h-[52px] shrink-0 items-center justify-center gap-4">
                <button type="button" onClick={() => { setPlaying(false); setPlayhead(0) }} disabled={!recipe} className="flex h-10 w-10 items-center justify-center text-white disabled:text-white/35"><Mdi name="skip-backward" size={22} /></button>
                <button type="button" onClick={() => setPlaying((v) => !v)} disabled={!recipe} className={`flex h-11 w-11 items-center justify-center rounded-full ${recipe ? 'bg-[#FACC15] text-[#1E0B36]' : 'bg-[#35185E] text-[#1E0B36]/40'}`}>
                  <Mdi name={playing ? 'pause' : 'play'} size={24} />
                </button>
                <button type="button" onClick={() => { setPlaying(false); setPlayhead(duration) }} disabled={!recipe} className="flex h-10 w-10 items-center justify-center text-white disabled:text-white/35"><Mdi name="skip-forward" size={22} /></button>
                <div className="ml-2 text-[11px] font-semibold text-white/45">{Math.round(playhead * 10) / 10}s / {Math.round(duration * 10) / 10}s</div>
              </div>

              <div className="mt-1 flex gap-2">
                <button type="button" onClick={() => setTab('chat')} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-[#FACC15]/30 bg-[#2A124C] text-[13px] font-bold text-[#FACC15]">
                  <Mdi name="message-text-outline" size={17} />Chat me edit
                </button>
                <button type="button" onClick={handleExport} disabled={!recipe} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36] disabled:opacity-40">
                  <Mdi name="download" size={17} />Export
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <input ref={fileInputRef} type="file" accept="image/*,video/*" className="hidden" onChange={handleAssetFile} />

      <Sheet open={sheet === 'export'} title="Export" onClose={() => { if (exportProgress === null) setSheet(null) }}>
        <div className="space-y-3">
          {exportError ? (
            <div className="rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3">
              <p className="text-[13px] font-bold text-red-200">Export nahi ho paya</p>
              <p className="mt-1 break-words text-[12px] leading-5 text-white/60">{exportError}</p>
              <button type="button" onClick={handleExport} className="mt-3 rounded-full bg-[#FACC15] px-4 py-2 text-[12px] font-extrabold text-[#1E0B36]">Retry</button>
            </div>
          ) : exportResult ? (
            <>
              <video key={exportResult.url} src={exportResult.url} controls autoPlay muted loop playsInline className="max-h-[46vh] w-full rounded-xl bg-black" />
              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span className="truncate">{exportResult.filename}</span>
                <span>{(exportResult.sizeBytes / 1048576).toFixed(1)} MB</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={saveExportAgain} className="h-11 rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36]">Save</button>
                <button type="button" onClick={openExportVideo} className="h-11 rounded-full border border-[#FACC15]/40 bg-[#2A124C] text-[13px] font-bold text-[#FACC15]">Open</button>
                <button type="button" onClick={() => triggerDownload(exportResult.url, exportResult.filename)} className="h-11 rounded-full border border-[#FACC15]/40 bg-[#2A124C] text-[13px] font-bold text-[#FACC15]">Download</button>
              </div>
              <p className="text-[11px] leading-5 text-white/40">Video yahan play ho raha hai to export sahi hai. Save na chale to video par long-press karke save karo, ya Save / Share dabao.</p>
            </>
          ) : (
            <>
              <p className="text-[13px] leading-6 text-white/65">
                {exportProgress === null ? 'Export complete.' : `Video render ho raha hai... ${exportProgress || 0}%`}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-[#FACC15] transition-all" style={{ width: `${Math.max(0, Math.min(100, exportProgress || 0))}%` }} />
              </div>
              <p className="text-[11px] leading-5 text-white/40">Preview ke frames direct render hote hain, isliye video me wahi dikhega jo preview me hai. Render ke waqt screen on rakho.</p>
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={sheet === 'script'} title="Timestamp script" onClose={() => setSheet(null)}>
        <div className="space-y-3">
          <p className="text-[12px] leading-5 text-white/55">
            Timestamps wala script paste karo. Har line ka time lock rahega — AI usi range me scene, text aur motion graphics banayega.
          </p>
          <textarea
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            rows={8}
            placeholder={'00:00 - 00:03 | Hook | Make videos in 2 minutes\n00:03 - 00:07 | Problem | Editing takes hours\n00:07 - 00:11 | Solution | Chat se edit karo'}
            className="w-full resize-none rounded-2xl border border-[#FACC15]/25 bg-[#17082B] p-3 text-[12px] leading-6 text-white outline-none placeholder:text-white/30"
          />
          <div className="flex items-center justify-between text-[11px] text-white/40">
            <span>{timestampScriptLabel(scriptText) || 'Format: 00:00 - 00:03 | Title | text'}</span>
            <button type="button" onClick={() => setScriptText('')} className="text-white/50">Clear</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!scriptText.trim()}
              onClick={() => buildFromTimestampScript(scriptText)}
              className="h-11 rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36] disabled:opacity-40"
            >
              Build video
            </button>
            <button
              type="button"
              disabled={!scriptText.trim() || !aiReady}
              onClick={sendScriptToAI}
              className="h-11 rounded-full border border-[#FACC15]/40 bg-[#2A124C] text-[13px] font-bold text-[#FACC15] disabled:opacity-40"
            >
              AI se banao
            </button>
          </div>
          <p className="text-[11px] leading-5 text-white/35">
            Build video bina AI ke bhi chalta hai. AI se banao me timings fixed rehti hain aur AI text ko graphics me design karta hai.
          </p>
        </div>
      </Sheet>

      <Sheet open={sheet === 'assets'} title="Assets" onClose={() => setSheet(null)}>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[12px] leading-5 text-white/55">Image/video attach karo, phir batao kahan lagana hai.</p>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="shrink-0 rounded-full bg-[#FACC15] px-4 py-2 text-[12px] font-extrabold text-[#1E0B36]">Add</button>
          </div>
          {Object.keys(importedAssets).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#FACC15]/30 bg-[#2A124C] px-4 py-8 text-center text-[13px] text-white/50">No assets yet.</div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(importedAssets).map(([name, src]) => (
                <div key={name} className="overflow-hidden rounded-xl border border-[#FACC15]/20 bg-[#17082B]">
                  {/\.(mp4|webm|mov)$/i.test(name) ? <div className="flex aspect-[4/3] items-center justify-center bg-black text-[#FACC15]"><Mdi name="video-outline" size={28} /></div> : <img src={src} alt={name} className="aspect-[4/3] w-full object-cover" />}
                  <div className="flex items-center gap-2 px-2 py-2">
                    <div className="min-w-0 flex-1 truncate text-[10px] text-white/70">{name}</div>
                    <button type="button" onClick={() => { setChatInput(`Use asset ${name} at 00:00.00 to 00:03.00 in the video.`); setSheet(null); setTab('chat') }} className="text-[10px] font-bold text-[#FACC15]">Use</button>
                    <button type="button" onClick={() => removeAsset(name)} className="text-[10px] text-white/40">Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>

      {toast && <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/30 bg-[#35185E] px-4 py-2 text-[12px] font-semibold text-white shadow-lg">{toast}</div>}
    </div>
  )
}
