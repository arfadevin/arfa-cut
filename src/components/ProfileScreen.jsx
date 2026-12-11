import { useEffect, useState } from 'react'
import { loadFeedbackPrefs, saveFeedbackPrefs } from '../data/feedback'
import { AI_PROVIDERS, clearAISettings, getProvider, loadAISettings, saveAISettings } from '../data/aiSettings'
import { listProviderModels, testAIConnection } from '../data/aiEditor'
import { Mdi } from './Mdi'
import { AppSelect } from './AppSelect'

const PREFS_KEY = 'arfa-cut-prefs'

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // Ignore storage errors.
  }
  return { ratio: '16:9', fps: 30 }
}

const RESOURCES = [
  { id: 'tutorial', icon: 'play-box-outline', label: 'Tutorial' },
  { id: 'guide', icon: 'book-open-page-variant-outline', label: 'Guide' },
  { id: 'version', icon: 'update', label: 'Version' },
]

export function ProfileScreen({
  user,
  recentCount = 0,
  onBack,
  onClearProjects,
  onOpenSheet,
  onSignOut,
}) {
  const [prefs, setPrefs] = useState(loadPrefs)
  const [feedback, setFeedback] = useState(loadFeedbackPrefs)
  const [ai, setAi] = useState(loadAISettings)
  const [aiTesting, setAiTesting] = useState(false)
  const [modelOptions, setModelOptions] = useState([])
  const [modelLoading, setModelLoading] = useState(false)
  const [modelLoadedFor, setModelLoadedFor] = useState('')
  const [toast, setToast] = useState('')
  const displayName = user?.displayName || 'Arfa Cut Creator'
  const userEmail = user?.email || 'Signed in with Google'
  const initials = (user?.displayName || user?.email || 'AC')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'AC'

  const toggleFeedback = (key) => {
    const next = saveFeedbackPrefs({ ...feedback, [key]: !feedback[key] })
    setFeedback(next)
    flash(`${key === 'haptics' ? 'Touch vibration' : 'Click sound'} ${next[key] ? 'on' : 'off'}`)
  }

  const saveAi = () => {
    const next = saveAISettings(ai)
    setAi(next)
    flash(next.apiKey ? 'AI settings saved' : 'AI settings saved (no key)')
  }
  const removeAi = () => {
    clearAISettings()
    setAi({ provider: '', apiKey: '', model: '' })
    flash('AI key removed')
  }
  const loadModels = async (silent = false) => {
    if (!ai.provider || !ai.apiKey) {
      if (!silent) flash('Provider aur API key pehle daalo')
      return
    }
    setModelLoading(true)
    try {
      const models = await listProviderModels({ provider: ai.provider, apiKey: ai.apiKey.trim() })
      setModelOptions(models)
      setModelLoadedFor(`${ai.provider}:${ai.apiKey.trim()}`)
      if (!models.length) {
        if (!silent) flash('Koi model available nahi mila')
      } else if (!ai.model) {
        setAi((v) => ({ ...v, model: models[0].value }))
        flash('Default model set ho gaya')
      } else if (!models.some((m) => m.value === ai.model) && !silent) {
        flash('Ye model available nahi hai — list se choose karo')
      }
    } catch (err) {
      if (!silent) flash(err.message || 'Models load nahi hue')
    } finally {
      setModelLoading(false)
    }
  }

  useEffect(() => {
    if (!ai.provider || !ai.apiKey) return undefined
    const key = `${ai.provider}:${ai.apiKey.trim()}`
    if (modelLoadedFor === key) return undefined
    const timer = setTimeout(() => loadModels(true), 700)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai.provider, ai.apiKey])

  const testAi = async () => {
    setAiTesting(true)
    try {
      const usedModel = await testAIConnection(ai)
      if (usedModel && usedModel !== ai.model) {
        const next = { ...ai, model: usedModel }
        setAi(next)
        flash(`API connected — model ${usedModel}`)
      } else {
        flash('API connected')
      }
    } catch (err) {
      flash(err.message || 'API test failed')
    } finally { setAiTesting(false) }
  }

  const flash = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  const updatePref = (key, value) => {
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage errors.
    }
    flash(`Default ${key === 'ratio' ? 'canvas ratio' : 'frame rate'} updated`)
  }

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col overflow-y-auto px-6 pb-4 pt-5">
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Back to Home"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
          >
            <Mdi name="arrow-left" size={22} />
          </button>
          <h1 className="text-[26px] font-extrabold tracking-[-0.5px] text-white">Profile</h1>
        </header>

        {/* Account Card */}
        <section className="mt-6 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
          <div className="flex items-center gap-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-full border border-[#FACC15]/50 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[17px] font-black text-[#1E0B36]">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15.5px] font-bold text-white">
                {displayName}
              </div>
              <div className="truncate text-[12.5px] text-white/65">
                {userEmail}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded-full bg-[#FACC15]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FACC15]">
                  Google Account
                </span>
                <span className="text-[12px] text-white/50">Firebase Auth</span>
              </div>
            </div>
          </div>
        </section>

        {/* AI Settings */}
        <section className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
          <div className="flex items-center gap-2">
            <Mdi name="robot-outline" size={18} className="text-[#FACC15]" />
            <h2 className="text-[15px] font-bold text-white">AI Settings (Chat Edit)</h2>
          </div>
          <p className="mt-2 text-[12px] leading-5 text-white/55">API key local device me save hogi. Key daloge to prompt se direct AI edit hoga. Key nahi hogi to purana manual prompt flow chalega.</p>
          <div className="mt-3 space-y-3">
            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-white/60">Provider</div>
              <AppSelect
                value={ai.provider}
                placeholder="Select provider"
                options={AI_PROVIDERS.map((p) => ({ value: p.id, label: p.name, hint: p.defaultModel }))}
                onChange={(value) => {
                  const provider = getProvider(value)
                  setModelOptions([])
                  setModelLoadedFor('')
                  setAi((v) => ({ ...v, provider: value, model: provider?.defaultModel || '' }))
                }}
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-white/60">Model</span>
                <button
                  type="button"
                  onClick={() => loadModels(false)}
                  disabled={modelLoading || !ai.provider || !ai.apiKey}
                  className="text-[11px] font-bold text-[#FACC15] disabled:text-white/25"
                >
                  {modelLoading ? 'Loading...' : 'Load models'}
                </button>
              </div>
              <input value={ai.model} onChange={(e)=>setAi((v)=>({...v, model:e.target.value}))} placeholder={getProvider(ai.provider)?.defaultModel || 'model name'} className="h-11 w-full rounded-xl border border-white/10 bg-[#1E0B36] px-3 text-[13px] text-white outline-none placeholder:text-white/30" />
              {modelOptions.length > 0 && (
                <AppSelect
                  className="mt-2"
                  title="Available models"
                  value={modelOptions.some((m) => m.value === ai.model) ? ai.model : ''}
                  placeholder={`Pick from ${modelOptions.length} available model${modelOptions.length === 1 ? '' : 's'}`}
                  options={modelOptions}
                  onChange={(value) => setAi((v) => ({ ...v, model: value }))}
                />
              )}
              {modelOptions.length > 0 && ai.model && !modelOptions.some((m) => m.value === ai.model) && (
                <p className="mt-1.5 text-[11px] leading-4 text-amber-300/90">
                  Ye model aapke account me available nahi lagta. List se valid model choose karo.
                </p>
              )}
            </div>
            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-white/60">API Key</div>
              <input type="password" value={ai.apiKey} onChange={(e)=>setAi((v)=>({...v, apiKey:e.target.value}))} placeholder={getProvider(ai.provider)?.keyPlaceholder || 'API key'} className="h-11 w-full rounded-xl border border-white/10 bg-[#1E0B36] px-3 text-[13px] text-white outline-none placeholder:text-white/30" />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={saveAi} className="h-10 flex-1 rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36]">Save</button>
              <button type="button" onClick={testAi} disabled={aiTesting || !ai.provider || !ai.apiKey} className="h-10 flex-1 rounded-full border border-[#FACC15]/40 bg-[#1E0B36] text-[13px] font-bold text-[#FACC15] disabled:opacity-40">{aiTesting ? 'Testing...' : 'Test'}</button>
              <button type="button" onClick={removeAi} className="h-10 rounded-full border border-white/15 px-4 text-[13px] font-semibold text-white/70">Remove</button>
            </div>
            <div className={`rounded-xl px-3 py-2 text-[12px] font-semibold ${ai.provider && ai.apiKey ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-white/45'}`}>
              {ai.provider && ai.apiKey ? `Ready: ${getProvider(ai.provider)?.name}` : 'API not set — manual prompt flow active'}
            </div>
          </div>
        </section>

        {/* Feature 1: Default Studio Preferences */}
        <section className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
          <div className="flex items-center gap-2">
            <Mdi name="tune-variant" size={18} className="text-[#FACC15]" />
            <h2 className="text-[15px] font-bold text-white">Default Studio Settings</h2>
          </div>

          <div className="mt-3">
            <div className="text-[12.5px] font-semibold text-white/60">Default Canvas Ratio</div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {['16:9', '9:16', '1:1', '4:5'].map((ratio) => {
                const active = prefs.ratio === ratio
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => updatePref('ratio', ratio)}
                    className={`h-9 cursor-pointer rounded-xl border text-[13px] font-bold transition-colors ${
                      active
                        ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                        : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80 hover:bg-[#35185E]'
                    }`}
                  >
                    {ratio}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-4">
            <div className="text-[12.5px] font-semibold text-white/60">Default Frame Rate</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[24, 30, 60].map((fps) => {
                const active = prefs.fps === fps
                return (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => updatePref('fps', fps)}
                    className={`h-9 cursor-pointer rounded-xl border text-[13px] font-bold transition-colors ${
                      active
                        ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                        : 'border-[#FACC15]/25 bg-[#1E0B36] text-white/80 hover:bg-[#35185E]'
                    }`}
                  >
                    {fps} fps
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* Feature 2: Tap Feedback (Vibration & Click Sound) */}
        <section className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
          <div className="flex items-center gap-2">
            <Mdi name="vibrate" size={18} className="text-[#FACC15]" />
            <h2 className="text-[15px] font-bold text-white">Tap Feedback</h2>
          </div>
          <div className="mt-3 flex flex-col gap-2.5">
            {[
              { key: 'haptics', label: 'Touch Vibration', desc: 'Vibrate softly on every tap' },
              { key: 'sound', label: 'Click Sound', desc: 'Play subtle tap sound on click' },
            ].map((item) => {
              const enabled = feedback[item.key]
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-[13.5px] font-semibold text-white">{item.label}</div>
                    <div className="text-[11.5px] text-white/50">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={item.label}
                    onClick={() => toggleFeedback(item.key)}
                    className={`relative h-[26px] w-[44px] shrink-0 cursor-pointer rounded-full transition-colors ${
                      enabled ? 'bg-[#FACC15]' : 'bg-[#35185E]'
                    }`}
                  >
                    <span
                      className={`absolute top-[3px] h-5 w-5 rounded-full transition-all ${
                        enabled ? 'left-[21px] bg-[#1E0B36]' : 'left-[3px] bg-white/60'
                      }`}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </section>

        {/* Feature 3: Local Storage & Projects */}
        <section className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
          <div className="flex items-center gap-2">
            <Mdi name="folder-cog-outline" size={18} className="text-[#FACC15]" />
            <h2 className="text-[15px] font-bold text-white">Local Storage &amp; Projects</h2>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-[#1E0B36] px-3.5 py-3">
            <div>
              <div className="text-[13.5px] font-semibold text-white">Saved Projects</div>
              <div className="text-[12px] text-white/50">
                {recentCount} {recentCount === 1 ? 'project' : 'projects'} stored on this device
              </div>
            </div>
            <button
              type="button"
              disabled={recentCount === 0}
              onClick={() => {
                onClearProjects?.()
                flash('Cleared saved projects')
              }}
              className="cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#2A124C] px-3 py-1.5 text-[12px] font-bold text-[#FACC15] transition-colors hover:bg-[#35185E] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear all
            </button>
          </div>
        </section>

        {/* Tutorial, Guide & Version */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {RESOURCES.map((resource) => (
            <div key={resource.id} className="flex flex-col">
              <button
                type="button"
                aria-label={resource.label}
                onClick={() => onOpenSheet(resource.id)}
                className="flex h-[68px] w-full cursor-pointer items-center justify-center rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] text-[#FACC15] transition-colors hover:bg-[#35185E]"
              >
                <Mdi name={resource.icon} size={22} />
              </button>
              <span className="mt-1 text-center text-[12px] font-semibold text-white/90">
                {resource.label}
              </span>
            </div>
          ))}
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={() => {
            flash('Signed out')
            onSignOut?.()
          }}
          className="mt-5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/40 bg-[#2A124C] text-[14.5px] font-extrabold text-[#FACC15] transition-colors hover:bg-[#35185E]"
        >
          <Mdi name="logout-variant" size={19} />
          Log out
        </button>

        {toast && (
          <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/35 bg-[#2A124C] px-4 py-2 text-[12.5px] font-semibold text-[#FACC15] shadow-lg">
            {toast}
          </div>
        )}
      </main>
  )
}
