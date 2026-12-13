import { useState } from 'react'
import type { ShiftItem, StaffItem } from '@gagenote/shared'
import { useShifts } from '../../hooks/useShifts'
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../../lib/date'
import { ShiftFormModal } from './ShiftFormModal'

// 분 → "10:30" 또는 "17" (정각이면 시만)
const clock = (minute: number) => {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  return m === 0 ? String(h) : `${h}:${String(m).padStart(2, '0')}`
}
const range = (s: ShiftItem) => `${clock(s.startMinute)}~${clock(s.endMinute)}시`

// SCH-03 정시 스케줄표 · 매주 반복 카드. 인원 표(왼쪽)는 3-3
export function ShiftScheduleCard({ storeId, staff }: { storeId: string; staff: StaffItem[] }) {
  const { data: shifts = [] } = useShifts(storeId)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 추가는 shift 없음, 수정은 shift
  const [modal, setModal] = useState<{ shift?: ShiftItem; staffId?: string } | null>(null)
  const selected = staff.find((s) => s.id === selectedId)

  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-body font-bold text-ink">정시 스케줄표 · 매주 반복</h2>
        <button type="button" className="text-body font-bold text-primary" onClick={() => setModal({})}>
          근무 추가
        </button>
      </div>
      <div className="flex gap-6">
        <div className="flex-1" />
        <div className="w-[320px]">
          <p className="mb-2 text-caption text-ink-tertiary">직원</p>
          <div className="flex flex-wrap gap-2">
            {staff.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`h-button rounded-button border px-4 text-body font-bold text-ink ${
                  s.id === selectedId ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
                }`}
                onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
              >
                {s.name}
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
