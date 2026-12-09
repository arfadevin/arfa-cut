import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'

export const TOKEN_PREFIX = 'ARFA_CUT_access_token//'

const LOCAL_CONFIG_KEY = 'arfa-cut-admin-config'
const LOCAL_USERS_KEY = 'arfa-cut-admin-users'
const LOCAL_TOKENS_KEY = 'arfa-cut-admin-tokens'

export const DEFAULT_APP_CONFIG = {
  appName: 'Arfa Cut',
  logoUrl: '/logo.jpg',
  bannerEnabled: false,
  bannerText: 'Welcome to Arfa Cut Studio — Enter your Access Token in Subscription to unlock all tools.',
  primaryBg: '#1E0B36',
  cardBg: '#2A124C',
  accentColor: '#FACC15',
  requireAccessToken: true,
  maintenanceMode: false,
  adminEmail: 'arfadevowner@gmail.com',
  defaultTokenDays: 30,
}

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw)
  } catch {
    // Ignore storage errors.
  }
  return fallback
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage errors.
  }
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

export function checkUserAccess(userDoc, appConfig) {
  if (userDoc?.banned) {
    return { allowed: false, reason: 'banned', label: 'Account suspended' }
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

export async function syncUserProfile(firebaseUser) {
  if (!firebaseUser?.uid) return null
  const now = Date.now()
  const baseData = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || 'Creator',
    photoURL: firebaseUser.photoURL || '',
    lastActiveAt: now,
  }

  // Always update local cache too
  const localUsers = readLocal(LOCAL_USERS_KEY, [])
  const idx = localUsers.findIndex((u) => u.uid === firebaseUser.uid)
  if (idx >= 0) {
    localUsers[idx] = { ...localUsers[idx], ...baseData }
  } else {
    localUsers.unshift({
      ...baseData,
      createdAt: now,
      banned: false,
      activeToken: '',
      tokenPlan: '',
      tokenExpiresAt: null,
      exportsCount: 0,
      projectsCount: 0,
    })
  }
  writeLocal(LOCAL_USERS_KEY, localUsers)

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
      activeToken: '',
      tokenPlan: '',
      tokenExpiresAt: null,
      exportsCount: 0,
      projectsCount: 0,
    }
    await setDoc(userRef, created)
    return created
  } catch (err) {
    console.warn('Firestore syncUserProfile fallback:', err?.message)
    return localUsers.find((u) => u.uid === firebaseUser.uid) || baseData
  }
}

export function subscribeUserDoc(uid, callback) {
  if (!uid) {
    callback(null)
    return () => {}
  }
  const localUsers = readLocal(LOCAL_USERS_KEY, [])
  const localMatch = localUsers.find((u) => u.uid === uid) || null
  if (localMatch) callback(localMatch)

  try {
    return onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data()
          const users = readLocal(LOCAL_USERS_KEY, [])
          const i = users.findIndex((u) => u.uid === uid)
          if (i >= 0) users[i] = data
          else users.unshift(data)
          writeLocal(LOCAL_USERS_KEY, users)
          callback(data)
        }
      },
      () => {
        // Fallback already emitted
      },
    )
  } catch {
    return () => {}
  }
}

export function subscribeAppConfig(callback) {
  const cached = { ...DEFAULT_APP_CONFIG, ...readLocal(LOCAL_CONFIG_KEY, {}) }
  callback(cached)
  try {
    return onSnapshot(
      doc(db, 'appConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          const merged = { ...DEFAULT_APP_CONFIG, ...snap.data() }
          writeLocal(LOCAL_CONFIG_KEY, merged)
          callback(merged)
        }
      },
      () => {},
    )
  } catch {
    return () => {}
  }
}

export async function saveAppConfig(partial) {
  const next = { ...DEFAULT_APP_CONFIG, ...readLocal(LOCAL_CONFIG_KEY, {}), ...partial, updatedAt: Date.now() }
  writeLocal(LOCAL_CONFIG_KEY, next)
  try {
    await setDoc(doc(db, 'appConfig', 'main'), next, { merge: true })
  } catch (err) {
    console.warn('Firestore saveAppConfig fallback:', err?.message)
  }
  return next
}

