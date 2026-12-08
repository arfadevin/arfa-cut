import { Mdi } from './Mdi'

const BOTTOM_CARDS = [
  { id: 'home', icon: 'home-variant', label: 'Home' },
  { id: 'subscribe', icon: 'crown-outline', label: 'Subscription' },
  { id: 'profile', icon: 'account-circle-outline', label: 'Profile' },
]

export function BottomNav({ current, onNavigate }) {
  return (
    <div className="w-full shrink-0 bg-[#1E0B36]">
      <div className="mx-auto grid max-w-[720px] grid-cols-3 gap-2.5 px-6 pb-5 pt-2">
        {BOTTOM_CARDS.map((card) => {
          const active = current === card.id
          return (
            <button
              key={card.id}
              type="button"
              aria-label={card.label}
              onClick={() => onNavigate(card.id)}
              className={`flex h-[78px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border transition-colors ${
                active
                  ? 'border-[#FACC15] bg-[#FACC15] text-[#1E0B36]'
                  : 'border-[#FACC15]/35 bg-[#2A124C] text-[#FACC15] hover:bg-[#35185E]'
              }`}
            >
              <Mdi name={card.icon} size={24} />
              <span
                className={`text-[12.5px] font-bold ${
                  active ? 'text-[#1E0B36]' : 'text-white'
                }`}
              >
                {card.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
