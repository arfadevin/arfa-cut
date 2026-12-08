import { motion } from 'framer-motion'
import { LogOut, Smartphone } from 'lucide-react'
import { BRAND } from '../data/mockData'

export function Navbar({ onOpenModal }) {
  return (
    <header className="animate-fade-up flex items-center justify-between gap-3">
      {/* Left: Placeholder Brand Mark + Title & Tagline */}
      <div className="flex min-w-0 items-center gap-2">
        <div
          aria-hidden="true"
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px]"
        >
          <svg
            viewBox="0 0 44 44"
            className="h-[44px] w-[44px]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect
              x="2"
              y="2"
              width="40"
              height="40"
              rx="11"
              fill="#121216"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
            <path
              d="M14 14H10.5V30H14"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M30 14H33.5V30H30"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="22"
              y="26.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="14"
              fontWeight="800"
              fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
            >
              {BRAND.mark}
            </text>
          </svg>
        </div>

        <div className="min-w-0">
          <h1 className="truncate text-[26px] leading-[1.15] font-extrabold tracking-[-0.6px] text-white">
            {BRAND.name}
          </h1>
          <p className="mt-[1px] text-[12.5px] leading-[1.2] font-normal tracking-[0.1px] text-white/42">
            {BRAND.tagline}
          </p>
        </div>
      </div>

      {/* Right: Get the app pill + Circular account/exit button */}
      <div className="flex shrink-0 items-center gap-2">
        <motion.button
          type="button"
          whileHover={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}
          whileTap={{ scale: 0.97, opacity: 0.85 }}
          transition={{ duration: 0.15 }}
          onClick={() =>
            onOpenModal({
              modalTitle: 'Get the App (Placeholder)',
              modalBody: 'Download links for desktop and mobile companions are mocked in this frontend clone.',
              mockItems: ['Android APK (Demo)', 'iOS TestFlight (Demo)', 'Web PWA'],
            })
          }
          className="flex h-[33px] cursor-pointer items-center gap-[4px] rounded-[12px] border border-white/10 bg-white/[0.04] px-4 py-2 text-[13px] font-semibold text-white transition-colors"
        >
          <Smartphone className="h-[15px] w-[15px] text-white" strokeWidth={2} />
          <span className="whitespace-nowrap">Get the app</span>
        </motion.button>

        <motion.button
          type="button"
          aria-label="Account session"
          whileHover={{ backgroundColor: '#22222c' }}
          whileTap={{ scale: 0.94, opacity: 0.8 }}
          transition={{ duration: 0.15 }}
          onClick={() =>
            onOpenModal({
              modalTitle: 'Session (Mock)',
              modalBody: 'Signed in with placeholder account creator@example.com.',
              mockItems: ['Status: Active (Demo)', 'Sign out disabled in preview'],
            })
          }
          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#22133D] text-white/[0.68] transition-colors"
        >
          <LogOut className="h-[20px] w-[20px]" strokeWidth={1.8} />
        </motion.button>
      </div>
    </header>
  )
}
