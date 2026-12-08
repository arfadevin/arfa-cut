import { motion } from 'framer-motion'
import { ChevronRight, CreditCard, History } from 'lucide-react'
import { SECONDARY_LINKS } from '../data/mockData'

const ICON_MAP = {
  membership: CreditCard,
  history: History,
}

export function SecondaryLinks({ onOpenModal }) {
  return (
    <section aria-label="Account and workspace links" className="flex flex-col gap-4">
      {SECONDARY_LINKS.map((item, idx) => {
        const Icon = ICON_MAP[item.icon] || CreditCard
        return (
          <motion.button
            key={item.id}
            type="button"
            style={{ animationDelay: `${0.16 + idx * 0.04}s` }}
            whileHover={{ backgroundColor: '#16161c', borderColor: 'rgba(255, 255, 255, 0.18)' }}
            whileTap={{ scale: 0.99, opacity: 0.85 }}
            onClick={() => onOpenModal(item)}
            className="animate-fade-up flex min-h-[52px] w-full cursor-pointer items-center gap-2 rounded-[12px] border border-white/10 bg-[#180D2B] px-4 py-2 text-left transition-colors"
          >
            <Icon className="h-[20px] w-[20px] shrink-0 text-white/[0.68]" strokeWidth={1.8} />

            <div className="min-w-0 flex-1">
              <div className="text-[15px] leading-[1.2] font-semibold text-white">
                {item.title}
              </div>
              {item.subtitle && (
                <div className="mt-[2px] text-[12px] leading-[1.25] font-normal text-white/[0.42]">
                  {item.subtitle}
                </div>
              )}
            </div>

            <ChevronRight className="h-[18px] w-[18px] shrink-0 text-white/[0.42]" strokeWidth={2} />
          </motion.button>
        )
      })}
    </section>
  )
}
