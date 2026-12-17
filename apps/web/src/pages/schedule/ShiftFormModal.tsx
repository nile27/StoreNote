import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { validateShiftInput } from '@gagenote/shared'
import type { ApiError, ShiftItem, StaffItem } from '@gagenote/shared'
import { getShifts } from '../../api/shifts.api'
import { DatePicker } from '../../components/common/DatePicker'
import { Modal } from '../../components/common/Modal'
import { useCreateShifts, useDeleteShift, useUpdateShift } from '../../hooks/useShifts'
import { seoulToday, WEEKDAY_LABELS, WEEKDAY_ORDER } from '../../lib/date'

const inputClass = 'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-body text-ink'
const labelClass = 'mb-1 block text-caption text-ink-tertiary'

const pad = (n: number) => String(n).padStart(2, '0')
// 00:00 ~ 24:00, 30분 간격
const TIME_OPTIONS = Array.from({ length: 49 }, (_, i) => i * 30)
const timeLabel = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`

interface ShiftFormModalProps {
  storeId: string
  staff: StaffItem[]
  shift?: ShiftItem
  defaultStaffId?: string
  onClose: () => void
}

// MOD-SCH-01 근무 추가 / MOD-SCH-06 근무 수정. shift 가 있으면 수정
export function ShiftFormModal({
  storeId,
  staff,
  shift,
  defaultStaffId,
  onClose,
}: ShiftFormModalProps) {
  const today = seoulToday()
  const [staffId, setStaffId] = useState(shift?.staffId ?? defaultStaffId ?? staff[0]?.id ?? '')
  const [weekdays, setWeekdays] = useState<number[]>(shift ? [shift.weekday] : [])
  const [startMinute, setStartMinute] = useState(shift?.startMinute ?? 600)
  const [endMinute, setEndMinute] = useState(shift?.endMinute ?? 900)
  // 수정은 기존 값과 오늘 중 늦은 날
  const [effectiveFrom, setEffectiveFrom] = useState(
    shift && shift.effectiveFrom > today ? shift.effectiveFrom : today,
  )
  const [error, setError] = useState<string | null>(null)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신
  const [version, setVersion] = useState(shift?.version ?? 0)
  const queryClient = useQueryClient()
  const create = useCreateShifts(storeId)
  const update = useUpdateShift(storeId, shift?.id ?? '')
  const remove = useDeleteShift(storeId, shift?.id ?? '')
  const pending = create.isPending || update.isPending || remove.isPending

  // 입력 형식이 틀리면 저장 잠금 (겹침 판단은 서버 409)
  const result = validateShiftInput({ staffId, weekdays, startMinute, endMinute, effectiveFrom }, today)

  const toggleWeekday = (w: number) => {
    if (shift) setWeekdays([w])
    else setWeekdays((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]))
  }

  const onError = (e: unknown) => setError((e as ApiError).message ?? '잠시 후 다시 시도해 주세요.')

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const list = await queryClient.fetchQuery({
        queryKey: ['stores', storeId, 'shifts'],
        queryFn: () => getShifts(storeId),
        staleTime: 0,
      })
      const latest = list.find((x) => x.id === shift?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지, 다시 저장하면 409 안내
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (shift) {
      const { weekdays: days, ...rest } = result.value
      update.mutate({ ...rest, weekday: days[0], version }, { onSuccess: onClose, onError: onUpdateError })
    } else {
      create.mutate(result.value, { onSuccess: onClose, onError })
    }
  }

  const del = () => {
    setError(null)
    remove.mutate(undefined, { onSuccess: onClose, onError })
  }

  return (
    <Modal title={shift ? '근무 수정' : '근무 추가'} onClose={onClose}>
      <label className={labelClass} htmlFor="shift-staff">
        직원
      </label>
      <select id="shift-staff" className={inputClass} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      <p className={`${labelClass} mt-4`}>요일</p>
      <div className="flex gap-2">
        {WEEKDAY_ORDER.map((w) => {
          const on = weekdays.includes(w)
          return (
            <button
              key={w}
              type="button"
              aria-pressed={on}
              className={`h-button flex-1 rounded-button border text-body font-bold ${
                on ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-ink-secondary'
              }`}
              onClick={() => toggleWeekday(w)}
            >
              {WEEKDAY_LABELS[w]}
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex gap-4">
        <div className="flex-1">
          <label className={labelClass} htmlFor="shift-start">
            시작 (30분 단위)
          </label>
          <select
            id="shift-start"
            className={inputClass}
            value={startMinute}
            onChange={(e) => setStartMinute(Number(e.target.value))}
          >
            {TIME_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {timeLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className={labelClass} htmlFor="shift-end">
            종료 (30분 단위)
          </label>
          <select
            id="shift-end"
            className={inputClass}
            value={endMinute}
            onChange={(e) => setEndMinute(Number(e.target.value))}
          >
            {TIME_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {timeLabel(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4">
        <DatePicker label="적용 시작일" value={effectiveFrom} minDate={today} today={today} onChange={setEffectiveFrom} />
      </div>

      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-4 flex items-center justify-between">
        {shift ? (
          <button
            type="button"
            className="h-button px-2 text-body font-bold text-danger-strong disabled:opacity-50"
            disabled={pending}
            onClick={del}
          >
            이 근무 삭제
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
