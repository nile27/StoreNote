import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useHome } from '../../hooks/useHome'
import { useStaff } from '../../hooks/useStaff'
import { useStore } from '../../hooks/useStores'
import { useWeeklySummary } from '../../hooks/useShifts'
import { parseIso, WEEKDAY_LABELS } from '../../lib/date'
import { won } from '../finance/won'
import { ScheduleFormModal } from '../calendar/ScheduleFormModal'
import { WorkChangeFormModal } from '../schedule/WorkChangeFormModal'
import { HomeUpcomingRow } from './HomeUpcomingRow'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const cardClass = 'rounded-card border border-line bg-surface p-6'
const linkClass = 'text-body font-bold text-primary'
const softButton =
  'flex h-button w-full items-center justify-center rounded-button bg-primary-soft text-body font-bold text-primary'
const lineButton =
  'flex h-button w-full items-center justify-center rounded-button border border-line bg-surface text-body font-bold text-ink'

// 분 → "10:00"
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// "12월 10일 목요일 기준"
function baseText(iso: string): string {
  const { y, m, d } = parseIso(iso)
  return `${m}월 ${d}일 ${WEEKDAY_LABELS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일 기준`
}

interface CardHeadProps {
  title: string
  badge?: ReactNode
  to: string
  link: string
}

function CardHead({ title, badge, to, link }: CardHeadProps) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <h2 className="text-[18px] font-bold text-ink">{title}</h2>
        {badge}
      </div>
      <Link to={to} className={linkClass}>
        {link}
      </Link>
    </div>
  )
}

