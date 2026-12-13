import type { StoreDetail, StoreInput, StoreSummary } from '@gagenote/shared'
import { request } from './client'

export function getStores() {
  return request<StoreSummary[]>('/stores')
}

export function getStore(storeId: string) {
  return request<StoreDetail>(`/stores/${storeId}`)
}

export function createStore(input: StoreInput) {
  return request<StoreSummary>('/stores', { method: 'POST', body: JSON.stringify(input) })
}

export function updateStore(storeId: string, input: StoreInput) {
  return request<StoreDetail>(`/stores/${storeId}`, { method: 'PATCH', body: JSON.stringify(input) })
}

export function deleteStore(storeId: string) {
  return request<void>(`/stores/${storeId}`, { method: 'DELETE' })
}
