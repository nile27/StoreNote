import type { WorkChangeItem } from '@gagenote/shared'

// 배지·시간 색: 결근 빨강, 시간 감소 노랑, 시간 추가 파랑
export function kindOf(item: WorkChangeItem): { label: string; badge: string; text: string } {
  if (item.isAbsence) return { label: '결근', badge: 'bg-danger-soft text-danger-strong', text: 'text-danger-strong' }
  if (item.minutesDelta < 0) return { label: '시간 감소', badge: 'bg-warning-soft text-warning-ink', text: 'text-warning-ink' }
  return { label: '시간 추가', badge: 'bg-primary-soft text-primary', text: 'text-primary' }
}