// HOM-01 홈 요약. 값은 서버(GET …/home)가 계산, 화면은 표시만
export function HomePage() {
  const { storeId = '' } = useParams()
  const base = `/stores/${storeId}`
  const { data: store } = useStore(storeId)
  const query = useHome(storeId)
  // 열려 있는 모달. 근무 기록 모달용 조회는 열 때만 켬
  const [modal, setModal] = useState<'schedule' | 'work' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const staffQuery = useStaff(storeId, modal === 'work')
  const summaryQuery = useWeeklySummary(storeId, modal === 'work')
  const data = query.data
  const workLoadFailed = modal === 'work' && (staffQuery.isError || summaryQuery.isError)

  // 근무 기록 모달 조회 실패 시 모달 상태를 닫고 안내
  useEffect(() => {
    if (workLoadFailed) {
      setModal(null)
      setNotice(ERROR_MESSAGE)
    }
  }, [workLoadFailed])

  if (query.isError && !data) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 py-8">
        <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
      </main>
    )
  }
  if (!data) return null

  const todayInput = `${base}/finance/${data.date}`

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-title font-bold text-ink">{`${store?.name ?? ''} 오늘 운영 현황`}</h1>
          <p className="text-caption text-ink-tertiary">{baseText(data.date)}</p>
        </div>
        <Link
          to={todayInput}
          className="flex h-button items-center rounded-button bg-primary px-5 text-body font-bold text-surface"
        >
          오늘 매출·지출 입력
        </Link>
      </div>

      <div className="mb-6 grid grid-cols-[2fr_1fr] gap-5">
        <div className={cardClass}>
          <p className="text-caption text-ink-tertiary">이번 달 순수익</p>
          <p className="mt-1 text-[36px] font-bold leading-[44px] text-ink">{won(data.thisMonth.net)}</p>
          <p className="text-caption font-bold text-primary">매출 − 지출</p>
          <div className="mt-6 flex h-[120px] items-end gap-3">
            {data.months.map((m, i) => (
              <div key={m.month} className="flex h-full flex-1 flex-col justify-end">
                <div
                  data-testid="month-bar"
                  className={`min-h-1 rounded-button ${m.net < 0 ? 'bg-danger' : i === data.months.length - 1 ? 'bg-primary' : 'bg-line'}`}
                  style={{ height: `${m.barRatio * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-3">
            {data.months.map((m, i) => (
              <span
                key={m.month}
                className={`flex-1 text-center text-caption ${i === data.months.length - 1 ? 'font-bold text-ink' : 'text-ink-tertiary'}`}
              >
                {m.label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <div className={`${cardClass} flex-1`}>
            <p className="text-caption text-ink-tertiary">오늘 순수익</p>
            <p className="mt-1 text-[24px] font-bold text-ink">{won(data.today.net)}</p>
            <p className="text-caption text-ink-tertiary">오늘 매출 − 오늘 지출</p>
          </div>
          <div className={`${cardClass} flex-1`}>
            <p className="text-caption text-ink-tertiary">확인 필요한 항목</p>
            <p className={`mt-1 text-[24px] font-bold ${data.purchase.count === 0 ? 'text-ink-tertiary' : 'text-warning-ink'}`}>{`${data.purchase.count}건`}</p>
            <p className="text-caption text-ink-tertiary">구매가 필요한 재고</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-5">
        <div className={cardClass}>
          <CardHead title="손익 요약" to={`${base}/finance`} link="손익 상세" />
          <ul className="mb-6">
            <li className="flex justify-between border-b border-line py-3 text-body text-ink">
              <span>이번 달 번 돈 (매출)</span>
              <span className="font-bold">{won(data.thisMonth.salesTotal)}</span>
            </li>
            <li className="flex justify-between py-3 text-body text-ink">
              <span>이번 달 쓴 돈 (지출)</span>
              <span className={`font-bold ${data.thisMonth.expenseTotal === 0 ? 'text-ink-tertiary' : 'text-danger'}`}>
                {data.thisMonth.expenseTotal === 0 ? won(0) : `-${won(data.thisMonth.expenseTotal)}`}
              </span>
            </li>
          </ul>
          <Link to={todayInput} className={softButton}>
            오늘 매출·지출 입력
          </Link>
        </div>

        <div className={cardClass}>
          <CardHead
            title="재고 현황"
            badge={
              data.purchase.count > 0 && (
                <span className="rounded-button bg-danger-soft px-2 py-0.5 text-caption text-danger-strong">구매 필요</span>
              )
            }
            to={`${base}/inventory`}
            link="재고 관리"
          />
          {data.purchase.items.length === 0 ? (
            <p className="mb-6 py-3 text-body text-ink-tertiary">구매가 필요한 재고가 없어요.</p>
          ) : (
            <ul className="mb-6">
              {data.purchase.items.map((i) => (
                <li key={i.id} className="flex justify-between border-b border-line py-3 text-body text-ink last:border-b-0">
                  <span>{i.name}</span>
                  <span className="font-bold text-danger">{`${i.needQty}${i.unit} 구매 필요`}</span>
                </li>
              ))}
            </ul>
          )}
          <Link to={`${base}/inventory`} className={softButton}>
            남은 수량 입력
          </Link>
        </div>

        <div className={cardClass}>
          <CardHead
            title="오늘 스케줄표"
            badge={
              data.todayWorkers.length > 0 && (
                <span className="rounded-button bg-primary-soft px-2 py-0.5 text-caption text-primary">
                  {`${data.todayWorkers.length}명 근무`}
                </span>
              )
            }
            to={`${base}/schedule`}
            link="주간 근무표"
          />
          {data.todayWorkers.length === 0 ? (
            <p className="mb-6 py-3 text-body text-ink-tertiary">오늘 근무자가 없어요.</p>
          ) : (
            <ul className="mb-6">
              {data.todayWorkers.map((w) => (
                <li key={w.staffId} className="flex justify-between border-b border-line py-3 text-body text-ink last:border-b-0">
                  <span>{w.name}</span>
                  <span className="font-bold text-ink-secondary">
                    {w.shifts.map((s) => `${clock(s.startMinute)} ~ ${clock(s.endMinute)}`).join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={lineButton} onClick={() => {
              setNotice(null)
              setModal('work')
            }}>
            추가·변경 근무 기록
          </button>
          {notice && <p className="mt-2 text-caption text-danger-strong">{notice}</p>}
        </div>

        <div className={cardClass}>
          <CardHead title="다가오는 일정" to={`${base}/calendar`} link="전체 일정" />
          {data.upcoming.length === 0 ? (
            <p className="mb-6 py-3 text-body text-ink-tertiary">다가오는 일정이 없어요.</p>
          ) : (
            <ul className="mb-6">
              {data.upcoming.map((item) => (
                <HomeUpcomingRow key={item.id} storeId={storeId} item={item} />
              ))}
            </ul>
          )}
          <button type="button" className={lineButton} onClick={() => setModal('schedule')}>
            일정 추가
          </button>
        </div>
      </div>

      {modal === 'schedule' && <ScheduleFormModal storeId={storeId} onClose={() => setModal(null)} />}
      {modal === 'work' && staffQuery.data && summaryQuery.data && (
        <WorkChangeFormModal
          storeId={storeId}
          staff={staffQuery.data}
          summary={summaryQuery.data}
          initialDate={data.date}
          onClose={() => setModal(null)}
        />
      )}
    </main>
  )
}
