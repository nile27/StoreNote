import { useState } from 'react'
import type { ScheduleItem } from '@gagenote/shared'
import { useSetScheduleDone } from '../../hooks/useSchedules'
import { dateText } from '../calendar/format'

interface HomeUpcomingRowProps {
  storeId: string
  item: ScheduleItem
}

// 홈 다가오는 일정 한 줄: 체크박스(회차 완료), 이름, 날짜
export function HomeUpcomingRow({ storeId, item }: HomeUpcomingRowProps) {
  const setDone = useSetScheduleDone(storeId, item.id)
  // 서버 응답 전까지 누른 상태를 바로 보여 줌 (표시용, 값은 서버가 확정)
  const [pendingDone, setPendingDone] = useState<boolean | null>(null)
  const done = pendingDone ?? item.done

  const toggle = (next: boolean) => {
    setPendingDone(next)
    setDone.mutate({ date: item.date, done: next }, { onSettled: () => setPendingDone(null) })
  }

  return (
    <li className={`flex items-center gap-3 border-b border-line py-3 last:border-b-0 ${done ? 'opacity-50' : ''}`}>
      <input
        type="checkbox"
        aria-label={`${item.title} 완료`}
        className="h-5 w-5"
        checked={done}
        onChange={(e) => toggle(e.target.checked)}
      />
      <span className={`flex-1 text-body font-bold ${done ? 'text-ink-tertiary line-through' : 'text-ink'}`}>
        {item.title}
      </span>
      <span className="text-caption text-ink-tertiary">{dateText(item.date)}</span>
    </li>
  )
}
