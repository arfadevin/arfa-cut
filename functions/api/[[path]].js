const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type,authorization',
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } })

const fail = (status, message) => json({ error: message }, status)

const tokenValue = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return `ARFA-${Array.from(bytes, (b) => chars[b % chars.length]).join('')}`
}

async function sha256(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function getSettings(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'product'").first()
  const saved = row?.value ? JSON.parse(row.value) : {}
  return {
    productName: 'Arfa Cut Digital Product',
    price: Number(env.PRODUCT_PRICE || 199),
    tokenValidityDays: Number(env.TOKEN_VALIDITY_DAYS || 365),
    apkUrl: '', guideUrl: '', setupVideoUrl: '', referenceVideoUrl: '',
    supportText: 'Payment ke baad token automatically milega.',
    ...saved,
  }
}

async function getZapKey(env) {
  if (env.ZAPUPI_KEY) return env.ZAPUPI_KEY
  const settings = await getSettings(env)
  return settings.zapupiKey || ''
}

async function zapRequest(env, endpoint, body, keyOverride) {
  const zapKey = keyOverride || await getZapKey(env)
  if (!zapKey) throw new Error('ZapUPI key missing')
  const response = await fetch(`https://pay.zapupi.com/api/${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, zap_key: zapKey }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.status !== 'success') throw new Error(data.message || 'ZapUPI request failed')
  return data
}

const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
let certCache = { at: 0, certs: {} }

async function getCerts() {
  if (Date.now() - certCache.at < 3600 * 1000 && Object.keys(certCache.certs).length) return certCache.certs
  const res = await fetch(CERT_URL)
  const certs = await res.json()
  certCache = { at: Date.now(), certs }
  return certs
}

function pemToDer(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const bin = atob(body)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function b64urlBytes(value) {
  const normal = String(value).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(normal + '='.repeat((4 - (normal.length % 4)) % 4))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  return bytes
}

async function verifyFirebaseIdToken(token, env) {
  const parts = String(token).split('.')
  if (parts.length !== 3) throw new Error('Bad token format')
  const header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0])))
  const payload = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1])))
  const signature = b64urlBytes(parts[2])
  const projectId = env.FIREBASE_PROJECT_ID || 'arfacutedit'
  const now = Math.floor(Date.now() / 1000)
  if (!payload.sub) throw new Error('Missing subject')
  if (Number(payload.exp || 0) <= now) throw new Error('Token expired')
  if (Number(payload.iat || 0) > now + 300) throw new Error('Token from the future')
  if (payload.aud !== projectId) throw new Error('Wrong audience')
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Wrong issuer')
  const certs = await getCerts()
  const cert = certs[header.kid]
  if (!cert) throw new Error('Unknown signing key')
  const key = await crypto.subtle.importKey(
    'spki',
    pemToDer(cert),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    signature,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  )
  if (!valid) throw new Error('Bad signature')
  return payload
}

function adminEmails(env) {
  const list = String(env.ADMIN_EMAILS || 'arfadevowner@gmail.com')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
  return list
}

async function adminIdentity(request, env) {
  const header = request.headers.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null

  if (env.ADMIN_SECRET && token === env.ADMIN_SECRET) return { email: 'master-secret', via: 'secret' }

  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'adminPassword'").first()
    if (row?.value) {
      const [salt, hash] = String(row.value).split(':')
      if (salt && hash && (await sha256(`${salt}:${token}`)) === hash) return { email: 'admin-password', via: 'password' }
    }
  } catch {
    // DB may not be ready; fall through to Firebase check.
  }

  try {
    const payload = await verifyFirebaseIdToken(token, env)
    if (!payload.email || !payload.email_verified) return null
    if (!adminEmails(env).includes(String(payload.email).toLowerCase())) return null
    return { email: payload.email, via: 'firebase' }
  } catch {
    return null
  }
}

async function adminOk(request, env) {
  return Boolean(await adminIdentity(request, env))
}

async function saveAdminPassword(request, env) {
  const body = await request.json().catch(() => ({}))
  const password = String(body.password || '').trim()
  if (password.length < 6) return fail(400, 'Password must be at least 6 characters')
  const salt = crypto.randomUUID()
  const hash = await sha256(`${salt}:${password}`)
  await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('adminPassword', ?)").bind(`${salt}:${hash}`).run()
  return json({ ok: true })
}

async function clearAdminPassword(env) {
  await env.DB.prepare("DELETE FROM settings WHERE key = 'adminPassword'").run()
  return json({ ok: true })
}

async function createOrder(request, env) {
  const body = await request.json().catch(() => ({}))
  const settings = await getSettings(env)
  const amount = Number(settings.price || 199)
  const orderId = `ARFA-${crypto.randomUUID()}`
  const claim = crypto.randomUUID()
  const email = String(body.email || '').slice(0, 160)
  const remark = `ArfaCut digital product | ${orderId}`
  const payment = await zapRequest(env, 'create-order', {
    order_id: orderId,
    amount: amount.toFixed(2),
    customer_mobile: String(body.mobile || '').slice(0, 20),
    remark,
  })
  await env.DB.prepare(
    'INSERT INTO orders (id, amount, email, claim_hash, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(orderId, amount, email, await sha256(claim), 'pending', Date.now()).run()
  return json({ orderId, claim, paymentUrl: payment.payment_url })
}

async function fulfill(orderId, payload, env) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first()
  if (!order || order.status === 'paid') return
  const verified = await zapRequest(env, 'order-status', { order_id: orderId })
  const status = verified.data?.status || verified.status
  const paidAmount = Number(verified.data?.pay_amount || verified.data?.amount || payload.pay_amount || payload.amount || 0)
  if (status !== 'Success' || paidAmount < Number(order.amount) || payload.environment === 'test') return
  const rawToken = tokenValue()
  const hash = await sha256(rawToken)
  const days = Number((await getSettings(env)).tokenValidityDays || 365)
  await env.DB.batch([
    env.DB.prepare('UPDATE orders SET status = ?, txn_id = ?, utr = ?, paid_at = ? WHERE id = ?').bind('paid', payload.txn_id || '', payload.utr || '', Date.now(), orderId),
    env.DB.prepare('INSERT INTO tokens (hash, order_id, token_hint, expires_at, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(hash, orderId, rawToken.slice(-4), Date.now() + days * 86400000, 'unused', Date.now()),
    env.DB.prepare('UPDATE orders SET token_plain = ? WHERE id = ?').bind(rawToken, orderId),
  ])
}

async function webhook(request, env) {
  const payload = await request.json().catch(() => ({}))
  if (payload.order_id && payload.status === 'Success') await fulfill(payload.order_id, payload, env)
  return json({ status: 'ok' })
}

async function redeem(request, env) {
  const body = await request.json().catch(() => ({}))
  const raw = String(body.token || '').trim()
  if (!raw) return fail(400, 'Token required')
  const hash = await sha256(raw)
  const row = await env.DB.prepare('SELECT * FROM tokens WHERE hash = ?').bind(hash).first()
  if (!row) return fail(404, 'Invalid token')
  if (row.status === 'revoked') return fail(403, 'Token revoked')
  if (row.status === 'used') return fail(409, 'Token already used')
  if (Number(row.expires_at) <= Date.now()) return fail(403, 'Token expired')
  if (row.status === 'unused') {
    await env.DB.prepare('UPDATE tokens SET status = ?, redeemed_at = ? WHERE hash = ? AND status = ?')
      .bind('used', Date.now(), hash, 'unused').run()
  }
  const session = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO sessions (id, token_hash, expires_at) VALUES (?, ?, ?)')
    .bind(session, hash, Number(row.expires_at)).run()
  return json({ session, expiresAt: Number(row.expires_at) })
}

async function paymentStatus(request, env) {
  const body = await request.json().catch(() => ({}))
  const orderId = String(body.orderId || '')
  const claimHash = await sha256(String(body.claim || ''))
  const order = await env.DB.prepare('SELECT id, status, token_plain, paid_at FROM orders WHERE id = ? AND claim_hash = ?')
    .bind(orderId, claimHash).first()
  if (!order) return fail(404, 'Order not found')
  return json({ status: order.status, token: order.status === 'paid' ? order.token_plain : null, paidAt: order.paid_at || null })
}

export async function onRequest(context) {
  const { request, env } = context
  const path = new URL(request.url).pathname
  try {
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (path === '/api/product' && request.method === 'GET') { const s = await getSettings(env); delete s.zapupiKey; return json(s) }
    if (path === '/api/payment/create-order' && request.method === 'POST') return createOrder(request, env)
    if (path === '/api/payment/webhook' && request.method === 'POST') return webhook(request, env)
    if (path === '/api/token/redeem' && request.method === 'POST') return redeem(request, env)
    if (path === '/api/payment/status' && request.method === 'POST') return paymentStatus(request, env)
    if (path === '/api/admin/me' && request.method === 'GET') {
      const who = await adminIdentity(request, env)
      if (!who) return fail(401, 'Unauthorized')
      return json({ email: who.email, via: who.via })
    }
    if (path === '/api/admin/password' && request.method === 'GET') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'adminPassword'").first()
      return json({ configured: Boolean(row?.value) })
    }
    if (path === '/api/admin/password' && request.method === 'POST') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      return saveAdminPassword(request, env)
    }
    if (path === '/api/admin/password' && request.method === 'DELETE') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      return clearAdminPassword(env)
    }
    if (path === '/api/admin/settings' && request.method === 'GET') { if (!(await adminOk(request, env))) return fail(401, 'Unauthorized'); return json(await getSettings(env)) }
    if (path === '/api/admin/settings' && request.method === 'POST') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      const body = await request.json().catch(() => ({}))
      await env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind('product', JSON.stringify(body)).run()
      return json({ ok: true })
    }
    if (path === '/api/admin/orders' && request.method === 'GET') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      const { results } = await env.DB.prepare('SELECT id, amount, email, status, txn_id, utr, created_at, paid_at, token_plain IS NOT NULL AS has_token FROM orders ORDER BY created_at DESC LIMIT 200').all()
      return json({ orders: results })
    }
    if (path === '/api/admin/tokens' && request.method === 'GET') {
      if (!(await adminOk(request, env))) return fail(401, 'Unauthorized')
      const { results } = await env.DB.prepare('SELECT hash, order_id, token_hint, expires_at, status, created_at, redeemed_at FROM tokens ORDER BY created_at DESC LIMIT 200').all()
      return json({ tokens: results })
    }
    return fail(404, 'Not found')
  } catch (error) {
    console.error(error)
    return fail(500, error.message || 'Server error')
  }
}
