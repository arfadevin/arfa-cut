import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createAccessToken,
  DEFAULT_APP_CONFIG,
  deleteAccessToken,
  generateTokenString,
  saveAppConfig,
  subscribeAccessTokens,
  subscribeAllUsers,
  toggleAccessToken,
  TOKEN_PREFIX,
  updateUserRecord,
} from '../data/adminBackend'
import {
  formatAuthError,
  signInAdminWithEmail,
  signInWithGoogle,
  signOutUser,
  subscribeNativeGoogleAuth,
} from '../data/firebase'
import { Mdi } from './Mdi'

function GoogleIcon({ size = 24 }) {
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

const SIDEBAR_ITEMS = [
  { id: 'dashboard', icon: 'view-dashboard-outline', label: 'Dashboard' },
  { id: 'users', icon: 'account-group-outline', label: 'Users' },
  { id: 'tokens', icon: 'key-variant', label: 'Access Tokens' },
  { id: 'theme', icon: 'palette-outline', label: 'App Theme' },
  { id: 'branding', icon: 'image-edit-outline', label: 'Logo & Banner' },
  { id: 'settings', icon: 'cog-outline', label: 'Settings' },
]

const BOTTOM_ITEMS = [
  { id: 'dashboard', icon: 'view-dashboard-outline', label: 'Stats' },
  { id: 'users', icon: 'account-group-outline', label: 'Users' },
  { id: 'tokens', icon: 'key-variant', label: 'Tokens' },
  { id: 'theme', icon: 'palette-outline', label: 'Theme' },
  { id: 'settings', icon: 'cog-outline', label: 'Settings' },
]

const THEME_PRESETS = [
  { name: 'Velvet Purple', primaryBg: '#1E0B36', cardBg: '#2A124C', accentColor: '#FACC15' },
  { name: 'Royal Indigo', primaryBg: '#160B3B', cardBg: '#231357', accentColor: '#FACC15' },
  { name: 'Midnight Plum', primaryBg: '#220933', cardBg: '#32104A', accentColor: '#FDE047' },
]

function formatDate(ts) {
  if (!ts) return 'Never'
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatRelative(ts) {
  if (!ts) return 'Unknown'
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 2) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function AdminPanelScreen({ user, appConfig, onBackToApp }) {
  const adminEmail = (appConfig?.adminEmail || DEFAULT_APP_CONFIG.adminEmail || 'arfadevowner@gmail.com')
    .trim()
    .toLowerCase()
  const isAuthorizedAdmin = Boolean(user?.email && user.email.toLowerCase() === adminEmail)

  const [loginMode, setLoginMode] = useState('google')
  const [emailInput, setEmailInput] = useState(adminEmail)
  const [passwordInput, setPasswordInput] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const trackRef = useRef(null)
  const dragStartRef = useRef({ pointerX: 0, maxTravel: 200 })
  const knobSize = 54
  const trackPadding = 5

  const [tab, setTab] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [users, setUsers] = useState([])
  const [tokens, setTokens] = useState([])
  const [firestoreWarn, setFirestoreWarn] = useState('')
  const [toast, setToast] = useState('')

  // Users filter
  const [userSearch, setUserSearch] = useState('')
  const [userFilter, setUserFilter] = useState('all')

  // Token creator form
  const [customSuffix, setCustomSuffix] = useState('')
  const [planName, setPlanName] = useState('Pro Pass')
  const [expiryDays, setExpiryDays] = useState(30)
  const [maxUsers, setMaxUsers] = useState(1)
  const [tokenNote, setTokenNote] = useState('')
  const [creatingToken, setCreatingToken] = useState(false)

  // Theme & Branding draft
  const [draftConfig, setDraftConfig] = useState(() => ({ ...DEFAULT_APP_CONFIG, ...appConfig }))

  useEffect(() => {
    setDraftConfig((prev) => ({ ...prev, ...appConfig }))
  }, [appConfig])

  useEffect(() => {
    if (!isAuthorizedAdmin) return () => {}
    const unsubUsers = subscribeAllUsers(setUsers, (err) => {
      if (err?.code === 'permission-denied') {
        setFirestoreWarn('Firestore rules are blocking admin reads. Using local cache until Firestore rules allow access.')
      }
    })
    const unsubTokens = subscribeAccessTokens(setTokens, (err) => {
      if (err?.code === 'permission-denied') {
        setFirestoreWarn('Firestore rules are blocking token reads. Using local cache until Firestore rules allow access.')
      }
    })
    return () => {
      unsubUsers()
      unsubTokens()
    }
  }, [isAuthorizedAdmin])

  const flash = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2400)
  }

  useEffect(() => {
    return subscribeNativeGoogleAuth(({ loading: nextLoading, error: nextError }) => {
      const isLoading = Boolean(nextLoading)
      setSigningIn(isLoading)
      if (!isLoading) setDragX(0)
      if (typeof nextError === 'string' && nextError) {
        setLoginError(nextError)
      }
    })
  }, [])

  const getMaxTravel = () => {
    const width = trackRef.current?.clientWidth || 300
    return Math.max(110, width - knobSize - trackPadding * 2)
  }

  const handleAdminGoogleLogin = async () => {
    if (signingIn) return
    setLoginError('')
    setSigningIn(true)
    if (typeof window !== 'undefined' && window.AndroidBridge) {
      try {
        window.AndroidBridge.googleLogin()
      } catch (err) {
        setLoginError(formatAuthError(err))
        setSigningIn(false)
        setDragX(0)
      }
      return
    }
    try {
      const signedUser = await signInWithGoogle()
      if (signedUser && (signedUser.email || '').toLowerCase() !== adminEmail) {
        await signOutUser()
        setLoginError(`Access denied. Only ${adminEmail} can access the admin panel.`)
        setDragX(0)
      }
    } catch (err) {
      setLoginError(formatAuthError(err))
      setDragX(0)
    } finally {
      setSigningIn(false)
    }
  }

  const handleSwipeDown = (event) => {
    if (signingIn) return
    const maxTravel = getMaxTravel()
    dragStartRef.current = { pointerX: event.clientX - dragX, maxTravel }
    setDragging(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handleSwipeMove = (event) => {
    if (!dragging || signingIn) return
    const { pointerX, maxTravel } = dragStartRef.current
    setDragX(Math.max(0, Math.min(maxTravel, event.clientX - pointerX)))
  }

  const handleSwipeEnd = () => {
    if (!dragging) return
    setDragging(false)
    const maxTravel = dragStartRef.current.maxTravel || getMaxTravel()
    if (dragX >= maxTravel * 0.72) {
      setDragX(maxTravel)
      handleAdminGoogleLogin()
    } else {
      setDragX(0)
    }
  }

  const handleAdminLogin = async (e) => {
    e.preventDefault()
    if (signingIn) return
    const cleanEmail = emailInput.trim().toLowerCase()
    if (!cleanEmail || !passwordInput) {
      setLoginError('Please enter both email and password.')
      return
    }
    setLoginError('')
    setSigningIn(true)
    try {
      const signedUser = await signInAdminWithEmail(cleanEmail, passwordInput)
      if ((signedUser?.email || '').toLowerCase() !== adminEmail) {
        await signOutUser()
        setLoginError(`Access denied. Only ${adminEmail} can access the admin panel.`)
      } else {
        setPasswordInput('')
      }
    } catch (err) {
      setLoginError(formatAuthError(err))
    } finally {
      setSigningIn(false)
    }
  }

  const handleAdminSignOut = async () => {
    await signOutUser()
    setPasswordInput('')
  }

  const stats = useMemo(() => {
    const now = Date.now()
    const dayAgo = now - 24 * 60 * 60 * 1000
    const activeUsers = users.filter((u) => (u.lastActiveAt || 0) >= dayAgo && !u.banned).length
    const tokenHolders = users.filter(
      (u) => u.activeToken && (!u.tokenExpiresAt || u.tokenExpiresAt > now) && !u.banned,
    ).length
    const bannedUsers = users.filter((u) => u.banned).length
    const activeTokens = tokens.filter(
      (t) => t.active !== false && (!t.expiresAt || t.expiresAt > now),
    ).length
    const totalRedemptions = tokens.reduce((sum, t) => sum + (t.usedBy?.length || 0), 0)
    const totalExports = users.reduce((sum, u) => sum + Number(u.exportsCount || 0), 0)
    const totalProjects = users.reduce((sum, u) => sum + Number(u.projectsCount || 0), 0)
    return {
      totalUsers: users.length,
      activeUsers,
      tokenHolders,
      bannedUsers,
      activeTokens,
      totalTokens: tokens.length,
      totalRedemptions,
      totalExports,
      totalProjects,
    }
  }, [users, tokens])

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    const now = Date.now()
    return users.filter((u) => {
      if (q) {
        const hay = `${u.email || ''} ${u.displayName || ''} ${u.activeToken || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (userFilter === 'banned') return Boolean(u.banned)
      if (userFilter === 'active') return !u.banned
      if (userFilter === 'pro') {
        return Boolean(u.activeToken && (!u.tokenExpiresAt || u.tokenExpiresAt > now))
      }
      return true
    })
  }, [users, userSearch, userFilter])

  const handleCreateToken = async (e) => {
    e.preventDefault()
    if (creatingToken) return
    setCreatingToken(true)
    try {
      const created = await createAccessToken({
        customSuffix,
        planName,
        expiryDays: Number(expiryDays),
        maxUsers: Number(maxUsers),
        note: tokenNote,
      })
      setCustomSuffix('')
      setTokenNote('')
      try {
        await navigator.clipboard.writeText(created.token)
        flash('Token created & copied to clipboard')
      } catch {
        flash('Access token created')
      }
    } finally {
      setCreatingToken(false)
    }
  }

  const handleCopyToken = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      flash('Token copied')
    } catch {
      flash('Copy failed — select manually')
    }
  }

  const handleSaveConfig = async (partial, successMsg) => {
    const next = await saveAppConfig(partial)
    setDraftConfig(next)
    flash(successMsg || 'Settings saved')
  }

  if (!isAuthorizedAdmin) {
    const maxTravel = getMaxTravel()
    const progress = Math.min(1, dragX / maxTravel)
    return (
      <main className="flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[#1E0B36] px-6 text-white">
        <div className="w-full max-w-[400px] rounded-3xl border border-[#FACC15]/35 bg-[#2A124C] p-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-[20px] font-black tracking-wide uppercase">ARFA CUT</span>
            <span className="rounded-full bg-[#FACC15]/15 px-3 py-1 text-[11px] font-bold text-[#FACC15] uppercase">
              Admin
            </span>
          </div>

          <h1 className="mt-5 text-[24px] font-extrabold">Admin Sign In</h1>
          <p className="mt-1 text-[13px] text-white/60">
            {loginMode === 'google'
              ? 'Swipe right with your admin Google account to open the control center.'
              : 'Sign in with your admin email and password.'}
          </p>

          {user?.email && user.email.toLowerCase() !== adminEmail && (
            <div className="mt-3 rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-[12px] text-red-200">
              Currently signed in as <strong>{user.email}</strong> (not admin). Please sign in with{' '}
              <strong>{adminEmail}</strong>.
            </div>
          )}

          {loginError && (
            <div className="mt-4 rounded-xl border border-[#FACC15]/40 bg-[#1E0B36] px-3 py-2 text-[12.5px] font-semibold text-[#FACC15]">
              {loginError}
            </div>
          )}

          {loginMode === 'google' ? (
            <div className="mt-5 flex flex-col gap-3">
              <div
                ref={trackRef}
                className="relative flex h-[64px] w-full items-center overflow-hidden rounded-full border border-[#FACC15]/45 bg-[#1E0B36] p-[5px] shadow-xl select-none"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-[#FACC15]/20"
                  style={{
                    width: `${dragX + knobSize + trackPadding}px`,
                    transition: dragging ? 'none' : 'width 240ms ease',
                  }}
                />

                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 pl-14 pr-4"
                  style={{ opacity: Math.max(0.15, 1 - progress * 1.3) }}
                >
                  <span className="text-[14px] font-extrabold tracking-wide text-white/90">
                    {signingIn ? 'Signing in...' : 'Swipe to Login'}
                  </span>
                  {!signingIn && (
                    <div className="flex items-center">
                      {[0, 1, 2].map((idx) => (
                        <motion.span
                          key={idx}
                          animate={{ x: [0, 7, 0], opacity: [0.25, 1, 0.25] }}
                          transition={{
                            duration: 1.25,
                            repeat: Infinity,
                            ease: 'easeInOut',
                            delay: idx * 0.18,
                          }}
                          className="-ml-1 flex items-center text-[#FACC15]"
                        >
                          <Mdi name="chevron-right" size={18} />
                        </motion.span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Swipe right with Google to Sign In"
                  onPointerDown={handleSwipeDown}
                  onPointerMove={handleSwipeMove}
                  onPointerUp={handleSwipeEnd}
                  onPointerCancel={handleSwipeEnd}
                  style={{
                    width: `${knobSize}px`,
                    height: `${knobSize}px`,
                    transform: `translateX(${dragX}px)`,
                    transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="relative z-10 flex shrink-0 cursor-grab touch-none items-center justify-center rounded-full bg-[#FACC15] shadow-lg active:cursor-grabbing"
                >
                  {signingIn ? (
                    <Mdi name="loading" size={26} className="animate-spin text-[#1E0B36]" />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm">
                      <GoogleIcon size={24} />
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLoginError('')
                  setLoginMode('email')
                }}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/35 bg-[#35185E] text-[13.5px] font-bold text-[#FACC15] hover:bg-[#432075]"
              >
                <Mdi name="email-outline" size={18} />
                Sign in with Email
              </button>
            </div>
          ) : (
            <form onSubmit={handleAdminLogin} className="mt-5 flex flex-col gap-3">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Admin email"
                autoComplete="email"
                className="h-12 w-full rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] px-4 text-[14px] font-semibold text-white placeholder-white/35 outline-none focus:border-[#FACC15]"
              />
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                className="h-12 w-full rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] px-4 text-[14px] font-semibold text-white placeholder-white/35 outline-none focus:border-[#FACC15]"
              />

              <button
                type="submit"
                disabled={signingIn}
                className="mt-1 h-12 w-full cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {signingIn ? 'Signing in...' : 'Sign In to Admin'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setLoginError('')
                  setLoginMode('google')
                }}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#FACC15]/25 bg-[#1E0B36] text-[12.5px] font-bold text-[#FACC15]"
              >
                Back to Google Swipe Login
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onBackToApp}
            className="mt-4 flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#FACC15]/25 bg-[#35185E] text-[13px] font-bold text-white/80 hover:text-white"
          >
            <Mdi name="arrow-left" size={16} />
            Back to Arfa Cut
          </button>
        </div>
      </main>
    )
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
      {/* Admin Top Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#FACC15]/25 bg-[#2A124C] px-4 md:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarOpen((v) => !v)}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#FACC15]/30 bg-[#35185E] text-[#FACC15] md:hidden"
          >
            <Mdi name={sidebarOpen ? 'close' : 'menu'} size={22} />
          </button>
          <img src="/logo.jpg" alt="Arfa Cut" className="h-9 w-9 rounded-xl border border-[#FACC15]/40 object-cover" />
          <div>
            <div className="text-[16px] font-black tracking-wide uppercase">ARFA CUT ADMIN</div>
            <div className="text-[11px] font-semibold text-[#FACC15]">Control Center</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToApp}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#FACC15]/35 bg-[#35185E] px-3.5 text-[12.5px] font-bold text-white hover:bg-[#432075]"
          >
            <Mdi name="open-in-new" size={15} className="text-[#FACC15]" />
            <span className="hidden sm:inline">Open App</span>
          </button>
          <button
            type="button"
            onClick={handleAdminSignOut}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FACC15] px-3.5 text-[12.5px] font-extrabold text-[#1E0B36]"
          >
            <Mdi name="logout-variant" size={15} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Body: Sidebar + Content */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 md:hidden"
          />
        )}

        {/* Left Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-[#FACC15]/20 bg-[#17082B] p-4 transition-transform md:static md:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="mb-3 px-2 text-[11px] font-extrabold tracking-widest text-white/40 uppercase">
            Navigation
          </div>
          <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto">
            {SIDEBAR_ITEMS.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id)
                    setSidebarOpen(false)
                  }}
                  className={`flex h-11 w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-left text-[13.5px] font-bold transition-colors ${
                    active
                      ? 'bg-[#FACC15] text-[#1E0B36]'
                      : 'text-white/75 hover:bg-[#2A124C] hover:text-white'
                  }`}
                >
                  <Mdi
                    name={item.icon}
                    size={20}
                    className={active ? 'text-[#1E0B36]' : 'text-[#FACC15]'}
                  />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <div className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-3 text-[12px]">
            <div className="font-bold text-[#FACC15]">Token Gate</div>
            <div className="mt-0.5 text-white/70">
              {appConfig?.requireAccessToken ? 'Enabled (Strict)' : 'Open Access'}
            </div>
          </div>
        </aside>

        {/* Main Scrollable Content */}
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-5 md:px-7">
          {firestoreWarn && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#FACC15]/45 bg-[#2A124C] p-3.5 text-[12.5px] text-[#FACC15]">
              <Mdi name="database-alert-outline" size={18} className="mt-0.5 shrink-0" />
              <span>{firestoreWarn}</span>
            </div>
          )}

          {/* DASHBOARD TAB */}
          {tab === 'dashboard' && (
            <div className="mx-auto max-w-[980px] space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-[24px] font-extrabold">Dashboard Overview</h1>
                  <p className="text-[13px] text-white/55">Real-time app statistics & token activity</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('tokens')}
                  className="flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#FACC15] px-4 text-[13px] font-extrabold text-[#1E0B36]"
                >
                  <Mdi name="plus" size={18} />
                  New Token
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Total Users', value: stats.totalUsers, icon: 'account-group-outline' },
                  { label: 'Active (24h)', value: stats.activeUsers, icon: 'account-check-outline' },
                  { label: 'Active Tokens', value: stats.activeTokens, icon: 'key-variant' },
                  { label: 'Token Holders', value: stats.tokenHolders, icon: 'shield-star-outline' },
                  { label: 'Redemptions', value: stats.totalRedemptions, icon: 'ticket-confirmation-outline' },
                  { label: 'Total Exports', value: stats.totalExports, icon: 'export' },
                  { label: 'Saved Projects', value: stats.totalProjects, icon: 'folder-multiple-outline' },
                  { label: 'Suspended', value: stats.bannedUsers, icon: 'account-cancel-outline' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-white/60">{stat.label}</span>
                      <Mdi name={stat.icon} size={18} className="text-[#FACC15]" />
                    </div>
                    <div className="mt-2 text-[26px] font-black text-white">{stat.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <section className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-extrabold">Recent Users</h2>
                    <button
                      type="button"
                      onClick={() => setTab('users')}
                      className="cursor-pointer text-[12px] font-bold text-[#FACC15]"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {users.slice(0, 5).map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-bold">
                            {u.displayName || 'Creator'}
                          </div>
                          <div className="truncate text-[11.5px] text-white/55">{u.email}</div>
                        </div>
                        <span className="ml-2 shrink-0 rounded-full bg-[#FACC15]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#FACC15]">
                          {u.activeToken ? u.tokenPlan || 'Active' : 'Free'}
                        </span>
                      </div>
                    ))}
                    {users.length === 0 && (
                      <div className="py-6 text-center text-[13px] text-white/45">
                        No users synced yet.
                      </div>
                    )}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-extrabold">Recent Access Tokens</h2>
                    <button
                      type="button"
                      onClick={() => setTab('tokens')}
                      className="cursor-pointer text-[12px] font-bold text-[#FACC15]"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {tokens.slice(0, 5).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[12.5px] font-bold text-[#FACC15]">
                            {t.token}
                          </div>
                          <div className="text-[11.5px] text-white/55">
                            {t.planName} · {t.usedBy?.length || 0}/
                            {t.maxUsers === 0 ? '∞' : t.maxUsers} users
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyToken(t.token)}
                          className="ml-2 shrink-0 cursor-pointer rounded-full border border-[#FACC15]/30 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Copy
                        </button>
                      </div>
                    ))}
                    {tokens.length === 0 && (
                      <div className="py-6 text-center text-[13px] text-white/45">
                        No tokens created yet.
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* USERS TAB */}
          {tab === 'users' && (
            <div className="mx-auto max-w-[980px] space-y-4">
              <div>
                <h1 className="text-[24px] font-extrabold">User Management</h1>
                <p className="text-[13px] text-white/55">
                  Manage accounts, active tokens, and user permissions
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by email, name, or token..."
                  className="h-11 flex-1 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] px-4 text-[13.5px] text-white placeholder-white/40 outline-none focus:border-[#FACC15]"
                />
                <div className="flex gap-1.5 overflow-x-auto">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'pro', label: 'Token Holders' },
                    { id: 'active', label: 'Active' },
                    { id: 'banned', label: 'Suspended' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserFilter(f.id)}
                      className={`h-11 shrink-0 cursor-pointer rounded-2xl px-4 text-[12.5px] font-bold ${
                        userFilter === f.id
                          ? 'bg-[#FACC15] text-[#1E0B36]'
                          : 'border border-[#FACC15]/25 bg-[#2A124C] text-white/75'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {u.photoURL ? (
                        <img
                          src={u.photoURL}
                          alt={u.displayName || 'User'}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 shrink-0 rounded-full border border-[#FACC15]/40 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[14px] font-black text-[#1E0B36]">
                          {(u.displayName || u.email || 'U')[0].toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[14.5px] font-bold">
                            {u.displayName || 'Creator'}
                          </span>
                          {u.banned && (
                            <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10.5px] font-bold text-red-300">
                              Suspended
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[12.5px] text-white/60">{u.email}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-white/45">
                          <span>Last seen: {formatRelative(u.lastActiveAt)}</span>
                          <span>•</span>
                          <span className="text-[#FACC15]">
                            {u.activeToken
                              ? `${u.tokenPlan || 'Token'} (Exp: ${formatDate(u.tokenExpiresAt)})`
                              : 'No token'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      {u.activeToken && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateUserRecord(u.uid, {
                              activeToken: '',
                              tokenPlan: '',
                              tokenExpiresAt: null,
                            })
                            flash('User token revoked')
                          }}
                          className="h-9 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#35185E] px-3.5 text-[12px] font-bold text-white"
                        >
                          Revoke Token
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await updateUserRecord(u.uid, { banned: !u.banned })
                          flash(u.banned ? 'User unbanned' : 'User suspended')
                        }}
                        className={`h-9 cursor-pointer rounded-full px-3.5 text-[12px] font-extrabold ${
                          u.banned
                            ? 'bg-[#FACC15] text-[#1E0B36]'
                            : 'border border-red-400/40 bg-red-500/15 text-red-200'
                        }`}
                      >
                        {u.banned ? 'Restore' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                ))}
                {filteredUsers.length === 0 && (
                  <div className="rounded-2xl border border-[#FACC15]/20 bg-[#2A124C] py-10 text-center text-[13.5px] text-white/50">
                    No matching users found.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ACCESS TOKENS TAB */}
          {tab === 'tokens' && (
            <div className="mx-auto max-w-[980px] space-y-5">
              <div>
                <h1 className="text-[24px] font-extrabold">Access Token System</h1>
                <p className="text-[13px] text-white/55">
                  Generate custom or random tokens (<code className="text-[#FACC15]">{TOKEN_PREFIX}...</code>) with expiry & user limits
                </p>
              </div>

              <form
                onSubmit={handleCreateToken}
                className="rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5 space-y-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[12px] font-bold text-white/70">
                      Custom Token Suffix (optional)
                    </label>
                    <div className="mt-1.5 flex items-center rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3">
                      <span className="truncate text-[11.5px] font-mono text-[#FACC15]">
                        {TOKEN_PREFIX}
                      </span>
                      <input
                        type="text"
                        value={customSuffix}
                        onChange={(e) => setCustomSuffix(e.target.value)}
                        placeholder="Auto random if empty"
                        className="h-11 min-w-0 flex-1 bg-transparent pl-1 text-[13px] font-semibold text-white placeholder-white/30 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[12px] font-bold text-white/70">Plan Name</label>
                    <input
                      type="text"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="Pro Pass"
                      className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] font-semibold text-white outline-none focus:border-[#FACC15]"
                    />
                  </div>

                  <div>
                    <label className="text-[12px] font-bold text-white/70">Expiry Duration</label>
                    <select
                      value={expiryDays}
                      onChange={(e) => setExpiryDays(Number(e.target.value))}
                      className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] font-semibold text-white outline-none focus:border-[#FACC15]"
                    >
                      <option value={1}>1 Day (24 Hours)</option>
                      <option value={7}>7 Days (1 Week)</option>
                      <option value={30}>30 Days (1 Month)</option>
                      <option value={90}>90 Days (3 Months)</option>
                      <option value={365}>365 Days (1 Year)</option>
                      <option value={0}>Lifetime (No Expiry)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[12px] font-bold text-white/70">
                      Max Accounts Allowed
                    </label>
                    <select
                      value={maxUsers}
                      onChange={(e) => setMaxUsers(Number(e.target.value))}
                      className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] font-semibold text-white outline-none focus:border-[#FACC15]"
                    >
                      <option value={1}>1 Account Only</option>
                      <option value={3}>3 Accounts</option>
                      <option value={5}>5 Accounts</option>
                      <option value={10}>10 Accounts</option>
                      <option value={50}>50 Accounts</option>
                      <option value={0}>Unlimited Accounts</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[12px] font-bold text-white/70">Admin Note (optional)</label>
                  <input
                    type="text"
                    value={tokenNote}
                    onChange={(e) => setTokenNote(e.target.value)}
                    placeholder="e.g., Issued to @creator"
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] text-white placeholder-white/35 outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-[12px] text-white/55">
                    Preview:{' '}
                    <span className="font-mono text-[#FACC15]">
                      {customSuffix.trim()
                        ? generateTokenString(customSuffix)
                        : `${TOKEN_PREFIX}<RANDOM_10>`}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={creatingToken}
                    className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#FACC15] px-6 text-[13.5px] font-extrabold text-[#1E0B36] disabled:opacity-60"
                  >
                    <Mdi name="key-plus" size={18} />
                    {creatingToken ? 'Generating...' : 'Generate Access Token'}
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {tokens.map((t) => {
                  const expired = t.expiresAt && t.expiresAt <= Date.now()
                  const usedCount = t.usedBy?.length || 0
                  return (
                    <div
                      key={t.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="break-all font-mono text-[13px] font-bold text-[#FACC15]">
                            {t.token}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                              expired
                                ? 'bg-red-500/20 text-red-300'
                                : t.active !== false
                                  ? 'bg-[#FACC15]/15 text-[#FACC15]'
                                  : 'bg-white/10 text-white/50'
                            }`}
                          >
                            {expired ? 'Expired' : t.active !== false ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-2 text-[12px] text-white/60">
                          <span>{t.planName}</span>
                          <span>•</span>
                          <span>
                            Users: {usedCount}/{t.maxUsers === 0 ? '∞' : t.maxUsers}
                          </span>
                          <span>•</span>
                          <span>
                            Expires: {t.expiresAt ? formatDate(t.expiresAt) : 'Lifetime'}
                          </span>
                        </div>
                        {t.note && (
                          <div className="mt-1 text-[11.5px] text-white/45">Note: {t.note}</div>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyToken(t.token)}
                          className="h-9 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#35185E] px-3.5 text-[12px] font-bold text-white"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleAccessToken(t.id, t.active === false)
                            flash(t.active === false ? 'Token activated' : 'Token paused')
                          }}
                          className="h-9 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#1E0B36] px-3.5 text-[12px] font-bold text-[#FACC15]"
                        >
                          {t.active === false ? 'Enable' : 'Pause'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAccessToken(t.id)
                            flash('Token deleted')
                          }}
                          className="h-9 cursor-pointer rounded-full border border-red-400/35 bg-red-500/15 px-3.5 text-[12px] font-bold text-red-200"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* APP THEME TAB */}
          {tab === 'theme' && (
            <div className="mx-auto max-w-[760px] space-y-5">
              <div>
                <h1 className="text-[24px] font-extrabold">App Theme Settings</h1>
                <p className="text-[13px] text-white/55">
                  Customize Arfa Cut brand colors across the app
                </p>
              </div>

              <div className="rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5 space-y-5">
                <div>
                  <div className="text-[13px] font-bold text-white/75">Quick Presets</div>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            primaryBg: preset.primaryBg,
                            cardBg: preset.cardBg,
                            accentColor: preset.accentColor,
                          }))
                        }
                        className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#1E0B36] p-3 text-left hover:border-[#FACC15]"
                      >
                        <span
                          className="h-8 w-8 shrink-0 rounded-full border border-white/20"
                          style={{ background: preset.primaryBg }}
                        />
                        <div>
                          <div className="text-[13px] font-bold">{preset.name}</div>
                          <div className="text-[11px] text-white/50">{preset.accentColor}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    { key: 'primaryBg', label: 'Primary Background' },
                    { key: 'cardBg', label: 'Card Surface' },
                    { key: 'accentColor', label: 'Accent Color' },
                  ].map((field) => (
                    <div key={field.key}>
                      <label className="text-[12px] font-bold text-white/70">{field.label}</label>
                      <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3 py-2">
                        <input
                          type="color"
                          value={draftConfig[field.key]}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <input
                          type="text"
                          value={draftConfig[field.key]}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full bg-transparent font-mono text-[13px] font-bold text-white outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveConfig(
                        {
                          primaryBg: DEFAULT_APP_CONFIG.primaryBg,
                          cardBg: DEFAULT_APP_CONFIG.cardBg,
                          accentColor: DEFAULT_APP_CONFIG.accentColor,
                        },
                        'Reset to default theme',
                      )
                    }
                    className="h-11 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] px-5 text-[13px] font-bold text-white"
                  >
                    Reset Default
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveConfig(
                        {
                          primaryBg: draftConfig.primaryBg,
                          cardBg: draftConfig.cardBg,
                          accentColor: draftConfig.accentColor,
                        },
                        'Theme saved & synced',
                      )
                    }
                    className="h-11 cursor-pointer rounded-full bg-[#FACC15] px-6 text-[13.5px] font-extrabold text-[#1E0B36]"
                  >
                    Save Theme
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LOGO & BANNER TAB */}
          {tab === 'branding' && (
            <div className="mx-auto max-w-[760px] space-y-5">
              <div>
                <h1 className="text-[24px] font-extrabold">Logo & Banner</h1>
                <p className="text-[13px] text-white/55">
                  Update app branding and global announcement banner
                </p>
              </div>

              <div className="rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5 space-y-4">
                <div className="flex items-center gap-4">
                  <img
                    src={draftConfig.logoUrl || '/logo.jpg'}
                    alt="App Logo"
                    className="h-16 w-16 rounded-2xl border border-[#FACC15]/40 object-cover"
                  />
                  <div className="flex-1">
                    <label className="text-[12px] font-bold text-white/70">App Title</label>
                    <input
                      type="text"
                      value={draftConfig.appName}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, appName: e.target.value }))
                      }
                      className="mt-1 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[14px] font-bold text-white outline-none focus:border-[#FACC15]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[12px] font-bold text-white/70">Logo Image URL</label>
                  <input
                    type="text"
                    value={draftConfig.logoUrl}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, logoUrl: e.target.value }))
                    }
                    placeholder="/logo.jpg"
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] text-white outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-[#1E0B36] p-4">
                  <div>
                    <div className="text-[14px] font-bold">Home Announcement Banner</div>
                    <div className="text-[12px] text-white/55">
                      Show a top notice banner on the user Home screen
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({ ...prev, bannerEnabled: !prev.bannerEnabled }))
                    }
                    className={`h-8 w-14 cursor-pointer rounded-full p-1 transition-colors ${
                      draftConfig.bannerEnabled ? 'bg-[#FACC15]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded-full bg-[#1E0B36] transition-transform ${
                        draftConfig.bannerEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="text-[12px] font-bold text-white/70">Banner Text</label>
                  <textarea
                    rows={3}
                    value={draftConfig.bannerText}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, bannerText: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] p-3.5 text-[13.5px] text-white outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveConfig(
                        {
                          appName: draftConfig.appName,
                          logoUrl: draftConfig.logoUrl,
                          bannerEnabled: draftConfig.bannerEnabled,
                          bannerText: draftConfig.bannerText,
                        },
                        'Logo & banner updated',
                      )
                    }
                    className="h-11 cursor-pointer rounded-full bg-[#FACC15] px-6 text-[13.5px] font-extrabold text-[#1E0B36]"
                  >
                    Save Branding
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SETTINGS TAB */}
          {tab === 'settings' && (
            <div className="mx-auto max-w-[760px] space-y-5">
              <div>
                <h1 className="text-[24px] font-extrabold">Admin Settings</h1>
                <p className="text-[13px] text-white/55">
                  Control access token enforcement, maintenance mode, and admin security
                </p>
              </div>

              <div className="rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5 space-y-4">
                <div className="flex items-center justify-between rounded-2xl bg-[#1E0B36] p-4">
                  <div>
                    <div className="text-[14px] font-bold">Require Access Token</div>
                    <div className="text-[12px] text-white/55">
                      Users can view everything, but must activate a token to edit, prompt, or export
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        requireAccessToken: !prev.requireAccessToken,
                      }))
                    }
                    className={`h-8 w-14 shrink-0 cursor-pointer rounded-full p-1 transition-colors ${
                      draftConfig.requireAccessToken ? 'bg-[#FACC15]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded-full bg-[#1E0B36] transition-transform ${
                        draftConfig.requireAccessToken ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-[#1E0B36] p-4">
                  <div>
                    <div className="text-[14px] font-bold">Maintenance Mode</div>
                    <div className="text-[12px] text-white/55">
                      Temporarily show maintenance notice to users
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        maintenanceMode: !prev.maintenanceMode,
                      }))
                    }
                    className={`h-8 w-14 shrink-0 cursor-pointer rounded-full p-1 transition-colors ${
                      draftConfig.maintenanceMode ? 'bg-[#FACC15]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded-full bg-[#1E0B36] transition-transform ${
                        draftConfig.maintenanceMode ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <label className="text-[12px] font-bold text-white/70">Authorized Admin Email</label>
                  <input
                    type="email"
                    value={draftConfig.adminEmail || ''}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, adminEmail: e.target.value }))
                    }
                    className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[14px] font-semibold text-white outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveConfig(
                        {
                          requireAccessToken: draftConfig.requireAccessToken,
                          maintenanceMode: draftConfig.maintenanceMode,
                          adminEmail: draftConfig.adminEmail,
                        },
                        'Admin settings saved',
                      )
                    }
                    className="h-11 cursor-pointer rounded-full bg-[#FACC15] px-6 text-[13.5px] font-extrabold text-[#1E0B36]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Admin Bottom Navigation */}
      <nav className="grid shrink-0 grid-cols-5 border-t border-[#FACC15]/25 bg-[#17082B] px-2 py-2">
        {BOTTOM_ITEMS.map((item) => {
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold ${
                active ? 'text-[#FACC15]' : 'text-white/55'
              }`}
            >
              <Mdi name={item.icon} size={20} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {toast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/40 bg-[#2A124C] px-4 py-2 text-[12.5px] font-bold text-[#FACC15] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
