import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { validateFixedCostInput } from '@gagenote/shared'
import type { ApiError, CostCycle, FixedCostRow } from '@gagenote/shared'
import { getFixedCosts } from '../../api/fixed-costs.api'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { fixedCostsKey, useCreateFixedCost, useDeleteFixedCost, useUpdateFixedCost } from '../../hooks/useFixedCosts'
import { eulReul } from '../inventory/josa'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const cell = 'px-3 py-3 align-middle'
const field = 'h-11 rounded-button border bg-surface px-3 text-body text-ink'
interface SelectBoxProps {
  children: ReactNode
}

interface FixedCostEditRowProps {
  storeId: string
  row?: FixedCostRow
  onClose: () => void
}

// 브라우저 기본 모양을 지우고 오른쪽에 chevron 을 겹침
function SelectBox({ children }: SelectBoxProps) {
  return (
    <div className="relative inline-block">
      {children}
      <svg
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </div>
  )
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
// 월요일부터 일요일 순서 (값은 0=일 … 6=토)
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const onlyDigits = (v: string) => v.replace(/\D/g, '')
// 주기를 바꾸면 발생일 기본값: 매월 1일, 매주 월요일, 매일 없음
const defaultDueDay = (cycle: CostCycle) => (cycle === 'MONTHLY' ? 1 : cycle === 'WEEKLY' ? 1 : null)

// FIN-08 새 줄 / FIN-05 수정 줄. row 가 있으면 수정
export function FixedCostEditRow({
  storeId,
  row,
  onClose,
}: FixedCostEditRowProps) {
  const [name, setName] = useState(row?.name ?? '')
  // 숫자만 보관, 표시는 천 단위 쉼표. 빈 값은 0
  const [digits, setDigits] = useState(row ? String(row.amount) : '')
  const [cycle, setCycle] = useState<CostCycle>(row?.cycle ?? 'MONTHLY')
  const [dueDay, setDueDay] = useState<number | null>(row ? row.dueDay : 1)
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신
  const [version, setVersion] = useState(row?.version ?? 0)
  const queryClient = useQueryClient()
  const create = useCreateFixedCost(storeId)
  const update = useUpdateFixedCost(storeId, row?.id ?? '')
  const remove = useDeleteFixedCost(storeId, row?.id ?? '')
  const pending = create.isPending || update.isPending || remove.isPending

  // 서버도 같은 함수로 검사
  const amount = digits === '' ? 0 : Number(digits)
  const result = validateFixedCostInput({ name, amount, cycle, dueDay })
  const nameInvalid = !result.ok && result.errors.some((e) => e.field === 'name')
  const amountInvalid = !result.ok && result.errors.some((e) => e.field === 'amount')
  const validationMessage = result.ok ? null : result.errors[0].message

  const onError = (e: unknown) => setError((e as ApiError).message ?? ERROR_MESSAGE)

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const list = await queryClient.fetchQuery({
        queryKey: fixedCostsKey(storeId),
        queryFn: () => getFixedCosts(storeId),
        staleTime: 0,
      })
      const latest = list.find((x) => x.id === row?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지
    }
  }

  const changeCycle = (next: CostCycle) => {
    setCycle(next)
    setDueDay(defaultDueDay(next))
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (row) update.mutate({ input: result.value, version }, { onSuccess: onClose, onError: onUpdateError })
    else create.mutate(result.value, { onSuccess: onClose, onError })
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  const dueOptions =
    cycle === 'MONTHLY'
      ? Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `${i + 1}일` }))
      : WEEK_ORDER.map((d) => ({ value: d, label: `${WEEKDAYS[d]}요일` }))

  return (
    <>
      <tr className="border-b border-line bg-surface-subtle">
        <td className={cell}>
          <input
            aria-label="항목 이름"
            aria-invalid={nameInvalid ? 'true' : undefined}
            placeholder="항목 이름을 입력하세요"
            className={`${field} w-full ${nameInvalid ? 'border-danger' : 'border-primary'}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </td>
        <td className={cell}>
          <SelectBox>
          <select
            aria-label="주기"
            className={`${field} appearance-none border-line-strong pr-9`}
            value={cycle}
            onChange={(e) => changeCycle(e.target.value as CostCycle)}
          >
            <option value="MONTHLY">매월</option>
            <option value="WEEKLY">매주</option>
            <option value="DAILY">매일</option>
          </select>
          </SelectBox>
        </td>
        <td className={cell}>
          {cycle === 'DAILY' ? (
            <span className="text-body text-ink-secondary">매일</span>
          ) : (
            <SelectBox>
            <select
              aria-label="발생일"
              className={`${field} appearance-none border-line-strong pr-9`}
              value={dueDay ?? ''}
              onChange={(e) => setDueDay(Number(e.target.value))}
            >
              {dueOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            </SelectBox>
          )}
        </td>
        <td className={cell}>
          <input
            aria-label="금액"
            aria-invalid={amountInvalid ? 'true' : undefined}
            inputMode="numeric"
            placeholder="0"
            className={`${field} w-full text-right ${amountInvalid ? 'border-danger' : 'border-line-strong'}`}
            value={digits === '' ? '' : Number(digits).toLocaleString('en-US')}
            onChange={(e) => setDigits(onlyDigits(e.target.value))}
          />
        </td>
        <td className={`${cell} text-right`}>
          <div className="flex items-center justify-end gap-2">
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
        </td>
      </tr>
      {(validationMessage || error) && (
        <tr>
          <td colSpan={5} className="px-3 pb-3">
            {validationMessage && <p className="text-caption text-danger-strong">{validationMessage}</p>}
            {error && (
              <p role="alert" className="text-caption text-danger-strong">
                {error}
              </p>
            )}
          </td>
        </tr>
      )}
      {/* tbody 안에 div 를 둘 수 없어 body 로 띄움 */}
      {confirmingDelete &&
        row &&
        createPortal(
          <ConfirmDeleteModal
            title={`${row.name}${eulReul(row.name)} 삭제할까요?`}
            message="앞으로 지출에 자동으로 잡히지 않아요. 이미 잡힌 지출은 남아요."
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
