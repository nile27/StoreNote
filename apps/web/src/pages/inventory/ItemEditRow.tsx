import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { validateItemInput } from '@gagenote/shared'
import type { ApiError, ItemRow } from '@gagenote/shared'
import { getItems, type ItemQuery } from '../../api/items.api'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { useCreateItem, useDeleteItem, useUpdateItem } from '../../hooks/useItems'
import { eulReul } from './josa'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const cell = 'px-3 py-4 align-middle'
const inputBase = 'h-10 rounded-button border bg-surface px-3 text-body text-ink'
const stepButton =
  'flex h-10 w-10 items-center justify-center rounded-button border border-line-strong bg-surface text-body font-bold text-ink disabled:opacity-40'

// 숫자만 남김. 빈 값은 undefined (저장 잠금)
const toQty = (digits: string) => (digits === '' ? undefined : Number(digits))
const onlyDigits = (v: string) => v.replace(/\D/g, '')

interface ItemEditRowProps {
  storeId: string
  item?: ItemRow
  listQuery: ItemQuery
  onClose: () => void
  // 새 줄 전용, 새 품목 저장 성공 시 (필터·검색·페이지 이동 후 줄 닫기)
  onCreated?: () => void
}

interface StatusBadgeProps {
  item: ItemRow
}

// INV-04 새 줄 / INV-01 수정 줄. item 이 있으면 수정. 상태·사용량은 저장된 서버 값 그대로
export function ItemEditRow({
  storeId,
  item,
  listQuery,
  onClose,
  onCreated,
}: ItemEditRowProps) {
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState(item?.unit ?? '')
  const [baseQty, setBaseQty] = useState(String(item?.baseQty ?? 0))
  const [currentQty, setCurrentQty] = useState(String(item?.currentQty ?? 0))
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신
  const [version, setVersion] = useState(item?.version ?? 0)
  const queryClient = useQueryClient()
  const create = useCreateItem(storeId)
  const update = useUpdateItem(storeId, item?.id ?? '')
  const remove = useDeleteItem(storeId, item?.id ?? '')
  const pending = create.isPending || update.isPending || remove.isPending

  // 서버도 같은 함수로 검사
  const result = validateItemInput({ name, unit, baseQty: toQty(baseQty), currentQty: toQty(currentQty) })
  const invalid = (field: string) => !result.ok && result.errors.some((e) => e.field === field)

  const onError = (e: unknown) => setError((e as ApiError).message ?? ERROR_MESSAGE)

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const list = await queryClient.fetchQuery({
        queryKey: ['stores', storeId, 'items', listQuery],
        queryFn: () => getItems(storeId, listQuery),
        staleTime: 0,
      })
      const latest = list.items.find((x) => x.id === item?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (item) update.mutate({ ...result.value, version }, { onSuccess: onClose, onError: onUpdateError })
    else create.mutate(result.value, { onSuccess: onCreated ?? onClose, onError })
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  const step = (diff: number) => setCurrentQty(String(Math.max(0, (toQty(currentQty) ?? 0) + diff)))
  const border = (field: string) => (invalid(field) ? 'border-danger' : 'border-primary')

  return (
    <>
      <tr className="border-b border-line">
        <td className={cell}>
          <div className="flex gap-2">
            <input
              aria-label="품목 이름"
              aria-invalid={invalid('name') ? 'true' : undefined}
              placeholder="품목 이름"
              className={`${inputBase} w-32 ${border('name')}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              aria-label="단위"
              placeholder="단위"
              className={`${inputBase} w-14 ${border('unit')}`}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </div>
        </td>
        <td className={cell}>
          <input
            aria-label="기준 재고"
            inputMode="numeric"
            className={`${inputBase} w-16 text-center ${border('baseQty')}`}
            value={baseQty}
            onChange={(e) => setBaseQty(onlyDigits(e.target.value))}
          />
        </td>
        <td className={cell}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="남은 수량 줄이기"
              className={stepButton}
              disabled={(toQty(currentQty) ?? 0) <= 0}
              onClick={() => step(-1)}
            >
              −
            </button>
            <input
              aria-label="남은 수량"
              inputMode="numeric"
              className={`${inputBase} w-16 text-center ${border('currentQty')}`}
              value={currentQty}
              onChange={(e) => setCurrentQty(onlyDigits(e.target.value))}
            />
            <button type="button" aria-label="남은 수량 늘리기" className={stepButton} onClick={() => step(1)}>
              +
            </button>
          </div>
        </td>
        <td className={`${cell} text-body text-ink-muted`}>
          {item ? <StatusBadge item={item} /> : <span>-</span>}
        </td>
        <td className={`${cell} text-body text-ink-muted`}>
          {item ? <span className="text-ink">{`${item.monthUsage}${item.unit}`}</span> : <span>-</span>}
        </td>
        <td className={`${cell} text-right`}>
          <div className="flex items-center justify-end gap-2">
            {item && (
              <button
                type="button"
                className="mr-2 text-body font-bold text-danger"
                disabled={pending}
                onClick={() => setConfirmingDelete(true)}
              >
                삭제
              </button>
            )}
            <button
              type="button"
              className="h-10 rounded-button border border-line-strong bg-surface px-3 text-caption font-bold text-ink"
              disabled={pending}
              onClick={onClose}
            >
              취소
            </button>
            <button
              type="button"
              className="h-10 rounded-button bg-primary px-3 text-caption font-bold text-surface disabled:opacity-40"
              disabled={!result.ok || pending}
              onClick={save}
            >
              저장
            </button>
          </div>
        </td>
      </tr>
      {error && (
        <tr>
          <td colSpan={6} role="alert" className="px-3 pb-3 text-caption text-danger-strong">
            {error}
          </td>
        </tr>
      )}
      {/* tbody 안에 div 를 둘 수 없어 body 로 띄움 */}
      {confirmingDelete &&
        item &&
        createPortal(
          <ConfirmDeleteModal
            title={`${item.name}${eulReul(item.name)} 삭제할까요?`}
            message="재고 목록에서 빠져요. 지난 수량 기록은 남아요."
            pending={remove.isPending}
            error={error}
            onConfirm={del}
            onClose={() => setConfirmingDelete(false)}
          />,
          document.body,
        )}
    </>
  )
}

// 상태 배지. 구매 필요 여부·사야 할 양은 서버 값
export function StatusBadge({ item }: StatusBadgeProps) {
  return item.needsPurchase ? (
    <span className="rounded-button bg-danger-soft px-2 py-1 text-caption font-bold text-danger-strong">
      {`구매 필요 · ${item.needQty}${item.unit}`}
    </span>
  ) : (
    <span className="rounded-button bg-success-soft px-2 py-1 text-caption font-bold text-[#067647]">충분</span>
  )
}
