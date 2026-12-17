import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { validateWorkChangeInput } from '@gagenote/shared'
import type { ApiError, StaffItem, WeeklySummary, WorkChangeItem } from '@gagenote/shared'
import { getWorkChanges } from '../../api/work-changes.api'
import { DatePicker } from '../../components/common/DatePicker'
import { Modal } from '../../components/common/Modal'
import { useCreateWorkChange, useDeleteWorkChange, useUpdateWorkChange } from '../../hooks/useWorkChanges'
import { seoulToday } from '../../lib/date'
import { formatHours, formatSignedHours } from './format'

const inputClass = 'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-body text-ink'
const labelClass = 'mb-1 block text-caption text-ink-tertiary'
const stepClass =
  'h-button w-12 rounded-button border border-line bg-surface text-body font-bold text-ink disabled:opacity-50'
const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.'
const STEP = 30
const MAX_DELTA = 1440

interface WorkChangeFormModalProps {
  storeId: string
  staff: StaffItem[]
  summary: WeeklySummary
  item?: WorkChangeItem
  // 추가 모달의 날짜 기본값 (하루 스케줄에서 열 때 그날)
  initialDate?: string
  onClose: () => void
}

// MOD-SCH-04 추가·변경 근무 / MOD-SCH-07 수정. item 이 있으면 수정. 시간·금액 계산 없음 (± 값 조절만)
export function WorkChangeFormModal({
  storeId,
  staff,
  summary,
  item,
  initialDate,
  onClose,
}: WorkChangeFormModalProps) {
  const today = seoulToday()
  const [staffId, setStaffId] = useState(item?.staffId ?? staff[0]?.id ?? '')
  const [workDate, setWorkDate] = useState(item?.workDate ?? initialDate ?? today)
  const [delta, setDelta] = useState(item?.minutesDelta ?? 0)
  const [memo, setMemo] = useState(item?.memo ?? '')
  const [error, setError] = useState<string | null>(null)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신
  const [version, setVersion] = useState(item?.version ?? 0)
  const isAbsence = item?.isAbsence ?? false
  const queryClient = useQueryClient()
  const create = useCreateWorkChange(storeId)
  const update = useUpdateWorkChange(storeId, item?.id ?? '')
  const remove = useDeleteWorkChange(storeId, item?.id ?? '')
  const pending = create.isPending || update.isPending || remove.isPending

  // 퇴사 직원 기록 수정 시 목록에 없는 직원도 선택값으로 보이게
  const options =
    item && !staff.some((s) => s.id === item.staffId) ? [{ id: item.staffId, name: item.staffName }, ...staff] : staff
  const staffName = options.find((s) => s.id === staffId)?.name ?? ''
  // 수정 모달은 기록이 가진 직원 주 시간, 추가 모달은 요약 값
  const weeklyMinutes =
    item && staffId === item.staffId
      ? item.staffWeeklyMinutes
      : (summary.staff.find((s) => s.staffId === staffId)?.weeklyMinutes ?? 0)

  // 입력 형식이 틀리면 저장 잠금 (중복·근무 없음 판단은 서버)
  const result = validateWorkChangeInput({ staffId, workDate, minutesDelta: delta, isAbsence, memo })
  const absenceResult = validateWorkChangeInput({ staffId, workDate, isAbsence: true, memo })

  const onError = (e: unknown) => setError((e as ApiError).message ?? '잠시 후 다시 시도해 주세요.')

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    // version 충돌만 재조회 (결근·중복 409 는 제외)
    if ((e as ApiError).code !== 'CONFLICT' || (e as ApiError).message !== VERSION_CONFLICT_MESSAGE || !item) return
    try {
      const month = item.workDate.slice(0, 7)
      const list = await queryClient.fetchQuery({
        queryKey: ['stores', storeId, 'work-changes', month],
        queryFn: () => getWorkChanges(storeId, month),
        staleTime: 0,
      })
      const latest = list.find((x) => x.id === item.id)
      if (latest) setVersion(latest.version)
      else {
        // 모달은 열어 두고 안내만 (닫으면 문구가 안 보임), 목록은 갱신
        setError('기록이 없거나 다른 달로 옮겨졌어요.')
        await queryClient.invalidateQueries({ queryKey: ['stores', storeId, 'work-changes'] })
      }
    } catch {
      // 조회 실패 시 version 유지, 다시 저장하면 409 안내
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (item) update.mutate({ ...result.value, version }, { onSuccess: onClose, onError: onUpdateError })
    else create.mutate(result.value, { onSuccess: onClose, onError })
  }

  // 결근은 확인창 없이 바로 저장
  const saveAbsence = () => {
    if (!absenceResult.ok) return
    setError(null)
    create.mutate(absenceResult.value, { onSuccess: onClose, onError })
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  return (
    <Modal title={item ? '추가·변경 근무 수정' : '추가·변경 근무'} onClose={onClose}>
      <div className="grid grid-cols-2 gap-4">
        <DatePicker label="날짜" value={workDate} today={today} onChange={setWorkDate} />
        <div>
          <label className={labelClass} htmlFor="work-change-staff">
            직원
          </label>
          <select
            id="work-change-staff"
            className={inputClass}
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
          >
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-3 rounded-card bg-surface-subtle px-4 py-3 text-caption text-ink-secondary">
        {`${staffName} · 주 ${formatHours(weeklyMinutes)} 근무 · 이 날만 바뀌고 근무표는 그대로예요`}
      </p>

      <p className={`${labelClass} mt-4`}>변경 시간 · 30분 단위</p>
      {isAbsence ? (
        <p className="text-body font-bold text-danger-strong">결근 · 이 날 근무 전체</p>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="30분 줄이기"
            className={stepClass}
            disabled={delta <= -MAX_DELTA}
            onClick={() => setDelta(delta - STEP)}
          >
            −
          </button>
          <span className="flex h-button flex-1 items-center justify-center rounded-button border border-line-strong bg-surface text-title font-bold text-primary">
            {formatSignedHours(delta)}
          </span>
          <button
            type="button"
            aria-label="30분 늘리기"
            className={stepClass}
            disabled={delta >= MAX_DELTA}
            onClick={() => setDelta(delta + STEP)}
          >
            +
          </button>
        </div>
      )}

      <label className={`${labelClass} mt-4`} htmlFor="work-change-memo">
        메모
      </label>
      <input
        id="work-change-memo"
        className={inputClass}
        value={memo}
        placeholder="선택"
        onChange={(e) => setMemo(e.target.value)}
      />

      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-4 flex items-center justify-between">
        {item ? (
          <button
            type="button"
            className="h-button px-2 text-body font-bold text-danger-strong disabled:opacity-50"
            disabled={pending}
            onClick={del}
          >
            기록 삭제
          </button>
        ) : (
          <button
            type="button"
            className="h-button px-2 text-body font-bold text-danger-strong disabled:opacity-50"
            disabled={!absenceResult.ok || pending}
            onClick={saveAbsence}
          >
            결근 · 이 날 근무 삭제
          </button>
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
