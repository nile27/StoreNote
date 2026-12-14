import type { WorkChangeInput, WorkChangeItem, WorkChangeUpdateInput } from '@gagenote/shared'
import { request } from './client'

export function getWorkChanges(storeId: string, month: string) {
  return request<WorkChangeItem[]>(`/stores/${storeId}/work-changes?month=${month}`)
}

export function createWorkChange(storeId: string, input: WorkChangeInput) {
  return request<WorkChangeItem>(`/stores/${storeId}/work-changes`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateWorkChange(storeId: string, id: string, input: WorkChangeUpdateInput) {
  return request<WorkChangeItem>(`/stores/${storeId}/work-changes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteWorkChange(storeId: string, id: string) {
  return request<void>(`/stores/${storeId}/work-changes/${id}`, { method: 'DELETE' })
}
