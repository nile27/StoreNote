import type { StaffInput, StaffItem, StaffUpdateInput } from '@gagenote/shared'
import { request } from './client'

export function getStaff(storeId: string) {
  return request<StaffItem[]>(`/stores/${storeId}/staff`)
}

export function createStaff(storeId: string, input: StaffInput) {
  return request<StaffItem>(`/stores/${storeId}/staff`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateStaff(storeId: string, staffId: string, input: StaffUpdateInput) {
  return request<StaffItem>(`/stores/${storeId}/staff/${staffId}`, { method: 'PATCH', body: JSON.stringify(input) })
}

export function deleteStaff(storeId: string, staffId: string) {
  return request<void>(`/stores/${storeId}/staff/${staffId}`, { method: 'DELETE' })
}
