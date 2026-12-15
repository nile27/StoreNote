import type { ItemFilter, ItemInput, ItemPage, ItemRow, ItemUpdateInput, PurchaseItem } from '@gagenote/shared'
import { request } from './client'

export type ItemQuery = { filter: ItemFilter; q: string; page: number }

export function getItems(storeId: string, { filter, q, page }: ItemQuery) {
  const params = new URLSearchParams({ filter, q, page: String(page) })
  return request<ItemPage>(`/stores/${storeId}/items?${params}`)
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