export function subscribeAllUsers(callback, onError) {
  callback(readLocal(LOCAL_USERS_KEY, []))
  try {
    return onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data())
          .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0))
        writeLocal(LOCAL_USERS_KEY, list)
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
  const users = readLocal(LOCAL_USERS_KEY, [])
  const nextUsers = users.map((u) => (u.uid === uid ? { ...u, ...partial } : u))
  writeLocal(LOCAL_USERS_KEY, nextUsers)
  try {
    await updateDoc(doc(db, 'users', uid), partial)
  } catch (err) {
    console.warn('Firestore updateUserRecord fallback:', err?.message)
  }
}

export function subscribeAccessTokens(callback, onError) {
  callback(readLocal(LOCAL_TOKENS_KEY, []))
  try {
    return onSnapshot(
      collection(db, 'accessTokens'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        writeLocal(LOCAL_TOKENS_KEY, list)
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
  const id = `tok_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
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

  const tokens = readLocal(LOCAL_TOKENS_KEY, [])
  writeLocal(LOCAL_TOKENS_KEY, [record, ...tokens])

  try {
    await setDoc(doc(db, 'accessTokens', id), record)
  } catch (err) {
    console.warn('Firestore createAccessToken fallback:', err?.message)
  }
  return record
}

export async function toggleAccessToken(id, active) {
  const tokens = readLocal(LOCAL_TOKENS_KEY, [])
  writeLocal(
    LOCAL_TOKENS_KEY,
    tokens.map((t) => (t.id === id ? { ...t, active } : t)),
  )
  try {
    await updateDoc(doc(db, 'accessTokens', id), { active })
  } catch (err) {
    console.warn('Firestore toggleAccessToken fallback:', err?.message)
  }
}

export async function deleteAccessToken(id) {
  const tokens = readLocal(LOCAL_TOKENS_KEY, [])
  writeLocal(
    LOCAL_TOKENS_KEY,
    tokens.filter((t) => t.id !== id),
  )
  try {
    await deleteDoc(doc(db, 'accessTokens', id))
  } catch (err) {
    console.warn('Firestore deleteAccessToken fallback:', err?.message)
  }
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

  let matched = null
  let fromFirestore = false

  try {
    const q = query(collection(db, 'accessTokens'), where('token', '==', token))
    const snap = await getDocs(q)
    if (!snap.empty) {
      const docSnap = snap.docs[0]
      matched = { id: docSnap.id, ...docSnap.data() }
      fromFirestore = true
    }
  } catch (err) {
    console.warn('Firestore redeem lookup fallback:', err?.message)
  }

  if (!matched) {
    const localTokens = readLocal(LOCAL_TOKENS_KEY, [])
    matched = localTokens.find((t) => t.token === token) || null
  }

  if (!matched) {
    throw new Error('Access token not found. Please check with the admin.')
  }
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
    throw new Error(`Token limit reached (${matched.maxUsers} max user${matched.maxUsers > 1 ? 's' : ''}).`)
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

  // Update local caches
  const localTokens = readLocal(LOCAL_TOKENS_KEY, [])
  writeLocal(
    LOCAL_TOKENS_KEY,
    localTokens.map((t) =>
      t.id === matched.id ? { ...t, usedBy: nextUsedBy, usedEmails: nextUsedEmails } : t,
    ),
  )
  const localUsers = readLocal(LOCAL_USERS_KEY, [])
  writeLocal(
    LOCAL_USERS_KEY,
    localUsers.map((u) => (u.uid === firebaseUser.uid ? { ...u, ...userUpdates } : u)),
  )

  if (fromFirestore) {
    await updateDoc(doc(db, 'accessTokens', matched.id), {
      usedBy: nextUsedBy,
      usedEmails: nextUsedEmails,
    })
  }
  try {
    await setDoc(doc(db, 'users', firebaseUser.uid), userUpdates, { merge: true })
  } catch (err) {
    console.warn('Firestore user token update fallback:', err?.message)
  }

  return userUpdates
}

export async function incrementUserStat(uid, field) {
  if (!uid) return
  const users = readLocal(LOCAL_USERS_KEY, [])
  const current = users.find((u) => u.uid === uid)
  const nextVal = Number(current?.[field] || 0) + 1
  writeLocal(
    LOCAL_USERS_KEY,
    users.map((u) => (u.uid === uid ? { ...u, [field]: nextVal } : u)),
  )
  try {
    await setDoc(doc(db, 'users', uid), { [field]: nextVal, lastActiveAt: Date.now() }, { merge: true })
  } catch {
    // Ignore fallback error
  }
}
