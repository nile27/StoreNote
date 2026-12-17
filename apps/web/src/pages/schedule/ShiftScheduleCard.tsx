import { Fragment, useState } from 'react'
import type { ShiftItem, StaffItem, WeeklySummary } from '@gagenote/shared'
import { useShifts } from '../../hooks/useShifts'
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../../lib/date'
import { formatHours } from './format'
import { ShiftFormModal } from './ShiftFormModal'

// 분 → "10:30" 또는 "17" (정각이면 시만)
const clock = (minute: number) => {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  return m === 0 ? String(h) : `${h}:${String(m).padStart(2, '0')}`
}
const range = (s: ShiftItem) => `${clock(s.startMinute)}~${clock(s.endMinute)}시`

const HOURS = Array.from({ length: 12 }, (_, i) => i + 10)
// 인원 단계 색: 0명 흰색, 1명 옅은 파랑, 2명 중간, 3명 이상 진한 파랑
const countClass = (n: number) =>
  n === 0 ? 'bg-surface' : n === 1 ? 'bg-primary-soft' : n === 2 ? 'bg-[#bcd7fb]' : 'bg-[#6aa5f5]'

interface ShiftScheduleCardProps {
  storeId: string
  staff: StaffItem[]
  summary: WeeklySummary
}

// SCH-02·03 정시 스케줄표 · 매주 반복 카드. 왼쪽 시간대 인원 표, 오른쪽 직원 목록
export function ShiftScheduleCard({
  storeId,
  staff,
  summary,
}: ShiftScheduleCardProps) {
  const { data: shifts = [] } = useShifts(storeId)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 추가는 shift 없음, 수정은 shift
  const [modal, setModal] = useState<{ shift?: ShiftItem; staffId?: string } | null>(null)
  const selected = staff.find((s) => s.id === selectedId)
  const selectedCells = summary.staff.find((x) => x.staffId === selectedId)?.cells

  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-body font-bold text-ink">정시 스케줄표 · 매주 반복</h2>
        <button type="button" className="text-body font-bold text-primary" onClick={() => setModal({})}>
          근무 추가
        </button>
      </div>
      <div className="flex gap-6">
        <div className="flex-1">
          <div className="grid grid-cols-[48px_repeat(7,1fr)] gap-1">
            <span />
            {WEEKDAY_ORDER.map((w) => (
              <span key={w} className="text-center text-caption text-ink-tertiary">
                {WEEKDAY_LABELS[w]}
              </span>
            ))}
            {HOURS.map((h) => (
              <Fragment key={h}>
                <span className="self-center text-caption text-ink-tertiary">{`${h}시`}</span>
                {WEEKDAY_ORDER.map((w, row) => {
                  const count = summary.cells[row][h - 10]
                  const on = selectedCells?.[row][h - 10] === true
                  const tone = !selectedCells ? countClass(count) : on ? 'bg-primary text-surface' : `${countClass(count)} opacity-40`
                  return (
                    <div
                      key={w}
                      data-weekday={w}
                      data-hour={h}
                      data-count={count}
                      data-highlight={on ? 'true' : undefined}
                      className={`flex h-8 items-center justify-center rounded-md border border-line text-caption ${
                        on ? '' : 'text-ink-muted'
                      } ${tone}`}
                    >
                      {`${count}명`}
                    </div>
                  )
                })}
              </Fragment>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-4 text-caption text-ink-tertiary">
            <span>시간대별 인원</span>
            {[
              ['0명', 'bg-surface'],
              ['1명', 'bg-primary-soft'],
              ['2명', 'bg-[#bcd7fb]'],
              ['3명 이상', 'bg-[#6aa5f5]'],
            ].map(([label, color]) => (
              <span key={label} className="flex items-center gap-1">
                <i className={`inline-block size-3 rounded-full border border-line ${color}`} />
                {label}
              </span>
            ))}
            {selected && (
              <span className="flex items-center gap-1">
                <i className="inline-block size-3 rounded-full bg-primary" />
                선택한 직원 근무
              </span>
            )}
          </div>
        </div>
        <div className="w-[320px]">
          <p className="mb-2 text-caption text-ink-tertiary">직원</p>
          <div className="flex flex-col gap-2">
            {staff.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === selectedId}
                className={`flex h-[52px] items-center justify-between rounded-button border px-4 text-body font-bold text-ink ${
                  s.id === selectedId ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
                }`}
                onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
              >
                <span>{s.name}</span>
                <span className="text-caption font-normal text-ink-tertiary">
                  {`주 ${formatHours(summary.staff.find((x) => x.staffId === s.id)?.weeklyMinutes ?? 0)}`}
                </span>
              </button>
            ))}
          </div>
          {selected && (
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-body font-bold text-ink">{`${selected.name} 근무`}</h3>
                <button
                  type="button"
                  className="text-body font-bold text-primary"
                  onClick={() => setModal({ staffId: selected.id })}
                >
                  + 근무 추가
                </button>
              </div>
              <ul>
                {WEEKDAY_ORDER.map((w) => {
                  const day = shifts.filter((s) => s.staffId === selected.id && s.weekday === w)
                  return (
                    <li key={w} className="flex items-center gap-4 border-t border-line py-2">
                      <span className="w-6 text-body text-ink-tertiary">{WEEKDAY_LABELS[w]}</span>
                      <div className="flex flex-wrap gap-2">
                        {day.length === 0 ? (
                          <span className="text-body text-ink-muted">-</span>
                        ) : (
                          day.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className="text-body font-bold text-ink"
                              onClick={() => setModal({ shift: s })}
                            >
                              {range(s)}
                            </button>
                          ))
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
      {modal && (
        <ShiftFormModal
          storeId={storeId}
          staff={staff}
          shift={modal.shift}
          defaultStaffId={modal.staffId}
          onClose={() => setModal(null)}
        />
      )}
    </section>
  )
}
