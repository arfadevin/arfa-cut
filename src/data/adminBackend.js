import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { loadEncryptedLocal, saveEncryptedLocal, sha256Hex } from './cryptoStorage'
import { db } from './firebase'

export const TOKEN_PREFIX = 'ARFA_CUT_access_token//'

const ENC_CONFIG_KEY = 'arfa-cut-cfg-v2'

// Clean up any legacy plain-text admin caches if present
try {
  localStorage.removeItem('arfa-cut-admin-users')
  localStorage.removeItem('arfa-cut-admin-tokens')
  localStorage.removeItem('arfa-cut-admin-config')
} catch {
  // Ignore storage errors.
}

export const DEFAULT_APP_CONFIG = {
  appName: 'Arfa Cut',
  logoUrl: '/logo.jpg',
  bannerEnabled: false,
  bannerText:
    'Welcome to Arfa Cut Studio — Enter your Access Token in Subscription to unlock all tools.',
  primaryBg: '#1E0B36',
  cardBg: '#2A124C',
  accentColor: '#FACC15',
  requireAccessToken: true,
  maintenanceMode: false,
  adminEmail: 'arfadevowner@gmail.com',
  defaultTokenDays: 30,
  bannedIps: [],
}

export function generateTokenString(customSuffix = '') {
  const cleaned = customSuffix.trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '')
  if (cleaned) {
    return `${TOKEN_PREFIX}${cleaned}`
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let random = ''
  for (let i = 0; i < 10; i += 1) {
    random += chars[Math.floor(Math.random() * chars.length)]
  }
  return `${TOKEN_PREFIX}${random}`
}

export function isUserSuspended(userDoc) {
  if (!userDoc) return false
  if (userDoc.banned) return true
  if (userDoc.suspendedUntil && Number(userDoc.suspendedUntil) > Date.now()) return true
  return false
}

export function checkUserAccess(userDoc, appConfig) {
  if (userDoc?.ipBanned) {
    return { allowed: false, reason: 'ip-banned', label: 'IP Banned' }
  }
  if (
    userDoc?.lastIp &&
    Array.isArray(appConfig?.bannedIps) &&
    appConfig.bannedIps.includes(userDoc.lastIp)
  ) {
    return { allowed: false, reason: 'ip-banned', label: 'IP Banned' }
  }
  if (isUserSuspended(userDoc)) {
    return {
      allowed: false,
      reason: 'banned',
      label: userDoc?.suspendedUntil ? 'Temporarily Suspended' : 'Account Suspended',
      suspendedUntil: userDoc?.suspendedUntil || null,
    }
  }
  if (appConfig && appConfig.requireAccessToken === false) {
    return { allowed: true, reason: 'open', label: 'Free Access', expiresAt: null }
  }
  if (!userDoc?.activeToken) {
    return { allowed: false, reason: 'missing', label: 'No Access Token' }
  }
  if (userDoc.tokenExpiresAt && Number(userDoc.tokenExpiresAt) <= Date.now()) {
    return { allowed: false, reason: 'expired', label: 'Token Expired' }
  }
  return {
    allowed: true,
    reason: 'token',
    label: userDoc.tokenPlan || 'Active Pass',
    token: userDoc.activeToken,
    expiresAt: userDoc.tokenExpiresAt || null,
  }
}

async function fetchClientIp() {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2500)
    const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) return ''
    const data = await res.json()
    return typeof data?.ip === 'string' ? data.ip : ''
  } catch {
    return ''
  }
}

export async function syncUserProfile(firebaseUser) {
  if (!firebaseUser?.uid) return null
  const now = Date.now()
  const ip = await fetchClientIp()
  const baseData = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || 'Creator',
    photoURL: firebaseUser.photoURL || '',
    lastActiveAt: now,
    ...(ip ? { lastIp: ip } : {}),
  }

  try {
    const userRef = doc(db, 'users', firebaseUser.uid)
    const snap = await getDoc(userRef)
    if (snap.exists()) {
      await updateDoc(userRef, baseData)
      return { ...snap.data(), ...baseData }
    }
    const created = {
      ...baseData,
      createdAt: now,
      banned: false,
      ipBanned: false,
      suspendedUntil: null,
      lastIp: ip || '',
      activeToken: '',
      tokenPlan: '',
      tokenExpiresAt: null,
      exportsCount: 0,
      projectsCount: 0,
    }
    await setDoc(userRef, created)
    return created
  } catch (err) {
    console.warn('Firestore syncUserProfile error:', err?.message)
    return baseData
  }
}

export function subscribeUserDoc(uid, callback) {
  if (!uid) {
    callback(null)
    return () => {}
  }
  try {
    return onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          callback(snap.data())
        }
      },
      () => {},
    )
  } catch {
    return () => {}
  }
}

export function subscribeAppConfig(callback) {
  let active = true
  loadEncryptedLocal(ENC_CONFIG_KEY, DEFAULT_APP_CONFIG).then((cached) => {
    if (active) callback({ ...DEFAULT_APP_CONFIG, ...cached })
  })
  try {
    const unsub = onSnapshot(
      doc(db, 'appConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          const merged = { ...DEFAULT_APP_CONFIG, ...snap.data() }
          saveEncryptedLocal(ENC_CONFIG_KEY, merged)
          callback(merged)
        }
      },
      () => {},
    )
    return () => {
      active = false
      unsub()
    }
  } catch {
    return () => {
      active = false
    }
  }
}

