import { useState } from 'react'
import type { WorkChangeItem } from '@gagenote/shared'
import { Modal } from '../../components/common/Modal'
import { useWeeklySummary } from '../../hooks/useShifts'
import { useScheduleDay } from '../../hooks/useSchedule'
import { useStaff } from '../../hooks/useStaff'
import { formatMonthDay } from '../../lib/date'
import { formatSignedHours, formatTimeRanges } from './format'
import { WorkChangeFormModal } from './WorkChangeFormModal'
import { kindOf } from './note-kind'

interface DayScheduleModalProps {
  storeId: string
  date: string
  onClose: () => void
}

// MOD-SCH-08 하루 스케줄. 근무 줄, 결근 취소선, 특이사항 줄. 작성·수정은 MOD-SCH-04·07 을 그 위에 띄움
export function DayScheduleModal({ storeId, date, onClose }: DayScheduleModalProps) {
  const dayQuery = useScheduleDay(storeId, date)
  const staffQuery = useStaff(storeId)
  const summaryQuery = useWeeklySummary(storeId)
  // 작성은 'new', 수정은 기록
  const [editing, setEditing] = useState<WorkChangeItem | 'new' | null>(null)
  const day = dayQuery.data
  const staff = staffQuery.data
  const summary = summaryQuery.data

  return (
    <>
      {/* 위 모달(작성·수정)이 열려 있으면 Esc 가 아래 모달을 닫지 않음 */}
      <Modal title={`${formatMonthDay(date)} 스케줄`} onClose={editing ? () => {} : onClose}>
        {dayQuery.isError && !day && <p className="text-body text-danger-strong">잠시 후 다시 시도해 주세요.</p>}
        {day && (
          <>
            {day.workers.length > 0 && (
              <section>
                <p className="mb-2 text-caption text-ink-tertiary">{`근무 ${day.workers.length}명`}</p>
                <ul>
                  {day.workers.map((w) => {
                    const strike = w.isAbsent ? 'line-through text-ink-muted' : 'text-ink'
                    return (
                      <li key={w.staffId} className="flex items-center justify-between border-b border-line py-3">
                        <span className={`text-body font-bold ${strike}`}>{w.name}</span>
                        <span className={`text-body ${w.isAbsent ? 'line-through text-ink-muted' : 'text-ink-secondary'}`}>
                          {formatTimeRanges(w.shifts)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
            {day.workers.length === 0 && day.notes.length === 0 && (
              <p className="py-6 text-center text-body text-ink-tertiary">이 날은 근무가 없어요.</p>
            )}
            <section className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-caption text-ink-tertiary">{`특이사항 ${day.notes.length}건`}</p>
                <button
                  type="button"
                  className="text-body font-bold text-primary disabled:opacity-50"
                  disabled={!staff || !summary}
                  onClick={() => setEditing('new')}
                >
                  + 특이사항 작성
                </button>
              </div>
              <ul className="flex flex-col gap-2">
                {day.notes.map((n) => {
                  const kind = kindOf(n)
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-button bg-surface-subtle px-3 py-3 text-left"
                        disabled={!staff || !summary}
                        onClick={() => setEditing(n)}
                      >
                        <span className={`rounded-button px-2 py-1 text-caption font-bold ${kind.badge}`}>{kind.label}</span>
                        <span className="text-body text-ink">{n.staffName}</span>
                        {n.memo && <span className="text-caption text-ink-tertiary">{n.memo}</span>}
                        <span className={`ml-auto text-body font-bold ${kind.text}`}>{formatSignedHours(n.minutes)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          </>
        )}
      </Modal>
      {editing && staff && summary && (
        <WorkChangeFormModal
          storeId={storeId}
          staff={staff}
          summary={summary}
          item={editing === 'new' ? undefined : editing}
          initialDate={date}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
