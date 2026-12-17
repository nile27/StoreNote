import { Fragment } from 'react'
import { useNavigate } from 'react-router'
import type { FinanceMonth } from '@gagenote/shared'
import { formatMonthDay } from '../../lib/date'

const num = (n: number) => n.toLocaleString('en-US')
const head = 'px-3 py-3 text-caption font-bold text-ink-tertiary'
const cell = 'px-3 py-4 text-right text-body text-ink'
const net = (n: number) => `px-3 py-4 text-right text-body font-bold ${n < 0 ? 'text-danger-strong' : 'text-primary'}`

interface MonthTableProps {
  storeId: string
  data: FinanceMonth
}

// FIN-02 표. 날짜 줄·주 소계·합계 모두 서버 값
export function MonthTable({ storeId, data }: MonthTableProps) {
  const navigate = useNavigate()

  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-line">
          <th className={`${head} text-left`}>날짜</th>
          {data.channels.map((c) => (
            <th key={c} className={`${head} text-right`}>
              {c}
            </th>
          ))}
          <th className={`${head} text-right`}>매출 합</th>
          <th className={`${head} text-right`}>지출</th>
          <th className={`${head} text-right`}>순수익</th>
        </tr>
      </thead>
      <tbody>
        {data.days.map((d, i) => {
          // 그 주의 마지막 날짜 줄 뒤에 소계 (값 있는 주만)
          const week = data.weeks.find((w) => w.hasData && w.from <= d.date && d.date <= w.to)
          const nextDate = data.days[i + 1]?.date
          const endsWeek = week !== undefined && (nextDate === undefined || nextDate > week.to)
          return (
            <Fragment key={d.date}>
              <tr
                className="cursor-pointer border-b border-line hover:bg-surface-subtle"
                onClick={() => navigate(`/stores/${storeId}/finance/${d.date}`)}
              >
                <td className="px-3 py-4 text-left text-body font-bold text-ink">{formatMonthDay(d.date)}</td>
                {d.channelAmounts.map((a, k) => (
                  <td key={k} className={cell}>
                    {num(a)}
                  </td>
                ))}
                <td className={cell}>{num(d.salesTotal)}</td>
                <td className={cell}>{num(d.expenseTotal)}</td>
                <td className={net(d.net)}>{num(d.net)}</td>
              </tr>
              {endsWeek && (
                <tr className="border-b border-line bg-surface-subtle">
                  <td className="px-3 py-4 text-left text-body text-ink-secondary">
                    {`${week.index}주차 소계${week.inProgress ? ' (진행 중)' : ''}`}
                  </td>
                  {week.channelAmounts.map((a, k) => (
                    <td key={k} className={cell}>
                      {num(a)}
                    </td>
                  ))}
                  <td className={cell}>{num(week.salesTotal)}</td>
                  <td className={cell}>{num(week.expenseTotal)}</td>
                  <td className={net(week.net)}>{num(week.net)}</td>
                </tr>
              )}
            </Fragment>
          )
        })}
        <tr className="font-bold">
          <td className="px-3 py-4 text-left text-body font-bold text-ink">합계</td>
          {data.total.channelAmounts.map((a, k) => (
            <td key={k} className={`${cell} font-bold`}>
              {num(a)}
            </td>
          ))}
          <td className={`${cell} font-bold`}>{num(data.total.salesTotal)}</td>
          <td className={`${cell} font-bold`}>{num(data.total.expenseTotal)}</td>
          <td className={net(data.total.net)}>{num(data.total.net)}</td>
        </tr>
      </tbody>
    </table>
  )
}
