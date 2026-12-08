import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

export function ActionModal({ modalData, onClose }) {
  return (
    <AnimatePresence>
      {modalData && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#120822]/75 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[16px] border border-white/10 bg-[#180D2B] p-5 text-white"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[18px] font-bold tracking-[-0.3px] text-white">
                {modalData.modalTitle}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#22133D] text-white/68 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-[13.5px] leading-[19px] text-white/[0.68]">
              {modalData.modalBody}
            </p>

            {modalData.mockItems?.length > 0 && (
              <ul className="mt-4 space-y-2 rounded-[12px] border border-white/10 bg-[#22133D] p-3">
                {modalData.mockItems.map((line) => (
                  <li key={line} className="text-[12.5px] text-white/[0.82]">
                    • {line}
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-5 h-[40px] w-full cursor-pointer rounded-[12px] bg-[#CBCBD2] text-[14px] font-bold text-[#140926] transition-colors hover:bg-white"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
