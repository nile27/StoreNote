import { Modal } from './Modal'

interface ConfirmDeleteModalProps {
  title: string
  message: string
  pending?: boolean
  error?: string | null
  onConfirm: () => void
  onClose: () => void
}

// 공통 삭제 확인 모달 (매장, 재고, 고정비, 일별 항목, 일정)
export function ConfirmDeleteModal({
  title,
  message,
  pending,
  error,
  onConfirm,
  onClose,
}: ConfirmDeleteModalProps) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-body text-ink-secondary">{message}</p>
      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          className="h-button rounded-button border border-line-strong bg-surface px-5 text-body font-bold text-ink"
          onClick={onClose}
        >
          취소
        </button>
        <button
          type="button"
          className="h-button rounded-button bg-danger px-5 text-body font-bold text-surface disabled:opacity-50"
          disabled={pending}
          onClick={onConfirm}
        >
          삭제
        </button>
      </div>
    </Modal>
  )
}
