import { useEffect, useState } from 'react'

const API = import.meta.env.VITE_PRODUCT_WORKER_URL || '/api'
const INSTAGRAM = 'https://instagram.com/arfadev.in'

const faqs = [
  ['Arfa Cut kya hai?', 'Arfa Cut ek mobile-first editing workflow hai jisme prompt, timeline aur export tools ek jagah milte hain.'],
  ['Ye subscription hai ya one-time?', 'Ye one-time digital product hai. ₹199 me access token + product files milti hain.'],
  ['Refund milega?', 'Nahi. Digital product hone ki wajah se payment ke baad refund nahi hai.'],
  ['Token kab milega?', 'ZapUPI payment verify hone ke baad token automatically dashboard me dikhega.'],
  ['Token kitni baar use hoga?', 'Token ek baar redeem hoga. Validity admin se set hoti hai (default 1 saal).'],
  ['Payment kaise hota hai?', 'ZapUPI checkout se secure payment hota hai. Payment status webhook + server verify se confirm hota hai.'],
]

export function BuyScreen() {
  const [email, setEmail] = useState('')
  const [order, setOrder] = useState(() => localStorage.getItem('arfa-purchase-order') || '')
  const [claim, setClaim] = useState(() => localStorage.getItem('arfa-purchase-claim') || '')
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [product, setProduct] = useState({ productName: 'Arfa Cut Digital Product', price: 199, apkUrl: '', guideUrl: '', setupVideoUrl: '', referenceVideoUrl: '', supportText: 'Payment ke baad token automatically milega. No refund.' })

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
    <main className="min-h-[100dvh] bg-[#0D061A] text-white">
      <div className="mx-auto max-w-[980px] px-5 pb-16 pt-6">
        <header className="sticky top-3 z-10 flex items-center justify-between rounded-2xl border border-white/10 bg-[#1A0B30]/90 px-4 py-3 backdrop-blur">
          <div><div className="text-[12px] font-bold tracking-[3px] text-[#FACC15]">ARFA CUT</div><div className="text-sm text-white/55">Digital editing product</div></div>
          <div className="flex gap-2"><a href="/arfacutapp" className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold">Open App</a><a href="#buy" className="rounded-full bg-[#FACC15] px-4 py-2 text-sm font-extrabold text-[#1E0B36]">Buy ₹{product.price}</a></div>
        </header>

        <section className="grid gap-8 py-12 md:grid-cols-[1.2fr_.8fr] md:items-end">
          <div>
            <div className="inline-flex rounded-full border border-[#FACC15]/30 bg-[#FACC15]/10 px-3 py-1 text-xs font-bold text-[#FACC15]">ONE-TIME • NO REFUND • INSTANT TOKEN</div>
            <h1 className="mt-5 text-5xl font-black leading-[0.98] tracking-tight md:text-6xl">Edit faster.<br/><span className="text-[#FACC15]">Ship cleaner.</span></h1>
            <p className="mt-5 max-w-[560px] text-lg text-white/68">Arfa Cut ek complete editing starter kit hai — app access, prompt workflow, timeline editing, export tools, guide aur setup resources ek hi jagah.</p>
            <div className="mt-7 flex flex-wrap gap-3"><a href="#buy" className="rounded-full bg-[#FACC15] px-6 py-3 font-extrabold text-[#1E0B36]">Get Arfa Cut</a><a href={INSTAGRAM} target="_blank" rel="noreferrer" className="rounded-full border border-white/15 px-6 py-3 font-semibold text-white">Instagram @arfadev.in</a></div>
            <div className="mt-8 grid grid-cols-3 gap-3 max-w-[420px]">{[['₹199','One-time'],['1 Year','Token validity'],['Auto','Token delivery']].map(([a,b])=><div key={b} className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="text-xl font-black text-[#FACC15]">{a}</div><div className="text-xs text-white/55">{b}</div></div>)}</div>
          </div>
          <div id="buy" className="rounded-[28px] border border-[#FACC15]/30 bg-[#1E0B36] p-6 shadow-2xl shadow-black/30">
            <div className="flex items-end justify-between"><div><div className="text-sm text-white/55">Digital product</div><div className="text-2xl font-black">{product.productName}</div></div><div className="text-4xl font-black text-[#FACC15]">₹{product.price}</div></div>
            <div className="mt-5 space-y-3 text-sm text-white/78">{['ArfaCut APK access', 'Setup guide + setup video', 'Reference video/resources', 'Automatic access token', 'Prompt + editor workflow'].map((i)=><div key={i} className="flex gap-2"><span className="text-[#FACC15]">✓</span>{i}</div>)}</div>
            <form onSubmit={buy} className="mt-6 space-y-3">
              <input type="email" required value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="Email for order record" className="h-12 w-full rounded-2xl border border-white/10 bg-[#120722] px-4 outline-none focus:border-[#FACC15]" />
              <button disabled={loading} className="h-12 w-full rounded-full bg-[#FACC15] font-extrabold text-[#1E0B36] disabled:opacity-60">{loading ? 'Creating order...' : `Buy Now — ₹${product.price}`}</button>
            </form>
            <p className="mt-4 text-[11px] leading-5 text-white/45">By purchasing you agree this is a digital product. {product.supportText} No refund.</p>
            {message && <div className="mt-4 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-4 text-sm text-[#FACC15]">{message}</div>}
            {token && <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4"><div className="text-sm font-bold text-emerald-300">Access token ready</div><code className="mt-2 block break-all rounded-xl bg-black/20 p-3 text-sm">{token}</code><div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>navigator.clipboard?.writeText(token)} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#1E0B36]">Copy token</button><a href="/arfacutapp" className="rounded-full bg-[#FACC15] px-4 py-2 text-sm font-bold text-[#1E0B36]">Open ArfaCut App</a></div>{files.length>0 && <div className="mt-4 grid gap-2">{files.map(([label,url])=><a key={label} href={url} className="rounded-xl border border-white/10 px-3 py-2 text-sm text-[#FACC15]">{label} — open/download</a>)}</div>}</div>}
          </div>
        </section>

        <section className="py-8"><div className="mb-5 text-sm font-bold tracking-[2px] text-[#FACC15]">WHAT YOU GET</div><div className="grid gap-4 md:grid-cols-3">{[['Prompt to Edit','Transcript/prompt se editing workflow start karo.'],['Timeline Control','Cuts, timing aur project flow ko control karo.'],['Export Ready','Final output ke liye practical export workflow.'],['APK + Guide','Setup guide, APK aur reference material.'],['Auto Token','Payment verify hote hi access token generate.'],['Support','Instagram support aur clear setup instructions.']].map(([t,d])=><div key={t} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5"><div className="text-lg font-bold">{t}</div><p className="mt-2 text-sm leading-6 text-white/60">{d}</p></div>)}</div></section>

        <section className="grid gap-4 py-8 md:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-[#160A28] p-6"><div className="text-sm font-bold tracking-[2px] text-[#FACC15]">ABOUT</div><h2 className="mt-3 text-3xl font-black">Built for creators who want speed.</h2><p className="mt-4 leading-7 text-white/65">Arfa Cut ka goal simple hai: editing ko confusing banane ke bajaye usable banana. Ye product un creators ke liye hai jo mobile par clean workflow, ready resources aur direct access chahte hain.</p></div>
          <div className="rounded-3xl border border-white/10 bg-[#160A28] p-6"><div className="text-sm font-bold tracking-[2px] text-[#FACC15]">HOW IT WORKS</div><div className="mt-4 space-y-4">{['Buy product on this page.','ZapUPI payment complete karo.','Dashboard me token aur files milenge.','Token /arfacutapp me dal kar access unlock karo.'].map((s,i)=><div key={s} className="flex gap-3"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FACC15] font-bold text-[#1E0B36]">{i+1}</div><div className="pt-1 text-sm text-white/72">{s}</div></div>)}</div></div>
        </section>

        <section className="py-8"><div className="mb-5 text-sm font-bold tracking-[2px] text-[#FACC15]">FAQ</div><div className="grid gap-3">{faqs.map(([q,a])=><details key={q} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"><summary className="cursor-pointer list-none font-bold">{q}</summary><p className="mt-3 text-sm leading-6 text-white/62">{a}</p></details>)}</div></section>

        <section className="grid gap-4 py-8 md:grid-cols-3">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6"><div className="font-bold">Support</div><p className="mt-2 text-sm text-white/60">Setup ya product issue ke liye DM karo.</p><a href={INSTAGRAM} target="_blank" rel="noreferrer" className="mt-4 inline-block text-[#FACC15]">instagram.com/arfadev.in</a></div>
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6"><div className="font-bold">Open App</div><p className="mt-2 text-sm text-white/60">Already token hai? Seedha editor kholo.</p><a href="/arfacutapp" className="mt-4 inline-block text-[#FACC15]">arfacut.pages.dev/arfacutapp</a></div>
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6"><div className="font-bold">Policy</div><p className="mt-2 text-sm text-white/60">Digital one-time product. No refund after payment.</p><div className="mt-4 text-[#FACC15]">ZapUPI secure checkout</div></div>
        </section>

        <footer className="border-t border-white/10 pt-6 text-sm text-white/40 flex flex-col gap-2 md:flex-row md:items-center md:justify-between"><div>© {new Date().getFullYear()} Arfa Cut. All rights reserved.</div><div className="flex gap-4"><a href={INSTAGRAM} target="_blank" rel="noreferrer" className="hover:text-white">Instagram</a><a href="#buy" className="hover:text-white">Buy</a><a href="/arfacutapp" className="hover:text-white">App</a></div></footer>
      </div>
    </main>
  )
}
