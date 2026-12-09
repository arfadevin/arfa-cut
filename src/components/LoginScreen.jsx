import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { formatAuthError, signInWithGoogle, subscribeNativeGoogleAuth } from '../data/firebase'
import { Mdi } from './Mdi'

const ANIMATED_PHRASES = [
  'Motion Graphics Studio',
  'Smart Timeline Editing',
  'Instant AI Prompts',
  'Studio Quality Exports',
]

function GoogleIcon({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  )
}

export function LoginScreen({ initialError = '' }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(initialError)
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)

  const trackRef = useRef(null)
  const dragStartRef = useRef({ pointerX: 0, maxTravel: 220 })
  const knobSize = 58
  const trackPadding = 6

  useEffect(() => {
    const timer = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ANIMATED_PHRASES.length)
    }, 2400)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    return subscribeNativeGoogleAuth(({ loading: nextLoading, error: nextError }) => {
      const isLoading = Boolean(nextLoading)
      setLoading(isLoading)
      if (!isLoading) {
        setDragX(0)
      }
      if (typeof nextError === 'string') {
        setError(nextError)
      }
    })
  }, [])

  const triggerGoogleLogin = async () => {
    if (loading) return
    setError('')
    setLoading(true)
    if (typeof window !== 'undefined' && window.AndroidBridge) {
      try {
        window.AndroidBridge.googleLogin()
      } catch (err) {
        setError(formatAuthError(err))
        setLoading(false)
        setDragX(0)
      }
      return
    }
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(formatAuthError(err))
      setDragX(0)
    } finally {
      setLoading(false)
    }
  }

  const getMaxTravel = () => {
    const width = trackRef.current?.clientWidth || 320
    return Math.max(120, width - knobSize - trackPadding * 2)
  }

  const handlePointerDown = (event) => {
    if (loading) return
    const maxTravel = getMaxTravel()
    dragStartRef.current = { pointerX: event.clientX - dragX, maxTravel }
    setDragging(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handlePointerMove = (event) => {
    if (!dragging || loading) return
    const { pointerX, maxTravel } = dragStartRef.current
    const nextX = Math.max(0, Math.min(maxTravel, event.clientX - pointerX))
    setDragX(nextX)
  }

  const handlePointerEnd = () => {
    if (!dragging) return
    setDragging(false)
    const maxTravel = dragStartRef.current.maxTravel || getMaxTravel()
    if (dragX >= maxTravel * 0.72) {
      setDragX(maxTravel)
      triggerGoogleLogin()
    } else {
      setDragX(0)
    }
  }

  const maxTravel = getMaxTravel()
  const progress = Math.min(1, dragX / maxTravel)

  return (
    <main className="flex h-[100dvh] w-full flex-col items-center justify-between overflow-hidden bg-[#1E0B36] px-6 pb-8 pt-8 text-white">
      {/* Top Header */}
      <header className="flex w-full max-w-[440px] items-center justify-center">
        <div className="text-[26px] font-black tracking-[2.5px] text-white uppercase">
          ARFA CUT
        </div>
      </header>

      {/* Center Animated Text Section */}
      <section className="flex w-full max-w-[440px] flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 rounded-full border border-[#FACC15]/35 bg-[#2A124C] px-4 py-1.5 text-[11.5px] font-bold tracking-wider text-[#FACC15] uppercase"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#FACC15]" />
          Next-Gen Video Editor
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08 }}
          className="mt-5 text-[34px] font-black leading-[1.12] tracking-[-0.8px] text-white"
        >
          Edit Beyond
          <span className="block text-[#FACC15]">Ordinary</span>
        </motion.h1>

        <div className="mt-4 flex h-9 items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={ANIMATED_PHRASES[phraseIndex]}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.35 }}
              className="text-[15px] font-semibold tracking-wide text-white/75"
            >
              {ANIMATED_PHRASES[phraseIndex]}
            </motion.p>
          </AnimatePresence>
        </div>
      </section>

      {/* Bottom Swipe-to-Login Area */}
      <section className="flex w-full max-w-[440px] flex-col items-center gap-3">
        {error && (
          <div className="flex w-full items-start gap-2.5 rounded-2xl border border-[#FACC15]/40 bg-[#2A124C] px-3.5 py-3 text-[12.5px] leading-4 text-[#FACC15]">
            <Mdi name="alert-circle-outline" size={18} className="mt-0.5 shrink-0 text-[#FACC15]" />
            <span>{error}</span>
          </div>
        )}

        <div
          ref={trackRef}
          className="relative flex h-[70px] w-full items-center overflow-hidden rounded-full border border-[#FACC15]/45 bg-[#2A124C] p-[6px] shadow-2xl select-none"
        >
          {/* Yellow progress fill behind knob */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-[#FACC15]/20"
            style={{
              width: `${dragX + knobSize + trackPadding}px`,
              transition: dragging ? 'none' : 'width 240ms ease',
            }}
          />

          {/* Center label + looping right arrow guide */}
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 pl-14 pr-4"
            style={{ opacity: Math.max(0.15, 1 - progress * 1.3) }}
          >
            <span className="text-[14.5px] font-extrabold tracking-wide text-white/90">
              {loading ? 'Signing in...' : 'Swipe to Login'}
            </span>
            {!loading && (
              <div className="flex items-center">
                {[0, 1, 2].map((idx) => (
                  <motion.span
                    key={idx}
                    animate={{ x: [0, 8, 0], opacity: [0.25, 1, 0.25] }}
                    transition={{
                      duration: 1.25,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: idx * 0.18,
                    }}
                    className="-ml-1 flex items-center text-[#FACC15]"
                  >
                    <Mdi name="chevron-right" size={20} />
                  </motion.span>
                ))}
              </div>
            )}
          </div>

          {/* Draggable Google Logo Knob */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Swipe right with Google to Login"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            style={{
              width: `${knobSize}px`,
              height: `${knobSize}px`,
              transform: `translateX(${dragX}px)`,
              transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="relative z-10 flex shrink-0 cursor-grab touch-none items-center justify-center rounded-full bg-[#FACC15] shadow-lg active:cursor-grabbing"
          >
            {loading ? (
              <Mdi name="loading" size={28} className="animate-spin text-[#1E0B36]" />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm">
                <GoogleIcon size={26} />
              </span>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
