import { Link } from 'react-router'
import type { MonthExpenses } from '@gagenote/shared'
import { formatMonthDay } from '../../lib/date'
import { won } from './won'

const head = 'px-3 py-3 text-left text-caption font-bold text-ink-tertiary'
const cell = 'px-3 py-4 text-body text-ink'

interface MonthExpensesViewProps {
  storeId: string
  data: MonthExpenses
}

// FIN-03 지출 내역. 합계는 서버 값. "수정" 은 그날 일별 입력으로 이동
export function MonthExpensesView({ storeId, data }: MonthExpensesViewProps) {
  return (
    <>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-line">
            <th className={head}>지출일</th>
            <th className={head}>항목</th>
            <th className={`${head} text-right`}>금액</th>
            <th className={head} />
          </tr>
        </thead>
        <tbody>
          {data.items.map((e) => (
            <tr key={e.id} className="border-b border-line">
              <td className={cell}>{formatMonthDay(e.date)}</td>
              <td className={`${cell} font-bold`}>{e.name}</td>
              <td className={`${cell} text-right`}>{won(e.amount)}</td>
              <td className={`${cell} text-right`}>
                <Link to={`/stores/${storeId}/finance/${e.date}`} className="text-body font-bold text-ink-muted">
                  수정
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-b border-line">
            <td className={`${cell} font-bold`}>직접 입력한 지출</td>
            <td className={cell} />
            <td className={`${cell} text-right`}>{won(data.otherTotal)}</td>
            <td className={cell} />
          </tr>
          <tr>
            <td className={`${cell} font-bold`}>고정비·인건비 포함</td>
            <td className="px-3 py-4 text-caption text-ink-tertiary">{`고정비 ${won(data.fixedCostTotal)} · 인건비 ${won(data.laborTotal)}`}</td>
            {/* 공통 cell 의 text-ink 와 겹치지 않게 색을 따로 지정 */}
            <td className="px-3 py-4 text-right text-body font-bold text-danger-strong">{won(data.expenseTotal)}</td>
            <td className={cell} />
          </tr>
        </tfoot>
      </table>
    </>
  )
}
