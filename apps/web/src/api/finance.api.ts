import type { ExpenseRow, FinanceDay, SaleRow } from '@gagenote/shared'
import { request } from './client'

// 매출(sale)과 기타 지출(expense)은 이름 칸 이름만 다름
export type LineKind = 'sale' | 'expense'
export type LineRow = SaleRow | ExpenseRow
export type LineInput = { name: string; amount: number }

const base = (storeId: string, kind: LineKind) => `/stores/${storeId}/${kind === 'sale' ? 'sales' : 'expenses'}`
const nameKey = (kind: LineKind) => (kind === 'sale' ? 'channelName' : 'name')

export function getFinanceDay(storeId: string, date: string) {
  return request<FinanceDay>(`/stores/${storeId}/finance/days/${date}`)
}

export function createLine(storeId: string, kind: LineKind, date: string, { name, amount }: LineInput) {
  const body = { [kind === 'sale' ? 'saleDate' : 'expenseDate']: date, [nameKey(kind)]: name, amount }
  return request<LineRow>(base(storeId, kind), { method: 'POST', body: JSON.stringify(body) })
}

export function updateLine(storeId: string, kind: LineKind, id: string, { name, amount }: LineInput, version: number) {
  const body = { [nameKey(kind)]: name, amount, version }
  return request<LineRow>(`${base(storeId, kind)}/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
}

export function deleteLine(storeId: string, kind: LineKind, id: string) {
  return request<void>(`${base(storeId, kind)}/${id}`, { method: 'DELETE' })
}
