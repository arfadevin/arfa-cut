import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'

const firebaseConfig = {
  apiKey: 'AIzaSyBGZT3MPQl4YE08NO62T8xK2TQGg19KxWo',
  authDomain: 'arfacutedit.firebaseapp.com',
  projectId: 'arfacutedit',
  storageBucket: 'arfacutedit.firebasestorage.app',
  messagingSenderId: '644104413994',
  appId: '1:644104413994:web:ddd55ce96e204656853453',
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider)
    return result.user
  } catch (error) {
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider)
      return null
    }
    throw error
  }
}

export async function checkGoogleRedirectResult() {
  try {
    const result = await getRedirectResult(auth)
    return result?.user || null
  } catch (error) {
    console.warn('Redirect sign-in check failed:', error)
    throw error
  }
}

export async function signInWithGoogleCredential(idToken) {
  if (!idToken) {
    throw new Error('Missing Google ID token.')
  }
  const credential = GoogleAuthProvider.credential(idToken)
  const result = await signInWithCredential(auth, credential)
  return result.user
}

const nativeAuthListeners = new Set()

export function subscribeNativeGoogleAuth(listener) {
  nativeAuthListeners.add(listener)
  return () => nativeAuthListeners.delete(listener)
}

function emitNativeAuth(event) {
  nativeAuthListeners.forEach((listener) => listener(event))
}

if (typeof window !== 'undefined') {
  window.onNativeGoogleToken = async (idToken) => {
    emitNativeAuth({ loading: true, error: '' })
    try {
      const user = await signInWithGoogleCredential(idToken)
      emitNativeAuth({ loading: false, error: '' })
      return user
    } catch (error) {
      const message = formatAuthError(error)
      emitNativeAuth({ loading: false, error: message })
      throw error
    }
  }

  window.onNativeGoogleError = (message) => {
    emitNativeAuth({
      loading: false,
      error: message || 'Google sign-in was cancelled or failed.',
    })
  }
}

export async function signInAdminWithEmail(email, password) {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password)
  return result.user
}

export async function signOutUser() {
  await signOut(auth)
}

export function subscribeAuthState(callback) {
  return onAuthStateChanged(auth, callback)
}

export function formatAuthError(error) {
  const code = error?.code || ''
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in was cancelled. Please try again.'
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain'
    return `Domain "${host}" is not authorized in Firebase Console (Authentication > Settings > Authorized domains).`
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled in Firebase Console (Authentication > Sign-in method).'
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Please check your internet connection and try again.'
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid email or password.'
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.'
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a moment and try again.'
  }
  return error?.message || 'Unable to sign in. Please try again.'
}