export async function saveAppConfig(partial) {
  const cached = await loadEncryptedLocal(ENC_CONFIG_KEY, DEFAULT_APP_CONFIG)
  const next = {
    ...DEFAULT_APP_CONFIG,
    ...cached,
    ...partial,
    updatedAt: Date.now(),
  }
  await saveEncryptedLocal(ENC_CONFIG_KEY, next)
  await setDoc(doc(db, 'appConfig', 'main'), next, { merge: true })
  return next
}

export function subscribeAllUsers(callback, onError) {
  try {
    return onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data())
          .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0))
        callback(list)
      },
      (err) => {
        onError?.(err)
      },
    )
  } catch (err) {
    onError?.(err)
    return () => {}
  }
}

export async function updateUserRecord(uid, partial) {
  await updateDoc(doc(db, 'users', uid), partial)
}

export async function deleteUserRecord(uid) {
  await deleteDoc(doc(db, 'users', uid))
}

export async function banUserIp(uid, ip, shouldBan, currentConfig) {
  await updateDoc(doc(db, 'users', uid), { ipBanned: shouldBan })
  if (ip) {
    const currentList = Array.isArray(currentConfig?.bannedIps) ? currentConfig.bannedIps : []
    const nextList = shouldBan
      ? Array.from(new Set([...currentList, ip]))
      : currentList.filter((item) => item !== ip)
    await saveAppConfig({ bannedIps: nextList })
  }
}

export function subscribeAccessTokens(callback, onError) {
  try {
    return onSnapshot(
      collection(db, 'accessTokens'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        callback(list)
      },
      (err) => {
        onError?.(err)
      },
    )
  } catch (err) {
    onError?.(err)
    return () => {}
  }
}

export async function createAccessToken({
  customSuffix = '',
  planName = 'Pro Pass',
  expiryDays = 30,
  maxUsers = 1,
  note = '',
}) {
  const token = generateTokenString(customSuffix)
  const id = await sha256Hex(token)
  const now = Date.now()
  const expiresAt = expiryDays > 0 ? now + expiryDays * 24 * 60 * 60 * 1000 : null

  const record = {
    id,
    token,
    planName: planName.trim() || 'Pro Pass',
    maxUsers: Number(maxUsers) >= 0 ? Number(maxUsers) : 1,
    usedBy: [],
    usedEmails: [],
    expiresAt,
    expiryDays: Number(expiryDays),
    active: true,
    note: note.trim(),
    createdAt: now,
  }

  await setDoc(doc(db, 'accessTokens', id), record)
  return record
}

export async function toggleAccessToken(id, active) {
  await updateDoc(doc(db, 'accessTokens', id), { active })
}

export async function deleteAccessToken(id) {
  await deleteDoc(doc(db, 'accessTokens', id))
}

export async function redeemAccessToken(firebaseUser, rawToken) {
  const token = (rawToken || '').trim()
  if (!token) {
    throw new Error('Please enter an access token.')
  }
  if (!token.startsWith(TOKEN_PREFIX)) {
    throw new Error(`Invalid format. Token must start with "${TOKEN_PREFIX}".`)
  }
  if (!firebaseUser?.uid) {
    throw new Error('Please sign in first.')
  }

  const tokenHash = await sha256Hex(token)
  const tokenRef = doc(db, 'accessTokens', tokenHash)
  const docSnap = await getDoc(tokenRef)

  if (!docSnap.exists()) {
    throw new Error('Access token not found. Please check with the admin.')
  }

  const matched = { id: docSnap.id, ...docSnap.data() }

  if (matched.active === false) {
    throw new Error('This access token has been disabled by the admin.')
  }
  if (matched.expiresAt && Number(matched.expiresAt) <= Date.now()) {
    throw new Error('This access token has expired.')
  }

  const usedBy = Array.isArray(matched.usedBy) ? matched.usedBy : []
  const usedEmails = Array.isArray(matched.usedEmails) ? matched.usedEmails : []
  const alreadyUsedByThisUser = usedBy.includes(firebaseUser.uid)

  if (!alreadyUsedByThisUser && matched.maxUsers > 0 && usedBy.length >= matched.maxUsers) {
    throw new Error(
      `Token limit reached (${matched.maxUsers} max user${matched.maxUsers > 1 ? 's' : ''}).`,
    )
  }

  const nextUsedBy = alreadyUsedByThisUser ? usedBy : [...usedBy, firebaseUser.uid]
  const nextUsedEmails =
    firebaseUser.email && !usedEmails.includes(firebaseUser.email)
      ? [...usedEmails, firebaseUser.email]
      : usedEmails

  const userUpdates = {
    activeToken: matched.token,
    tokenPlan: matched.planName || 'Pro Pass',
    tokenExpiresAt: matched.expiresAt || null,
    tokenActivatedAt: Date.now(),
  }

  await updateDoc(tokenRef, {
    usedBy: nextUsedBy,
    usedEmails: nextUsedEmails,
  })

  await setDoc(doc(db, 'users', firebaseUser.uid), userUpdates, { merge: true })
  return userUpdates
}

export async function incrementUserStat(uid, field) {
  if (!uid) return
  try {
    const userRef = doc(db, 'users', uid)
    const snap = await getDoc(userRef)
    const currentVal = Number(snap.data()?.[field] || 0)
    await setDoc(
      userRef,
      { [field]: currentVal + 1, lastActiveAt: Date.now() },
      { merge: true },
    )
  } catch {
    // Ignore non-critical stat error.
  }
}
