import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createLine,
  deleteLine,
  getFinanceDay,
  updateLine,
  type LineInput,
  type LineKind,
} from '../api/finance.api'

// 그날 입력 ['stores', storeId, 'finance', 'days', date]
export const financeDayKey = (storeId: string, date: string) => ['stores', storeId, 'finance', 'days', date] as const

export function useFinanceDay(storeId: string, date: string) {
  return useQuery({ queryKey: financeDayKey(storeId, date), queryFn: () => getFinanceDay(storeId, date) })
}

export function useCreateLine(storeId: string, kind: LineKind, date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: LineInput) => createLine(storeId, kind, date, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useUpdateLine(storeId: string, kind: LineKind, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input, version }: { input: LineInput; version: number }) =>
      updateLine(storeId, kind, id, input, version),
    // 409 여도 최신 값으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useDeleteLine(storeId: string, kind: LineKind, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteLine(storeId, kind, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}
