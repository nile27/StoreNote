import { useState } from 'react'
import { useParams } from 'react-router'
import { useItems } from '../../hooks/useItems'
import { PurchaseCard } from './PurchaseCard'
import { ItemEditRow, StatusBadge } from './ItemEditRow'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const head = 'px-3 py-3 text-left text-caption font-bold text-ink-tertiary'
const cell = 'px-3 py-5 align-middle text-body text-ink'

// INV-01 재고, INV-03 빈 상태, INV-04 새 줄. 상태·사용량은 서버 값만 표시
export function InventoryPage() {
  const { storeId = '' } = useParams()
  const query = useItems(storeId)
  // 수정은 품목 id, 추가는 'new'. 한 번에 한 줄
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const items = query.data

  if (query.isError && !items) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 py-8">
        <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
      </main>
    )
  }
  if (!items) return null

  const close = () => setEditing(null)
  // 수정 중 품목이 목록에서 사라지면(다른 곳 삭제) 수정 상태 해제
  const active = editing === 'new' || items.some((i) => i.id === editing) ? editing : null

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <h1 className="mb-6 text-title font-bold text-ink">재고</h1>
      <PurchaseCard storeId={storeId} />
      {items.length === 0 && active === null ? (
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
            <rect x="3" y="3" width="18" height="5" rx="1" />
            <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
          </svg>
          <p className="mb-2 text-body font-bold text-ink">등록된 재고 품목이 없어요</p>
          <p className="mb-6 text-body text-ink-secondary">자주 발주하는 품목의 이름, 단위, 기준 재고를 등록해 두세요.</p>
          <button
            type="button"
            className="h-button rounded-button bg-primary px-6 text-body font-bold text-surface"
            onClick={() => setEditing('new')}
          >
            첫 품목 추가하기
          </button>
        </section>
      ) : (
        <section className="rounded-card border border-line bg-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-body font-bold text-ink">
              <span>품목별 남은 수량</span> <span className="ml-1 font-normal text-ink-tertiary">{`전체 ${items.length}개`}</span>
            </h2>
            <button
              type="button"
              className="text-body font-bold text-primary disabled:opacity-40"
              disabled={active !== null}
              onClick={() => setEditing('new')}
            >
              품목 추가
            </button>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className={head}>품목 (단위)</th>
                <th className={head}>기준 재고</th>
                <th className={head}>남은 수량</th>
                <th className={head}>상태</th>
                <th className={head}>이번 달 사용량</th>
                <th className={`${head} text-right`}>관리</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) =>
                active === item.id ? (
                  <ItemEditRow key={item.id} storeId={storeId} item={item} onClose={close} />
                ) : (
                  <tr key={item.id} className="border-b border-line">
                    <td className={cell}>
                      <span className="font-bold">{item.name}</span>
                      {item.unit && <span className="ml-1 text-caption text-ink-tertiary">{`(${item.unit})`}</span>}
                    </td>
                    <td className={cell}>{item.baseQty}</td>
                    <td className={cell}>
                      <span className="font-bold">{item.currentQty}</span>
                    </td>
                    <td className={cell}>
                      <StatusBadge item={item} />
                    </td>
                    <td className={cell}>{`${item.monthUsage}${item.unit}`}</td>
                    <td className={`${cell} text-right`}>
                      <button
                        type="button"
                        className="text-body font-bold text-primary disabled:opacity-40"
                        disabled={active !== null}
                        onClick={() => setEditing(item.id)}
                      >
                        수정
                      </button>
                    </td>
                  </tr>
                ),
              )}
              {active === 'new' && <ItemEditRow storeId={storeId} onClose={close} />}
            </tbody>
          </table>
        </section>
      )}
    </main>
  )
}
