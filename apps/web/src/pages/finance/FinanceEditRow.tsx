import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { validateExpenseInput, validateSaleInput } from '@gagenote/shared'
import type { ApiError } from '@gagenote/shared'
import { getFinanceDay, type LineKind, type LineRow } from '../../api/finance.api'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { financeDayKey, useCreateLine, useDeleteLine, useUpdateLine } from '../../hooks/useFinanceDay'
import { won } from './won'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const KIND_LABEL: Record<LineKind, string> = { sale: '매출', expense: '지출' }

const onlyDigits = (v: string) => v.replace(/\D/g, '')

interface FinanceEditRowProps {
  storeId: string
  kind: LineKind
  date: string
  row?: LineRow
  onClose: () => void
}

// FIN-04 새 줄 / FIN-07 수정 줄. row 가 있으면 수정. 합계는 서버 값이라 여기서 계산 안 함
export function FinanceEditRow({
  storeId,
  kind,
  date,
  row,
  onClose,
}: FinanceEditRowProps) {
  const savedName = row ? ('channelName' in row ? row.channelName : row.name) : ''
  const [name, setName] = useState(savedName)
  // 숫자만 보관, 표시는 천 단위 쉼표. 빈 값은 0
  const [digits, setDigits] = useState(row ? String(row.amount) : '')
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신
  const [version, setVersion] = useState(row?.version ?? 0)
  const queryClient = useQueryClient()
  const create = useCreateLine(storeId, kind, date)
  const update = useUpdateLine(storeId, kind, row?.id ?? '')
  const remove = useDeleteLine(storeId, kind, row?.id ?? '')
  const pending = create.isPending || update.isPending || remove.isPending

  // 서버도 같은 함수로 검사
  const amount = digits === '' ? 0 : Number(digits)
  const result =
    kind === 'sale'
      ? validateSaleInput({ saleDate: date, channelName: name, amount })
      : validateExpenseInput({ expenseDate: date, name, amount })
  const nameField = kind === 'sale' ? 'channelName' : 'name'
  const nameInvalid = !result.ok && result.errors.some((e) => e.field === nameField)
  const amountInvalid = !result.ok && result.errors.some((e) => e.field === 'amount')
  const validationMessage = result.ok ? null : result.errors[0].message

  const onError = (e: unknown) => setError((e as ApiError).message ?? ERROR_MESSAGE)

  // 409 면 최신 그날 데이터에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const day = await queryClient.fetchQuery({
        queryKey: financeDayKey(storeId, date),
        queryFn: () => getFinanceDay(storeId, date),
        staleTime: 0,
      })
      const latest = [...day.sales, ...day.expenses].find((x) => x.id === row?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    const input = { name: name.trim(), amount }
    if (row) update.mutate({ input, version }, { onSuccess: onClose, onError: onUpdateError })
    else create.mutate(input, { onSuccess: onClose, onError })
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  const inputBase = 'h-11 rounded-button border bg-surface px-3 text-body text-ink'
  const [, month, day] = date.split('-').map(Number)

  return (
    <div className="border-b border-line py-2">
      <div className="flex items-center gap-2">
        <input
          aria-label="이름"
          aria-invalid={nameInvalid ? 'true' : undefined}
          placeholder="이름을 입력하세요"
          className={`${inputBase} min-w-0 flex-1 ${nameInvalid ? 'border-danger' : 'border-primary'}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="금액"
          aria-invalid={amountInvalid ? 'true' : undefined}
          inputMode="numeric"
          placeholder="0"
          className={`${inputBase} w-28 text-right ${amountInvalid ? 'border-danger' : 'border-line-strong'}`}
          value={digits === '' ? '' : Number(digits).toLocaleString('en-US')}
          onChange={(e) => setDigits(onlyDigits(e.target.value))}
        />
        {row && (
          <button
            type="button"
            className="px-1 text-body font-bold text-danger-strong disabled:opacity-40"
            disabled={pending}
            onClick={() => setConfirmingDelete(true)}
          >
            삭제
          </button>
        )}
        <button
          type="button"
          className="h-11 rounded-button border border-line-strong bg-surface px-4 text-caption font-bold text-ink disabled:opacity-40"
          disabled={pending}
          onClick={onClose}
        >
          취소
        </button>
        <button
          type="button"
          className="h-11 rounded-button bg-primary px-4 text-caption font-bold text-surface disabled:opacity-40"
          disabled={!result.ok || pending}
          onClick={save}
        >
          저장
        </button>
      </div>
      {validationMessage && <p className="mt-1 text-caption text-danger-strong">{validationMessage}</p>}
      {error && (
        <p role="alert" className="mt-1 text-caption text-danger-strong">
          {error}
        </p>
      )}
      {confirmingDelete && row && (
        <ConfirmDeleteModal
          title={`${savedName} ${KIND_LABEL[kind]}을 삭제할까요?`}
          message={`${month}월 ${day}일 ${KIND_LABEL[kind]} ${won(row.amount)}이 빠지고, 그날 순수익도 다시 계산돼요.`}
          pending={remove.isPending}
          error={error}
          onConfirm={del}
          onClose={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  )
}
