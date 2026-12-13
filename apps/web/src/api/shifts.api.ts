import type { ShiftInput, ShiftItem, ShiftUpdateInput, WeeklySummary } from '@gagenote/shared'
import { request } from './client'

export function getShifts(storeId: string) {
  return request<ShiftItem[]>(`/stores/${storeId}/shifts`)
}

export function getWeeklySummary(storeId: string) {
  return request<WeeklySummary>(`/stores/${storeId}/shifts/summary`)
}

export function createShifts(storeId: string, input: ShiftInput) {
  return request<ShiftItem[]>(`/stores/${storeId}/shifts`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateShift(storeId: string, shiftId: string, input: ShiftUpdateInput) {
  return request<ShiftItem>(`/stores/${storeId}/shifts/${shiftId}`, { method: 'PATCH', body: JSON.stringify(input) })
}

export function deleteShift(storeId: string, shiftId: string) {
  return request<void>(`/stores/${storeId}/shifts/${shiftId}`, { method: 'DELETE' })
}
