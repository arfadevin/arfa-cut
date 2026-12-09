import { useEffect, useState } from 'react'
import { formatAuthError, signInWithGoogle, subscribeNativeGoogleAuth } from '../data/firebase'
import { Mdi } from './Mdi'

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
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

  useEffect(() => {
    return subscribeNativeGoogleAuth(({ loading: nextLoading, error: nextError }) => {
      setLoading(Boolean(nextLoading))
      if (typeof nextError === 'string') {
        setError(nextError)
      }
    })
  }, [])

  const handleGoogleLogin = async () => {
    if (loading) return
    setError('')
    setLoading(true)
    if (typeof window !== 'undefined' && window.AndroidBridge) {
      try {
        window.AndroidBridge.googleLogin()
      } catch (err) {
        setError(formatAuthError(err))
        setLoading(false)
      }
      return
    }
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex h-[100dvh] w-full flex-col items-center justify-between overflow-hidden bg-[#1E0B36] px-6 py-8 text-white">
      <div className="flex w-full max-w-[440px] items-center justify-between">
        <div className="text-[22px] font-extrabold tracking-[-0.5px] text-white">Arfa Cut</div>
        <span className="rounded-full border border-[#FACC15]/35 bg-[#2A124C] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FACC15]">
          Studio
        </span>
      </div>

      <section className="w-full max-w-[440px] rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-6 shadow-2xl">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#FACC15]/35 bg-[#35185E]">
          <img
            src="/logo.jpg"
            alt="Arfa Cut"
            className="h-10 w-10 rounded-xl object-cover"
          />
        </div>

        <h1 className="mt-5 text-[26px] font-extrabold leading-tight tracking-[-0.5px] text-white">
          Sign in to Arfa Cut
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-5 text-white/65">
          Use your Google account to access the motion graphics studio, prompt builder, and saved
          projects.
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FACC15]/40 bg-[#1E0B36] px-3.5 py-3 text-[12.5px] leading-4 text-[#FACC15]">
            <Mdi name="alert-circle-outline" size={18} className="mt-0.5 shrink-0 text-[#FACC15]" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-full bg-[#FACC15] px-5 text-[14.5px] font-extrabold text-[#1E0B36] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? (
            <>
              <Mdi name="loading" size={20} className="animate-spin text-[#1E0B36]" />
              <span>Connecting to Google...</span>
            </>
          ) : (
            <>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                <GoogleIcon />
              </span>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className="mt-4 flex items-center justify-center gap-2 text-[11.5px] text-white/45">
          <Mdi name="shield-check-outline" size={15} className="text-[#FACC15]" />
          <span>Secured with Firebase Authentication</span>
        </div>
      </section>

      <footer className="text-center text-[11.5px] text-white/40">
        Arfa Cut · Motion Graphics Studio
      </footer>
    </main>
  )
}
