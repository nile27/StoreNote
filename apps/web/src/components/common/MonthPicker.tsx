import { useEffect, useRef, useState } from 'react'

const chevron = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)
// 서버가 받는 연도 범위
const MIN_YEAR = 2000
const MAX_YEAR = 2099
const arrow = 'flex h-9 w-9 items-center justify-center rounded-button border border-line bg-surface text-ink'

interface MonthPickerProps {
  value: string
  onChange: (month: string) => void
  disabled?: boolean
}

// CMP-03 공통 달 고르기. 제목 버튼을 누르면 연도 ‹ › 와 1~12월 칸이 펼쳐지고, 달을 누르면 바뀌고 닫힘
// value·onChange 는 "YYYY-MM". 바깥 클릭·Esc 로 닫힘
export function MonthPicker({
  value,
  onChange,
  disabled,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(Number(value.slice(0, 4)))
  const ref = useRef<HTMLDivElement>(null)
  const selectedYear = Number(value.slice(0, 4))
  const selectedMonth = Number(value.slice(5))

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const toggle = () => {
    if (!open) setYear(selectedYear)
    setOpen(!open)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        className="flex items-center gap-1 rounded-button px-2 text-[18px] font-bold text-ink disabled:opacity-40"
        onClick={toggle}
      >
        {`${selectedYear}년 ${selectedMonth}월`}
        <span className="text-ink-tertiary">{chevron('M4 6l4 4 4-4')}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 w-[340px] rounded-card border border-line bg-surface p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="이전 연도" className={`${arrow} disabled:opacity-40`} disabled={year <= MIN_YEAR} onClick={() => setYear(year - 1)}>
              {chevron('M10 3L5 8l5 5')}
            </button>
            <span className="text-body font-bold text-ink">{`${year}년`}</span>
            <button type="button" aria-label="다음 연도" className={`${arrow} disabled:opacity-40`} disabled={year >= MAX_YEAR} onClick={() => setYear(year + 1)}>
              {chevron('M6 3l5 5-5 5')}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const selected = year === selectedYear && m === selectedMonth
              return (
                <button
                  key={m}
                  type="button"
                  className={`h-12 rounded-button text-body ${selected ? 'bg-primary text-surface' : 'text-ink'}`}
                  onClick={() => {
                    onChange(`${year}-${String(m).padStart(2, '0')}`)
                    setOpen(false)
                  }}
                >
                  {`${m}월`}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
