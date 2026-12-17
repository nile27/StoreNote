import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { validateStaffInput } from '@gagenote/shared'
import type { ApiError, StaffItem } from '@gagenote/shared'
import { getStaff } from '../../api/staff.api'
import { Modal } from '../../components/common/Modal'
import { useCreateStaff, useDeleteStaff, useUpdateStaff } from '../../hooks/useStaff'

const inputClass = 'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-body text-ink'

// 숫자만 남기고 천 단위 쉼표 표시
const formatWage = (digits: string) => (digits ? Number(digits).toLocaleString('ko-KR') : '')

interface StaffFormModalProps {
  storeId: string
  staff?: StaffItem
  onClose: () => void
}

// MOD-SCH-03 직원 추가 / MOD-SCH-05 직원 수정. staff 가 있으면 수정
export function StaffFormModal({
  storeId,
  staff,
  onClose,
}: StaffFormModalProps) {
  const [name, setName] = useState(staff?.name ?? '')
  const [wage, setWage] = useState(staff ? String(staff.hourlyWage) : '')
  const [error, setError] = useState<string | null>(null)
  const create = useCreateStaff(storeId)
  const update = useUpdateStaff(storeId, staff?.id ?? '')
  const remove = useDeleteStaff(storeId, staff?.id ?? '')
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신 (백그라운드 refetch 로는 안 바뀜)
  const [version, setVersion] = useState(staff?.version ?? 0)
  const queryClient = useQueryClient()
  const pending = create.isPending || update.isPending || remove.isPending

  // 이름·시급이 틀리면 저장 잠금 (서버도 같은 함수로 검사)
  const result = validateStaffInput({ name, hourlyWage: wage ? Number(wage) : undefined })

  // 입력이 있는 칸의 검사 문구만 표시 (빈 칸은 저장 잠금만)
  const hint = result.ok
    ? null
    : (result.errors.find((e) => (e.field === 'name' ? name : wage) !== '')?.message ?? null)

  const onError = (e: unknown) => setError((e as ApiError).message ?? '잠시 후 다시 시도해 주세요.')

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const list = await queryClient.fetchQuery({
        queryKey: ['stores', storeId, 'staff'],
        queryFn: () => getStaff(storeId),
        staleTime: 0,
      })
      const latest = list.find((x) => x.id === staff?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지, 다시 저장하면 409 안내
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (staff) {
      update.mutate({ ...result.value, version }, { onSuccess: onClose, onError: onUpdateError })
    } else {
      create.mutate(result.value, { onSuccess: onClose, onError })
    }
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  return (
    <Modal title={staff ? '직원 수정' : '직원 추가'} onClose={onClose}>
      <label className="mb-1 block text-caption text-ink-tertiary" htmlFor="staff-name">
        직원 이름
      </label>
      <input
        id="staff-name"
        className={inputClass}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />
      <label className="mb-1 mt-4 block text-caption text-ink-tertiary" htmlFor="staff-wage">
        시급 (원)
      </label>
      <input
        id="staff-wage"
        className={inputClass}
        inputMode="numeric"
        value={formatWage(wage)}
        onChange={(e) => setWage(e.target.value.replace(/\D/g, '').slice(0, 7))}
      />
      {hint && <p className="mt-2 text-caption text-danger-strong">{hint}</p>}
      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-4 flex items-center justify-between">
        {staff ? (
          <button
            type="button"
            className="h-button px-2 text-body font-bold text-danger-strong disabled:opacity-50"
            disabled={pending}
            onClick={del}
          >
            삭제
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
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
            disabled={!result.ok || pending}
            onClick={save}
          >
            저장
          </button>
        </div>
      </div>
    </Modal>
  )
}
