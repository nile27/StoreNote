import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { isRealDate } from '@gagenote/shared'
import type { FinanceDay } from '@gagenote/shared'
import type { LineKind, LineRow } from '../../api/finance.api'
import { DatePicker } from '../../components/common/DatePicker'
import { useFinanceDay } from '../../hooks/useFinanceDay'
import { formatMonthDay, parseIso, seoulToday, toIso } from '../../lib/date'
import { FinanceEditRow } from './FinanceEditRow'
import { won } from './won'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const card = 'rounded-card border border-line bg-surface p-6'
const arrow =
  'flex h-11 w-11 items-center justify-center rounded-button border border-line bg-surface text-ink disabled:opacity-40'

// 날짜 문자열에 일수를 더함 (UTC 계산)
function addDays(iso: string, delta: number): string {
  const { y, m, d } = parseIso(iso)
  const t = new Date(Date.UTC(y, m - 1, d + delta))
  return toIso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

// 수정 중인 줄. id 는 줄 id, 새 줄은 'new'
type Editing = { kind: LineKind; id: string | 'new' }

interface FinanceDayViewProps {
  storeId: string
  date: string
}

interface SummaryProps {
  data: FinanceDay
}

interface LineCardProps {
  title: string
  addLabel: string
  kind: LineKind
  rows: (LineRow & { name: string })[]
  storeId: string
  date: string
  active: Editing | null
  setEditing: (e: Editing) => void
  close: () => void
}

// :date 가 실제 날짜가 아니면 오늘로
export function FinanceDayPage() {
  const { storeId = '', date = '' } = useParams()
  if (!isRealDate(date)) return <Navigate to={`/stores/${storeId}/finance/${seoulToday()}`} replace />
  return <FinanceDayView key={date} storeId={storeId} date={date} />
}

// FIN-04 일별 입력. 합계·순수익은 서버 값만 표시
function FinanceDayView({ storeId, date }: FinanceDayViewProps) {
  const navigate = useNavigate()
  const query = useFinanceDay(storeId, date)
  const [editing, setEditing] = useState<Editing | null>(null)
  const data = query.data

  const go = (to: string) => navigate(`/stores/${storeId}/finance/${to}`)
  const close = () => setEditing(null)
  // 수정 중 줄이 사라지면(다른 곳 삭제) 수정 상태 해제
  const exists = (kind: LineKind, rows: LineRow[]) =>
    editing?.kind === kind && (editing.id === 'new' || rows.some((r) => r.id === editing.id))
  const active: Editing | null =
    data && editing && exists(editing.kind, editing.kind === 'sale' ? data.sales : data.expenses) ? editing : null
  const locked = active !== null

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <button type="button" aria-label="전날" className={arrow} disabled={locked} onClick={() => go(addDays(date, -1))}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4l-6 6 6 6" />
          </svg>
        </button>
<div className="relative flex items-center">
          <DatePicker
            value={date}
            today={seoulToday()}
            disabled={locked}
            onChange={go}
            trigger={{
              text: formatMonthDay(date),
              className: 'rounded-button py-1 pl-2 pr-8 text-title font-bold text-ink disabled:opacity-40',
            }}
          />
          <svg
            className="pointer-events-none absolute right-2 text-ink-tertiary"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 8l5 5 5-5" />
          </svg>
        </div>
        <button type="button" aria-label="다음날" className={arrow} disabled={locked} onClick={() => go(addDays(date, 1))}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 4l6 6-6 6" />
          </svg>
        </button>
      </div>
      {query.isError && !data && <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>}
      {data && (
        <>
          <Summary data={data} />
          <div className="mt-6 grid grid-cols-2 items-start gap-6">
            <LineCard
              title="채널별 매출"
              addLabel="+ 채널 추가"
              kind="sale"
              rows={data.sales.map((s) => ({ ...s, name: s.channelName }))}
              storeId={storeId}
              date={date}
              active={active}
              setEditing={setEditing}
              close={close}
            />
            <LineCard
              title="기타 지출"
              addLabel="+ 지출 추가"
              kind="expense"
              rows={data.expenses}
              storeId={storeId}
              date={date}
              active={active}
              setEditing={setEditing}
              close={close}
            />
          </div>
        </>
      )}
    </>
  )
}

function Summary({ data }: SummaryProps) {
  const { salesTotal, expenseTotal, net } = data.summary
  const label = 'text-caption text-ink-tertiary'
  const amount = 'mt-1 text-title font-bold'
  return (
    <div className="grid grid-cols-3 gap-6">
      <div className={card}>
        <p className={label}>오늘 매출</p>
        <p className={`${amount} text-ink`}>{won(salesTotal)}</p>
      </div>
      <div className={card}>
        <p className={label}>오늘 지출</p>
        <p className={`${amount} text-ink`}>{won(expenseTotal)}</p>
        <p className={`mt-1 ${label}`}>그날 지출한 돈</p>
      </div>
      <div className={card}>
        <p className={label}>오늘 순수익</p>
        <p className={`${amount} ${net < 0 ? 'text-danger-strong' : 'text-primary'}`}>{won(net)}</p>
      </div>
    </div>
  )
}

function LineCard({
  title,
  addLabel,
  kind,
  rows,
  storeId,
  date,
  active,
  setEditing,
  close,
}: LineCardProps) {
  const locked = active !== null
  const mine = active?.kind === kind ? active : null
  return (
    <section className={card}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[18px] font-bold text-ink">{title}</h2>
        <button
          type="button"
          className="text-body font-bold text-primary disabled:opacity-40"
          disabled={locked}
          onClick={() => setEditing({ kind, id: 'new' })}
        >
          {addLabel}
        </button>
      </div>
      {rows.map((r) =>
        mine?.id === r.id ? (
          <FinanceEditRow key={r.id} storeId={storeId} kind={kind} date={date} row={r} onClose={close} />
        ) : (
          <div key={r.id} className="flex items-center gap-2 border-b border-line py-4">
            <span className="min-w-0 flex-1 truncate text-body font-bold text-ink">{r.name}</span>
            <span className="text-body text-ink">{won(r.amount)}</span>
            <button
              type="button"
              className="px-2 text-body font-bold text-ink-muted disabled:opacity-40"
              disabled={locked}
              onClick={() => setEditing({ kind, id: r.id })}
            >
              수정
            </button>
          </div>
        ),
      )}
      {mine?.id === 'new' && <FinanceEditRow storeId={storeId} kind={kind} date={date} onClose={close} />}
    </section>
  )
}
