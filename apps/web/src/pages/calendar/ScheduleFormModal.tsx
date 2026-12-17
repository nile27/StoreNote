import { useState } from 'react'
import { validateScheduleInput } from '@gagenote/shared'
import type { ApiError, RepeatRule, ScheduleItem } from '@gagenote/shared'
import { useQueryClient } from '@tanstack/react-query'
import { getSchedules } from '../../api/schedules.api'
import { DatePicker } from '../../components/common/DatePicker'
import { Modal } from '../../components/common/Modal'
import { schedulesKey, useCreateSchedule, useUpdateSchedule } from '../../hooks/useSchedules'
import { seoulToday } from '../../lib/date'

const inputClass = 'h-button w-full rounded-button border border-line-strong bg-surface px-4 text-body text-ink'
const labelClass = 'mb-1 block text-caption text-ink-tertiary'
const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const REPEAT_OPTIONS: { value: RepeatRule; label: string }[] = [
  { value: 'ONCE', label: '한 번' },
  { value: 'WEEKLY', label: '매주' },
  { value: 'MONTHLY', label: '매월' },
  { value: 'YEARLY', label: '매년' },
]

interface ScheduleFormModalProps {
  storeId: string
  item?: ScheduleItem
  onDelete?: () => void
  onClose: () => void
}

// MOD-CAL-01 일정 추가 / MOD-CAL-02 일정 수정. item 이 있으면 수정 (삭제 버튼 표시)
export function ScheduleFormModal({
  storeId,
  item,
  onDelete,
  onClose,
}: ScheduleFormModalProps) {
  const today = seoulToday()
  const [title, setTitle] = useState(item?.title ?? '')
  const [startDate, setStartDate] = useState(item?.startDate ?? today)
  const [repeat, setRepeat] = useState<RepeatRule>(item?.repeat ?? 'ONCE')
  const [error, setError] = useState<string | null>(null)
  // 저장에 쓰는 version. 409 일 때만 최신으로 갱신 (백그라운드 refetch 로는 안 바뀜)
  const [version, setVersion] = useState(item?.version ?? 0)
  const queryClient = useQueryClient()
  const create = useCreateSchedule(storeId)
  const update = useUpdateSchedule(storeId, item?.id ?? '')
  const pending = create.isPending || update.isPending

  // 형식이 틀리면 저장 잠금 (정합성은 서버)
  const result = validateScheduleInput({ title, startDate, repeat })

  const onError = (e: unknown) => setError((e as ApiError).message ?? ERROR_MESSAGE)

  // 409 면 최신 목록에서 같은 id 의 version 만 가져옴, 입력값 유지
  const onUpdateError = async (e: unknown) => {
    onError(e)
    if ((e as ApiError).code !== 'CONFLICT') return
    try {
      const list = await queryClient.fetchQuery({
        queryKey: schedulesKey(storeId),
        queryFn: () => getSchedules(storeId),
        staleTime: 0,
      })
      const latest = [...list.today, ...list.thisWeek, ...list.later].find((x) => x.id === item?.id)
      if (latest) setVersion(latest.version)
    } catch {
      // 조회 실패 시 version 유지, 다시 저장하면 409 안내
    }
  }

  const save = () => {
    if (!result.ok) return
    setError(null)
    if (item) update.mutate({ input: result.value, version }, { onSuccess: onClose, onError: onUpdateError })
    else create.mutate(result.value, { onSuccess: onClose, onError })
  }

  return (
    <Modal title={item ? '일정 수정' : '일정 추가'} onClose={onClose}>
      <label className={labelClass} htmlFor="schedule-title">
        이름
      </label>
      <input
        id="schedule-title"
        className={inputClass}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <div className="mt-4 grid grid-cols-2 gap-4">
        <DatePicker label="날짜" value={startDate} today={today} onChange={setStartDate} />
        <div>
          <label className={labelClass} htmlFor="schedule-repeat">
            반복
          </label>
          <select
            id="schedule-repeat"
            className={inputClass}
            value={repeat}
            onChange={(e) => setRepeat(e.target.value as RepeatRule)}
          >
            {REPEAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="mt-2 text-caption text-danger-strong">{error}</p>}
      <div className="mt-6 flex items-center justify-between">
        {item && onDelete ? (
          <button
            type="button"
            className="h-button px-2 text-body font-bold text-danger-strong disabled:opacity-50"
            disabled={pending}
            onClick={onDelete}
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
