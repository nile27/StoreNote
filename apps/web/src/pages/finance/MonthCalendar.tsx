import { Link } from 'react-router'
import type { FinanceMonth, MonthDay } from '@gagenote/shared'

const HEADS = ['월', '화', '수', '목', '금', '토', '일', '주 합계']
const num = (n: number) => n.toLocaleString('en-US')
const DAY_MS = 24 * 60 * 60 * 1000
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10)

interface MonthCalendarProps {
  storeId: string
  data: FinanceMonth
  today: string
}

// FIN-01 달력. 칸의 금액·주 합계는 서버 값 그대로 표시
export function MonthCalendar({ storeId, data, today }: MonthCalendarProps) {
  const byDate = new Map<string, MonthDay>(data.days.map((d) => [d.date, d]))
  const monthKey = data.month

  return (
    <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1fr)] gap-2">
      {HEADS.map((h) => (
        <span key={h} className="pb-1 text-center text-caption text-ink-tertiary">
          {h}
        </span>
      ))}
      {data.weeks.flatMap((week) => {
        // 그 주 월요일부터 7칸 (그 달 밖은 회색 빈 칸)
        const from = Date.parse(`${week.from}T00:00:00Z`)
        const monday = from - ((new Date(from).getUTCDay() + 6) % 7) * DAY_MS
        const cells = Array.from({ length: 7 }, (_, i) => {
          const iso = toIso(monday + i * DAY_MS)
          if (!iso.startsWith(monthKey)) {
            return <div key={iso} className="min-h-[92px] rounded-button bg-surface-subtle" />
          }
          const day = byDate.get(iso)
          return (
            <Link
              key={iso}
              to={`/stores/${storeId}/finance/${iso}`}
              className={`flex min-h-[92px] flex-col gap-0.5 rounded-button border bg-surface p-2 ${iso === today ? 'border-2 border-primary' : 'border-line'}`}
            >
              <span className="text-caption text-ink-tertiary">{Number(iso.slice(8))}</span>
              {day && (
                <>
                  <span className={`text-body font-bold ${day.net < 0 ? 'text-danger-strong' : 'text-ink'}`}>{num(day.net)}</span>
                  <span className="text-[11px] text-ink-tertiary">{`매출 ${num(day.salesTotal)}`}</span>
                  <span className="text-[11px] text-ink-tertiary">{`지출 ${num(day.expenseTotal)}`}</span>
                </>
              )}
            </Link>
          )
        })
        return [
          ...cells,
          <div key={`week-${week.index}`} className="flex min-h-[92px] flex-col justify-center gap-1 rounded-button bg-primary-soft p-2">
            <span className="text-caption text-ink-tertiary">{`${week.index}주차`}</span>
            {week.hasData ? (
              <span className={`text-body font-bold ${week.net < 0 ? 'text-danger-strong' : 'text-primary'}`}>{num(week.net)}</span>
            ) : (
              <span className="text-body text-ink-muted">—</span>
            )}
          </div>,
        ]
      })}
    </div>
  )
}
