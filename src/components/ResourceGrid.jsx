import { motion } from 'framer-motion'
import { BookOpen, PlaySquare, RotateCcw } from 'lucide-react'
import { RESOURCE_TILES } from '../data/mockData'

const ICON_MAP = {
  play: PlaySquare,
  book: BookOpen,
  version: RotateCcw,
}

export function ResourceGrid({ onOpenModal }) {
  return (
    <section aria-label="Resources" className="grid grid-cols-3 gap-2 sm:gap-2.5">
      {RESOURCE_TILES.map((item, idx) => {
        const Icon = ICON_MAP[item.icon] || PlaySquare
        return (
          <div
            key={item.id}
            style={{ animationDelay: `${0.24 + idx * 0.04}s` }}
            className="animate-fade-up flex flex-col items-center"
          >
            <motion.button
              type="button"
              aria-label={item.label}
              whileHover={{ backgroundColor: '#22222c', borderColor: 'rgba(255, 255, 255, 0.18)', y: -1 }}
              whileTap={{ scale: 0.97, opacity: 0.85 }}
              onClick={() => onOpenModal(item)}
              className="flex h-[104px] w-full cursor-pointer items-center justify-center rounded-[16px] border border-white/10 bg-[#22133D] transition-colors"
            >
              <Icon className="h-[30px] w-[30px] text-white/[0.68]" strokeWidth={1.75} />
            </motion.button>
            <span className="mt-1 text-center text-[13.5px] leading-[1.2] font-semibold text-white/[0.68]">
              {item.label}
            </span>
          </div>
        )
      })}
    </section>
  )
}
