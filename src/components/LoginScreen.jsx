import { useEffect, useState } from 'react'
import { formatAuthError, signInWithGoogle, subscribeNativeGoogleAuth } from '../data/firebase'
import { Mdi } from './Mdi'

function GoogleIcon({ size = 34 }) {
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
    <main className="flex h-[100dvh] w-full flex-col items-center justify-between overflow-hidden bg-[#1E0B36] px-6 py-10 text-white">
      <header className="flex w-full max-w-[440px] items-center justify-center pt-2">
        <div className="text-[28px] font-black tracking-[2px] text-white uppercase">ARFA CUT</div>
      </header>

      <section className="flex w-full max-w-[440px] flex-col items-center gap-6">
        <h1 className="text-[26px] font-extrabold tracking-[-0.5px] text-white">Login</h1>

        {error && (
          <div className="flex w-full items-start gap-2.5 rounded-2xl border border-[#FACC15]/40 bg-[#2A124C] px-3.5 py-3 text-[12.5px] leading-4 text-[#FACC15]">
            <Mdi name="alert-circle-outline" size={18} className="mt-0.5 shrink-0 text-[#FACC15]" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          aria-label="Login with Google"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="flex h-28 w-full cursor-pointer items-center justify-center rounded-3xl border border-[#FACC15]/40 bg-[#FACC15] shadow-2xl transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? (
            <Mdi name="loading" size={38} className="animate-spin text-[#1E0B36]" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-md">
              <GoogleIcon size={36} />
            </span>
          )}
        </button>
      </section>

      <div className="h-6" />
    </main>
  )
}
