import { useQuery } from '@tanstack/react-query'
import { getScheduleDashboard, getScheduleDay } from '../api/schedule.api'

// 대시보드 ['stores', storeId, 'schedule', 'dashboard']
export function useScheduleDashboard(storeId: string) {
  return useQuery({
    queryKey: ['stores', storeId, 'schedule', 'dashboard'],
    queryFn: () => getScheduleDashboard(storeId),
  })
}

// 하루 스케줄 ['stores', storeId, 'schedule', 'day', date]
export function useScheduleDay(storeId: string, date: string) {
  return useQuery({
    queryKey: ['stores', storeId, 'schedule', 'day', date],
    queryFn: () => getScheduleDay(storeId, date),
  })
}
