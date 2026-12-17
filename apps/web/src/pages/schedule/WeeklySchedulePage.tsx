import { useState } from 'react'
import { useParams } from 'react-router'
import type { StaffItem, WeeklySummary } from '@gagenote/shared'
import { useStaff } from '../../hooks/useStaff'
import { useWeeklySummary } from '../../hooks/useShifts'
import { formatHours, formatWon } from './format'
import { ShiftScheduleCard } from './ShiftScheduleCard'
import { StaffFormModal } from './StaffFormModal'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'

interface StaffCardProps {
  staff: StaffItem[]
  summary: WeeklySummary
  onAdd: () => void
  onEdit: (s: StaffItem) => void
}

// SCH-02 정시 스케줄표, SCH-05 빈 상태. 시간·주급·합계는 서버 값만 표시
export function WeeklySchedulePage() {
  const { storeId = '' } = useParams()
  const staffQuery = useStaff(storeId)
  const summaryQuery = useWeeklySummary(storeId)
  // 추가는 'new', 수정은 직원
  const [editing, setEditing] = useState<StaffItem | 'new' | null>(null)
  const staff = staffQuery.data
  const summary = summaryQuery.data

  // 데이터가 없을 때만 오류 표시 (재요청 실패에도 표시 중인 화면 유지)
  if ((staffQuery.isError && !staff) || (summaryQuery.isError && !summary)) {
    return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  }
  // 불러오는 중에는 빈 상태를 보이지 않음
  if (!staff || !summary) return null

  const modal = editing && (
    <StaffFormModal
      storeId={storeId}
      staff={editing === 'new' ? undefined : editing}
      onClose={() => setEditing(null)}
    />
  )

  // 모달은 분기와 무관하게 같은 자리에 둬 직원 추가 직후에도 유지 (닫기 콜백 보존)
  if (staff.length === 0) {
    return (
      <>
        <section className="flex flex-col items-center rounded-card border border-line bg-surface px-6 py-16 text-center">
          <svg aria-hidden="true" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#8b95a1" strokeWidth="1.5">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
          <h2 className="mt-4 text-body font-bold text-ink">등록된 근무표가 없습니다</h2>
          <p className="mt-1 text-caption text-ink-tertiary">먼저 직원과 시급을 추가한 뒤 요일별 근무 시간을 배정하세요.</p>
          <button
            type="button"
            className="mt-6 h-button rounded-button bg-primary px-5 text-body font-bold text-surface"
            onClick={() => setEditing('new')}
          >
            첫 직원 추가하기
          </button>
        </section>
        {modal}
      </>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-6">
        <ShiftScheduleCard storeId={storeId} staff={staff} summary={summary} />
        <StaffCard staff={staff} summary={summary} onAdd={() => setEditing('new')} onEdit={setEditing} />
      </div>
      {modal}
    </>
  )
}

function StaffCard({
  staff,
  summary,
  onAdd,
  onEdit,
}: StaffCardProps) {
  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-body font-bold text-ink">직원별 주간 근무 · 시급</h2>
        <button type="button" className="text-body font-bold text-primary" onClick={onAdd}>
          직원 추가
        </button>
      </div>
      <ul>
        {staff.map((s) => {
          const row = summary.staff.find((x) => x.staffId === s.id)
          return (
            <li key={s.id} className="flex items-center justify-between border-t border-line py-3">
              <div className="flex items-center gap-4">
                <span className="font-bold text-ink">{s.name}</span>
                <span className="text-caption text-ink-tertiary">시급 {formatWon(s.hourlyWage)}</span>
                {row && (
                  <span className="text-caption text-ink-tertiary">
                    {`주 ${formatHours(row.weeklyMinutes)} 근무 · 주급 ${formatWon(row.weeklyPay)}`}
                  </span>
                )}
              </div>
              <button type="button" className="text-body font-bold text-primary" onClick={() => onEdit(s)}>
                수정
              </button>
            </li>
          )
        })}
      </ul>
      <div className="flex items-center justify-between border-t border-line pt-4">
        <span className="font-bold text-ink">주 합계</span>
        <span className="text-body text-ink-tertiary">
          {`${formatHours(summary.totalMinutes)} · 주급 합계 `}
          <b className="font-bold text-ink">{formatWon(summary.totalPay)}</b>
        </span>
      </div>
    </section>
  )
}
