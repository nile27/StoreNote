import type { HomeSummary } from '@gagenote/shared'
import { request } from './client'

export function getHome(storeId: string) {
  return request<HomeSummary>(`/stores/${storeId}/home`)
}
