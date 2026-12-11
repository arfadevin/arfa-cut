import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Mdi } from './Mdi'
import { Sheet } from './Sheet'

/**
 * App-styled list picker. Replaces the native <select> so the browser's
 * default dropdown never shows up. Options open in a bottom sheet, the same
 * way project long-press options do.
 */
export function AppSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select',
  title,
  className = '',
  buttonClassName = '',
  disabled = false,
}) {
  const [open, setOpen] = useState(false)
  const current = options.find((option) => String(option.value) === String(value))

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`flex w-full items-center gap-2 rounded-xl border border-white/10 bg-[#1E0B36] px-3 text-left text-white outline-none transition-colors hover:border-[#FACC15]/40 disabled:opacity-50 ${
          buttonClassName || 'h-11 text-[13px]'
        } ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${current ? 'font-semibold text-white' : 'text-white/35'}`}>
          {current?.label || placeholder}
        </span>
        <Mdi name="chevron-down" size={19} className="shrink-0 text-[#FACC15]" />
      </button>

      {open &&
        createPortal(
          <Sheet open title={title || placeholder} onClose={() => setOpen(false)}>
        <div role="listbox" className="flex flex-col gap-1">
          {options.length === 0 && (
            <div className="px-3 py-4 text-center text-[12px] text-white/40">No options</div>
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
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${
                  selected
                    ? 'bg-[#FACC15] text-[#1E0B36]'
                    : 'text-white/85 hover:bg-[#35185E]'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{option.label}</span>
                  {option.hint && (
                    <span
                      className={`mt-0.5 block truncate text-[11.5px] ${
                        selected ? 'text-[#1E0B36]/60' : 'text-white/40'
                      }`}
                    >
                      {option.hint}
                    </span>
                  )}
                </span>
                {selected && <Mdi name="check" size={18} className="shrink-0" />}
              </button>
            )
          })}
        </div>
          </Sheet>,
          document.body,
        )}
    </>
  )
}
