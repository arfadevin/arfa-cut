import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_PRODUCT_WORKER_URL || '/api'
const INSTAGRAM = 'https://instagram.com/arfadev.in'

function InstagramIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="ig" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FEDA75" />
          <stop offset="25%" stopColor="#FA7E1E" />
          <stop offset="50%" stopColor="#D62976" />
          <stop offset="75%" stopColor="#962FBF" />
          <stop offset="100%" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="#fff" />
    </svg>
  )
}

const faqs = [
  ['Arfa Cut kya hai?', 'Arfa Cut ek mobile-first editing workflow hai jisme prompt, timeline aur export tools milte hain.'],
  ['Ye subscription hai ya one-time?', 'Ye one-time digital product hai. Payment ke baad access token aur product files milte hain.'],
  ['Refund milega?', 'Nahi. Digital product hone ki wajah se payment ke baad refund nahi hai.'],
  ['Token kab milega?', 'ZapUPI payment verify hone ke baad token automatically dashboard me dikhega.'],
  ['Token kitni baar use hoga?', 'Token ek baar redeem hoga. Validity admin se set hoti hai (default 1 saal).'],
  ['Payment kaise hota hai?', 'ZapUPI checkout se secure payment hota hai. Payment webhook + server verify se confirm hota hai.'],
]

