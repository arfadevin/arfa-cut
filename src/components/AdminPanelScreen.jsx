import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  banUserIp,
  createAccessToken,
  DEFAULT_APP_CONFIG,
  deleteAccessToken,
  deleteUserRecord,
  generateTokenString,
  isUserSuspended,
  saveAppConfig,
  subscribeAccessTokens,
  subscribeAllUsers,
  toggleAccessToken,
  TOKEN_PREFIX,
  updateUserRecord,
} from '../data/adminBackend'
import { loadFeedbackPrefs, saveFeedbackPrefs } from '../data/feedback'
import {
  auth,
  formatAuthError,
  signInAdminWithEmail,
  signInWithGoogle,
  signOutUser,
  subscribeNativeGoogleAuth,
} from '../data/firebase'
import { Mdi } from './Mdi'
import { AppSelect } from './AppSelect'

const SIDEBAR_ITEMS = [
  { id: 'dashboard', icon: 'view-dashboard-outline', label: 'Dashboard' },
  { id: 'users', icon: 'account-group-outline', label: 'Users' },
  { id: 'tokens', icon: 'key-variant', label: 'Access Tokens' },
  { id: 'token-history', icon: 'history', label: 'Token History' },
  { id: 'product', icon: 'cart-outline', label: 'Payment & Product' },
  { id: 'theme', icon: 'palette-outline', label: 'App Theme' },
  { id: 'branding', icon: 'image-edit-outline', label: 'Logo & Banner' },
  { id: 'security', icon: 'shield-key-outline', label: 'Admin Security' },
  { id: 'settings', icon: 'cog-outline', label: 'Settings' },
]

const BOTTOM_ITEMS = [
  { id: 'dashboard', icon: 'view-dashboard-outline', label: 'Stats' },
  { id: 'users', icon: 'account-group-outline', label: 'Users' },
  { id: 'tokens', icon: 'key-variant', label: 'Tokens' },
  { id: 'product', icon: 'cart-outline', label: 'Product' },
  { id: 'settings', icon: 'cog-outline', label: 'Settings' },
]

const THEME_PRESETS = [
  { name: 'Velvet Purple', primaryBg: '#1E0B36', cardBg: '#2A124C', accentColor: '#FACC15' },
  { name: 'Royal Indigo', primaryBg: '#160B3B', cardBg: '#231357', accentColor: '#FACC15' },
  { name: 'Midnight Plum', primaryBg: '#220933', cardBg: '#32104A', accentColor: '#FDE047' },
]

const inputCls =
  'mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#1E0B36] px-3.5 text-[13.5px] font-semibold text-white placeholder-white/30 outline-none transition-colors focus:border-[#FACC15]'

function Field({ label, children }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[12px] font-bold text-white/70">{label}</span>
      {children}
    </label>
  )
}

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

