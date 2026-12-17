import { useId, useState } from 'react'
import { formatKoreanDate, parseIso, toIso } from '../../lib/date'

const HEADS = ['월', '화', '수', '목', '금', '토', '일']

interface DatePickerProps {
  label?: string
  value: string
  minDate?: string
  today: string
  onChange: (iso: string) => void
  trigger?: { text: string; className: string }
  disabled?: boolean
}

// CMP-02 공통 날짜 고르기. 칸 아래로 펼침, "선택" 으로 확정. minDate 앞 날짜는 비활성
// 날짜 제목 모양(손익 일별 입력): label 없이 trigger 로 버튼 모양·글자를 바꾸고, 달력은 떠서 표시
export function DatePicker({
  label,
  value,
  minDate,
  today,
  onChange,
  trigger,
  disabled,
}: DatePickerProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const [view, setView] = useState(() => {
    const { y, m } = parseIso(value)
    return { y, m }
  })

  const toggle = () => {
    if (!open) {
      const { y, m } = parseIso(value)
      setView({ y, m })
      setDraft(value)
    }
    setOpen(!open)
  }

  const moveMonth = (delta: number) => {
    const d = new Date(Date.UTC(view.y, view.m - 1 + delta, 1))
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 })
  }

  // 월요일 시작 달력. 앞쪽 빈 칸 수 + 일수
  const firstDow = (new Date(Date.UTC(view.y, view.m - 1, 1)).getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(view.y, view.m, 0)).getUTCDate()
  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <div className={trigger ? 'relative' : undefined}>
      {label && (
        <label className="mb-1 block text-caption text-ink-tertiary" htmlFor={id}>
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        disabled={disabled}
        className={
          trigger?.className ??
          'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-left text-body text-ink'
        }
        onClick={toggle}
      >
        {trigger?.text ?? formatKoreanDate(value)}
      </button>
      {open && (
        <div
          className={`rounded-card border border-line bg-surface p-4 ${trigger ? 'absolute left-0 top-full z-20 mt-2 w-[320px] shadow-lg' : 'mt-2'}`}
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="이전 달" className="px-2 text-ink-tertiary" onClick={() => moveMonth(-1)}>
              ‹
            </button>
            <span className="font-bold text-ink">{`${view.y}년 ${view.m}월`}</span>
            <button type="button" aria-label="다음 달" className="px-2 text-ink-tertiary" onClick={() => moveMonth(1)}>
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {HEADS.map((h) => (
              <span key={h} className="text-caption text-ink-muted">
                {h}
              </span>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <span key={`blank-${i}`} />
              const iso = toIso(view.y, view.m, day)
              const disabled = minDate !== undefined && iso < minDate
              const selected = iso === draft
              const cls = selected
                ? 'bg-primary text-surface'
                : iso === today
                  ? 'border border-primary text-ink'
                  : 'text-ink'
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={disabled}
                  className={`h-9 rounded-button text-body disabled:text-ink-muted disabled:opacity-40 ${cls}`}
                  onClick={() => setDraft(iso)}
                >
                  {day}
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              className="h-button rounded-button bg-primary px-5 text-body font-bold text-surface"
              onClick={() => {
                onChange(draft)
                setOpen(false)
              }}
            >
              선택
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
