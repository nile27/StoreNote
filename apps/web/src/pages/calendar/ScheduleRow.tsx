import { useState } from 'react'
import type { ScheduleItem } from '@gagenote/shared'
import { useSetScheduleDone } from '../../hooks/useSchedules'
import { dateText, repeatText } from './format'

interface ScheduleRowProps {
  storeId: string
  item: ScheduleItem
  onEdit: () => void
}

// 일정 한 줄: 체크박스(회차 완료), 이름, 반복 글자, 날짜, 수정
export function ScheduleRow({ storeId, item, onEdit }: ScheduleRowProps) {
  const setDone = useSetScheduleDone(storeId, item.id)
  // 서버 응답 전까지 누른 상태를 바로 보여 줌 (표시용, 값은 서버가 확정)
  const [pendingDone, setPendingDone] = useState<boolean | null>(null)
  const done = pendingDone ?? item.done

  const toggle = (next: boolean) => {
    setPendingDone(next)
    setDone.mutate({ date: item.date, done: next }, { onSettled: () => setPendingDone(null) })
  }

  return (
    <div className={`flex items-center gap-3 border-b border-line py-3 ${done ? 'opacity-50' : ''}`}>
      <input
        type="checkbox"
        aria-label={`${item.title} 완료`}
        className="h-5 w-5"
        checked={done}
        onChange={(e) => toggle(e.target.checked)}
      />
      <div className="flex-1">
        <p className={`text-body font-bold ${done ? 'text-ink-tertiary line-through' : 'text-ink'}`}>{item.title}</p>
        <p className="text-caption text-ink-tertiary">{done ? `${repeatText(item)} · 완료` : repeatText(item)}</p>
      </div>
      <span className="text-body text-ink-secondary">{dateText(item.date)}</span>
      <button type="button" className="text-body font-bold text-primary" onClick={onEdit}>
        수정
      </button>
    </div>
  )
}
