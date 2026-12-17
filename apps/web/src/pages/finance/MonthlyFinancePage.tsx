import { Link, useParams, useSearchParams } from 'react-router'
import type { FinanceMonth, MonthExpenses } from '@gagenote/shared'
import { MonthPicker } from '../../components/common/MonthPicker'
import { monthExportUrl } from '../../api/finance-month.api'
import { useFinanceMonth, useFinanceOverview, useMonthExpenses } from '../../hooks/useFinanceMonth'
import { seoulToday } from '../../lib/date'
import { MonthCalendar } from './MonthCalendar'
import { MonthExpensesView } from './MonthExpensesView'
import { MonthTable } from './MonthTable'
import { RatioCards } from './RatioCards'
import { won } from './won'

type View = 'calendar' | 'table' | 'expenses'
const VIEWS: { value: View; label: string }[] = [
  { value: 'calendar', label: '달력으로 보기' },
  { value: 'table', label: '표로 보기' },
  { value: 'expenses', label: '지출 내역' },
]
const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/
const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const card = 'rounded-card border border-line bg-surface p-6'
const arrow =
  'flex h-9 w-9 items-center justify-center rounded-button border border-line bg-surface text-ink disabled:opacity-40'

// "YYYY-MM" 에 달을 더함
function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
}

const chevron = (d: string) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

interface BodyProps {
  view: View
  storeId: string
  today: string
  month?: FinanceMonth
  expenses?: MonthExpenses
  failed: boolean
}

// FIN-01~03 월별 손익. 금액·비율·소계는 서버 값만 표시. 고른 달·보기는 URL 검색값
export function MonthlyFinancePage() {
  const { storeId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const today = seoulToday()
  const rawMonth = params.get('month') ?? ''
  const month = MONTH_PATTERN.test(rawMonth) ? rawMonth : today.slice(0, 7)
  const rawView = params.get('view')
  const view: View = rawView === 'table' || rawView === 'expenses' ? rawView : 'calendar'

  const overview = useFinanceOverview(storeId)
  const monthQuery = useFinanceMonth(storeId, month, view !== 'expenses')
  const expensesQuery = useMonthExpenses(storeId, month, view === 'expenses')

  const update = (next: { month?: string; view?: View }) => {
    const p = new URLSearchParams(params)
    p.set('month', next.month ?? month)
    p.set('view', next.view ?? view)
    setParams(p)
  }

  if (overview.isError && !overview.data) return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  const ov = overview.data
  const todayUrl = `/stores/${storeId}/finance/${today}`

  return (
    <>
      {ov && (
        <>
          <div className="grid grid-cols-3 gap-6">
            <div className={card}>
              <p className="text-caption text-ink-tertiary">이번 달 매출</p>
              <p className="mt-1 text-title font-bold text-ink">{won(ov.thisMonth.salesTotal)}</p>
              <p className="mt-1 text-caption text-ink-tertiary">1일부터 오늘까지</p>
            </div>
            <div className={card}>
              <p className="text-caption text-ink-tertiary">이번 달 지출</p>
              <p className="mt-1 text-title font-bold text-ink">{won(ov.thisMonth.expenseTotal)}</p>
              <p className="mt-1 text-caption text-ink-tertiary">고정비 · 인건비 · 기타 지출 포함</p>
            </div>
            <div className={card}>
              <p className="text-caption text-ink-tertiary">순수익</p>
              <p className={`mt-1 text-title font-bold ${ov.thisMonth.net < 0 ? 'text-danger-strong' : 'text-primary'}`}>
                {won(ov.thisMonth.net)}
              </p>
              <p className="mt-1 text-caption text-ink-tertiary">매출 − 지출</p>
            </div>
          </div>
          <RatioCards overview={ov} />
        </>
      )}
      <section className={`${card} mt-6`}>
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="이전 달" className={arrow} disabled={month <= '2000-01'} onClick={() => update({ month: shiftMonth(month, -1) })}>
              {chevron('M12 4l-6 6 6 6')}
            </button>
            <MonthPicker value={month} onChange={(m) => update({ month: m })} />
            <button type="button" aria-label="다음 달" className={arrow} disabled={month >= '2099-12'} onClick={() => update({ month: shiftMonth(month, 1) })}>
              {chevron('M8 4l6 6-6 6')}
            </button>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex gap-1 rounded-button bg-surface-subtle p-1">
              {VIEWS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  aria-pressed={view === v.value}
                  className={`h-9 rounded-button px-3 text-caption font-bold ${view === v.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-tertiary'}`}
                  onClick={() => update({ view: v.value })}
                >
                  {v.label}
                </button>
              ))}
            </div>
            {view === 'calendar' && (
              <Link to={todayUrl} className="text-body font-bold text-primary">
                오늘 입력
              </Link>
            )}
            {view === 'table' && (
              <a
                href={monthExportUrl(storeId, month)}
                download
                className="flex h-10 items-center gap-2 rounded-button border border-line-strong bg-surface px-4 text-caption font-bold text-ink"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 2v8M4.5 7L8 10.5 11.5 7M3 13h10" />
                </svg>
                엑셀로 내려받기
              </a>
            )}
            {view === 'expenses' && (
              <Link to={todayUrl} className="text-body font-bold text-primary">
                지출 추가
              </Link>
            )}
          </div>
        </div>
        <Body
          view={view}
          storeId={storeId}
          today={today}
          month={monthQuery.data}
          expenses={expensesQuery.data}
          failed={view === 'expenses' ? expensesQuery.isError : monthQuery.isError}
        />
      </section>
    </>
  )
}

function Body({
  view,
  storeId,
  today,
  month,
  expenses,
  failed,
}: BodyProps) {
  if (failed) return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  if (view === 'expenses') return expenses ? <MonthExpensesView storeId={storeId} data={expenses} /> : null
  if (!month) return null
  return view === 'table' ? (
    <MonthTable storeId={storeId} data={month} />
  ) : (
    <MonthCalendar storeId={storeId} data={month} today={today} />
  )
}
