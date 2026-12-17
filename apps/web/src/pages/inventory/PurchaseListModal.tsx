import { useEffect, useRef, useState } from 'react'
import type { PurchaseItem } from '@gagenote/shared'
import { Modal } from '../../components/common/Modal'

const head = 'px-2 py-3 text-caption font-bold text-ink-tertiary'
const cell = 'px-2 py-3 text-body'

interface PurchaseListModalProps {
  items: PurchaseItem[]
  onClose: () => void
}

// MOD-INV-02 구매 필요 전체 보기. 값은 서버 값, 복사 문자열만 조립
export function PurchaseListModal({ items, onClose }: PurchaseListModalProps) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  // 한 줄에 품목 하나 "{이름} {사야 할 양}{단위}"
  const copy = async () => {
    setFailed(false)
    setCopied(false)
    try {
      await navigator.clipboard.writeText(items.map((i) => `${i.name} ${i.needQty}${i.unit}`).join('\n'))
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setFailed(true)
    }
  }

  return (
    <Modal title={`구매 필요 물품 ${items.length}개`} onClose={onClose}>
      <div className="max-h-[50vh] overflow-y-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-line">
              <th className={`${head} text-left`}>품목</th>
              <th className={`${head} text-right`}>남은 수량</th>
              <th className={`${head} text-right`}>기준 재고</th>
              <th className={`${head} text-right`}>사야 할 양</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-line">
                <td className={`${cell} text-left font-bold text-ink`}>{i.name}</td>
                <td className={`${cell} text-right text-ink`}>{`${i.currentQty}${i.unit}`}</td>
                <td className={`${cell} text-right text-ink-muted`}>{`${i.baseQty}${i.unit}`}</td>
                <td className={`${cell} text-right font-bold text-danger`}>{`${i.needQty}${i.unit}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* 복사 결과는 스크린리더에 알림. 성공 문구는 버튼 글자로 보이므로 화면에는 숨김 */}
      <p role="status" className={failed ? 'mt-2 text-caption text-danger-strong' : 'sr-only'}>
        {failed ? '복사하지 못했어요.' : copied ? '복사했어요' : ''}
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          className="flex h-button items-center gap-2 rounded-button border border-line-strong bg-surface px-5 text-body font-bold text-ink"
          onClick={copy}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
          {copied ? '복사했어요' : '복사'}
        </button>
        <button
          type="button"
          className="h-button rounded-button bg-primary px-5 text-body font-bold text-surface"
          onClick={onClose}
        >
          닫기
        </button>
      </div>
    </Modal>
  )
}
