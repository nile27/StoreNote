import type { ScheduleDashboard, ScheduleDay } from '@gagenote/shared'
import { request } from './client'

export function getScheduleDashboard(storeId: string) {
  return request<ScheduleDashboard>(`/stores/${storeId}/schedule/dashboard`)
}

export function getScheduleDay(storeId: string, date: string) {
  return request<ScheduleDay>(`/stores/${storeId}/schedule/days/${date}`)
}
