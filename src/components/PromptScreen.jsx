import { useEffect, useRef, useState } from 'react'
import { SAMPLE_TRANSCRIPT } from '../data/mockData'
import {
  PROMPT_COMPLEXITIES,
  PROMPT_STYLES,
  buildDemoRecipe,
  buildMasterPrompt,
  detectTimestamps,
} from '../data/promptBuilder'
import { Mdi } from './Mdi'
import { Sheet } from './Sheet'
import { isAIConfigured } from '../data/aiSettings'

const RATIOS = ['16:9', '9:16', '1:1', '4:5']
const FRAME_RATES = [24, 30, 60]
const COLOR_THEMES = [
  { id: 'purple', label: 'Purple', hex: '#A855F7' },
  { id: 'yellow', label: 'Yellow', hex: '#FACC15' },
  { id: 'pink', label: 'Pink', hex: '#FF2E88' },
  { id: 'cyan', label: 'Cyan', hex: '#22D3EE' },
  { id: 'emerald', label: 'Emerald', hex: '#34D399' },
]

const WARNING_TEXT =
  'No timestamps in this text. The app cannot invent them — upload an .srt to sync animations, or the AI will ask you for the voiceover length.'

function hslToHex(h, s, l) {
  const sNorm = s / 100
  const lNorm = l / 100
  const a = sNorm * Math.min(lNorm, 1 - lNorm)
  const f = (n) => {
    const k = (n + h / 30) % 12
    const color = lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase()
}

function fallbackCopy(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try {
    document.execCommand('copy')
  } catch {
    // Ignore — the caller reports the failure.
  }
  document.body.removeChild(area)
}

export function PromptScreen({ canEdit = true, onRequireToken, onBack, onSendToEditor, onOpenSheet }) {
  const aiReady = isAIConfigured()
  const [transcript, setTranscript] = useState('')
  const [ratio, setRatio] = useState('16:9')
  const [fps, setFps] = useState(30)
  const [styleId, setStyleId] = useState('neon_motion')
  const [complexityId, setComplexityId] = useState('mid')
  const [selectedColor, setSelectedColor] = useState(COLOR_THEMES[0])
  const [customHue, setCustomHue] = useState(272)
  const [customSat, setCustomSat] = useState(90)
  const [customLight, setCustomLight] = useState(65)
  const [customHex, setCustomHex] = useState('#A855F7')
  const [menu, setMenu] = useState(null)
  const [prompt, setPrompt] = useState(null)
  const [promptPageOpen, setPromptPageOpen] = useState(false)
  const [showPrompt, setShowPrompt] = useState(true)
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState('')
  const [sheet, setSheet] = useState(null)
  const transcriptFile = useRef(null)
  const copiedTimer = useRef(null)
  const toastTimer = useRef(null)

  useEffect(
    () => () => {
      clearTimeout(copiedTimer.current)
      clearTimeout(toastTimer.current)
    },
    [],
  )

  const flash = (message) => {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2200)
  }

  const hasText = transcript.trim().length > 0
  const hasTimestamps = detectTimestamps(transcript)

  const readTranscriptFile = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setTranscript(String(reader.result || ''))
      setPrompt(null)
    }
    reader.readAsText(file)
    event.target.value = ''
  }

  const getPrompt = () => {
    if (!canEdit) {
      onRequireToken?.()
      return
    }
    const text = transcript.trim()
    if (!text) {
      flash('Paste a transcript first')
      return
    }
    const result = buildMasterPrompt({
      transcript: text,
      ratio,
      fps,
      facecam: false,
      styleId,
      complexityId,
      color: selectedColor,
    })
    setPrompt(result)
    setShowPrompt(true)
    setCopied(false)
    setPromptPageOpen(true)
    flash('Prompt ready')
  }

  const shareToClaude = async () => {
    if (!prompt) return
    try {
      await navigator.clipboard.writeText(prompt.text)
    } catch {
      fallbackCopy(prompt.text)
    }
    flash('Prompt copied — opening Claude')
    window.open('https://claude.ai/new', '_blank', 'noopener,noreferrer')
  }

  const deletePrompt = () => {
    setPrompt(null)
    setPromptPageOpen(false)
    flash('Prompt deleted')
  }

  const copyPrompt = async () => {
    if (!prompt) return
    try {
      await navigator.clipboard.writeText(prompt.text)
    } catch {
      fallbackCopy(prompt.text)
    }
    setCopied(true)
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), 2200)
  }

  const downloadPrompt = () => {
    if (!prompt) return
    const blob = new Blob([prompt.text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `arfa-cut-prompt-${styleId}-${complexityId}.txt`
    link.click()
    URL.revokeObjectURL(url)
    flash('Prompt downloaded')
  }

  const openEditor = () => {
    if (!canEdit) { onRequireToken?.(); return }
    const text = transcript.trim() || SAMPLE_TRANSCRIPT
    if (aiReady) {
      const style = PROMPT_STYLES.find((s) => s.id === styleId) || PROMPT_STYLES[0]
      onSendToEditor({
        ratio, fps,
        autoBuild: {
          brief: { script: text, ratio, fps, styleId, styleName: style.name, complexity: complexityId, color: selectedColor?.hex || customHex || '#A855F7', facecam: false },
          instruction: 'Generate ArfaCut recipe for this script.',
        },
      })
      return
    }
    const recipe = buildDemoRecipe({ transcript: text, ratio, fps, facecam: false, styleId, color: selectedColor })
    onSendToEditor({ code: recipe, ratio, fps })
  }

  const pasteTranscript = async () => {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip) {
        setTranscript(clip)
        setPrompt(null)
        flash('Transcript pasted')
        return
      }
    } catch {
      // Clipboard blocked in some browsers.
    }
    flash('Clipboard empty — paste directly in the box')
  }

  const clearTranscript = () => {
    setTranscript('')
    setPrompt(null)
    flash('Transcript cleared')
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
      <div className="mx-auto flex h-full w-full max-w-[720px] flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="flex h-[52px] shrink-0 items-center px-4">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
          >
            <Mdi name="arrow-left" size={22} />
          </button>
          <h1 className="ml-3 text-[20px] font-extrabold tracking-[-0.3px] text-white">
            Get Prompt &amp; Code
          </h1>
          <button
            type="button"
            aria-label="How it works"
            onClick={() => onOpenSheet('how-it-works')}
            className="ml-auto flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
          >
            <Mdi name="help" size={20} />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden px-4 pb-3 pt-1">
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            {/* Script input with Upload (left) and Paste & Clear (right) inside */}
            <div className="relative flex min-h-[112px] flex-1 flex-col">
              <textarea
                value={transcript}
                onChange={(event) => {
                  setTranscript(event.target.value)
                  setPrompt(null)
                }}
                placeholder="Paste Your Transcript Here…."
                className="h-full w-full flex-1 resize-none rounded-2xl border border-[#FACC15]/30 bg-[#35185E] p-3 pb-11 text-[14px] leading-5 text-white placeholder:text-white/40 focus:border-[#FACC15]/60 focus:outline-none"
              />
              {!hasText && (
                <button
                  type="button"
                  onClick={() => transcriptFile.current?.click()}
                  className="absolute bottom-2.5 left-2.5 flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#FACC15]/40 bg-[#FACC15] px-3 text-[12px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90"
                >
                  <Mdi name="tray-arrow-up" size={14} />
                  Upload
                </button>
              )}
              <input
                ref={transcriptFile}
                type="file"
                accept=".txt,.srt,text/plain"
                className="hidden"
                onChange={readTranscriptFile}
              />
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                {!hasText ? (
                  <button
                    type="button"
                    onClick={pasteTranscript}
                    className="flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#FACC15]/40 bg-[#2A124C] px-3 text-[12px] font-bold text-[#FACC15] transition-colors hover:bg-[#432075]"
                  >
                    <Mdi name="content-paste" size={14} />
                    Paste
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={clearTranscript}
                    className="flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#FACC15]/30 bg-[#2A124C] px-3 text-[12px] font-bold text-white/90 transition-colors hover:bg-[#432075]"
                  >
                    <Mdi name="eraser" size={14} className="text-[#FACC15]" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {hasText && !hasTimestamps && (
              <div className="flex items-center gap-2.5 rounded-xl border border-[#FACC15]/30 bg-[#FACC15]/10 px-3 py-2">
                <Mdi name="alert-outline" size={17} className="shrink-0 text-[#FACC15]" />
                <p className="line-clamp-2 text-[11.5px] leading-[15px] text-white/75">{WARNING_TEXT}</p>
              </div>
            )}

            {/* Format settings */}
            <div className="rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[14px] font-extrabold text-white">Ratio</div>
                  <button
                    type="button"
                    onClick={() => setMenu('ratio')}
                    className="mt-1.5 flex h-10 w-full cursor-pointer items-center justify-between rounded-full bg-[#FACC15] px-3.5 text-[14px] font-bold text-[#1E0B36]"
                  >
                    <span>{ratio}</span>
                    <span className="flex items-center gap-1">
                      <Mdi name="crop-landscape" size={16} className="text-[#1E0B36]/60" />
                      <Mdi name="menu-down" size={20} />
                    </span>
                  </button>
                </div>
                <div>
                  <div className="text-[14px] font-extrabold text-white">Frame Rate</div>
                  <button
                    type="button"
                    onClick={() => setMenu('fps')}
                    className="mt-1.5 flex h-10 w-full cursor-pointer items-center justify-between rounded-full bg-[#FACC15] px-3.5 text-[14px] font-bold text-[#1E0B36]"
                  >
                    <span>{fps} fps</span>
                    <span className="flex items-center gap-1">
                      <Mdi name="video-outline" size={16} className="text-[#1E0B36]/60" />
                      <Mdi name="menu-down" size={20} />
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Theme Color (default Purple + Custom) */}
            <div className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[13.5px] font-extrabold text-white">Theme Color</div>
                <span className="text-[11.5px] font-bold text-[#FACC15]">
                  {selectedColor.label} ({selectedColor.hex})
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                {COLOR_THEMES.map((item) => {
                  const active = selectedColor.id === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.label}
                      onClick={() => {
                        setSelectedColor(item)
                        setPrompt(null)
                      }}
                      className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-transform ${
                        active ? 'scale-110 border-white' : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: item.hex }}
                    >
                      {active && <Mdi name="check" size={14} className="text-[#1E0B36]" />}
                    </button>
                  )
                })}
                <button
                  type="button"
                  aria-label="Custom color"
                  onClick={() => setMenu('color')}
                  className={`ml-auto flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-bold transition-colors ${
                    selectedColor.id === 'custom'
                      ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                      : 'border-[#FACC15]/35 bg-[#1E0B36] text-white hover:bg-[#35185E]'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/40"
                    style={{
                      backgroundColor:
                        selectedColor.id === 'custom' ? selectedColor.hex : customHex,
                    }}
                  />
                  <span>Custom</span>
                </button>
              </div>
            </div>

            {/* Editing styles — always visible */}
            <div>
              <div className="flex items-center">
                <h2 className="text-[16px] font-extrabold text-white">Editing Styles</h2>
              </div>

              <div className="mt-1.5 flex flex-col gap-2">
                {PROMPT_STYLES.slice(0, 1).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label="MOTION GRAPHICS"
                    onClick={() => {
                      setStyleId(item.id)
                      setPrompt(null)
                    }}
                    className="flex min-h-[54px] w-full cursor-pointer items-center gap-3 rounded-2xl border border-[#FACC15] bg-[#FACC15] px-3 py-2 text-left"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E0B36] text-[#FACC15]">
                      <Mdi name={item.icon} size={19} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-extrabold leading-[20px] text-[#1E0B36]">
                        MOTION GRAPHICS
                      </span>
                    </span>
                    <span className="mr-1 h-[10px] w-[10px] shrink-0 rounded-full bg-[#1E0B36]" />
                  </button>
                ))}
              </div>
            </div>

            {/* Complexity */}
            <div className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-3">
              <div className="text-[14px] font-extrabold text-white">Complexity</div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {PROMPT_COMPLEXITIES.map((level) => {
                  const selected = level.id === complexityId
                  return (
                    <button
                      key={level.id}
                      type="button"
                      aria-label={level.label}
                      onClick={() => {
                        setComplexityId(level.id)
                        setPrompt(null)
                      }}
                      className="h-8 cursor-pointer rounded-full text-[12px] font-bold transition-colors"
                      style={
                        selected
                          ? { backgroundColor: level.color, color: '#FFFFFF' }
                          : { backgroundColor: 'rgba(255,255,255,0.08)', color: level.color }
                      }
                    >
                      {level.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={getPrompt}
            className="mt-2 flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[15px] font-extrabold text-[#1E0B36] transition-colors hover:opacity-90"
          >
            <Mdi name="auto-fix" size={18} />
            Get Prompt
          </button>
        </div>
      </div>

      {/* Dedicated Prompt Result Page */}
      {promptPageOpen && prompt && (
        <div className="sheet-up fixed inset-0 z-50 flex flex-col bg-[#1E0B36] text-white">
          <header className="mx-auto flex h-[56px] w-full max-w-[720px] shrink-0 items-center gap-3 border-b border-[#FACC15]/25 bg-[#2A124C] px-4">
            <button
              type="button"
              aria-label="Back to prompt builder"
              onClick={() => setPromptPageOpen(false)}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white hover:bg-[#432075]"
            >
              <Mdi name="arrow-left" size={22} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[18px] font-extrabold text-white">Prompt Ready</div>
              <div className="text-[11.5px] text-[#FACC15]/80">
                MOTION GRAPHICS · {ratio} · {fps} fps
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[720px] flex-1 overflow-y-auto px-4 pb-10 pt-4">
            <div className="rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-4">
              <div className="flex items-center gap-2.5">
                <Mdi name="check-circle" size={22} className="text-[#FACC15]" />
                <div className="text-[16px] font-extrabold text-white">Handoff ready</div>
              </div>
              <p className="mt-1.5 text-[13px] leading-[19px] text-white/60">
                Send this prompt to Claude. Copy the generated [ASSETS] and [RECIPE] blocks and paste them in Editing.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={copyPrompt}
                  className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90"
                >
                  <Mdi name="content-copy" size={16} />
                  {copied ? 'Copied' : 'Copy prompt'}
                </button>
                <button
                  type="button"
                  onClick={downloadPrompt}
                  className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/35 bg-[#35185E] text-[13px] font-bold text-white transition-colors hover:bg-[#432075]"
                >
                  <Mdi name="download-outline" size={16} className="text-[#FACC15]" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={shareToClaude}
                  className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/35 bg-[#35185E] text-[13px] font-bold text-white transition-colors hover:bg-[#432075]"
                >
                  <Mdi name="share-variant-outline" size={16} className="text-[#FACC15]" />
                  Share to Claude
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrompt((value) => !value)}
                  className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/35 bg-[#35185E] text-[13px] font-bold text-white transition-colors hover:bg-[#432075]"
                >
                  <Mdi name={showPrompt ? 'eye-off-outline' : 'eye-outline'} size={16} className="text-[#FACC15]" />
                  {showPrompt ? 'Hide prompt' : 'Show prompt'}
                </button>
              </div>

              <button
                type="button"
                onClick={deletePrompt}
                className="mt-2.5 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/25 bg-[#1E0B36] text-[12.5px] font-bold text-[#FACC15] transition-colors hover:bg-[#35185E]"
              >
                <Mdi name="trash-can-outline" size={15} />
                Delete prompt
              </button>

              {showPrompt && (
                <pre className="no-scrollbar mt-4 max-h-[300px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#FACC15]/30 bg-[#17082B] p-3.5 font-mono text-[11.5px] leading-[17px] text-white/80">
                  {prompt.text}
                </pre>
              )}

              <button
                type="button"
                onClick={openEditor}
                className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36] transition-opacity hover:opacity-90"
              >
                <Mdi name={aiReady ? 'robot-outline' : 'code-tags'} size={17} />
                {aiReady ? 'Build Video with AI' : 'Got the code? Open the editor'}
              </button>
            </div>
          </main>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/30 bg-[#35185E] px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Coming soon sheets */}
      <Sheet
        open={sheet === 'artifacts'}
        title="Artifacts & GPTs"
        onClose={() => setSheet(null)}
      >
        <div className="flex flex-col items-center px-2 pb-2 text-center">
          <Mdi name="cloud-check-outline" size={40} className="text-[#FACC15]" />
          <div className="mt-3 text-[15px] font-bold text-white">Artifacts &amp; GPTs is coming…</div>
          <p className="mt-2 max-w-[320px] text-[13px] leading-5 text-white/50">
            Ready-made GPTs and artifacts for each editing style will live here, so you can hand off
            a prompt without leaving Arfa Cut.
          </p>
          <button
            type="button"
            onClick={() => setSheet(null)}
            className="mt-5 h-11 w-full cursor-pointer rounded-full bg-white text-[14px] font-extrabold text-[#1E0B36] hover:bg-white/90"
          >
            Got it
          </button>
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'own-style'}
        title="Your own editing style"
        onClose={() => setSheet(null)}
      >
        <div className="flex flex-col items-center px-2 pb-2 text-center">
          <Mdi name="creation" size={40} className="text-[#FACC15]" />
          <div className="mt-3 text-[15px] font-bold text-white">
            Your own editing style is coming…
          </div>
          <p className="mt-2 max-w-[320px] text-[13px] leading-5 text-white/50">
            Soon you will be able to describe a look in your own words, save it, and get a prompt
            tuned to exactly that style.
          </p>
          <button
            type="button"
            onClick={() => setSheet(null)}
            className="mt-5 h-11 w-full cursor-pointer rounded-full bg-white text-[14px] font-extrabold text-[#1E0B36] hover:bg-white/90"
          >
            Got it
          </button>
        </div>
      </Sheet>

      {/* Aspect Ratio popup */}
      <Sheet open={menu === 'ratio'} title="Select Aspect Ratio" onClose={() => setMenu(null)}>
        <div className="flex flex-col gap-2">
          {RATIOS.map((option) => {
            const active = option === ratio
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setRatio(option)
                  setMenu(null)
                }}
                className={`flex h-12 w-full cursor-pointer items-center justify-between rounded-xl border px-4 text-[15px] font-bold transition-colors ${
                  active
                    ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                    : 'border-[#FACC15]/25 bg-[#1E0B36] text-white hover:bg-[#35185E]'
                }`}
              >
                <span>{option}</span>
                {active && <Mdi name="check" size={18} />}
              </button>
            )
          })}
        </div>
      </Sheet>

      {/* Frame Rate popup */}
      <Sheet open={menu === 'fps'} title="Select Frame Rate" onClose={() => setMenu(null)}>
        <div className="flex flex-col gap-2">
          {FRAME_RATES.map((rate) => {
            const active = rate === fps
            return (
              <button
                key={rate}
                type="button"
                onClick={() => {
                  setFps(rate)
                  setMenu(null)
                }}
                className={`flex h-12 w-full cursor-pointer items-center justify-between rounded-xl border px-4 text-[15px] font-bold transition-colors ${
                  active
                    ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                    : 'border-[#FACC15]/25 bg-[#1E0B36] text-white hover:bg-[#35185E]'
                }`}
              >
                <span>{rate} fps</span>
                {active && <Mdi name="check" size={18} />}
              </button>
            )
          })}
        </div>
      </Sheet>
      {/* Custom Color popup (website UI) */}
      <Sheet open={menu === 'color'} title="Custom Theme Color" onClose={() => setMenu(null)}>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] p-3">
            <div
              className="h-12 w-12 shrink-0 rounded-xl border-2 border-white/30"
              style={{ backgroundColor: customHex }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-white/60">Selected Hex Color</div>
              <input
                type="text"
                value={customHex}
                onChange={(e) => setCustomHex(e.target.value.toUpperCase())}
                maxLength={7}
                className="mt-1 h-9 w-full rounded-lg border border-[#FACC15]/30 bg-[#2A124C] px-3 font-mono text-[14px] font-bold text-white outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[12px] font-bold text-white/80">
              <span>Hue</span>
              <span>{customHue}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={customHue}
              onChange={(e) => {
                const h = Number(e.target.value)
                setCustomHue(h)
                setCustomHex(hslToHex(h, customSat, customLight))
              }}
              className="mt-1.5 h-3 w-full cursor-pointer appearance-none rounded-full"
              style={{
                background:
                  'linear-gradient(to right, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)',
              }}
            />
          </div>

          <div>
            <div className="flex justify-between text-[12px] font-bold text-white/80">
              <span>Saturation</span>
              <span>{customSat}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={customSat}
              onChange={(e) => {
                const s = Number(e.target.value)
                setCustomSat(s)
                setCustomHex(hslToHex(customHue, s, customLight))
              }}
              className="mt-1.5 w-full accent-[#FACC15]"
            />
          </div>

          <div>
            <div className="flex justify-between text-[12px] font-bold text-white/80">
              <span>Brightness</span>
              <span>{customLight}%</span>
            </div>
            <input
              type="range"
              min={25}
              max={80}
              value={customLight}
              onChange={(e) => {
                const l = Number(e.target.value)
                setCustomLight(l)
                setCustomHex(hslToHex(customHue, customSat, l))
              }}
              className="mt-1.5 w-full accent-[#FACC15]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const validHex = /^#[0-9A-F]{6}$/i.test(customHex) ? customHex.toUpperCase() : '#A855F7'
              setSelectedColor({ id: 'custom', label: 'Custom', hex: validHex })
              setPrompt(null)
              setMenu(null)
            }}
            className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            Apply Color
          </button>
        </div>
      </Sheet>
    </div>
  )
}
