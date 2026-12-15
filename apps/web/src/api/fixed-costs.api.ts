import type { FixedCostInput, FixedCostRow } from '@gagenote/shared'
import { request } from './client'

export function getFixedCosts(storeId: string) {
  return request<FixedCostRow[]>(`/stores/${storeId}/fixed-costs`)
}

export function createFixedCost(storeId: string, input: FixedCostInput) {
  return request<FixedCostRow>(`/stores/${storeId}/fixed-costs`, { method: 'POST', body: JSON.stringify(input) })
}

export function updateFixedCost(storeId: string, id: string, input: FixedCostInput, version: number) {
  return request<FixedCostRow>(`/stores/${storeId}/fixed-costs/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, version }),
  })
}

export function deleteFixedCost(storeId: string, id: string) {
  return request<void>(`/stores/${storeId}/fixed-costs/${id}`, { method: 'DELETE' })
}
