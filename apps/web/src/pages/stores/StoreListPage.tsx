import { useState } from 'react'
import type { ApiError, StoreSummary } from '@gagenote/shared'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { StoreIcon } from '../../components/common/StoreIcon'
import { TopNav } from '../../components/common/TopNav'
import { useDeleteStore, useStores } from '../../hooks/useStores'
import { StoreCard } from './StoreCard'
import { StoreFormModal } from './StoreFormModal'

type ModalState = { kind: 'add' } | { kind: 'rename'; store: StoreSummary } | { kind: 'delete'; store: StoreSummary } | null

interface DeleteStoreModalProps {
  store: StoreSummary
  onClose: () => void
}

// 삭제 확인 (MOD-STO-02)
function DeleteStoreModal({ store, onClose }: DeleteStoreModalProps) {
  const remove = useDeleteStore(store.id)
  const [error, setError] = useState<string | null>(null)
  return (
    <ConfirmDeleteModal
      title="매장 삭제"
      message={`${store.name}의 근무표, 재고, 손익, 일정 기록이 모두 지워져요. 되돌릴 수 없어요.`}
      pending={remove.isPending}
      error={error}
      onClose={onClose}
      onConfirm={() =>
        remove.mutate(undefined, {
          onSuccess: onClose,
          onError: (e) => setError((e as unknown as ApiError).message ?? '잠시 후 다시 시도해 주세요.'),
        })
      }
    />
  )
}

// STO-01 매장 목록, STO-02 빈 상태
export function StoreListPage() {
  const { data: stores, error } = useStores()
  const [modal, setModal] = useState<ModalState>(null)
  const close = () => setModal(null)

  return (
    <>
      <TopNav />
      <main className="px-16 py-8">
        {error && <p className="text-body text-danger-strong">잠시 후 다시 시도해 주세요.</p>}
        {stores && stores.length === 0 && (
          <div className="mx-auto mt-16 flex w-[480px] flex-col items-center rounded-card bg-surface p-12 text-center">
            <StoreIcon size={40} />
            <p className="mt-4 text-brand font-bold text-ink">아직 매장이 없어요</p>
            <p className="mt-2 text-body text-ink-tertiary">첫 매장을 만들면 근무표, 재고, 손익을 관리할 수 있어요.</p>
            <button
              type="button"
              className="mt-6 h-button-lg rounded-button bg-primary px-8 text-body font-bold text-surface"
              onClick={() => setModal({ kind: 'add' })}
            >
              첫 매장 만들기
            </button>
          </div>
        )}
        {stores && stores.length > 0 && (
          <>
            <div className="mb-6 flex items-center justify-between">
              <h1 className="text-title font-bold text-ink">매장 선택</h1>
              <button
                type="button"
                className="h-button rounded-button bg-primary px-5 text-body font-bold text-surface"
                onClick={() => setModal({ kind: 'add' })}
              >
                + 매장 추가
              </button>
            </div>
            <div className="grid grid-cols-[repeat(2,370px)] gap-5">
              {stores.map((s) => (
                <StoreCard
                  key={s.id}
                  store={s}
                  onRename={() => setModal({ kind: 'rename', store: s })}
                  onDelete={() => setModal({ kind: 'delete', store: s })}
                />
              ))}
            </div>
          </>
        )}
      </main>
      {modal?.kind === 'add' && <StoreFormModal onClose={close} />}
      {modal?.kind === 'rename' && <StoreFormModal store={modal.store} onClose={close} />}
      {modal?.kind === 'delete' && <DeleteStoreModal store={modal.store} onClose={close} />}
    </>
  )
}
