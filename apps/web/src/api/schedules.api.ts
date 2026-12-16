import type { ScheduleInput, ScheduleList, ScheduleRow } from '@gagenote/shared'
import { request } from './client'

export function getSchedules(storeId: string) {
  return request<ScheduleList>(`/stores/${storeId}/schedules`)
}

export function createSchedule(storeId: string, input: ScheduleInput) {
  return request<ScheduleRow>(`/stores/${storeId}/schedules`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateSchedule(storeId: string, id: string, input: ScheduleInput, version: number) {
  return request<ScheduleRow>(`/stores/${storeId}/schedules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, version }),
  })
}

export function deleteSchedule(storeId: string, id: string) {
  return request<void>(`/stores/${storeId}/schedules/${id}`, { method: 'DELETE' })
}

export function setScheduleDone(storeId: string, id: string, date: string, done: boolean) {
  return request<void>(`/stores/${storeId}/schedules/${id}/done/${date}`, { method: done ? 'PUT' : 'DELETE' })
}
