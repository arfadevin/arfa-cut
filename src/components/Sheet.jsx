import { Mdi } from './Mdi'

export function Sheet({ open, title, onClose, position = 'bottom', children }) {
  if (!open) return null
  const isTop = position === 'top'
  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${isTop ? 'justify-start' : 'justify-end'}`}>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="fade-in absolute inset-0 cursor-default bg-[#1E0B36]/75"
      />
      <div
        className={`${
          isTop
            ? 'sheet-down rounded-b-3xl border-b pb-6 pt-5'
            : 'sheet-up rounded-t-3xl border-t pb-8 pt-3'
        } relative mx-auto w-full max-w-[720px] border-[#FACC15]/30 bg-[#2A124C] px-6`}
      >
        {!isTop && <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />}
        <div className="flex items-center">
          <h2 className="text-[19px] font-extrabold text-white">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="ml-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#35185E] text-white/70 hover:bg-[#35185E]"
          >
            <Mdi name="close" size={18} />
          </button>
        </div>
        <div className="no-scrollbar mt-4 max-h-[65vh] overflow-y-auto">{children}</div>
        {isTop && <div className="mx-auto mt-4 h-1 w-10 rounded-full bg-white/20" />}
      </div>
    </div>
  )
}

export function SheetRow({ icon, title, subtitle, onClick, trailing }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-[#35185E]"
    >
      {icon && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#35185E] text-white/70">
          <Mdi name={icon} size={18} />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold text-white">{title}</span>
        {subtitle && <span className="block text-[12.5px] text-white/40">{subtitle}</span>}
      </span>
      {trailing ?? <Mdi name="chevron-right" size={18} className="ml-auto text-white/30" />}
    </button>
  )
}