function formatDate(ts) {
  if (!ts) return 'Never'
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatDateTime(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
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

  // Users filter & action modals
  const [userSearch, setUserSearch] = useState('')
  const [userFilter, setUserFilter] = useState('all')
  const [suspendTarget, setSuspendTarget] = useState(null)
  const [suspendDays, setSuspendDays] = useState(7)
  const [deleteTarget, setDeleteTarget] = useState(null)

  // Token creator form & created popup
  const [customSuffix, setCustomSuffix] = useState('')
  const [planName, setPlanName] = useState('Pro Pass')
  const [expiryDays, setExpiryDays] = useState(30)
  const [maxUsers, setMaxUsers] = useState(1)
  const [tokenNote, setTokenNote] = useState('')
  const [creatingToken, setCreatingToken] = useState(false)
  const [createdTokenModal, setCreatedTokenModal] = useState(null)

  // History filter
  const [historySearch, setHistorySearch] = useState('')
  const [historyFilter, setHistoryFilter] = useState('all')

  // Theme & Branding & Feedback draft
  const [draftConfig, setDraftConfig] = useState(() => ({ ...DEFAULT_APP_CONFIG, ...appConfig }))
  const [feedbackPrefs, setFeedbackPrefs] = useState(loadFeedbackPrefs)

  // Product / ZapUPI settings
  const [productApi, setProductApi] = useState('')
  const [adminSecret, setAdminSecret] = useState(() => localStorage.getItem('arfa-admin-secret') || '')
  const [productDraft, setProductDraft] = useState({ productName:'Arfa Cut Digital Product', price:199, tokenValidityDays:365, apkUrl:'', guideUrl:'', setupVideoUrl:'', referenceVideoUrl:'', supportText:'Payment ke baad token automatically milega.', zapupiKey:'' })
  const [productSaving, setProductSaving] = useState(false)
  const [adminPassword, setAdminPassword] = useState('')
  const [adminPasswordSaving, setAdminPasswordSaving] = useState(false)
  const [adminPasswordSet, setAdminPasswordSet] = useState(false)
  const [adminAuthLabel, setAdminAuthLabel] = useState('')

  useEffect(() => {
    setDraftConfig((prev) => ({ ...prev, ...appConfig }))
  }, [appConfig])

  useEffect(() => {
    if (!isAuthorizedAdmin) return
    const api = import.meta.env.VITE_PRODUCT_WORKER_URL || (window.location.hostname.endsWith('pages.dev') ? `${window.location.origin}/api` : '')
    setProductApi(api)
  }, [isAuthorizedAdmin])

  // Keep hardware/browser back inside the admin panel instead of dropping
  // the admin into the user app.
  useEffect(() => {
    if (!isAuthorizedAdmin) return undefined
    const keepPath = '/arfacutapp/adminpanelmeloginkro'
    const lock = () => {
      try {
        window.history.pushState({ adminPanel: true }, '', keepPath)
      } catch {
        // Ignore history errors in restricted origins.
      }
    }
    lock()
    window.addEventListener('popstate', lock)
    return () => window.removeEventListener('popstate', lock)
  }, [isAuthorizedAdmin])

  const adminHeaders = async () => {
    let token = adminSecret.trim()
    if (!token && auth.currentUser) {
      try { token = await auth.currentUser.getIdToken() } catch { token = '' }
    }
    return token ? { authorization: `Bearer ${token}` } : {}
  }

  useEffect(() => {
    if (!isAuthorizedAdmin || !productApi) return
    let cancelled = false
    adminHeaders()
      .then(async (headers) => {
        if (!headers.authorization) return
        const me = await fetch(`${productApi}/admin/me`, { headers }).then((r) => r.json()).catch(() => ({}))
        if (cancelled) return
        if (me?.email) setAdminAuthLabel(me.via === 'firebase' ? `Google: ${me.email}` : me.via === 'password' ? 'Admin password' : 'Master secret')
        const settings = await fetch(`${productApi}/admin/settings`, { headers }).then((r) => r.json()).catch(() => ({}))
        if (cancelled) return
        if (settings && !settings.error) setProductDraft((p) => ({ ...p, ...settings, zapupiKey: '' }))
        const pw = await fetch(`${productApi}/admin/password`, { headers }).then((r) => r.json()).catch(() => ({}))
        if (!cancelled) setAdminPasswordSet(Boolean(pw?.configured))
      })
      .catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorizedAdmin, productApi, adminSecret])

  const saveAdminPassword = async () => {
    if (!productApi) return flash('Product API URL nahi mila')
    if (adminPassword.trim().length < 6) return flash('Password kam se kam 6 character ka rakho')
    setAdminPasswordSaving(true)
    try {
      const headers = { ...(await adminHeaders()), 'content-type': 'application/json' }
      const res = await fetch(`${productApi}/admin/password`, { method: 'POST', headers, body: JSON.stringify({ password: adminPassword.trim() }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Save failed')
      setAdminPassword('')
      setAdminPasswordSet(true)
      flash('Admin password set ho gaya')
    } catch (err) {
      flash(err.message || 'Save failed')
    } finally { setAdminPasswordSaving(false) }
  }

  const removeAdminPassword = async () => {
    if (!productApi) return flash('Product API URL nahi mila')
    setAdminPasswordSaving(true)
    try {
      const headers = await adminHeaders()
      const res = await fetch(`${productApi}/admin/password`, { method: 'DELETE', headers })
      if (!res.ok) throw new Error('Remove failed')
      setAdminPasswordSet(false)
      flash('Admin password hata diya')
    } catch (err) {
      flash(err.message || 'Remove failed')
    } finally { setAdminPasswordSaving(false) }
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

  useEffect(() => {
    if (!isAuthorizedAdmin) return () => {}
    const unsubUsers = subscribeAllUsers(setUsers, (err) => {
      if (err?.code === 'permission-denied') {
        setFirestoreWarn('Firestore rules are blocking admin reads. Publish the updated firestore.rules in Firebase Console.')
      }
    })
    const unsubTokens = subscribeAccessTokens(setTokens, (err) => {
      if (err?.code === 'permission-denied') {
        setFirestoreWarn('Firestore rules are blocking token reads. Publish the updated firestore.rules in Firebase Console.')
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

  const saveProductSettings = async () => {
    if (!productApi) return flash('Product API URL nahi mila')
    if (!adminSecret.trim() && !auth.currentUser) return flash('Google se login karo ya master secret daalo')
    setProductSaving(true)
    try {
      if (adminSecret.trim()) localStorage.setItem('arfa-admin-secret', adminSecret.trim())
      else localStorage.removeItem('arfa-admin-secret')
      const body = { ...productDraft, price: Number(productDraft.price || 199), tokenValidityDays: Number(productDraft.tokenValidityDays || 365) }
      if (!body.zapupiKey) delete body.zapupiKey
      const res = await fetch(`${productApi}/admin/settings`, { method: 'POST', headers: { ...(await adminHeaders()), 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Save failed')
      setProductDraft((p) => ({ ...p, zapupiKey: '' }))
      flash('Product settings save ho gayi')
    } catch (err) {
      flash(err.message || 'Save failed')
    } finally { setProductSaving(false) }
  }

  const toggleFeedbackSetting = (key) => {
    const next = saveFeedbackPrefs({ ...feedbackPrefs, [key]: !feedbackPrefs[key] })
    setFeedbackPrefs(next)
    flash(`${key === 'haptics' ? 'Touch vibration' : 'Click sound'} ${next[key] ? 'enabled' : 'disabled'}`)
  }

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
    const activeUsers = users.filter((u) => (u.lastActiveAt || 0) >= dayAgo && !isUserSuspended(u)).length
    const tokenHolders = users.filter(
      (u) => u.activeToken && (!u.tokenExpiresAt || u.tokenExpiresAt > now) && !isUserSuspended(u),
    ).length
    const bannedUsers = users.filter((u) => isUserSuspended(u) || u.ipBanned).length
    const activeTokens = tokens.filter(
      (t) => t.active !== false && (!t.expiresAt || t.expiresAt > now),
    ).length
    const expiredTokens = tokens.filter((t) => t.expiresAt && t.expiresAt <= now).length
    const pausedTokens = tokens.filter((t) => t.active === false).length
    const totalRedemptions = tokens.reduce((sum, t) => sum + (t.usedBy?.length || 0), 0)
    const totalExports = users.reduce((sum, u) => sum + Number(u.exportsCount || 0), 0)
    const totalProjects = users.reduce((sum, u) => sum + Number(u.projectsCount || 0), 0)
    return {
      totalUsers: users.length,
      activeUsers,
      tokenHolders,
      bannedUsers,
      activeTokens,
      expiredTokens,
      pausedTokens,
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
        const hay = `${u.email || ''} ${u.displayName || ''} ${u.uid || ''} ${u.lastIp || ''} ${u.activeToken || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (userFilter === 'banned') return isUserSuspended(u) || Boolean(u.ipBanned)
      if (userFilter === 'active') return !isUserSuspended(u) && !u.ipBanned
      if (userFilter === 'pro') {
        return Boolean(u.activeToken && (!u.tokenExpiresAt || u.tokenExpiresAt > now))
      }
      return true
    })
  }, [users, userSearch, userFilter])

  const filteredHistoryTokens = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    const now = Date.now()
    return tokens.filter((t) => {
      if (q) {
        const emails = Array.isArray(t.usedEmails) ? t.usedEmails.join(' ') : ''
        const hay = `${t.token || ''} ${t.planName || ''} ${t.note || ''} ${emails}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      const isExpired = Boolean(t.expiresAt && t.expiresAt <= now)
      if (historyFilter === 'active') return t.active !== false && !isExpired
      if (historyFilter === 'expired') return isExpired
      if (historyFilter === 'paused') return t.active === false
      if (historyFilter === 'redeemed') return (t.usedBy?.length || 0) > 0
      return true
    })
  }, [tokens, historySearch, historyFilter])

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
      setCreatedTokenModal(created)
    } catch (err) {
      flash(err?.message || 'Failed to create token')
    } finally {
      setCreatingToken(false)
    }
  }

  const handleCopyToken = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      flash('Token copied to clipboard')
    } catch {
      flash('Copy failed — select manually')
    }
  }

  const handleSaveConfig = async (partial, successMsg) => {
    try {
      const next = await saveAppConfig(partial)
      setDraftConfig(next)
      flash(successMsg || 'Settings saved')
    } catch (err) {
      flash(err?.message || 'Failed to save settings')
    }
  }

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return
    try {
      if (suspendDays === 0) {
        await updateUserRecord(suspendTarget.uid, { banned: true, suspendedUntil: null })
        flash('User permanently suspended')
      } else {
        const until = Date.now() + suspendDays * 24 * 60 * 60 * 1000
        await updateUserRecord(suspendTarget.uid, { banned: false, suspendedUntil: until })
        flash(`User suspended for ${suspendDays} day${suspendDays > 1 ? 's' : ''}`)
      }
      setSuspendTarget(null)
    } catch (err) {
      flash(err?.message || 'Failed to suspend user')
    }
  }

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return
    try {
      await deleteUserRecord(deleteTarget.uid)
      setDeleteTarget(null)
      flash('User deleted')
    } catch (err) {
      flash(err?.message || 'Failed to delete user')
    }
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
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarOpen((v) => !v)}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#FACC15]/30 bg-[#35185E] text-[#FACC15] md:hidden"
          >
            <Mdi name={sidebarOpen ? 'close' : 'menu'} size={22} />
          </button>
          <img
            src="/logo.jpg"
            alt="Arfa Cut"
            className="h-9 w-9 shrink-0 rounded-xl border border-[#FACC15]/40 object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-black tracking-wide uppercase sm:text-[16px]">
              ARFA CUT ADMIN
            </div>
            <div className="text-[11px] font-semibold text-[#FACC15]">Control Center</div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleAdminSignOut}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#FACC15] px-3 text-[12.5px] font-extrabold text-[#1E0B36]"
          >
            <Mdi name="logout-variant" size={15} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Body: Sidebar + Content */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[22px] font-extrabold sm:text-[24px]">Dashboard Overview</h1>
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
                  { label: 'Banned / Susp.', value: stats.bannedUsers, icon: 'account-cancel-outline' },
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
                      onClick={() => setTab('token-history')}
                      className="cursor-pointer text-[12px] font-bold text-[#FACC15]"
                    >
                      Full History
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
                <h1 className="text-[22px] font-extrabold sm:text-[24px]">User Management</h1>
                <p className="text-[13px] text-white/55">
                  Search users, manage tokens, suspend with duration, IP ban, or delete accounts
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Mdi
                    name="magnify"
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/45"
                  />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search email, name, UID, IP, or token..."
                    className="h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] pl-10 pr-4 text-[13.5px] text-white placeholder-white/40 outline-none focus:border-[#FACC15]"
                  />
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'pro', label: 'Token Holders' },
                    { id: 'active', label: 'Active' },
                    { id: 'banned', label: 'Suspended / IP Ban' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserFilter(f.id)}
                      className={`h-11 shrink-0 cursor-pointer rounded-2xl px-3.5 text-[12px] font-bold ${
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

              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const suspended = isUserSuspended(u)
                  return (
                    <div
                      key={u.uid}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4"
                    >
                      <div className="flex min-w-0 items-start gap-3">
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
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[14.5px] font-bold">
                              {u.displayName || 'Creator'}
                            </span>
                            {suspended && (
                              <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10.5px] font-bold text-red-300">
                                {u.suspendedUntil
                                  ? `Suspended until ${formatDate(u.suspendedUntil)}`
                                  : 'Permanently Suspended'}
                              </span>
                            )}
                            {u.ipBanned && (
                              <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10.5px] font-bold text-orange-300">
                                IP Banned
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[12.5px] text-white/65">{u.email}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/50">
                            <span>Seen: {formatRelative(u.lastActiveAt)}</span>
                            <span>IP: {u.lastIp || 'Unknown'}</span>
                            <span className="text-[#FACC15]">
                              {u.activeToken
                                ? `${u.tokenPlan || 'Token'} (Exp: ${formatDate(u.tokenExpiresAt)})`
                                : 'No active token'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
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
                            className="h-8 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#35185E] px-3 text-[11.5px] font-bold text-white"
                          >
                            Revoke Token
                          </button>
                        )}

                        {suspended ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateUserRecord(u.uid, { banned: false, suspendedUntil: null })
                              flash('User restored')
                            }}
                            className="h-8 cursor-pointer rounded-full bg-[#FACC15] px-3.5 text-[11.5px] font-extrabold text-[#1E0B36]"
                          >
                            Unsuspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSuspendDays(7)
                              setSuspendTarget(u)
                            }}
                            className="h-8 cursor-pointer rounded-full border border-amber-400/40 bg-amber-500/15 px-3 text-[11.5px] font-bold text-amber-200"
                          >
                            Suspend
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            await banUserIp(u.uid, u.lastIp, !u.ipBanned, appConfig)
                            flash(u.ipBanned ? 'IP unbanned' : 'User IP banned')
                          }}
                          className={`h-8 cursor-pointer rounded-full px-3 text-[11.5px] font-bold ${
                            u.ipBanned
                              ? 'bg-[#FACC15] text-[#1E0B36]'
                              : 'border border-orange-400/40 bg-orange-500/15 text-orange-200'
                          }`}
                        >
                          {u.ipBanned ? 'Unban IP' : 'IP Ban'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="h-8 cursor-pointer rounded-full border border-red-400/40 bg-red-500/15 px-3 text-[11.5px] font-bold text-red-200"
                        >
                          Delete User
                        </button>
                      </div>
                    </div>
                  )
                })}
                {filteredUsers.length === 0 && (
                  <div className="rounded-2xl border border-[#FACC15]/20 bg-[#2A124C] py-10 text-center text-[13.5px] text-white/50">
                    No matching users found.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ACCESS TOKENS MAKER TAB */}
          {tab === 'tokens' && (
            <div className="mx-auto max-w-[920px] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-[22px] font-extrabold sm:text-[24px]">Access Token Maker</h1>
                  <p className="text-[12.5px] text-white/55 sm:text-[13px]">
                    Create secure tokens (<code className="text-[#FACC15]">{TOKEN_PREFIX}...</code>)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('token-history')}
                  className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#FACC15]/40 bg-[#35185E] px-4 text-[12.5px] font-bold text-[#FACC15]"
                >
                  <Mdi name="history" size={18} />
                  Token History ({tokens.length})
                </button>
              </div>

              <form
                onSubmit={handleCreateToken}
                className="space-y-4 rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-4 sm:p-5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="text-[12px] font-bold text-white/70">
                      Custom Suffix (optional)
                    </label>
                    <div className="mt-1.5 flex min-w-0 flex-col rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3 py-2 sm:flex-row sm:items-center sm:py-0">
                      <span className="shrink-0 font-mono text-[11px] text-[#FACC15]">
                        {TOKEN_PREFIX}
                      </span>
                      <input
                        type="text"
                        value={customSuffix}
                        onChange={(e) => setCustomSuffix(e.target.value)}
                        placeholder="Auto random if empty"
                        className="h-9 min-w-0 flex-1 bg-transparent text-[13px] font-semibold text-white placeholder-white/30 outline-none sm:h-11 sm:pl-1"
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="text-[12px] font-bold text-white/70">Plan Name</label>
                    <input
                      type="text"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="Pro Pass"
                      className="mt-1.5 h-11 w-full rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] px-3.5 text-[13.5px] font-semibold text-white outline-none focus:border-[#FACC15]"
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="text-[12px] font-bold text-white/70">Expiry Duration</label>
                    <AppSelect
                      className="mt-1.5"
                      buttonClassName="h-11 rounded-2xl border-[#FACC15]/30 text-[13.5px] font-semibold"
                      value={expiryDays}
                      onChange={(value) => setExpiryDays(Number(value))}
                      options={[
                        { value: 1, label: '1 Day (24 Hours)' },
                        { value: 7, label: '7 Days (1 Week)' },
                        { value: 30, label: '30 Days (1 Month)' },
                        { value: 90, label: '90 Days (3 Months)' },
                        { value: 365, label: '365 Days (1 Year)' },
                        { value: 0, label: 'Lifetime (No Expiry)' },
                      ]}
                    />
                  </div>

                  <div className="min-w-0">
                    <label className="text-[12px] font-bold text-white/70">
                      Max Accounts Allowed
                    </label>
                    <AppSelect
                      className="mt-1.5"
                      buttonClassName="h-11 rounded-2xl border-[#FACC15]/30 text-[13.5px] font-semibold"
                      value={maxUsers}
                      onChange={(value) => setMaxUsers(Number(value))}
                      options={[
                        { value: 1, label: '1 Account Only' },
                        { value: 3, label: '3 Accounts' },
                        { value: 5, label: '5 Accounts' },
                        { value: 10, label: '10 Accounts' },
                        { value: 50, label: '50 Accounts' },
                        { value: 0, label: 'Unlimited Accounts' },
                      ]}
                    />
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

                <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 break-all text-[12px] text-white/55">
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
                    className="flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] px-6 text-[13.5px] font-extrabold text-[#1E0B36] disabled:opacity-60 sm:w-auto"
                  >
                    <Mdi name="key-plus" size={18} />
                    {creatingToken ? 'Generating...' : 'Generate Access Token'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* DEDICATED TOKEN HISTORY PAGE */}
          {tab === 'token-history' && (
            <div className="mx-auto max-w-[980px] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Back to Token Maker"
                    onClick={() => setTab('tokens')}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/35 bg-[#35185E] text-white"
                  >
                    <Mdi name="arrow-left" size={20} />
                  </button>
                  <div>
                    <h1 className="text-[22px] font-extrabold sm:text-[24px]">
                      Token History & Analytics
                    </h1>
                    <p className="text-[12.5px] text-white/55">
                      Complete token audit log, redemptions, and status controls
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Total Created', value: stats.totalTokens },
                  { label: 'Active Now', value: stats.activeTokens },
                  { label: 'Expired / Paused', value: stats.expiredTokens + stats.pausedTokens },
                  { label: 'Total Redemptions', value: stats.totalRedemptions },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-3.5"
                  >
                    <div className="text-[11.5px] font-semibold text-white/60">{s.label}</div>
                    <div className="mt-1 text-[24px] font-black text-[#FACC15]">{s.value}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search token, plan, note, or redeemed email..."
                  className="h-11 flex-1 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] px-4 text-[13.5px] text-white placeholder-white/40 outline-none focus:border-[#FACC15]"
                />
                <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'redeemed', label: 'Redeemed' },
                    { id: 'expired', label: 'Expired' },
                    { id: 'paused', label: 'Paused' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      className={`h-11 shrink-0 cursor-pointer rounded-2xl px-3.5 text-[12px] font-bold ${
                        historyFilter === f.id
                          ? 'bg-[#FACC15] text-[#1E0B36]'
                          : 'border border-[#FACC15]/25 bg-[#2A124C] text-white/75'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredHistoryTokens.map((t) => {
                  const expired = t.expiresAt && t.expiresAt <= Date.now()
                  const usedCount = t.usedBy?.length || 0
                  const emails = Array.isArray(t.usedEmails) ? t.usedEmails : []
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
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
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-white/65">
                            <span>Plan: {t.planName}</span>
                            <span>
                              Usage: {usedCount}/{t.maxUsers === 0 ? '∞' : t.maxUsers}
                            </span>
                            <span>Created: {formatDateTime(t.createdAt)}</span>
                            <span>
                              Expires: {t.expiresAt ? formatDateTime(t.expiresAt) : 'Lifetime'}
                            </span>
                          </div>
                          {t.note && (
                            <div className="mt-1 text-[11.5px] text-white/50">Note: {t.note}</div>
                          )}
                        </div>
                      </div>

                      {emails.length > 0 && (
                        <div className="rounded-xl bg-[#1E0B36] px-3 py-2 text-[11.5px] text-white/70">
                          <span className="font-bold text-[#FACC15]">Redeemed by: </span>
                          {emails.join(', ')}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyToken(t.token)}
                          className="h-8 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#35185E] px-3.5 text-[12px] font-bold text-white"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleAccessToken(t.id, t.active === false)
                            flash(t.active === false ? 'Token activated' : 'Token paused')
                          }}
                          className="h-8 cursor-pointer rounded-full border border-[#FACC15]/35 bg-[#1E0B36] px-3.5 text-[12px] font-bold text-[#FACC15]"
                        >
                          {t.active === false ? 'Enable' : 'Pause'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAccessToken(t.id)
                            flash('Token deleted')
                          }}
                          className="h-8 cursor-pointer rounded-full border border-red-400/35 bg-red-500/15 px-3.5 text-[12px] font-bold text-red-200"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                })}
                {filteredHistoryTokens.length === 0 && (
                  <div className="rounded-2xl border border-[#FACC15]/20 bg-[#2A124C] py-10 text-center text-[13.5px] text-white/50">
                    No tokens match this filter.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* APP THEME TAB */}
          {tab === 'theme' && (
            <div className="mx-auto max-w-[760px] space-y-5">
              <div>
                <h1 className="text-[22px] font-extrabold sm:text-[24px]">App Theme Settings</h1>
                <p className="text-[13px] text-white/55">
                  Customize Arfa Cut brand colors across the app
                </p>
              </div>

              <div className="space-y-5 rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5">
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
                <h1 className="text-[22px] font-extrabold sm:text-[24px]">Logo & Banner</h1>
                <p className="text-[13px] text-white/55">
                  Update app branding and global announcement banner
                </p>
              </div>

              <div className="space-y-4 rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5">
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
                    className={`h-8 w-14 shrink-0 cursor-pointer rounded-full p-1 transition-colors ${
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
          {tab === 'product' && (
            <div className="mx-auto max-w-4xl">
              <h2 className="text-2xl font-black text-white">Payment & Product</h2>
              <p className="mt-1 text-sm text-white/45">ZapUPI key, price, token validity aur download links yahan se set karo. Ye settings Pages API (`/api/admin/settings`) me save hoti hain.</p>
              <div className="mt-5 space-y-4 rounded-2xl border border-white/10 bg-[#140A26] p-5">
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-xs leading-5 text-emerald-100/90">
                  {adminAuthLabel ? `Admin verified: ${adminAuthLabel}` : 'Admin verified: Google login'}
                  <span className="mt-1 block text-emerald-100/60">Google login se hi admin API authorized hai. Master secret sirf optional backup hai.</span>
                </div>
                <Field label="Master Secret (optional)"><input type="password" value={adminSecret} onChange={(e)=>setAdminSecret(e.target.value)} placeholder="Optional: ADMIN_SECRET ya admin password" className={inputCls} /></Field>
                <Field label="ZapUPI API Key"><input type="password" value={productDraft.zapupiKey || ''} onChange={(e)=>setProductDraft({...productDraft,zapupiKey:e.target.value})} placeholder="ZapUPI key (save karne par hidden ho jayegi)" className={inputCls} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Product Name"><input value={productDraft.productName||''} onChange={(e)=>setProductDraft({...productDraft,productName:e.target.value})} className={inputCls} /></Field>
                  <Field label="Price (₹)"><input type="number" value={productDraft.price} onChange={(e)=>setProductDraft({...productDraft,price:e.target.value})} className={inputCls} /></Field>
                  <Field label="Token Validity (Days)"><input type="number" value={productDraft.tokenValidityDays} onChange={(e)=>setProductDraft({...productDraft,tokenValidityDays:e.target.value})} className={inputCls} /></Field>
                  <Field label="Support Text"><input value={productDraft.supportText||''} onChange={(e)=>setProductDraft({...productDraft,supportText:e.target.value})} className={inputCls} /></Field>
                </div>
                <Field label="APK URL"><input value={productDraft.apkUrl||''} onChange={(e)=>setProductDraft({...productDraft,apkUrl:e.target.value})} placeholder="https://..." className={inputCls} /></Field>
                <Field label="Guide URL"><input value={productDraft.guideUrl||''} onChange={(e)=>setProductDraft({...productDraft,guideUrl:e.target.value})} placeholder="https://..." className={inputCls} /></Field>
                <Field label="Setup Video URL"><input value={productDraft.setupVideoUrl||''} onChange={(e)=>setProductDraft({...productDraft,setupVideoUrl:e.target.value})} placeholder="https://..." className={inputCls} /></Field>
                <Field label="Reference Video URL"><input value={productDraft.referenceVideoUrl||''} onChange={(e)=>setProductDraft({...productDraft,referenceVideoUrl:e.target.value})} placeholder="https://..." className={inputCls} /></Field>
                <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-xs leading-5 text-amber-100/90">ZapUPI key sirf server settings me save hoti hai, frontend code me nahi. Webhook: <span className="font-mono">{(productApi || window.location.origin + '/api').replace(/\/$/,'')}/payment/webhook</span></div>
                <button type="button" onClick={saveProductSettings} disabled={productSaving} className="flex h-11 items-center gap-2 rounded-full bg-[#FACC15] px-6 text-sm font-extrabold text-[#1E0B36] disabled:opacity-60">
                  <Mdi name="content-save-outline" size={18} />{productSaving ? 'Saving...' : 'Save Product Settings'}
                </button>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="mx-auto max-w-3xl">
              <h2 className="text-2xl font-black text-white">Admin Security</h2>
              <p className="mt-1 text-sm text-white/45">Google login ke baad yahan se apna admin password set ya change kar sakte ho. Ye password admin API ke liye optional backup ke roop me kaam karta hai.</p>

              <div className="mt-5 space-y-4 rounded-2xl border border-white/10 bg-[#140A26] p-5">
                <div className="rounded-xl border border-[#FACC15]/25 bg-[#FACC15]/10 px-4 py-3 text-xs leading-5 text-[#FDE68A]">
                  Signed in as: <span className="font-semibold">{user?.email || 'unknown'}</span>
                  <span className="mt-1 block text-[#FDE68A]/70">Session Firebase Google se verify hota hai — alag se Cloudflare variable add karne ki zaroorat nahi.</span>
                </div>

                <Field label={adminPasswordSet ? 'New Admin Password (change)' : 'Admin Password (set)'}>
                  <input type="password" value={adminPassword} onChange={(e)=>setAdminPassword(e.target.value)} placeholder="Min 6 characters" className={inputCls} />
                </Field>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={saveAdminPassword} disabled={adminPasswordSaving} className="flex h-11 items-center gap-2 rounded-full bg-[#FACC15] px-6 text-sm font-extrabold text-[#1E0B36] disabled:opacity-60">
                    <Mdi name="shield-key-outline" size={18} />{adminPasswordSaving ? 'Saving...' : adminPasswordSet ? 'Update Password' : 'Set Password'}
                  </button>
                  {adminPasswordSet && (
                    <button type="button" onClick={removeAdminPassword} disabled={adminPasswordSaving} className="flex h-11 items-center gap-2 rounded-full border border-red-400/40 px-5 text-sm font-bold text-red-300 disabled:opacity-60">
                      <Mdi name="delete-outline" size={18} />Remove
                    </button>
                  )}
                </div>

                <div className={`rounded-xl px-4 py-3 text-xs font-semibold ${adminPasswordSet ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-white/45'}`}>
                  {adminPasswordSet ? 'Admin password configured' : 'No admin password set (Google login still works)'}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="mx-auto max-w-[760px] space-y-5">
              <div>
                <h1 className="text-[22px] font-extrabold sm:text-[24px]">Admin Settings</h1>
                <p className="text-[13px] text-white/55">
                  Control access token enforcement, sound & vibration, and security settings
                </p>
              </div>

              <div className="space-y-4 rounded-3xl border border-[#FACC15]/30 bg-[#2A124C] p-5">
                <div className="flex items-center justify-between rounded-2xl bg-[#1E0B36] p-4">
                  <div>
                    <div className="text-[14px] font-bold">Touch Vibration</div>
                    <div className="text-[12px] text-white/55">
                      Haptic vibration feedback on every tap
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFeedbackSetting('haptics')}
                    className={`h-8 w-14 shrink-0 cursor-pointer rounded-full p-1 transition-colors ${
                      feedbackPrefs.haptics ? 'bg-[#FACC15]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded-full bg-[#1E0B36] transition-transform ${
                        feedbackPrefs.haptics ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-[#1E0B36] p-4">
                  <div>
                    <div className="text-[14px] font-bold">Click Sound</div>
                    <div className="text-[12px] text-white/55">
                      Crisp audio click feedback on every tap
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFeedbackSetting('sound')}
                    className={`h-8 w-14 shrink-0 cursor-pointer rounded-full p-1 transition-colors ${
                      feedbackPrefs.sound ? 'bg-[#FACC15]' : 'bg-white/20'
                    }`}
                  >
                    <div
                      className={`h-6 w-6 rounded-full bg-[#1E0B36] transition-transform ${
                        feedbackPrefs.sound ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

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

      {/* Token Created Popup */}
      {createdTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#FACC15]/45 bg-[#2A124C] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FACC15] text-[#1E0B36]">
              <Mdi name="check-bold" size={28} />
            </div>
            <h2 className="mt-3 text-[20px] font-black text-white">Access Token Created!</h2>
            <p className="mt-1 text-[12.5px] text-white/65">
              {createdTokenModal.planName} ·{' '}
              {createdTokenModal.expiresAt
                ? `${createdTokenModal.expiryDays} Days`
                : 'Lifetime'}{' '}
              · {createdTokenModal.maxUsers === 0 ? 'Unlimited' : createdTokenModal.maxUsers} user(s)
            </p>
            <div className="mt-4 break-all rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] p-3.5 font-mono text-[12.5px] font-bold text-[#FACC15] select-text">
              {createdTokenModal.token}
            </div>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => handleCopyToken(createdTokenModal.token)}
                className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#FACC15] text-[13.5px] font-extrabold text-[#1E0B36]"
              >
                <Mdi name="content-copy" size={17} />
                Copy Token
              </button>
              <button
                type="button"
                onClick={() => setCreatedTokenModal(null)}
                className="h-11 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] px-5 text-[13.5px] font-bold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend Duration Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#FACC15]/40 bg-[#2A124C] p-6 shadow-2xl">
            <h2 className="text-[19px] font-black text-white">Suspend User</h2>
            <p className="mt-1 truncate text-[12.5px] text-white/65">
              {suspendTarget.email || suspendTarget.displayName}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { days: 1, label: '1 Day' },
                { days: 3, label: '3 Days' },
                { days: 7, label: '7 Days' },
                { days: 15, label: '15 Days' },
                { days: 30, label: '30 Days' },
                { days: 0, label: 'Permanent' },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setSuspendDays(opt.days)}
                  className={`h-10 cursor-pointer rounded-xl text-[12px] font-bold ${
                    suspendDays === opt.days
                      ? 'bg-[#FACC15] text-[#1E0B36]'
                      : 'border border-[#FACC15]/25 bg-[#1E0B36] text-white/80'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="h-11 flex-1 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] text-[13px] font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSuspend}
                className="h-11 flex-1 cursor-pointer rounded-full bg-[#FACC15] text-[13px] font-extrabold text-[#1E0B36]"
              >
                Confirm Suspend
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-red-400/40 bg-[#2A124C] p-6 shadow-2xl">
            <h2 className="text-[19px] font-black text-white">Delete User?</h2>
            <p className="mt-1.5 text-[13px] text-white/70">
              Permanently remove <strong>{deleteTarget.email || deleteTarget.uid}</strong> from
              Firestore?
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-11 flex-1 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] text-[13px] font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteUser}
                className="h-11 flex-1 cursor-pointer rounded-full bg-red-500 text-[13px] font-extrabold text-white"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/40 bg-[#2A124C] px-4 py-2 text-[12.5px] font-bold text-[#FACC15] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
