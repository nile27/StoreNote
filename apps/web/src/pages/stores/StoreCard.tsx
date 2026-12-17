import { useEffect, useRef, useState } from 'react'
import type { StoreSummary } from '@gagenote/shared'
import { Link } from 'react-router'
import { StoreIcon } from '../../components/common/StoreIcon'

interface StoreCardProps {
  store: StoreSummary
  onRename: () => void
  onDelete: () => void
}

// STO-01 매장 카드 + STO-03 점3개 메뉴. 숫자는 서버 값 그대로 표시
export function StoreCard({
  store,
  onRename,
  onDelete,
}: StoreCardProps) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // 메뉴 밖 누르면 닫힘
  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [open])

  const pick = (action: () => void) => {
    setOpen(false)
    action()
  }

  return (
    <div className="relative">
      <Link to={`/stores/${store.id}`} className="block rounded-card border border-line bg-surface p-6">
        <div className="flex items-center gap-2 pr-8">
          <StoreIcon />
          <span className="text-brand font-bold text-ink">{store.name}</span>
        </div>
        {store.category && <p className="mt-1 text-caption text-ink-tertiary">{store.category}</p>}
        <div className="mt-4 flex gap-6 text-caption text-ink-secondary">
          <span>오늘 근무 {store.todayStaffCount}명</span>
          <span>
            구매 필요 <span
              className={`font-bold ${store.purchaseNeededCount > 0 ? 'text-danger' : 'text-ink-secondary'}`}
            >
              {store.purchaseNeededCount}개
            </span>
          </span>
        </div>
      </Link>
      <div ref={menuRef} className="absolute right-4 top-5">
        <button
          type="button"
          aria-label="매장 메뉴"
          className="p-2 text-ink-tertiary"
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="8" cy="3" r="1.5" />
            <circle cx="8" cy="8" r="1.5" />
            <circle cx="8" cy="13" r="1.5" />
          </svg>
        </button>
        {open && (
          <div className="absolute right-0 top-full z-10 mt-1 w-44 rounded-button border border-line bg-surface py-1 shadow-lg">
            <button type="button" className="block w-full px-4 py-2 text-left text-body text-ink" onClick={() => pick(onRename)}>
              이름 바꾸기
            </button>
            <button type="button" className="block w-full px-4 py-2 text-left text-body text-danger" onClick={() => pick(onDelete)}>
              삭제
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
