import { useState } from 'react'
import { usePurchaseList } from '../../hooks/useItems'
import { PurchaseListModal } from './PurchaseListModal'

const MAX_CHIPS = 10

interface PurchaseCardProps {
  storeId: string
}

// INV-01 위쪽 구매 필요 카드. 0개면 숨김. 개수·이름은 서버 값
export function PurchaseCard({ storeId }: PurchaseCardProps) {
  const { data } = usePurchaseList(storeId)
  const [open, setOpen] = useState(false)
  if (!data || data.length === 0) return null

  return (
    <>
      <section className="mb-6 rounded-card border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <h2 className="text-body font-bold text-ink">구매 필요 물품</h2>
            <span className="text-body font-bold text-danger">{`${data.length}개`}</span>
          </div>
          <button type="button" className="text-body font-bold text-primary" onClick={() => setOpen(true)}>
            전체 보기
          </button>
        </div>
        <ul className="flex flex-wrap items-center gap-2">
          {data.slice(0, MAX_CHIPS).map((i) => (
            <li key={i.id} className="rounded-full bg-danger-soft px-4 py-2 text-caption font-bold text-danger-strong">
              {i.name}
            </li>
          ))}
          {data.length > MAX_CHIPS && (
            <li className="px-2 text-caption text-ink-tertiary">{`외 ${data.length - MAX_CHIPS}개`}</li>
          )}
        </ul>
      </section>
      {open && <PurchaseListModal items={data} onClose={() => setOpen(false)} />}
    </>
  )
}
