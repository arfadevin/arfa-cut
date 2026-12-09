const APP_SALT = 'arfa-cut-v2-shield-9xK4'

async function deriveKey() {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null
  const enc = new TextEncoder()
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(`${APP_SALT}:${window.location.origin}`),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  )
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(APP_SALT),
      iterations: 12000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function sha256Hex(text) {
  const input = String(text || '')
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `fnv_${(hash >>> 0).toString(16)}`
}

export async function saveEncryptedLocal(key, value) {
  try {
    const json = JSON.stringify(value)
    const aesKey = await deriveKey()
    if (!aesKey) return
    const iv = window.crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      new TextEncoder().encode(json),
    )
    const payload = {
      iv: Array.from(iv),
      data: Array.from(new Uint8Array(encrypted)),
    }
    localStorage.setItem(key, JSON.stringify(payload))
  } catch {
    // Ignore storage/crypto errors.
  }
}

export async function loadEncryptedLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (!parsed?.iv || !parsed?.data) return fallback
    const aesKey = await deriveKey()
    if (!aesKey) return fallback
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(parsed.iv) },
      aesKey,
      new Uint8Array(parsed.data),
    )
    return JSON.parse(new TextDecoder().decode(decrypted))
  } catch {
    return fallback
  }
}
