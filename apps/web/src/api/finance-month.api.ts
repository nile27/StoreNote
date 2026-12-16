import type { FinanceMonth, FinanceOverview, MonthExpenses } from '@gagenote/shared'
import { request } from './client'

export function getFinanceOverview(storeId: string) {
  return request<FinanceOverview>(`/stores/${storeId}/finance/overview`)
}

export function getFinanceMonth(storeId: string, month: string) {
  return request<FinanceMonth>(`/stores/${storeId}/finance/months/${month}`)
}

export function getMonthExpenses(storeId: string, month: string) {
  return request<MonthExpenses>(`/stores/${storeId}/finance/months/${month}/expenses`)
}

// CSV 내려받기 주소 (같은 출처라 로그인 쿠키가 같이 감)
export const monthExportUrl = (storeId: string, month: string) => `/api/stores/${storeId}/finance/months/${month}/export`
