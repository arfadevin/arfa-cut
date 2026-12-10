import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_PRODUCT_WORKER_URL || '/api'

export function BuyScreen() {
  const [email, setEmail] = useState('')
  const [order, setOrder] = useState(() => localStorage.getItem('arfa-purchase-order') || '')
  const [claim, setClaim] = useState(() => localStorage.getItem('arfa-purchase-claim') || '')
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const checkPayment = async () => {
    if (!order || !claim) return
    const response = await fetch(`${API}/payment/status`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId: order, claim }),
    })
    const data = await response.json().catch(() => ({}))
    if (data.status === 'paid' && data.token) {
      setToken(data.token)
      setMessage('Payment verified. Token ko safe jagah save kar lein.')
    } else if (data.status === 'pending') {
      setMessage('Payment verify ho raha hai. Thodi der me dobara check hoga.')
    }
  }

  useEffect(() => {
    if (!order || token) return undefined
    checkPayment()
    const timer = setInterval(checkPayment, 5000)
    return () => clearInterval(timer)
  }, [order, claim, token])

  const buy = async (event) => {
    event.preventDefault()
    setLoading(true); setMessage('Order create ho raha hai...')
    try {
      const response = await fetch(`${API}/payment/create-order`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, amount: 199 }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Order create nahi hua')
      localStorage.setItem('arfa-purchase-order', data.orderId)
      localStorage.setItem('arfa-purchase-claim', data.claim)
      setOrder(data.orderId); setClaim(data.claim)
      window.location.href = data.paymentUrl
    } catch (error) {
      setMessage(error.message)
    } finally { setLoading(false) }
  }

  return (
    <main className="min-h-[100dvh] bg-[#1E0B36] px-6 py-10 text-white">
      <div className="mx-auto max-w-[560px]">
        <div className="text-[13px] font-bold tracking-[3px] text-[#FACC15]">ARFA CUT</div>
        <h1 className="mt-5 text-4xl font-black tracking-tight">Your complete editing starter kit.</h1>
        <p className="mt-4 text-white/65">One-time digital product. APK, guide, setup video, reference video aur Arfa Cut access.</p>
        <div className="mt-8 rounded-3xl border border-[#FACC15]/35 bg-[#2A124C] p-6">
          <div className="flex items-end justify-between"><span className="text-lg font-bold">Arfa Cut Digital Product</span><strong className="text-3xl text-[#FACC15]">₹199</strong></div>
          <div className="mt-5 space-y-3 text-sm text-white/75">{['ArfaCut APK', 'Setup guide and video', 'Reference video', 'One access token', 'Token validity set by admin'].map((item) => <div key={item}>✓ {item}</div>)}</div>
          <form onSubmit={buy} className="mt-6 space-y-3">
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email (for order record)" className="h-12 w-full rounded-2xl bg-[#1E0B36] px-4 text-white outline-none ring-[#FACC15] focus:ring-1" />
            <button disabled={loading} className="h-12 w-full rounded-full bg-[#FACC15] font-extrabold text-[#1E0B36] disabled:opacity-60">{loading ? 'Please wait...' : 'Buy for ₹199'}</button>
          </form>
          <p className="mt-4 text-[11px] text-white/45">Digital product. Payment ke baad refund nahi hoga.</p>
        </div>
        {message && <div className="mt-4 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-4 text-sm text-[#FACC15]">{message}</div>}
        {token && <div className="mt-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4"><div className="text-sm font-bold text-emerald-300">Your access token</div><code className="mt-2 block break-all text-sm text-white">{token}</code><button onClick={() => navigator.clipboard?.writeText(token)} className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#1E0B36]">Copy token</button><a href="/arfacutapp" className="ml-2 inline-block rounded-full bg-[#FACC15] px-4 py-2 text-sm font-bold text-[#1E0B36]">Open app</a></div>}
      </div>
    </main>
  )
}
