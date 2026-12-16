import { useState } from 'react'
import { Link, useParams } from 'react-router'
import type { CostCycle, FixedCostRow } from '@gagenote/shared'
import { useFixedCosts } from '../../hooks/useFixedCosts'
import { FixedCostEditRow } from './FixedCostEditRow'
import { won } from './won'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const head = 'px-3 py-3 text-left text-caption font-bold text-ink-tertiary'
const cell = 'px-3 py-5 align-middle text-body text-ink'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const CYCLE_BADGE: Record<CostCycle, string> = { MONTHLY: '월', WEEKLY: '주', DAILY: '일' }

// "매월 25일", "매주 월요일", "매일"
function dueText(row: FixedCostRow): string {
  if (row.cycle === 'MONTHLY') return `매월 ${row.dueDay}일`
  if (row.cycle === 'WEEKLY') return `매주 ${WEEKDAYS[row.dueDay ?? 0]}요일`
  return '매일'
}

// FIN-05 고정비, FIN-06 빈 상태, FIN-08 새 줄. 지출 계산은 서버
export function FixedCostPage() {
  const { storeId = '' } = useParams()
  const query = useFixedCosts(storeId)
  // 수정은 줄 id, 추가는 'new'. 한 번에 한 줄
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const rows = query.data

  if (query.isError && !rows) return <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
  if (!rows) return null

  const close = () => setEditing(null)
  // 수정 중 줄이 사라지면(다른 곳 삭제) 수정 상태 해제
  const active = editing === 'new' || rows.some((r) => r.id === editing) ? editing : null

  if (rows.length === 0 && active === null) {
    return (
      <section className="mx-auto mt-16 max-w-[520px] rounded-card border border-line bg-surface px-6 py-8 text-center">
        <svg
          className="mx-auto mb-3 text-ink-secondary"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
        <p className="mb-2 text-body font-bold text-ink">등록된 고정비가 없어요</p>
        <p className="mb-6 text-body text-ink-secondary">월세, 발주, 배달 대행비처럼 주기마다 나가는 돈을 등록해 두세요.</p>
        <button
          type="button"
          className="h-button rounded-button bg-primary px-6 text-body font-bold text-surface"
          onClick={() => setEditing('new')}
        >
          첫 고정비 추가하기
        </button>
      </section>
    )
  }

  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[18px] font-bold text-ink">고정비</h2>
        <button
          type="button"
          className="text-body font-bold text-primary disabled:opacity-40"
          disabled={active !== null}
          onClick={() => setEditing('new')}
        >
          고정비 추가
        </button>
      </div>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col className="w-[28%]" />
          <col className="w-[14%]" />
          <col className="w-[16%]" />
          <col className="w-[22%]" />
          <col className="w-[20%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-line">
            <th className={head}>항목</th>
            <th className={head}>주기</th>
            <th className={head}>발생일</th>
            <th className={`${head} text-right`}>금액</th>
            <th className={`${head} text-right`}>관리</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            active === row.id ? (
              <FixedCostEditRow key={row.id} storeId={storeId} row={row} onClose={close} />
            ) : (
              <tr key={row.id} className="border-b border-line">
                <td className={`${cell} font-bold`}>{row.name}</td>
                <td className={cell}>
                  <span className="rounded-button bg-primary-soft px-2 py-1 text-caption font-bold text-primary">
                    {CYCLE_BADGE[row.cycle]}
                  </span>
                </td>
                <td className={`${cell} text-ink-secondary`}>{dueText(row)}</td>
                <td className={`${cell} text-right`}>{won(row.amount)}</td>
                <td className={`${cell} text-right`}>
                  <button
                    type="button"
                    className="text-body font-bold text-ink-muted disabled:opacity-40"
                    disabled={active !== null}
                    onClick={() => setEditing(row.id)}
                  >
                    수정
                  </button>
                </td>
              </tr>
            ),
          )}
          {active === 'new' && <FixedCostEditRow storeId={storeId} onClose={close} />}
          <tr className="border-b border-line">
            <td className={`${cell} font-bold`}>인건비</td>
            <td className={cell}>
              <span className="rounded-button bg-success-soft px-2 py-1 text-caption font-bold text-[#067647]">자동</span>
            </td>
            <td className={`${cell} text-ink-secondary`}>스케줄표 근무일</td>
            <td className={`${cell} text-right text-ink-secondary`}>근무시간 × 시급</td>
            <td className={`${cell} text-right`}>
              <Link to={`/stores/${storeId}/schedule`} className="text-body font-bold text-primary">
                스케줄표
              </Link>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  )
}
