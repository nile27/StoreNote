import { useState } from 'react'
import { useParams } from 'react-router'
import type { StaffItem } from '@gagenote/shared'
import { useStaff } from '../../hooks/useStaff'
import { ShiftScheduleCard } from './ShiftScheduleCard'
import { StaffFormModal } from './StaffFormModal'

// SCH-02 정시 스케줄표. 이 작업에서는 "직원별 주간 근무 · 시급" 카드의 직원 목록만 (인원 표·주급은 3-3)
export function WeeklySchedulePage() {
  const { storeId = '' } = useParams()
  const { data: staff = [] } = useStaff(storeId)
  // 추가는 'new', 수정은 직원
  const [editing, setEditing] = useState<StaffItem | 'new' | null>(null)

  return (
    <div className="flex flex-col gap-6">
    <ShiftScheduleCard storeId={storeId} staff={staff} />
      <section className="rounded-card border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-body font-bold text-ink">직원별 주간 근무 · 시급</h2>
          <button type="button" className="text-body font-bold text-primary" onClick={() => setEditing('new')}>
            직원 추가
          </button>
        </div>
        <ul>
          {staff.map((s) => (
            <li key={s.id} className="flex items-center justify-between border-t border-line py-3">
              <div className="flex items-center gap-4">
                <span className="font-bold text-ink">{s.name}</span>
                <span className="text-caption text-ink-tertiary">시급 {s.hourlyWage.toLocaleString('ko-KR')}원</span>
              </div>
              <button type="button" className="text-body font-bold text-primary" onClick={() => setEditing(s)}>
                수정
              </button>
            </li>
          ))}
        </ul>
        {editing && (
          <StaffFormModal
            storeId={storeId}
            staff={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
          />
        )}
      </section>
    </div>
  )
}
