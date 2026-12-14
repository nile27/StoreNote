import { useState } from 'react'
import { useParams } from 'react-router'
import type { WorkChangeItem } from '@gagenote/shared'
import { useWeeklySummary } from '../../hooks/useShifts'
import { useStaff } from '../../hooks/useStaff'
import { useWorkChanges } from '../../hooks/useWorkChanges'
import { formatMonthDay, seoulToday } from '../../lib/date'
import { formatHours, formatSignedHours, formatSignedWon } from './format'
import { WorkChangeFormModal } from './WorkChangeFormModal'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'

// 배지·시간 색: 결근 빨강, 시간 감소 노랑, 시간 추가 파랑
function kindOf(item: WorkChangeItem): { label: string; badge: string; text: string } {
  if (item.isAbsence) return { label: '결근', badge: 'bg-danger-soft text-danger-strong', text: 'text-danger-strong' }
  if (item.minutesDelta < 0) return { label: '시간 감소', badge: 'bg-warning-soft text-warning-ink', text: 'text-warning-ink' }
  return { label: '시간 추가', badge: 'bg-primary-soft text-primary', text: 'text-primary' }
}

// SCH-04 특이사항. 이번 달 추가·변경 근무 기록. 시간·금액은 서버 값만 표시
export function WorkChangesPage() {
  const { storeId = '' } = useParams()
  const month = seoulToday().slice(0, 7)
  const query = useWorkChanges(storeId, month)
  const staffQuery = useStaff(storeId)
  const summaryQuery = useWeeklySummary(storeId)
  // 추가는 'new', 수정은 기록
  const [editing, setEditing] = useState<WorkChangeItem | 'new' | null>(null)
  const items = query.data
  const staff = staffQuery.data
  const summary = summaryQuery.data

  if (query.isError && !items) return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  if (!items || !staff || !summary) return null

  return (
    <>
      <section className="rounded-card border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-body font-bold text-ink">{`${Number(month.slice(5))}월 추가 및 변경 근무 기록`}</h2>
          <button type="button" className="text-body font-bold text-primary" onClick={() => setEditing('new')}>
            기록 추가
          </button>
        </div>
        {items.length === 0 ? (
          <p className="py-8 text-center text-body text-ink-tertiary">이번 달 기록이 없어요.</p>
        ) : (
          <ul>
            {items.map((item) => {
              const kind = kindOf(item)
              return (
                <li key={item.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <span className="w-28 text-body text-ink-secondary">{formatMonthDay(item.workDate)}</span>
                  <span className="text-body font-bold text-ink">{item.staffName}</span>
                  <span className={`rounded-button px-2 py-1 text-caption font-bold ${kind.badge}`}>{kind.label}</span>
                  <span className={`text-body font-bold ${kind.text}`}>{formatSignedHours(item.minutes)}</span>
                  {item.memo && <span className="text-body text-ink-tertiary">{`· ${item.memo}`}</span>}
                  <span className="text-caption text-ink-muted">{`(주 ${formatHours(item.staffWeeklyMinutes)} 근무)`}</span>
                  <span className="ml-auto text-body font-bold text-ink">{formatSignedWon(item.amount)}</span>
                  <button type="button" className="text-body font-bold text-primary" onClick={() => setEditing(item)}>
                    수정
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {editing && (
        <WorkChangeFormModal
          storeId={storeId}
          staff={staff}
          summary={summary}
          item={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
