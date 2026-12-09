const FEEDBACK_KEY = 'arfa-cut-feedback'

let cachedPrefs = null
let audioCtx = null

export function loadFeedbackPrefs() {
  if (cachedPrefs) return cachedPrefs
  try {
    const raw = localStorage.getItem(FEEDBACK_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      cachedPrefs = {
        haptics: parsed.haptics !== false,
        sound: parsed.sound !== false,
      }
      return cachedPrefs
    }
  } catch {
    // Ignore storage errors.
  }
  cachedPrefs = { haptics: true, sound: true }
  return cachedPrefs
}

export function saveFeedbackPrefs(next) {
  cachedPrefs = {
    haptics: Boolean(next.haptics),
    sound: Boolean(next.sound),
  }
  try {
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(cachedPrefs))
  } catch {
    // Ignore storage errors.
  }
  return cachedPrefs
}

function playClickSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!audioCtx) audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    const now = audioCtx.currentTime
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(880, now)
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.016)
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(now)
    osc.stop(now + 0.02)
  } catch {
    // Ignore audio context errors.
  }
}

let lastTapAt = 0

export function triggerTapFeedback() {
  const now = Date.now()
  if (now - lastTapAt < 65) return
  lastTapAt = now

  const prefs = loadFeedbackPrefs()
  if (prefs.haptics) {
    try {
      if (typeof window !== 'undefined' && typeof window.AndroidBridge?.vibrate === 'function') {
        window.AndroidBridge.vibrate(25)
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(25)
      }
    } catch {
      // Ignore vibration errors.
    }
  }
  if (prefs.sound) {
    playClickSound()
  }
}
