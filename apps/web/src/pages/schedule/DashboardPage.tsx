import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { LaborStaffResult, LaborTotal, ScheduleDashboard, ScheduleWeekCard } from '@gagenote/shared'
import { useScheduleDashboard } from '../../hooks/useSchedule'
import { parseIso, WEEKDAY_LABELS } from '../../lib/date'
import { DayScheduleModal } from './DayScheduleModal'
import { formatHours, formatHoursShort, formatSignedHours, formatWon } from './format'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const NOTICE =
  '주휴수당과 야간수당은 포함하지 않은 금액이에요. 주 15시간 이상 일하는 직원은 주휴수당이 따로 생길 수 있어 실제 월급과 다를 수 있어요.'
const COLUMNS = ['직원', '시급', '근무일', '근무표 시간', '추가·변경', '이번 달 시간', '예상 월급']

const weekdayOf = (iso: string) => {
  const { y, m, d } = parseIso(iso)
  return WEEKDAY_LABELS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

// "12월 7일 ~ 13일", 달이 바뀌면 "12월 28일 ~ 1월 3일"
function formatWeekRange(first: string, last: string) {
  const a = parseIso(first)
  const b = parseIso(last)
  return `${a.m}월 ${a.d}일 ~ ${a.m === b.m ? '' : `${b.m}월 `}${b.d}일`
}

// 추가·변경 시간 색: 늘면 파랑, 줄면 빨강, 0 회색
const changeColor = (minutes: number) =>
  minutes > 0 ? 'text-primary' : minutes < 0 ? 'text-danger-strong' : 'text-ink-tertiary'

interface LaborCardProps {
  title: string
  value: string
  note: string
}

interface WeekSectionProps {
  data: ScheduleDashboard
  onSelect: (date: string) => void
}

interface DayCardProps {
  card: ScheduleWeekCard
  isToday: boolean
  onClick: () => void
}

interface PayrollSectionProps {
  payroll: ScheduleDashboard['payroll']
}

interface StaffRowProps {
  s: LaborStaffResult
}

interface TotalRowProps {
  total: LaborTotal
}

// SCH-01 대시보드. 금액·시간·인원은 서버 값만 표시 (표시 형식만 바꿈)
export function DashboardPage() {
  const { storeId = '' } = useParams()
  const query = useScheduleDashboard(storeId)
  // 하루 스케줄 모달에 띄울 날짜
  const [selected, setSelected] = useState<string | null>(null)
  const data = query.data

  if (query.isError && !data) return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  if (!data) return null

  return (
    <>
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-3 gap-5">
          <LaborCard title="주간 예상 인건비" value={formatWon(data.weekLaborCost)} note="정시 스케줄표 기준" />
          <LaborCard title="이번 달 예상 인건비" value={formatWon(data.monthLaborCost)} note="정시 스케줄표 + 특이사항" />
          <LaborCard title="이번 달 근무 시간" value={formatHours(data.monthMinutes)} note="정시 스케줄표 + 특이사항" />
        </div>
        <WeekSection data={data} onSelect={setSelected} />
        <PayrollSection payroll={data.payroll} />
      </div>
      {selected && <DayScheduleModal storeId={storeId} date={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

function LaborCard({ title, value, note }: LaborCardProps) {
  return (
    <div className="rounded-card border border-line bg-surface p-6">
      <p className="text-caption text-ink-tertiary">{title}</p>
      <p className="mt-2 text-title font-bold text-ink">{value}</p>
      <p className="mt-1 text-caption text-ink-tertiary">{note}</p>
    </div>
  )
}

function WeekSection({ data, onSelect }: WeekSectionProps) {
  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-body font-bold text-ink">
          {`이번 주 근무 · ${formatWeekRange(data.week[0].date, data.week[6].date)}`}
        </h2>
        <Link to="weekly" className="text-body font-bold text-primary">
          정시 스케줄표
        </Link>
      </div>
      <div className="grid grid-cols-7 gap-3">
        {data.week.map((card) => (
          <DayCard key={card.date} card={card} isToday={card.date === data.today} onClick={() => onSelect(card.date)} />
        ))}
      </div>
    </section>
  )
}

function DayCard({ card, isToday, onClick }: DayCardProps) {
  const { m, d } = parseIso(card.date)
  const [first] = card.staffNames
  const summary = card.workerCount === 0 ? '근무 없음' : card.workerCount === 1 ? first : `${first} 외 ${card.workerCount - 1}명`
  return (
    <button
      type="button"
      className={`flex min-h-[120px] flex-col items-start gap-1 rounded-card border p-3 text-left ${
        isToday ? 'border-2 border-primary' : 'border-line'
      }`}
      onClick={onClick}
    >
      <span className={`text-caption ${isToday ? 'text-primary' : 'text-ink-tertiary'}`}>
        {`${weekdayOf(card.date)} ${m}/${d}${isToday ? ' · 오늘' : ''}`}
      </span>
      <span className="text-body text-ink">{summary}</span>
      {card.workerCount > 0 && <span className="text-caption text-ink-tertiary">{`근무 ${card.workerCount}명`}</span>}
      {card.noteCount > 0 && (
        <span className="mt-auto rounded-button bg-warning-soft px-2 py-1 text-caption text-warning-ink">
          {`특이사항 ${card.noteCount}건`}
        </span>
      )}
    </button>
  )
}

function PayrollSection({ payroll }: PayrollSectionProps) {
  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-body font-bold text-ink">{`${Number(payroll.month.slice(5))}월 직원별 급여`}</h2>
        <span className="text-caption text-ink-tertiary">근무 시간 × 시급</span>
      </div>
      {payroll.staff.length === 0 ? (
        <p className="py-8 text-center text-body text-ink-tertiary">등록된 직원이 없어요.</p>
      ) : (
        <>
          <table className="w-full text-body">
            <thead>
              <tr className="border-b border-line text-caption text-ink-tertiary">
                {COLUMNS.map((c, i) => (
                  <th key={c} className={`py-3 font-normal ${i === 0 ? 'text-left' : 'text-right'}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payroll.staff.map((s) => (
                <StaffRow key={s.staffId} s={s} />
              ))}
              <TotalRow total={payroll.total} />
            </tbody>
          </table>
          <p className="mt-4 rounded-card bg-warning-soft px-4 py-3 text-caption text-warning-ink">{NOTICE}</p>
        </>
      )}
    </section>
  )
}

function StaffRow({ s }: StaffRowProps) {
  return (
    <tr className="border-b border-line">
      <td className="py-4 font-bold text-ink">{s.name}</td>
      <td className="py-4 text-right text-ink-secondary">{formatWon(s.hourlyWage)}</td>
      <td className="py-4 text-right text-ink-secondary">{`${s.workDays}일`}</td>
      <td className="py-4 text-right text-ink-secondary">{formatHoursShort(s.scheduledMinutes)}</td>
      <td className={`py-4 text-right ${changeColor(s.changeMinutes)}`}>{formatSignedHours(s.changeMinutes)}</td>
      <td className="py-4 text-right text-ink-secondary">{formatHoursShort(s.totalMinutes)}</td>
      <td className="py-4 text-right font-bold text-ink">{formatWon(s.pay)}</td>
    </tr>
  )
}

function TotalRow({ total }: TotalRowProps) {
  return (
    <tr>
      <td className="py-4 font-bold text-ink">합계</td>
      <td />
      <td />
      <td className="py-4 text-right text-ink-secondary">{formatHoursShort(total.scheduledMinutes)}</td>
      <td className={`py-4 text-right ${changeColor(total.changeMinutes)}`}>{formatSignedHours(total.changeMinutes)}</td>
      <td className="py-4 text-right text-ink-secondary">{formatHoursShort(total.totalMinutes)}</td>
      <td className="py-4 text-right font-bold text-primary">{formatWon(total.pay)}</td>
    </tr>
  )
}
