const API = import.meta.env.VITE_PRODUCT_WORKER_URL || '/api'
const SESSION_KEY = 'arfa-product-session'

export function getProductSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    if (!session?.session || Number(session.expiresAt) <= Date.now()) return null
    return session
  } catch {
    return null
  }
}

export async function redeemProductToken(rawToken) {
  const response = await fetch(`${API}/token/redeem`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: rawToken }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Token activate nahi ho saka.')
  localStorage.setItem(SESSION_KEY, JSON.stringify(data))
  return data
}
