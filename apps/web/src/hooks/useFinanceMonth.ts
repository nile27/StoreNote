import { useQuery } from '@tanstack/react-query'
import { getFinanceMonth, getFinanceOverview, getMonthExpenses } from '../api/finance-month.api'

// ['stores', storeId, 'finance', 'overview']
export function useFinanceOverview(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId, 'finance', 'overview'], queryFn: () => getFinanceOverview(storeId) })
}

// ['stores', storeId, 'finance', 'months', month]
export function useFinanceMonth(storeId: string, month: string, enabled: boolean) {
  return useQuery({
    queryKey: ['stores', storeId, 'finance', 'months', month],
    queryFn: () => getFinanceMonth(storeId, month),
    enabled,
  })
}

// ['stores', storeId, 'finance', 'months', month, 'expenses']
export function useMonthExpenses(storeId: string, month: string, enabled: boolean) {
  return useQuery({
    queryKey: ['stores', storeId, 'finance', 'months', month, 'expenses'],
    queryFn: () => getMonthExpenses(storeId, month),
    enabled,
  })
}
