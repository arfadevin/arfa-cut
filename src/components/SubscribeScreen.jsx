import { Mdi } from './Mdi'

const PLAN_FEATURES = ['Every editing feature', 'Unlimited exports', 'Renew monthly, at no cost']

export function SubscribeScreen({ user, onBack, onOpenSheet, onSignOut }) {
  const userEmail = user?.email || user?.displayName || 'Google Account'
  return (
    <main className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col overflow-y-auto px-6 pb-4 pt-5">
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Back to Home"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
          >
            <Mdi name="arrow-left" size={22} />
          </button>
          <div className="text-[22px] font-extrabold tracking-[-0.5px] text-white">
            Arfa Cut
          </div>
        </header>

        <h1 className="mt-8 text-[26px] font-extrabold tracking-[-0.5px]">Your subscription</h1>
        <p className="mt-1 text-[13.5px] text-white/40">Free while Arfa Cut is in beta.</p>

        <div className="mt-4 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#35185E] text-white/70">
              <Mdi name="account-box-outline" size={22} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[14.5px] font-semibold">{userEmail}</div>
              <div className="text-[12.5px] text-white/40">Renews in 29 days</div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="ml-auto h-9 shrink-0 cursor-pointer rounded-full border border-[#FACC15]/30 bg-[#35185E] px-4 text-[13px] font-semibold text-white hover:bg-[#432075]"
            >
              Sign out
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] p-5">
          <div className="flex items-baseline gap-2">
            <span className="text-[22px] font-extrabold">Free</span>
            <span className="rounded-full bg-[#FACC15]/15 px-3 py-1 text-[12px] font-bold text-[#FACC15]">
              Beta plan
            </span>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            {PLAN_FEATURES.map((feature) => (
              <div key={feature} className="flex items-center gap-2 text-[13.5px] text-white/70">
                <Mdi name="check" size={16} className="text-[#FACC15]" />
                {feature}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpenSheet('renew')}
            className="mt-5 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            <Mdi name="refresh" size={17} />
            Renew for another month
          </button>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#FACC15]/30 bg-[#35185E] text-[14px] font-semibold text-white hover:bg-[#432075]"
        >
          <Mdi name="arrow-left" size={17} />
          Back to Home
        </button>

        <p className="mt-6 text-center text-[12px] leading-[17px] text-white/35">
          There is no payment set up yet, so nothing is charged and no card is asked for. When that
          changes you will be asked before anything is billed, not after.
        </p>
      </main>
  )
}
