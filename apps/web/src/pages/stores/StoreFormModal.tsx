import { useState } from 'react'
import { validateStoreInput } from '@gagenote/shared'
import type { ApiError, StoreDetail } from '@gagenote/shared'
import { Modal } from '../../components/common/Modal'
import { useCreateStore, useUpdateStore } from '../../hooks/useStores'

const inputClass = 'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-body text-ink'

interface StoreFormModalProps {
  store?: StoreDetail
  onClose: () => void
}

// MOD-STO-01 매장 추가 / MOD-STO-03 이름 바꾸기. store 가 있으면 수정
export function StoreFormModal({ store, onClose }: StoreFormModalProps) {
  const [name, setName] = useState(store?.name ?? '')
  const [category, setCategory] = useState(store?.category ?? '')
  const [error, setError] = useState<string | null>(null)
  const create = useCreateStore()
  const update = useUpdateStore(store?.id ?? '')
  const mutation = store ? update : create

  // 이름이 비면 저장 잠금 (서버도 같은 함수로 검사)
  const result = validateStoreInput({ name, category })

  const save = () => {
    if (!result.ok) return
    setError(null)
    mutation.mutate(result.value, {
      onSuccess: onClose,
      onError: (e) => setError((e as unknown as ApiError).message ?? '잠시 후 다시 시도해 주세요.'),
    })
  }

  return (
    <Modal title={store ? '매장 이름 바꾸기' : '매장 추가'} onClose={onClose}>
      <label className="mb-1 block text-caption text-ink-tertiary" htmlFor="store-name">
        매장 이름
      </label>
      <input
        id="store-name"
        className={inputClass}
        placeholder="예: 하루국밥 연남점"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />
      <label className="mb-1 mt-4 block text-caption text-ink-tertiary" htmlFor="store-category">
        업종 (선택)
      </label>
      <input
        id="store-category"
        className={inputClass}
        placeholder="예: 카페"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      />
      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          className="h-button rounded-button border border-line bg-surface px-5 text-body font-bold text-ink"
          onClick={onClose}
        >
          취소
        </button>
        <button
          type="button"
          className="h-button rounded-button bg-primary px-5 text-body font-bold text-surface disabled:opacity-50"
          disabled={!result.ok || mutation.isPending}
          onClick={save}
        >
          저장
        </button>
      </div>
    </Modal>
  )
}
