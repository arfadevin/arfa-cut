import { useEffect, useRef, useState } from 'react'
import { Mdi } from './Mdi'

/**
 * App-styled list picker. Replaces the native <select> so the browser's
 * default dropdown never shows up.
 */
export function AppSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select',
  className = '',
  buttonClassName = '',
  disabled = false,
  align = 'left',
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const current = options.find((option) => String(option.value) === String(value))

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center gap-2 rounded-xl border border-white/10 bg-[#1E0B36] px-3 text-left text-white outline-none transition-colors hover:border-[#FACC15]/40 disabled:opacity-50 ${
          buttonClassName || 'h-11 text-[13px]'
        }`}
      >
        <span className={`min-w-0 flex-1 truncate ${current ? 'font-semibold text-white' : 'text-white/35'}`}>
          {current?.label || placeholder}
        </span>
        <Mdi
          name={open ? 'chevron-up' : 'chevron-down'}
          size={19}
          className="shrink-0 text-[#FACC15]"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 max-h-72 w-full min-w-[180px] overflow-y-auto rounded-2xl border border-[#FACC15]/30 bg-[#241040] p-1.5 shadow-2xl shadow-black/60 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.length === 0 && (
            <div className="px-3 py-2 text-[12px] text-white/40">No options</div>
          )}
          {options.map((option) => {
            const selected = String(option.value) === String(value)
            return (
              <button
                key={String(option.value)}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange?.(option.value, option)
                  setOpen(false)
                }}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors ${
                  selected
                    ? 'bg-[#FACC15] font-bold text-[#1E0B36]'
                    : 'font-semibold text-white/85 hover:bg-white/10'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span
                    className={`shrink-0 text-[10px] font-medium ${
                      selected ? 'text-[#1E0B36]/60' : 'text-white/35'
                    }`}
                  >
                    {option.hint}
                  </span>
                )}
                {selected && <Mdi name="check" size={16} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
