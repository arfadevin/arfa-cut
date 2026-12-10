import { useEffect, useState } from 'react'
import { redeemProductToken } from '../data/productAccess'
import { Mdi } from './Mdi'

const PLAN_FEATURES = ['Every editing feature', 'Unlimited exports', 'AI Prompt Builder & JSON import']

function getRemainingParts(expiresAt, now) {
  if (!expiresAt) return null
  const diff = Math.max(0, Number(expiresAt) - now)
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return {
    expired: diff <= 0,
    days,
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  }
}

export function SubscribeScreen({ user, userDoc, accessStatus, onBack }) {
  const [tokenInput, setTokenInput] = useState('')
  const [activating, setActivating] = useState(false)
  const [tokenError, setTokenError] = useState('')
  const [congratsPlan, setCongratsPlan] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const hasActiveToken = Boolean(accessStatus?.allowed && userDoc?.activeToken)

  useEffect(() => {
    if (!hasActiveToken || !userDoc?.tokenExpiresAt) return () => {}
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasActiveToken, userDoc?.tokenExpiresAt])

  const handleActivateToken = async (e) => {
    e.preventDefault()
    if (activating) return
    setTokenError('')
    setActivating(true)
    try {
      const updated = await redeemProductToken(tokenInput)
      setTokenInput('')
      setCongratsPlan(`Access active until ${new Date(updated.expiresAt).toLocaleDateString()}`)
    } catch (err) {
      setTokenError(err?.message || 'Unable to activate token.')
    } finally {
      setActivating(false)
    }
  }

  const remaining = getRemainingParts(userDoc?.tokenExpiresAt, now)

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
        <div className="text-[22px] font-extrabold tracking-[-0.5px] text-white">Arfa Cut</div>
      </header>

      <div className="mt-6 rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {hasActiveToken && (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36]">
                <Mdi name="check-bold" size={18} />
              </span>
            )}
            <span className="text-[20px] font-extrabold text-white">
              {hasActiveToken ? accessStatus.label : 'Access Pass'}
            </span>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11.5px] font-bold ${
              hasActiveToken ? 'bg-[#FACC15]/15 text-[#FACC15]' : 'bg-white/10 text-white/60'
            }`}
          >
            {hasActiveToken ? 'Active' : 'Token Required'}
          </span>
        </div>

        {hasActiveToken ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FACC15]/15 text-[#FACC15]">
                <Mdi name="check-decagram" size={26} />
              </span>
              <div className="min-w-0">
                <div className="text-[14.5px] font-extrabold text-white">
                  Access Token Activated
                </div>
                <div className="mt-0.5 truncate font-mono text-[11.5px] text-[#FACC15]">
                  {userDoc.activeToken}
                </div>
              </div>
            </div>

            {remaining ? (
              <div>
                <div className="mb-2 text-[12px] font-bold tracking-wide text-white/60 uppercase">
                  Time Remaining
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Days', val: remaining.days },
                    { label: 'Hours', val: remaining.hours },
                    { label: 'Min', val: remaining.minutes },
                    { label: 'Sec', val: remaining.seconds },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex flex-col items-center rounded-2xl border border-[#FACC15]/25 bg-[#1E0B36] py-3"
                    >
                      <span className="font-mono text-[22px] font-black leading-none text-[#FACC15]">
                        {item.val}
                      </span>
                      <span className="mt-1 text-[10.5px] font-bold text-white/55 uppercase">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-4 py-3 text-center text-[13.5px] font-bold text-[#FACC15]">
                Lifetime Access Unlocked
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleActivateToken} className="mt-4 space-y-2.5">
            <label className="block text-[12px] font-bold text-white/70">Enter Access Token</label>
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="ARFA-..."
              className="h-11 w-full rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] px-3.5 font-mono text-[13px] text-white placeholder-white/35 outline-none focus:border-[#FACC15]"
            />
            {tokenError && (
              <div className="rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-[12px] font-semibold text-red-200">
                {tokenError}
              </div>
            )}
            <button
              type="submit"
              disabled={activating}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36] hover:opacity-90 disabled:opacity-60"
            >
              <Mdi name="key-variant" size={18} />
              {activating ? 'Activating...' : 'Activate Access Token'}
            </button>
          </form>
        )}

        <div className="mt-5 flex flex-col gap-2.5 border-t border-white/10 pt-4">
          {PLAN_FEATURES.map((feature) => (
            <div key={feature} className="flex items-center gap-2 text-[13.5px] text-white/70">
              <Mdi name="check" size={16} className="text-[#FACC15]" />
              {feature}
            </div>
          ))}
        </div>

        <a
          href="https://arfacut.pages.dev/"
          target="_blank"
          rel="noreferrer"
          className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#FACC15]/40 bg-[#1E0B36] text-[14px] font-bold text-[#FACC15] hover:bg-[#35185E]"
        >
          <Mdi name="open-in-new" size={18} />
          Open arfacut.pages.dev
        </a>
      </div>

      {/* Congratulations Popup */}
      {congratsPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-3xl border border-[#FACC15]/45 bg-[#2A124C] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36] shadow-lg">
              <Mdi name="check-bold" size={34} />
            </div>
            <h2 className="mt-4 text-[22px] font-black text-white">Congratulations!</h2>
            <p className="mt-1.5 text-[13.5px] leading-5 text-white/70">
              Your <span className="font-bold text-[#FACC15]">{congratsPlan}</span> access token is
              now active. All Arfa Cut tools are unlocked!
            </p>
            <button
              type="button"
              onClick={() => setCongratsPlan('')}
              className="mt-5 h-11 w-full cursor-pointer rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36]"
            >
              Start Creating
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
