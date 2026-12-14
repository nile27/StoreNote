import type { ItemInput, ItemRow, ItemUpdateInput, PurchaseItem } from '@gagenote/shared'
import { request } from './client'

export function getItems(storeId: string) {
  return request<ItemRow[]>(`/stores/${storeId}/items`)
}

export function createItem(storeId: string, input: ItemInput) {
  return request<ItemRow>(`/stores/${storeId}/items`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateItem(storeId: string, itemId: string, input: ItemUpdateInput) {
  return request<ItemRow>(`/stores/${storeId}/items/${itemId}`, { method: 'PATCH', body: JSON.stringify(input) })
}

export function deleteItem(storeId: string, itemId: string) {
  return request<void>(`/stores/${storeId}/items/${itemId}`, { method: 'DELETE' })
}

export function getPurchaseList(storeId: string) {
  return request<PurchaseItem[]>(`/stores/${storeId}/items/purchase-list`)
}
