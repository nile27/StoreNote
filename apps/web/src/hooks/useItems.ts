import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ItemInput, ItemUpdateInput } from '@gagenote/shared'
import { createItem, deleteItem, getItems, getPurchaseList, updateItem, type ItemQuery } from '../api/items.api'

// 품목 한 페이지 ['stores', storeId, 'items', { filter, q, page }]. 이동 중 이전 데이터 유지
export function useItems(storeId: string, query: ItemQuery) {
  return useQuery({
    queryKey: ['stores', storeId, 'items', query],
    queryFn: () => getItems(storeId, query),
    placeholderData: keepPreviousData,
  })
}

export function useCreateItem(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ItemInput) => createItem(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useUpdateItem(storeId: string, itemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ItemUpdateInput) => updateItem(storeId, itemId, input),
    // 409 여도 최신 목록으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useDeleteItem(storeId: string, itemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteItem(storeId, itemId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

// 구매 필요 목록 ['stores', storeId, 'items', 'purchase-list']
export function usePurchaseList(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId, 'items', 'purchase-list'], queryFn: () => getPurchaseList(storeId) })
}
