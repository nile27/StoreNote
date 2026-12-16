import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FixedCostInput } from '@gagenote/shared'
import { createFixedCost, deleteFixedCost, getFixedCosts, updateFixedCost } from '../api/fixed-costs.api'

// 고정비 목록 ['stores', storeId, 'fixed-costs']
export const fixedCostsKey = (storeId: string) => ['stores', storeId, 'fixed-costs'] as const

export function useFixedCosts(storeId: string) {
  return useQuery({ queryKey: fixedCostsKey(storeId), queryFn: () => getFixedCosts(storeId) })
}

export function useCreateFixedCost(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: FixedCostInput) => createFixedCost(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useUpdateFixedCost(storeId: string, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input, version }: { input: FixedCostInput; version: number }) =>
      updateFixedCost(storeId, id, input, version),
    // 409 여도 최신 목록으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useDeleteFixedCost(storeId: string, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteFixedCost(storeId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}
