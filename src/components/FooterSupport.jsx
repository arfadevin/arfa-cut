import { motion } from 'framer-motion'
import { Heart } from 'lucide-react'
import { SUPPORT_BANNER } from '../data/mockData'

export function FooterSupport({ onOpenModal }) {
  return (
    <footer
      style={{ animationDelay: '0.34s' }}
      className="animate-fade-up flex min-h-[73px] items-center justify-between gap-2 rounded-[16px] border border-[#A855F7]/[0.42] bg-[#180D2B] p-4"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[20px] bg-[#A855F7]/[0.14]">
          <Heart className="h-[22px] w-[22px] text-[#A855F7]" strokeWidth={2} />
        </div>

        <div className="min-w-0">
          <div className="text-[15px] leading-[1.2] font-bold text-white">
            {SUPPORT_BANNER.title}
          </div>
          <div className="mt-[2px] text-[12.5px] leading-[17px] font-normal text-white/[0.42]">
            {SUPPORT_BANNER.subtitle}
          </div>
        </div>
      </div>

      <motion.button
        type="button"
        whileHover={{ backgroundColor: '#ffb063' }}
        whileTap={{ scale: 0.96, opacity: 0.9 }}
        transition={{ duration: 0.15 }}
        onClick={() => onOpenModal(SUPPORT_BANNER)}
        className="flex h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#A855F7] px-4 text-[14px] font-extrabold text-[#140926] transition-colors"
      >
        {SUPPORT_BANNER.ctaLabel}
      </motion.button>
    </footer>
  )
}
