import type { ScheduleItem } from '@gagenote/shared'
import { formatKoreanDate, formatMonthDay, parseIso, seoulToday, WEEKDAY_LABELS } from '../../lib/date'

// "한 번", "매주 목요일", "매월 12일", "매년"
export function repeatText(item: ScheduleItem): string {
  if (item.repeat === 'ONCE') return '한 번'
  if (item.repeat === 'YEARLY') return '매년'
  const { y, m, d } = parseIso(item.startDate)
  if (item.repeat === 'MONTHLY') return `매월 ${d}일`
  return `매주 ${WEEKDAY_LABELS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`
}

// 올해면 "12월 10일 (목)", 다른 해면 "2027년 1월 8일 (금)"
export function dateText(iso: string): string {
  return parseIso(iso).y === parseIso(seoulToday()).y ? formatMonthDay(iso) : formatKoreanDate(iso)
}
