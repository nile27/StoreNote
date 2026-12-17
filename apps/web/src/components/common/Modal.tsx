import { useEffect, useId, type ReactNode } from 'react'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
}

// 공통 모달 틀. 회색 덮개 + 흰 카드, Esc·X 로 닫힘, role="dialog" + 제목 연결
export function Modal({ title, onClose, children }: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-muted/60">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-[480px] rounded-card bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-title font-bold text-ink">
            {title}
          </h2>
          <button type="button" aria-label="닫기" className="p-2 text-ink-tertiary" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 4l12 12M16 4L4 16" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
