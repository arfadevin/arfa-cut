import { motion } from 'framer-motion'
import { Clapperboard, TerminalSquare, Waypoints } from 'lucide-react'
import { PRIMARY_ACTIONS } from '../data/mockData'

const ICON_MAP = {
  timeline: Waypoints,
  prompt: TerminalSquare,
  sample: Clapperboard,
}

export function HeroActions({ onNavigate }) {
  return (
    <section aria-label="Primary workspaces" className="flex flex-col gap-4">
      {PRIMARY_ACTIONS.map((item, idx) => {
        const Icon = ICON_MAP[item.icon] || Waypoints
        return (
          <motion.button
            key={item.id}
            type="button"
            style={{ animationDelay: `${0.04 * (idx + 1)}s` }}
            whileHover={{ backgroundColor: '#D6D6DD', y: -1 }}
            whileTap={{ scale: 0.99, opacity: 0.9 }}
            onClick={() => onNavigate(item.route)}
            className="animate-fade-up flex min-h-[84px] w-full cursor-pointer items-center gap-4 rounded-[16px] bg-[#CBCBD2] py-2 pr-4 pl-2 text-left transition-colors"
          >
            <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[12px] bg-white">
              <Icon className="h-[30px] w-[30px] text-[#140926]" strokeWidth={2} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[22px] leading-[1.2] font-extrabold tracking-[-0.4px] text-[#140926]">
                {item.title}
              </div>
              <div className="mt-[2px] text-[13.5px] leading-[18px] font-normal text-[#140926]/[0.62]">
                {item.subtitle}
              </div>
            </div>
          </motion.button>
        )
      })}
    </section>
  )
}