export function BuyScreen() {
  const [email, setEmail] = useState('')
  const [order, setOrder] = useState(() => localStorage.getItem('arfa-purchase-order') || '')
  const [claim, setClaim] = useState(() => localStorage.getItem('arfa-purchase-claim') || '')
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [product, setProduct] = useState({ productName: 'Arfa Cut Digital Product', price: 199, apkUrl: '', guideUrl: '', setupVideoUrl: '', referenceVideoUrl: '', supportText: 'Payment ke baad token automatically milega.' })

  useEffect(() => { fetch(`${API}/product`).then((r) => r.json()).then((d) => setProduct((p) => ({ ...p, ...d }))).catch(() => {}) }, [])

  const checkPayment = async () => {
    if (!order || !claim) return
    const response = await fetch(`${API}/payment/status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: order, claim }) })
    const data = await response.json().catch(() => ({}))
    if (data.status === 'paid' && data.token) { setToken(data.token); setMessage('Payment verified. Token ko safe jagah save kar lein.') }
    else if (data.status === 'pending') setMessage('Payment verify ho raha hai. Thodi der me dobara check hoga.')
  }

  useEffect(() => { if (!order || token) return undefined; checkPayment(); const t = setInterval(checkPayment, 5000); return () => clearInterval(t) }, [order, claim, token])

  const buy = async (event) => {
    event.preventDefault(); setLoading(true); setMessage('Order create ho raha hai...')
    try {
      const response = await fetch(`${API}/payment/create-order`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, amount: 199 }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Order create nahi hua')
      localStorage.setItem('arfa-purchase-order', data.orderId); localStorage.setItem('arfa-purchase-claim', data.claim)
      setOrder(data.orderId); setClaim(data.claim); window.location.href = data.paymentUrl
    } catch (error) { setMessage(error.message) } finally { setLoading(false) }
  }

  const files = [['APK', product.apkUrl], ['Guide', product.guideUrl], ['Setup video', product.setupVideoUrl], ['Reference video', product.referenceVideoUrl]].filter(([, u]) => u)

  return (
    <main className="min-h-[100dvh] bg-[#120722] text-white">
      <div className="mx-auto max-w-[480px] px-5 pb-10 pt-5">
        <header className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#1C0D33]/95 px-4 py-3">
          <div>
            <div className="text-[11px] font-extrabold tracking-[3px] text-[#FACC15]">ARFA CUT</div>
            <div className="text-[12px] text-white/50">Digital product</div>
          </div>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" aria-label="Instagram" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 active:scale-95">
            <InstagramIcon />
          </a>
        </header>

        <section className="px-1 pt-8">
          <div className="inline-flex rounded-full border border-[#FACC15]/30 bg-[#FACC15]/10 px-3 py-1 text-[11px] font-bold text-[#FACC15]">ONE-TIME • NO REFUND • INSTANT TOKEN</div>
          <h1 className="mt-5 text-[40px] font-black leading-[0.98] tracking-[-1px]">
            Edit faster.
            <span className="block text-[#FACC15]">Ship cleaner.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-7 text-white/65">
            Arfa Cut ek complete editing starter kit hai — prompt workflow, timeline editing, export tools, guide aur setup resources.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-2.5">
            {[['₹' + product.price, 'One-time'], ['1 Year', 'Validity'], ['Auto', 'Token']].map(([a, b]) => (
              <div key={b} className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-center">
                <div className="text-[18px] font-black text-[#FACC15]">{a}</div>
                <div className="mt-0.5 text-[10px] font-semibold text-white/50">{b}</div>
              </div>
            ))}
          </div>
        </section>

        <section id="buy" className="mt-7 rounded-[28px] border border-[#FACC15]/30 bg-[#1E0B36] p-5 shadow-2xl shadow-black/30">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12px] text-white/45">Digital product</div>
              <div className="mt-1 text-[22px] font-black leading-tight">{product.productName}</div>
            </div>
            <div className="rounded-2xl bg-[#FACC15]/10 px-3 py-2 text-[28px] font-black text-[#FACC15]">₹{product.price}</div>
          </div>
          <div className="mt-5 space-y-3">
            {['ArfaCut APK access', 'Setup guide + setup video', 'Reference video/resources', 'Automatic access token', 'Prompt + editor workflow'].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-[14px] text-white/78">
                <span className="mt-0.5 text-[#FACC15]">✓</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
          <form onSubmit={buy} className="mt-6 space-y-3">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email for order record" className="h-12 w-full rounded-2xl border border-white/10 bg-[#120722] px-4 text-[14px] text-white outline-none placeholder:text-white/30 focus:border-[#FACC15]" />
            <button disabled={loading} className="h-12 w-full rounded-full bg-[#FACC15] text-[15px] font-extrabold text-[#1E0B36] active:scale-[0.99] disabled:opacity-60">
              {loading ? 'Creating order...' : `Buy Now — ₹${product.price}`}
            </button>
          </form>
          <p className="mt-4 text-[11px] leading-5 text-white/42">
            Digital product. {product.supportText} No refund.
          </p>

          {message && <div className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4 text-[13px] leading-5 text-[#FACC15]">{message}</div>}

          {token && (
            <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
              <div className="text-[13px] font-bold text-emerald-300">Access token ready</div>
              <code className="mt-2 block break-all rounded-xl bg-black/20 p-3 text-[12px] text-white">{token}</code>
              <button onClick={() => navigator.clipboard?.writeText(token)} className="mt-3 h-10 w-full rounded-full bg-white text-[13px] font-bold text-[#1E0B36]">Copy token</button>
              {files.length > 0 && (
                <div className="mt-4 grid gap-2">
                  {files.map(([label, url]) => (
                    <a key={label} href={url} className="rounded-xl border border-white/10 bg-black/10 px-3 py-3 text-[13px] font-semibold text-[#FACC15]">{label} — open/download</a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="mt-8">
          <div className="mb-4 px-1 text-[12px] font-bold tracking-[2px] text-[#FACC15]">WHAT YOU GET</div>
          <div className="grid gap-3">
            {[['Prompt to Edit', 'Transcript/prompt se editing workflow start karo.'], ['Timeline Control', 'Cuts, timing aur project flow ko control karo.'], ['Export Ready', 'Final output ke liye practical export workflow.'], ['APK + Guide', 'Setup guide, APK aur reference material.'], ['Auto Token', 'Payment verify hote hi access token generate.'], ['Support', 'Instagram support aur clear setup instructions.']].map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="text-[15px] font-bold">{t}</div>
                <p className="mt-1.5 text-[13px] leading-6 text-white/60">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-[#160A28] p-5">
          <div className="text-[12px] font-bold tracking-[2px] text-[#FACC15]">ABOUT</div>
          <h2 className="mt-3 text-[28px] font-black leading-tight">Built for creators who want speed.</h2>
          <p className="mt-3 text-[14px] leading-7 text-white/65">
            Arfa Cut ka goal simple hai: editing ko confusing banane ke bajaye usable banana. Ye product un creators ke liye hai jo mobile par clean workflow, ready resources aur direct access chahte hain.
          </p>
        </section>

        <section className="mt-4 rounded-3xl border border-white/10 bg-[#160A28] p-5">
          <div className="text-[12px] font-bold tracking-[2px] text-[#FACC15]">HOW IT WORKS</div>
          <div className="mt-4 space-y-4">
            {['Buy product on this page.', 'ZapUPI payment complete karo.', 'Dashboard me token aur files milenge.', 'Token ko safe rakho aur app me redeem karo.'].map((s, i) => (
              <div key={s} className="flex gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FACC15] text-[12px] font-extrabold text-[#1E0B36]">{i + 1}</div>
                <div className="pt-0.5 text-[14px] leading-6 text-white/72">{s}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-4 px-1 text-[12px] font-bold tracking-[2px] text-[#FACC15]">FAQ</div>
          <div className="grid gap-3">
            {faqs.map(([q, a]) => (
              <details key={q} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <summary className="cursor-pointer list-none pr-4 text-[14px] font-bold text-white">{q}</summary>
                <p className="mt-3 text-[13px] leading-6 text-white/62">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5">
          <div className="text-[16px] font-bold">Support</div>
          <p className="mt-2 text-[13px] leading-6 text-white/60">Setup ya product issue ke liye Instagram par DM karo.</p>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-black/10 px-4 py-3 active:scale-[0.99]">
            <InstagramIcon size={28} />
            <div>
              <div className="text-[14px] font-bold text-white">@arfadev.in</div>
              <div className="text-[12px] text-white/45">Instagram par message karo</div>
            </div>
          </a>
          <p className="mt-4 text-[12px] leading-5 text-white/40">Digital one-time product. No refund after payment.</p>
        </section>

        <footer className="mt-8 border-t border-white/10 px-1 pt-5 text-[12px] text-white/38">
          <div className="flex items-center justify-between gap-4">
            <div>© {new Date().getFullYear()} Arfa Cut</div>
            <a href={INSTAGRAM} target="_blank" rel="noreferrer" aria-label="Instagram" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5">
              <InstagramIcon size={20} />
            </a>
          </div>
        </footer>
      </div>
    </main>
  )
}
